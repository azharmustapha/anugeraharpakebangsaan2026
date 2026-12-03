'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, Clock, LogOut, MapPin, PlusCircle, RefreshCw, Users, ArrowUpRight } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import type { Perhimpunan, KehadiranPeserta, PendaftaranPeserta, PassportData } from '@/types/database';
import { AdminModuleNav } from '@/components/admin-module-nav';
import { AdminOverview } from '@/components/admin-overview';
import { AdminParticipantActions } from '@/components/admin-participant-actions';
import { AdminPassportDialog } from '@/components/admin-passport-dialog';
import { SessionEditor } from '@/components/session-editor';
import { passportNumber } from '@/lib/attendance';
import { startPolling } from '@/lib/polling';
import { loadAdminSessions, loadAttendance, loadPreregistrations } from '@/lib/admin-data';
import { formatDate, formatTime } from '@/lib/date';

export default function AdminPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Perhimpunan[]>([]);
  const [selected, setSelected] = useState('');
  const [snapshot, setSnapshot] = useState<{ session: string; attendance: KehadiranPeserta[]; registrations: PendaftaranPeserta[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [dataError, setDataError] = useState<{ session: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [passportPreview, setPassportPreview] = useState<PassportData | null>(null);

  const receiveSessions = useCallback((data: Perhimpunan[]) => {
    setSessions(data); setSessionError(''); setLoading(false);
    setSelected(current => data.some(row => row.id === current) ? current : (data.find(row => row.status_aktif) || data[0])?.id || '');
  }, []);
  useEffect(() => startPolling(() => loadAdminSessions(getBrowserSupabase()), receiveSessions,
    () => { setSessionError('Senarai sesi tidak dapat dimuatkan. Semak sambungan dan akses pentadbir.'); setLoading(false); }), [receiveSessions]);
  useEffect(() => {
    if (!selected) return;
    return startPolling(async () => {
      const client = getBrowserSupabase();
      const [attendance, registrations] = await Promise.all([loadAttendance(client, selected), loadPreregistrations(client, selected)]);
      return { session: selected, attendance, registrations };
    }, data => { setSnapshot(data); setDataError(null); }, () => {
      setDataError({ session: selected, message: 'Statistik peserta tidak dapat dimuatkan. Semak sambungan dan akses pentadbir.' });
    });
  }, [selected]);

  async function logout() {
    setSaving(true); setError('');
    try {
      const { error } = await getBrowserSupabase().auth.signOut();
      if (error) throw error;
      setSnapshot(null); router.replace('/admin/login'); router.refresh();
    } catch { setError('Log keluar gagal. Sila cuba lagi.'); setSaving(false); }
  }
  async function setActive(eventId: string | null) {
    setSaving(true); setError('');
    try {
      const { error } = await getBrowserSupabase().rpc('set_active_event', { event_id: eventId });
      if (error) throw error;
      receiveSessions(await loadAdminSessions(getBrowserSupabase()));
    } catch { setError('Status sesi tidak dapat dikemas kini. Semak akses pentadbir.'); }
    finally { setSaving(false); }
  }

  const session = sessions.find(row => row.id === selected);
  const snapshotError = dataError?.session === selected ? dataError.message : '';
  const ready = !loading && !sessionError && !snapshotError && Boolean(selected) && snapshot?.session === selected;
  const attendance = ready && snapshot ? snapshot.attendance : [];
  const registrations = ready && snapshot ? snapshot.registrations : [];
  const participantUrl = `/admin/peserta${selected ? `?sesi=${encodeURIComponent(selected)}` : ''}`;

  return <main className="min-h-[calc(100svh-8rem)] px-4 py-7 text-[#101e35] sm:px-6 lg:px-10 lg:py-10">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div><p className="mb-1.5 text-sm font-medium text-slate-500">Urus Setia Anugerah ARPA Kebangsaan 2026</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard Admin</h1><p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">Pantau jemputan, pengesahan kehadiran dan perjalanan sesi majlis.</p></div>
        <div className="flex flex-wrap items-center gap-2"><Link href="/admin/sesi-baru" className="primary-action"><PlusCircle className="size-4" />Daftar sesi</Link><button type="button" disabled={saving} onClick={logout} className="secondary-action disabled:opacity-50"><LogOut className="size-4" /><span className="sr-only sm:not-sr-only">Log keluar</span></button></div>
      </header>
      <AdminModuleNav />
      {(error || sessionError || snapshotError) && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error || sessionError || snapshotError}</p>}
      <section aria-label="Sesi perhimpunan" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="w-full max-w-2xl"><label htmlFor="admin-session" className="mb-3 flex items-center gap-2 text-sm font-semibold"><Calendar className="size-4 text-slate-500" />Sesi perhimpunan</label>
            <select id="admin-session" value={selected} disabled={loading || saving || !sessions.length} onChange={e => setSelected(e.target.value)} className="registration-input">
              {!sessions.length && <option value="">{loading ? 'Memuatkan sesi…' : 'Tiada sesi tersedia'}</option>}{sessions.map(row => <option key={row.id} value={row.id}>{row.tajuk} ({row.kod_sesi})</option>)}
            </select>
            {session && <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500"><span className="flex items-center gap-1.5"><Calendar className="size-3.5" />{formatDate(session.tarikh)}</span><span className="flex items-center gap-1.5"><Clock className="size-3.5" />{formatTime(session.masa_mula)}</span><span className="flex items-center gap-1.5"><MapPin className="size-3.5" />{session.lokasi}</span></div>}
          </div>
          <div className="space-y-3 text-xs"><span className={'inline-flex items-center gap-2 rounded-full px-3 py-2 ' + (session?.status_aktif ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}><span className={'size-1.5 rounded-full ' + (session?.status_aktif ? 'bg-emerald-600' : 'bg-slate-400')} />{session ? session.status_aktif ? 'Pengesahan dibuka' : 'Pengesahan ditutup' : 'Tiada sesi dipilih'}</span><p className="flex items-center gap-2 text-slate-500"><RefreshCw className="size-3.5" />Semakan data setiap 10 saat</p></div>
        </div>
        <details className="mt-5 border-t border-slate-100 pt-4"><summary className="w-fit cursor-pointer py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101e35]">Urus status dan maklumat sesi</summary><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={saving || loading || Boolean(sessionError) || !session || session.status_aktif} onClick={() => setActive(selected)} className="primary-action">Aktifkan sesi dipilih</button><button type="button" disabled={saving || loading || Boolean(sessionError) || !sessions.some(row => row.status_aktif)} onClick={() => setActive(null)} className="secondary-action disabled:opacity-50">Tutup pengesahan</button></div>{session && <SessionEditor key={session.id} session={session} onSaved={async () => receiveSessions(await loadAdminSessions(getBrowserSupabase()))} />}</details>
      </section>
      <AdminOverview registrations={registrations} attendance={attendance} ready={ready} />
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-labelledby="recent-attendance-title">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6"><div><h2 id="recent-attendance-title" className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5" />Kehadiran terkini</h2><p className="mt-1 text-xs text-slate-500">Lima pengesahan terbaharu bagi sesi dipilih.</p></div><Link href={`${participantUrl}#participant-list`} className="secondary-action">Senarai peserta & laporan<ArrowUpRight className="size-4" /></Link></div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Jadual kehadiran terkini"><table className="w-full min-w-[52rem] text-left text-sm"><thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500"><tr><th scope="col" className="px-6 py-3">Nama / bahagian</th><th scope="col" className="whitespace-nowrap px-4 py-3">No. peserta</th><th scope="col" className="whitespace-nowrap px-4 py-3">Waktu hadir</th><th scope="col" className="px-6 py-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
          {attendance.slice(0, 5).map(row => <tr key={`${selected}-${row.id}`}><th scope="row" className="min-w-52 px-6 py-4 font-semibold"><span className="block">{row.nama_pegawai}</span><span className="mt-1 block text-xs font-normal text-slate-500">{row.bahagian_unit}</span></th><td className="px-4 py-4 tabular-nums">{passportNumber(row.no_pasport)}</td><td className="whitespace-nowrap px-4 py-4 text-xs tabular-nums text-slate-500">{formatTime(row.waktu_hadir, true)}</td><td className="px-6 py-4">{session && <AdminParticipantActions participant={row} onPreview={participant => setPassportPreview({ ...participant, perhimpunan: session })} />}</td></tr>)}
          {!attendance.length && <tr><td colSpan={4} className="px-6 py-12 text-center text-slate-500">{!session ? 'Pilih atau daftar sesi untuk melihat kehadiran.' : snapshotError || sessionError ? 'Kehadiran tidak tersedia.' : !ready ? 'Memuatkan kehadiran…' : 'Belum ada rekod kehadiran.'}</td></tr>}
        </tbody></table></div>
      </section>
    </div>
    {passportPreview && <AdminPassportDialog data={passportPreview} onClose={() => setPassportPreview(null)} />}
  </main>;
}
