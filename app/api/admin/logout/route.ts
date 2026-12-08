import { NextResponse, type NextRequest } from 'next/server';
import { apiFailure, createRequestSupabase, sameOrigin } from '@/lib/auth/request';
import { AUTH_COOKIE_NAME, authCookieOptions } from '@/lib/auth/cookies';
import { limitRequest } from '@/lib/security/rate-limit';

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'origin' }, { status: 403 });
  let response: NextResponse;
  try {
    const limited=await limitRequest(request,'logout_ip');
    if(limited)response=limited;
    else{
    const scope = createRequestSupabase(request, AbortSignal.any([request.signal, AbortSignal.timeout(15000)]));
    const { error } = await scope.client.auth.signOut({ scope: 'local' });
    response = scope.applyCookies(error ? apiFailure(error) : NextResponse.json({ ok: true }));
    }
  } catch (error) { response = apiFailure(error); }
  // Local logout is guaranteed even if the auth provider cannot be reached.
  const names = new Set([AUTH_COOKIE_NAME, ...request.cookies.getAll().map(cookie => cookie.name),
    ...response.cookies.getAll().map(cookie => cookie.name)]);
  for (const name of names) {
    if (name === AUTH_COOKIE_NAME || name.startsWith(`${AUTH_COOKIE_NAME}.`)) {
      response.cookies.set(name, '', authCookieOptions({ maxAge: 0 }));
    }
  }
  response.headers.set('X-Local-Logout', 'complete');
  return response;
}
