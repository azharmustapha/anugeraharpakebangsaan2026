import { NextResponse, type NextRequest } from 'next/server';
import { apiAdmin, apiFailure, createRequestSupabase, sameOrigin } from '@/lib/auth/request';
import { dataAccess } from '@/lib/supabase/data-policy';
import { limitRequest } from '@/lib/security/rate-limit';
import { securityKey } from '@/lib/security/headers';
import { readBoundedBody,BodyTooLarge } from '@/lib/security/body';

type Context = { params: Promise<{ path: string[] }> };
async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const access = dataAccess(path, request.method);
  if (!access) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const mutation = !['GET', 'HEAD'].includes(request.method);
  if (mutation && !sameOrigin(request)) return NextResponse.json({ error: 'origin' }, { status: 403 });
  if(access==='public' && path[0]==='rpc'){
    const limited=await limitRequest(request,path[1]==='check_in_participant'?'check_in_ip':'passport_ip');
    if(limited)return limited;
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
  let scope: ReturnType<typeof createRequestSupabase> | undefined;
  try {
    scope = createRequestSupabase(request, signal);
    const headers = new Headers({ apikey: scope.config.key,'x-app-security-key':securityKey() });
    for (const name of ['accept', 'content-type', 'prefer', 'range', 'range-unit']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (access === 'admin') {
      const verified = await apiAdmin(scope.client);
      headers.set('Authorization', `Bearer ${verified.accessToken}`);
    }
    const body = mutation ? await readBoundedBody(request,2*1024*1024,signal) : undefined;
    if(access==='public' && path[1]==='check_in_participant'){
      let input;try{input=JSON.parse(body??'');}catch{input=null;}
      const identity=typeof input?.identity_number==='string'?input.identity_number.replace(/\D/g,'').slice(0,20):'';
      const session=typeof input?.session_code==='string'?input.session_code.trim().toUpperCase().slice(0,80):'';
      const perIdentity=await limitRequest(request,'check_in_identity',`${session}:${identity}`);
      if(perIdentity)return perIdentity;
    }
    const url = new URL(`/rest/v1/${path.map(encodeURIComponent).join('/')}`, scope.config.url);
    url.search = request.nextUrl.search;
    const upstream = await fetch(url, { method: request.method, headers, body, signal,
      cache: 'no-store', redirect: 'error' });
    const responseHeaders = new Headers();
    for (const name of ['content-type', 'content-range', 'preference-applied']) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    const response = new NextResponse(request.method === 'HEAD' || [204, 205, 304].includes(upstream.status)
      ? null : await upstream.arrayBuffer(), { status: upstream.status, headers: responseHeaders });
    return scope.applyCookies(response);
  } catch (error) {
    if(error instanceof BodyTooLarge)return NextResponse.json({error:'body_too_large'},{status:413});
    const response = apiFailure(error);
    return scope ? scope.applyCookies(response) : response;
  }
}

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PATCH = handle;
export const DELETE = handle;
