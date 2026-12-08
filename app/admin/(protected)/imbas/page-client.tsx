'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { ArrowLeft, ScanLine, CheckCircle2, Search, Users } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { findRegistrationSession } from '@/lib/assembly';
import { loadPreregistrations } from '@/lib/admin-data';
import { extractCardToken, normalizeIdentity } from '@/lib/preregistration';
import { isPassportToken, passportNumber, tableLabel } from '@/lib/attendance';
import { formatTime } from '@/lib/date';
import type { Perhimpunan } from '@/types/database';

type Preview = { id: string; nama_pegawai: string; bahagian_unit: string | null; no_meja?: string | null; event: Perhimpunan; identity: string };
type Verified = { nama_pegawai: string; bahagian_unit: string; no_pasport?: number; no_meja?: string | null; waktu_hadir: string; token_pasport: string };

function CardScanner({ onScan }: { onScan: (value: string) => Promise<void> }) {
  useEffect(() => {
    let disposed = false, scanned = false, cleared = false;
    const scanner = new Html5QrcodeScanner('card-reader', { fps: 10, qrbox: { width: 230, height: 230 } }, false);
    const clear = async () => { if (cleared) return; cleared = true; await scanner.clear().catch(() => {}); };
    scanner.render(async value => { if (disposed || scanned) return; scanned = true; await clear(); if (!disposed) await onScan(value); }, () => {});
    return () => { disposed = true; void clear(); };
  }, [onScan]);
  return <div id="card-reader" className="mt-5 overflow-hidden rounded-lg border border-slate-200" />;
}

export default function CheckInDeskPage() {
  const [identity,setIdentity] = useState('');
  const [preview,setPreview] = useState<Preview | null>(null);
  const [verified,setVerified] = useState<Verified | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [scanning,setScanning] = useState(false);

  async function findParticipant(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy) return;
    setError(''); setPreview(null); setVerified(null);
    try {
      const normalized = normalizeIdentity(identity);
      setBusy(true);
      const client = getBrowserSupabase();
      const event = await findRegistrationSession(client, null);
      if (!event) throw new Error('Tiada sesi aktif untuk pengesahan.');
      // IC stays in the request body of the eventual check-in RPC, never a GET URL.
      const registrations = await loadPreregistrations(client,event.id);
      const data = registrations.find(row => row.no_kp === normalized);
      if (!data) throw new Error('Peserta belum dipradaftar bagi sesi aktif. Daftar peserta dahulu.');
      setPreview({...data,event,identity:normalized}); setIdentity('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Semakan gagal.'); }
    finally { setBusy(false); }
  }
  async function confirmAttendance() {
    if (!preview || busy) return;
    setError(''); setBusy(true);
    try {
      const client = getBrowserSupabase();
      const { data: token, error } = await client.rpc('admin_check_in_participant', {event_id:preview.event.id,identity_number:preview.identity});
      if (error || typeof token !== 'string' || !isPassportToken(token)) throw new Error('Kehadiran belum dapat disahkan. Pastikan sesi masih aktif dan akses pentadbir sah. Cuba semula tidak menggandakan rekod.');
      const { data: card, error: cardError } = await client.rpc('get_passport',{passport_token:token});
      if (cardError || !card || card.token_pasport !== token) throw new Error('Kehadiran telah diterima tetapi kad belum dapat dimuatkan. Cuba pengesahan semula untuk kad yang sama.');
      setVerified(card); setPreview(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pengesahan gagal.'); }
    finally { setBusy(false); }
  }
  const handleScan = useCallback(async (value: string) => {
    setScanning(false); setBusy(true); setError(''); setPreview(null); setVerified(null);
    try {
      const token = extractCardToken(value, window.location.origin);
      if (!token) throw new Error('QR tidak sah. Gunakan QR Tiket Kehadiran Majlis Pengiktirafan ARPA 2026 atau token kad asal.');
      const client = getBrowserSupabase();
      const event = await findRegistrationSession(client, null);
      if (!event) throw new Error('Tiada sesi aktif untuk semakan kad.');
      const { data, error } = await client.from('kehadiran_peserta').select('nama_pegawai,bahagian_unit,waktu_hadir,token_pasport,no_pasport,no_meja')
        .eq('perhimpunan_id',event.id).eq('token_pasport',token).maybeSingle();
      if (error) throw new Error('Semakan tidak dapat dilakukan. Semak sambungan dan akses pentadbir.');
      const current = await findRegistrationSession(client,null);
      if (!data || current?.id !== event.id) throw new Error('Kad ini tidak sepadan dengan sesi aktif.');
      setVerified(data as Verified);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'QR tidak dapat disemak.'); }
    finally { setBusy(false); }
  }, []);

  return <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
    <header><Link href="/admin" className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link><h1 className="text-3xl font-semibold tracking-tight">Kaunter pengesahan</h1><p className="mt-3 text-sm leading-relaxed text-slate-500">Semak prapendaftaran dan sahkan kehadiran peserta untuk sesi aktif.</p></header>
    {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 p-4 text-sm leading-relaxed text-red-700">{error}</p>}
    <section className="denim-panel"><h2 className="mb-5 text-lg font-semibold">Pengesahan melalui nombor KP</h2><form onSubmit={findParticipant}><label htmlFor="desk-ic" className="mb-2 block text-sm">Nombor kad pengenalan peserta</label><input id="desk-ic" className="registration-input" inputMode="numeric" autoComplete="off" maxLength={20} required disabled={busy || scanning} value={identity} onChange={e => setIdentity(e.target.value)} placeholder="000000-00-0000" /><button className="primary-action mt-4 w-full" disabled={busy || scanning}><Search className="size-4" />{busy ? 'Menyemak…' : 'Semak peserta'}</button></form>
      {preview && <div className="mt-6 border-t border-slate-200 pt-6"><p className="session-code">{preview.event.kod_sesi}</p><h3 className="mt-2 text-xl font-semibold">{preview.nama_pegawai}</h3><p className="mt-2 text-sm text-slate-500">{preview.bahagian_unit}</p>{tableLabel(preview.no_meja) && <p className="mt-2 text-sm font-semibold">{tableLabel(preview.no_meja)}</p>}<p className="mt-4 text-xs leading-relaxed text-slate-500">Pastikan maklumat ini sepadan dengan peserta di kaunter.</p><button type="button" className="primary-action mt-4 w-full" disabled={busy} onClick={confirmAttendance}>{busy ? 'Mengesahkan…' : 'Sahkan hadir'}</button><button type="button" className="secondary-action mt-2 w-full" disabled={busy} onClick={() => setPreview(null)}>Batal</button></div>}
    </section>
    {verified && <section className="denim-panel border-emerald-200" aria-labelledby="verified-title"><p role="status" className="mb-4 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="size-5" />Kehadiran disahkan</p><h2 id="verified-title" className="text-2xl font-semibold">{verified.nama_pegawai}</h2><p className="mt-2 text-sm text-slate-500">{verified.bahagian_unit}</p><dl className="my-6 grid grid-cols-2 gap-4"><div><dt className="text-xs text-slate-500">No. Peserta</dt><dd className="mt-2 text-3xl font-semibold">{passportNumber(verified.no_pasport)}</dd></div>{tableLabel(verified.no_meja) && <div><dt className="text-xs text-slate-500">Meja</dt><dd className="mt-2 text-3xl font-semibold break-words">{verified.no_meja?.trim()}</dd></div>}<div><dt className="text-xs text-slate-500">Waktu hadir</dt><dd className="mt-2 text-lg">{formatTime(verified.waktu_hadir,true)}</dd></div></dl><Link href={`/kad/${encodeURIComponent(verified.token_pasport)}`} className="secondary-action w-full">Buka kad kehadiran</Link></section>}
    <section className="denim-panel"><h2 className="mb-2 text-lg font-semibold">Semakan QR kad</h2><p className="mb-5 text-sm leading-relaxed text-slate-500">Imbas QR pada kad untuk menyemak kehadiran yang sudah disahkan. Untuk peserta belum hadir, gunakan nombor KP di atas.</p><button type="button" disabled={busy} className="secondary-action w-full" onClick={() => { setScanning(!scanning); setPreview(null); setError(''); }}><ScanLine className="size-4" />{scanning ? 'Tutup kamera' : 'Buka pengimbas QR'}</button>{scanning && <CardScanner onScan={handleScan} />}</section>
    <Link href="/admin/peserta" className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"><Users className="size-4" />Urus prapendaftaran peserta</Link>
  </main>;
}
