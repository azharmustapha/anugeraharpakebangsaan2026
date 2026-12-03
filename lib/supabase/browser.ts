import { createBrowserClient } from '@supabase/ssr';
import { requireSupabaseConfig } from './config';

export function getBrowserSupabase() {
  const { url, key } = requireSupabaseConfig();
  return createBrowserClient(url, key);
}
