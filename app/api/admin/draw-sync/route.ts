import { NextResponse, type NextRequest } from 'next/server';
import { apiAdmin, apiFailure, createRequestSupabase, sameOrigin } from '@/lib/auth/request';
import { parseDrawMessage } from '@/lib/draw-sync';
import { MAX_SIMPLE_DRAWS } from '@/lib/simple-draw';
import { limitRequest } from '@/lib/security/rate-limit';
import { readBoundedBody,BodyTooLarge } from '@/lib/security/body';

export const runtime = 'nodejs';
export const maxDuration = 60;

function eventId(request: NextRequest) {
  const value = request.nextUrl.searchParams.get('event');
  return value && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) ? value : null;
}

async function authenticate(request: NextRequest) {
  const scope = createRequestSupabase(request, AbortSignal.any([request.signal, AbortSignal.timeout(15000)]));
  const verified = await apiAdmin(scope.client);
  await scope.client.realtime.setAuth(verified.accessToken);
  return scope;
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'origin' }, { status: 403 });
  const limited=await limitRequest(request,'draw_send');if(limited)return limited;
  const id = eventId(request);
  if (!id) return NextResponse.json({ error: 'event' }, { status: 400 });
  let scope: Awaited<ReturnType<typeof authenticate>> | undefined;
  try {
    scope = await authenticate(request);
    const raw = await readBoundedBody(request,2*1024*1024,AbortSignal.any([request.signal,AbortSignal.timeout(10000)]));
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { payload = null; }
    const message = parseDrawMessage(payload, id, MAX_SIMPLE_DRAWS);
    if (!message) return scope.applyCookies(NextResponse.json({ error: 'message' }, { status: 400 }));
    const channel = scope.client.channel(`cabutan:${id}`, { config: { private: true } });
    try {
      await channel.httpSend('draw-state', message, { timeout: 5000 });
      return scope.applyCookies(NextResponse.json({ ok: true }));
    } finally { await scope.client.removeChannel(channel); }
  } catch (error) {
    if(error instanceof BodyTooLarge)return NextResponse.json({error:'body_too_large'},{status:413});
    const response = apiFailure(error);
    return scope ? scope.applyCookies(response) : response;
  }
}

export async function GET(request: NextRequest) {
  const limited=await limitRequest(request,'draw_connect');if(limited)return limited;
  const id = eventId(request);
  if (!id) return NextResponse.json({ error: 'event' }, { status: 400 });
  try {
    const scope = await authenticate(request);
    const channel = scope.client.channel(`cabutan:${id}`, { config: { private: true } });
    const encoder = new TextEncoder();
    let stop = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        const heartbeat = setInterval(() => { if (!closed) controller.enqueue(encoder.encode(': heartbeat\n\n')); }, 10000);
        const deadline = setTimeout(() => stop(), 45000);
        stop = () => {
          if (closed) return;
          closed = true;
          clearInterval(heartbeat); clearTimeout(deadline);
          request.signal.removeEventListener('abort', stop);
          void scope.client.removeChannel(channel);
          try { controller.close(); } catch { /* The reader may already have cancelled. */ }
        };
        request.signal.addEventListener('abort', stop, { once: true });
        if (request.signal.aborted) { stop(); return; }
        controller.enqueue(encoder.encode('retry: 1000\n\n'));
        // Reconnect and recheck identity, email and membership at least every 45 seconds.
        channel.on('broadcast', { event: 'draw-state' }, ({ payload }) => {
          const message = parseDrawMessage(payload, id, MAX_SIMPLE_DRAWS);
          if (!closed && message) controller.enqueue(encoder.encode(`data: ${JSON.stringify(message)}\n\n`));
        }).subscribe(status => { if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) stop(); });
      },
      cancel() { stop(); },
    });
    return scope.applyCookies(new NextResponse(stream, { headers: {
      'Content-Type': 'text/event-stream', 'Cache-Control': 'private, no-store', 'X-Accel-Buffering': 'no',
    } }));
  } catch (error) { return apiFailure(error); }
}
