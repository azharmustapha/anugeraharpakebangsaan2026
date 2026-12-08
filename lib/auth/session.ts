import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveAdminAccess } from './access.ts';

type AuthUser = { email?: string | null; user_metadata?: Record<string, unknown> | null };

/** Name shown in the admin menu: profile name, else the email's local part. */
export function adminDisplayName(user: AuthUser) {
  const meta = user.user_metadata ?? {};
  for (const key of ['full_name', 'name', 'display_name']) {
    const value = meta[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return user.email?.split('@')[0]?.trim() || 'Admin';
}

export async function verifyAdminSession(client: SupabaseClient) {
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return {
    access: authError && ![400, 401, 403].includes(authError.status ?? 0) ? 'unavailable' as const : 'login' as const,
    userId: null,
  };
  if (!user.email_confirmed_at) return { access: 'email_not_confirmed' as const, userId: null };
  const { data: membership, error } = await client.from('admin_users')
    .select('user_id').eq('user_id', user.id).maybeSingle();
  return { access: resolveAdminAccess(true, membership?.user_id === user.id, Boolean(error)), userId: user.id, displayName: adminDisplayName(user) };
}
