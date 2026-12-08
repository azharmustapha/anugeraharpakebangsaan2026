import type { CookieOptions } from '@supabase/ssr';

// A new namespace deliberately does not accept legacy JavaScript-readable sessions.
export const AUTH_COOKIE_NAME = 'arpa-admin-auth';

export function authCookieOptions(options: CookieOptions = {}): CookieOptions {
  return { ...options, path: '/', httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production', maxAge: Math.min(options.maxAge ?? 604800, 604800) };
}
