import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseConfig } from './config';
import { clearLegacyAuth } from '../auth/browser-session';

let browserClient: SupabaseClient | undefined;

export function getBrowserSupabase() {
  if (browserClient) return browserClient;
  const { url, key } = requireSupabaseConfig();
  clearLegacyAuth(url);
  browserClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => {
      const target = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      if (target.origin !== new URL(url).origin || !target.pathname.startsWith('/rest/v1/')) {
        throw new Error('Browser authentication is disabled. Use the server auth endpoints.');
      }
      const headers = new Headers(init?.headers);
      headers.delete('authorization'); headers.delete('apikey');
      return fetch(`/api/data/${target.pathname.slice('/rest/v1/'.length)}${target.search}`,
        { ...init, headers, credentials: 'same-origin', cache: 'no-store' });
    } },
  });
  return browserClient;
}
