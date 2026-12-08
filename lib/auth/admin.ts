import 'server-only';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { verifyAdminSession } from './session';
import { withAuthTimeout } from './timeout';

export async function requireAdmin(): Promise<{ userId: string; displayName: string }> {
  let result: Awaited<ReturnType<typeof verifyAdminSession>>;
  try {
    result = await withAuthTimeout(async signal => {
      const client = await createServerSupabase(signal);
      return verifyAdminSession(client);
    });
  } catch { result = { access: 'unavailable', userId: null }; }
  if (result.access !== 'allowed' || !result.userId) redirect(result.access === 'login' ? '/admin/login' : `/admin/login?error=${result.access}`);
  return { userId: result.userId, displayName: 'displayName' in result ? result.displayName : 'Admin' };
}
