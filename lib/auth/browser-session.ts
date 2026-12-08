export function clearLegacyAuth(projectUrl: string) {
  if (typeof window === 'undefined') return;
  // This origin also hosted the previous project; remove both generations of SDK sessions.
  new URL(projectUrl);
  const legacy = (key: string) => key === 'supabase.auth.token'
    || /^sb-[a-z0-9-]+-auth-token(?:[.-].*)?$/i.test(key);
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try {
      const storage = window[name];
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key && legacy(key)) storage.removeItem(key);
      }
    } catch { /* Storage may be disabled; current sessions never use it. */ }
  }
  try {
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (legacy(name) || name === 'admin_brsa_auth') {
        document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
      }
    }
  } catch { /* Cookie access can also be blocked by browser privacy settings. */ }
}
