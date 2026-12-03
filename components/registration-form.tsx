'use client';

import { useState, type FormEvent, useId } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, AlertCircle, ShieldCheck, TicketCheck } from 'lucide-react';
import { MusicWave } from './concert-artwork';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { isPassportToken } from '@/lib/attendance';
import { normalizeIdentity } from '@/lib/preregistration';
import type { Perhimpunan } from '@/types/database';

export function RegistrationForm({ session, fetching = false, sessionError = '', appearance = 'default' }: {
  session: Perhimpunan | null; fetching?: boolean; sessionError?: string; appearance?: 'default' | 'home';
}) {
  const router = useRouter();
  const id = useId();
  const [identity, setIdentity] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  const unavailable = fetching || !session || closed;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (unavailable || loading) return;
    setError('');
    try {
      const identityNumber = normalizeIdentity(identity);
      setLoading(true);
      const { data: token, error: checkInError } = await getBrowserSupabase().rpc('check_in_participant', {
        session_code: session.kod_sesi, identity_number: identityNumber,
      });
      if (checkInError) {
        if (checkInError.code === 'P0001') { setClosed(true); throw new Error('Pengesahan sesi ini telah ditutup. Semak sesi terkini.'); }
        if (checkInError.code === 'P0003') throw new Error('Semua meja telah penuh. Sila hubungi urus setia di kaunter.');
        if (checkInError.code === 'P0002') throw new Error('Rekod prapendaftaran tidak ditemui. Sila hubungi urus setia di kaunter.');
        if (checkInError.code === '22023') throw new Error('Semak nombor kad pengenalan 12 digit anda.');
        throw new Error('Kehadiran belum dapat disahkan. Cuba lagi; pengesahan berulang tidak menghasilkan rekod baharu.');
      }
      if (typeof token !== 'string' || !isPassportToken(token)) throw new Error('Kad kehadiran belum dapat dibuka. Sila cuba lagi.');
      try { localStorage.setItem(`kelab_jpa_kad_${session.kod_sesi}`, token); } catch { /* Card URL works without storage. */ }
      setIdentity('');
      router.push(`/kad/${encodeURIComponent(token)}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pengesahan gagal. Sila cuba lagi.'); }
    finally { setLoading(false); }
  }

  return <section className="registration-panel" data-appearance={appearance} aria-labelledby={`${id}-title`}>
    <div className="checkin-heading"><p><TicketCheck aria-hidden="true" className="size-4" />Para jemputan yang dihormati <MusicWave /></p><h2 id={`${id}-title`}>Pengesahan<br />kehadiran anda.</h2></div>
    <div className="checkin-content">
      <p className="mb-6 text-sm leading-relaxed text-slate-600">Masukkan nombor kad pengenalan yang telah dipradaftar. Tiket digital dengan nombor meja anda tersedia selepas kehadiran disahkan.</p>
      {fetching && <p className="mb-4 flex items-center gap-2 text-sm" role="status"><Loader2 className="size-4 animate-spin" />Memuatkan sesi…</p>}
      {(error || sessionError) && <p role="alert" id={`${id}-error`} className="mb-5 flex items-start gap-2 rounded-lg bg-red-50 p-4 text-sm leading-relaxed text-red-700"><AlertCircle className="size-5 shrink-0" />{error || sessionError}</p>}
      {!fetching && !session && !sessionError && <p className="mb-5 rounded-md border border-[#ddd3b9] bg-[#eee8d9] p-3 text-xs leading-relaxed text-[#63542f]" role="status">Pengesahan belum dibuka. Sila tunggu makluman rasmi daripada urus setia.</p>}
      <form onSubmit={submit} aria-busy={loading}>
        <label htmlFor={`${id}-identity`} className="mb-2 block text-sm font-semibold">Nombor kad pengenalan</label>
        <input id={`${id}-identity`} name="identity" type="text" inputMode="numeric" autoComplete="off" maxLength={20} required
          disabled={unavailable || loading} value={identity} onChange={event => setIdentity(event.target.value)} placeholder="000000-00-0000"
          className="registration-input tracking-wider" aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`} />
        <p id={`${id}-hint`} className="mt-2 text-xs leading-relaxed text-slate-500">12 digit, dengan atau tanpa tanda sempang.</p>
        <button type="submit" disabled={unavailable || loading} className="primary-action mt-6 w-full">{loading ? <Loader2 className="size-4 animate-spin" /> : <TicketCheck className="size-4" aria-hidden="true" />}{loading ? 'Mengesahkan kehadiran…' : 'Sahkan kehadiran'}</button>
      </form>
      <p className="mt-4 flex items-start justify-center gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck className="size-4 shrink-0" />Maklumat anda digunakan untuk padanan rekod kehadiran.</p>
      <p className="mt-6 text-center text-xs leading-relaxed text-slate-600">Belum dipradaftar? Jumpa urus setia di kaunter.</p>
      {closed && <Link href="/" className="mt-4 block text-center text-sm underline underline-offset-4">Semak sesi terkini</Link>}
    </div>
  </section>;
}
