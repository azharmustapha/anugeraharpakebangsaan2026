// Public client credentials for the existing aspirasiJPA project.
// Environment overrides must supply their own complete URL/key pair.
const defaultSupabaseConfig = {
  url: 'https://fuzmqmndgbbjhbdtrpfv.supabase.co',
  key: 'your-publishable-key-here',
};

export function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url && !key) return { ...defaultSupabaseConfig };
  if (!url || !key || url.includes('your-project.supabase.co')
    || key === 'your-anon-key-here' || key === 'your-publishable-key-here') return null;
  try {
    if (!['http:', 'https:'].includes(new URL(url).protocol)) return null;
  } catch {
    return null;
  }
  return { url, key };
}

export function requireSupabaseConfig() {
  const config = getSupabaseConfig();
  if (!config) throw new Error('Konfigurasi Supabase tidak sah. Tetapkan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (atau NEXT_PUBLIC_SUPABASE_ANON_KEY) sebelum membina aplikasi. Pada Vercel, simpan nilai dalam Environment Variables untuk Production, kemudian redeploy.');
  return config;
}
