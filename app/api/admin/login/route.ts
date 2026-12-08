import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { verifyAdminLogin, waitForLogin, type LoginResult } from '@/lib/auth/login';
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/lib/auth/cookies';
import { databaseFetch } from '@/lib/security/headers';
import { limitRequest,beginLogin,finishLogin,rateLimitResponse,RateLimitError,type LoginLease } from '@/lib/security/rate-limit';
import { readBoundedBody,BodyTooLarge } from '@/lib/security/body';

function respond(result: LoginResult, status = 200) {
  return NextResponse.json(result, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (origin) {
    const publicHost = request.headers.get('x-forwarded-host')?.split(',')[0].trim()
      || request.headers.get('host') || new URL(request.url).host;
    try {
      if (new URL(origin).host !== publicHost.toLowerCase()) return respond({ ok: false, reason: 'unavailable' }, 403);
    } catch { return respond({ ok: false, reason: 'unavailable' }, 403); }
  }
  const limited=await limitRequest(request,'login_ip');
  if(limited)return limited;
  if (!request.headers.get('content-type')?.startsWith('application/json')) return respond({ ok: false, reason: 'invalid_credentials' }, 400);
  let credentials;
  try { credentials = JSON.parse(await readBoundedBody(request,8192,AbortSignal.timeout(10000))); }
  catch(error) { return respond({ ok: false, reason: 'invalid_credentials' }, error instanceof BodyTooLarge?413:400); }
  if (!credentials || typeof credentials.email !== 'string' || typeof credentials.password !== 'string'
    || !credentials.email.trim() || credentials.email.length > 254 || !credentials.password || credentials.password.length > 1024) {
    return respond({ ok: false, reason: 'invalid_credentials' }, 400);
  }
  const config = getSupabaseConfig();
  if (!config) return respond({ ok: false, reason: 'unavailable' }, 503);
  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
  const currentCookies = new Map(request.cookies.getAll().map(cookie => [cookie.name, cookie.value]));
  const pendingCookies = new Map<string, { name: string; value: string; options: CookieOptions }>();
  let lease:LoginLease|undefined;
  try {
    lease=await beginLogin(credentials.email);
    const client = createServerClient(config.url, config.key, {
      cookieOptions: { name: AUTH_COOKIE_NAME, ...authCookieOptions() },
      global: { fetch: (input, init) => databaseFetch(input, { ...init, signal: deadline }) },
      cookies: {
        getAll: () => [...currentCookies].map(([name, value]) => ({ name, value })),
        setAll(values) {
          for (const cookie of values) {
            currentCookies.set(cookie.name, cookie.value);
            pendingCookies.set(cookie.name, cookie);
          }
        },
      },
    });
    const result = await waitForLogin(verifyAdminLogin(client, credentials.email, credentials.password), deadline);
    const outcome=result.ok || ['denied','email_not_confirmed','access_unavailable'].includes(result.reason)?'success'
      :result.reason==='invalid_credentials'?'failure':'ignored';
    const completed=await finishLogin(lease,outcome);
    lease=undefined;
    if(completed.locked)return rateLimitResponse(new RateLimitError(429,'account_locked',900));
    if (!result.ok) {
      if(result.reason==='rate_limited')return rateLimitResponse(new RateLimitError(429,'rate_limited',60));
      const status = result.reason === 'timeout' ? 504
        : result.reason === 'denied' ? 403 : result.reason === 'invalid_credentials' || result.reason === 'email_not_confirmed' ? 401 : 503;
      return respond(result, status);
    }
    const response = respond(result);
    // Publish cookies only after password authentication and admin membership succeed.
    for (const { name, value, options } of pendingCookies.values()) response.cookies.set(name, value, authCookieOptions(options));
    return response;
  } catch (error) {
    if(lease)await finishLogin(lease,'ignored').catch(()=>{});
    if(error instanceof RateLimitError)return rateLimitResponse(error);
    return respond({ ok: false, reason: deadline.aborted ? 'timeout' : 'unavailable' }, 503);
  }
}
