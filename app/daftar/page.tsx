'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, CalendarDays, MapPin } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { getSupabaseConfig } from '@/lib/supabase/config';
import type { Perhimpunan } from '@/types/database';
import { findRegistrationSession } from '@/lib/assembly';
import { isPassportToken, forgetMissingPassport } from '@/lib/attendance';
import { RegistrationForm } from '@/components/registration-form';
import { formatDate, formatTime } from '@/lib/date';
import { EventTheme } from '@/components/event-theme';
import { ConcertRibbon } from '@/components/concert-artwork';

function DaftarContent() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get('sesi');
  const [session, setSession] = useState<Perhimpunan | null>(null);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const themeText = session?.tema?.trim();
  const normalizeTitle = (value: string) => value.replace(/\s+/g, ' ').toLocaleLowerCase('ms');
  const showTheme = Boolean(themeText && normalizeTitle(themeText) !== normalizeTitle(session?.tajuk ?? ''));

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setFetching(true);
        setSession(null);
        setError('');
        if (!getSupabaseConfig()) return;
        const data = await findRegistrationSession(getBrowserSupabase(), code);
        if (cancelled) return;
        if (!data) setError('Sesi perhimpunan tidak dijumpai atau telah ditutup.');
        else {
          setSession(data);
          try {
            const token = localStorage.getItem(`kelab_jpa_kad_${data.kod_sesi}`) || localStorage.getItem(`brsa_pasport_${data.kod_sesi}`);
            if (token && isPassportToken(token)) {
              const passport = await getBrowserSupabase().rpc('get_passport', { passport_token: token });
              if (cancelled) return;
              if (!passport.error && passport.data?.token_pasport === token && passport.data?.perhimpunan?.kod_sesi === data.kod_sesi) {
                router.replace(`/kad/${encodeURIComponent(token)}`);
              } else if (forgetMissingPassport(localStorage, token, passport)) {
                window.dispatchEvent(new Event('storage'));
              }
            }
          } catch { /* Registration remains available when storage is disabled. */ }
        }
      } catch {
        if (!cancelled) setError('Pengesahan belum tersedia. Sila cuba lagi atau sila ke kaunter pendaftaran yang disediakan.');
      } finally {
        if (!cancelled) setFetching(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [code, router]);

  return <main className="mx-auto max-w-lg px-4 py-10 sm:py-14">
    <div className="mb-6"><ConcertRibbon /></div>
    <h1 className="mb-3 text-3xl font-bold tracking-tight text-[#0c1d4b]">{session?.tajuk || 'Pengesahan Kehadiran'}</h1>
    {session && <div className="mb-7 space-y-2 text-sm text-slate-600">
      {showTheme && <EventTheme tema={session.tema} />}
      <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0" />{formatDate(session.tarikh)} · {formatTime(session.masa_mula)}</p>
      <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0" />{session.lokasi}</p>
    </div>}
    <RegistrationForm key={code || 'active'} session={session} fetching={fetching} sessionError={error} />
  </main>;
}

export default function DaftarPage() {
  return <Suspense fallback={<div className="flex min-h-80 items-center justify-center gap-3 text-slate-600" role="status"><Loader2 className="h-6 w-6 animate-spin" />Memuatkan sesi...</div>}><DaftarContent /></Suspense>;
}
