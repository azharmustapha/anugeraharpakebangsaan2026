'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2, Map as MapIcon } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadAdminSessions, loadPreregistrations } from '@/lib/admin-data';
import { startPolling } from '@/lib/polling';
import { HALL_LAYOUT, findHallTable, tableOccupancy, unmatchedTables } from '@/lib/hall-layout';
import { HallPlan } from '@/components/hall-plan';
import { AdminModuleNav } from '@/components/admin-module-nav';
import type { PendaftaranPeserta, Perhimpunan } from '@/types/database';

const vipCount = HALL_LAYOUT.tables.filter(table => table.kind === 'vip').length;

export default function HallPlanAdminPage() {
  const [sessions, setSessions] = useState<Perhimpunan[]>([]);
  const [selected, setSelected] = useState('');
  const [rows, setRows] = useState<PendaftaranPeserta[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => startPolling(() => loadAdminSessions(getBrowserSupabase()), data => {
    setSessions(data);
    setSelected(current => data.some(event => event.id === current) ? current : (data.find(event => event.status_aktif) || data[0])?.id || '');
  }, () => setError('Senarai sesi tidak dapat dimuatkan.')), []);

  useEffect(() => {
    if (!selected) return;
    return startPolling(() => loadPreregistrations(getBrowserSupabase(), selected), data => {
      setRows(data); setLoadedFor(selected); setError('');
    }, () => setError('Senarai prapendaftaran tidak dapat dimuatkan.'), 30000);
  }, [selected]);

  const current = useMemo(() => loadedFor === selected ? rows : [], [loadedFor, selected, rows]);
  const unmatched = useMemo(() => unmatchedTables(current), [current]);
  const captions = useMemo(() => {
    const counts = tableOccupancy(current);
    return new Map([...counts].map(([label, count]) => [label, `${count} org`]));
  }, [current]);
  const withTable = current.filter(row => row.no_meja && row.no_meja.trim()).length;
  const previewTable = findHallTable(preview);

  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 text-[#101e35] sm:px-6">
    <header>
      <Link href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link>
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight"><MapIcon className="size-7" />Pelan dewan</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-500">Pelan cadangan (slaid Cadangan Susun Atur Dewan) yang dipaparkan kepada peserta melalui butang <strong>Lihat lokasi meja</strong> pada tiket. {HALL_LAYOUT.tables.length} meja ({vipCount} VVIP). Label meja mesti sama dengan lajur <code>NO. MEJA</code> dalam Excel prapendaftaran. Pelan diubah dalam <code>lib/hall-layout.ts</code>.</p>
    </header>
    <AdminModuleNav />
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2">
      <div><label htmlFor="plan-session" className="mb-2 block text-sm font-semibold">Sesi majlis</label>
        <select id="plan-session" className="registration-input" value={selected} onChange={event => setSelected(event.target.value)}>
          {!sessions.length && <option value="">Tiada sesi tersedia</option>}
          {sessions.map(item => <option key={item.id} value={item.id}>{item.tajuk} ({item.kod_sesi})</option>)}
        </select></div>
      <div><label htmlFor="plan-preview" className="mb-2 block text-sm font-semibold">Pratonton meja peserta</label>
        <input id="plan-preview" className="registration-input" value={preview} maxLength={20} placeholder="Cth: 12 atau VVIP" onChange={event => setPreview(event.target.value)} />
        <p className="mt-1.5 text-xs text-slate-500" aria-live="polite">{!preview.trim() ? 'Taip no. meja untuk melihat paparan peserta.' : previewTable ? `Dipaparkan sebagai ${previewTable.label}.` : 'Tiada meja sepadan dalam pelan; butang pelan tidak akan dipaparkan pada tiket.'}</p></div>
    </div>

    <section aria-labelledby="table-check-title" className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 id="table-check-title" className="text-lg font-semibold">Semakan no. meja prapendaftaran</h2>
      <p className="mt-1 text-sm text-slate-500">{loadedFor !== selected ? 'Memuatkan prapendaftaran…' : `${current.length} peserta dipradaftar, ${withTable} mempunyai no. meja.`}</p>
      {loadedFor === selected && (unmatched.length
        ? <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" />{unmatched.length} no. meja tidak sepadan dengan pelan</p>
            <p className="mt-1">Peserta ini masih menerima tiket dengan no. meja, tetapi tanpa pelan. Semak ejaan dalam Excel atau tambah meja dalam pelan.</p>
            <ul className="mt-3 space-y-1.5">{unmatched.map(item => <li key={item.value}><strong>{item.value}</strong> · {item.count} peserta{item.names.length ? `: ${item.names.slice(0, 5).join(', ')}${item.names.length > 5 ? ', …' : ''}` : ''}</li>)}</ul>
          </div>
        : <p className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" role="status"><CheckCircle2 className="size-4" />Semua no. meja yang diisi sepadan dengan pelan.</p>)}
    </section>

    <section aria-label="Pelan dewan penuh" className="rounded-2xl border border-slate-200 bg-white p-5">
      <HallPlan highlight={preview} captions={captions} title="Pelan dewan (pentadbir)" />
      <p className="mt-2 text-xs text-slate-500">Angka di bawah label ialah jumlah peserta dipradaftar pada meja tersebut.</p>
    </section>
  </main>;
}
