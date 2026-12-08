import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { requireSupabaseConfig } from './config';
import { AUTH_COOKIE_NAME, authCookieOptions } from '../auth/cookies';
import { databaseFetch } from '../security/headers';

export async function createServerSupabase(signal?: AbortSignal) {
  const cookieStore = await cookies();
  const { url, key } = requireSupabaseConfig();
  return createServerClient(url, key, {
    cookieOptions: { name: AUTH_COOKIE_NAME, ...authCookieOptions() },
    global: { fetch: (input: RequestInfo | URL, init?: RequestInit) => databaseFetch(input, { ...init, ...(signal?{signal}:{}) }) },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) => cookieStore.set(name, value, authCookieOptions(options)));
        } catch {
          // Server Components cannot write cookies. Proxy handles session refresh.
        }
      },
    },
  });
}
