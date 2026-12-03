import 'server-only';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { resolveAdminAccess } from './access';
import { withAuthTimeout } from './timeout';

export async function requireAdmin(): Promise<{ userId: string }> {
  let result: { access: ReturnType<typeof resolveAdminAccess>; userId: string | null };
  try {
    result = await withAuthTimeout(async signal => {
      const client = await createServerSupabase(signal);
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (!user) return { access: authError && ![400, 401, 403].includes(authError.status ?? 0) ? 'unavailable' : 'login', userId: null };
      const { data: membership, error } = await client.from('admin_users')
        .select('user_id').eq('user_id', user.id).maybeSingle();
      return { access: resolveAdminAccess(true, membership?.user_id === user.id, Boolean(error)), userId: user.id };
    });
  } catch { result = { access: 'unavailable', userId: null }; }
  if (result.access !== 'allowed' || !result.userId) redirect(result.access === 'login' ? '/admin/login' : `/admin/login?error=${result.access}`);
  return { userId: result.userId };
}
