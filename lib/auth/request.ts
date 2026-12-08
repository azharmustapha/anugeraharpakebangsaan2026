import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { requireSupabaseConfig } from '../supabase/config';
import { AUTH_COOKIE_NAME, authCookieOptions } from './cookies';
import { verifyAdminSession } from './session';
import { withAuthTimeout } from './timeout';
import type { SupabaseClient } from '@supabase/supabase-js';
import { databaseFetch } from '../security/headers';

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') === 'same-origin';
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim()
    || request.headers.get('host') || request.nextUrl.host;
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || request.nextUrl.protocol.slice(0, -1);
  try { return new URL(origin).origin === new URL(`${protocol}://${host}`).origin; }
  catch { return false; }
}

export class ApiAuthError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function apiAdmin(client: SupabaseClient) {
  return withAuthTimeout(async () => {
    const verified = await verifyAdminSession(client);
    if (verified.access !== 'allowed') throw new ApiAuthError(
      verified.access === 'unavailable' ? 503 : verified.access === 'denied' ? 403 : 401, verified.access);
    // Identity and membership have already been checked against the server.
    const { data: { session }, error } = await client.auth.getSession();
    if (error || !session?.access_token || session.user.id !== verified.userId) throw new ApiAuthError(401, 'login');
    return { userId: verified.userId, accessToken: session.access_token };
  });
}

export function apiFailure(error: unknown) {
  return NextResponse.json({ error: error instanceof ApiAuthError ? error.message : 'unavailable' },
    { status: error instanceof ApiAuthError ? error.status : 503, headers: { 'Cache-Control': 'private, no-store' } });
}

export function createRequestSupabase(request: NextRequest, signal?: AbortSignal) {
  const config = requireSupabaseConfig();
  const current = new Map(request.cookies.getAll().map(({ name, value }) => [name, value]));
  const pending = new Map<string, { name: string; value: string; options: CookieOptions }>();
  const client = createServerClient(config.url, config.key, {
    cookieOptions: { name: AUTH_COOKIE_NAME, ...authCookieOptions() },
    global: { fetch: (input, init) => databaseFetch(input, { ...init, signal, cache: 'no-store' }) },
    cookies: {
      getAll: () => [...current].map(([name, value]) => ({ name, value })),
      setAll(values) { for (const cookie of values) { current.set(cookie.name, cookie.value); pending.set(cookie.name, cookie); } },
    },
  });
  return { client, config, applyCookies(response: NextResponse) {
    response.headers.set('Cache-Control', 'private, no-store');
    for (const { name, value, options } of pending.values()) response.cookies.set(name, value, authCookieOptions(options));
    return response;
  } };
}
