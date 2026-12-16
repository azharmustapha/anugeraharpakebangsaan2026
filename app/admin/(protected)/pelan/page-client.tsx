'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2, Map as MapIcon, Search, Users, X } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadAdminSessions, loadPreregistrations } from '@/lib/admin-data';
import { startPolling } from '@/lib/polling';
import { HALL_LAYOUT, findHallTable, tableSeating, unmatchedTables, type TableSeatStatus } from '@/lib/hall-layout';
import { DEFAULT_TABLE_LIMIT, TABLE_LIMIT_STORAGE_KEY, parseTableLimit } from '@/lib/table-capacity';
import { HallPlan } from '@/components/hall-plan';
import { AdminModuleNav } from '@/components/admin-module-nav';
import type { PendaftaranPeserta, Perhimpunan } from '@/types/database';

type Filter = 'all' | TableSeatStatus;
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'empty', label: 'Kosong' },
  { value: 'partial', label: 'Ada tempat' },
  { value: 'full', label: 'Penuh' },
  { value: 'over', label: 'Melebihi had' },
];
const STATUS_LABEL: Record<TableSeatStatus, string> = { empty: 'Kosong', partial: 'Ada tempat', full: 'Penuh', over: 'Melebihi had' };

function subscribeStorage(onChange: () => void) {
  window.addEventListener('storage', onChange);
  return () => window.removeEventListener('storage', onChange);
}
function readStoredLimit(): string | null {
  try { const limit = parseTableLimit(localStorage.getItem(TABLE_LIMIT_STORAGE_KEY)); return limit ? String(limit) : null; } catch { return null; }
}

export default function HallPlanAdminPage() {
  const [sessions, setSessions] = useState<Perhimpunan[]>([]);
  const [selected, setSelected] = useState('');
  const [rows, setRows] = useState<PendaftaranPeserta[]>([]);
  const [loadedFor, setLoadedFor] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [lookup, setLookup] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  // Shared with the participant page (browser storage), so both warn against the same limit.
  const storedLimit = useSyncExternalStore(subscribeStorage, readStoredLimit, () => null);
  const [editedLimit, setEditedLimit] = useState<string | null>(null);
  const limitInput = editedLimit ?? storedLimit ?? String(DEFAULT_TABLE_LIMIT);
  const limit = parseTableLimit(limitInput) ?? DEFAULT_TABLE_LIMIT;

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

  function updateLimit(value: string) {
    setEditedLimit(value);
    const parsed = parseTableLimit(value);
    if (parsed) { try { localStorage.setItem(TABLE_LIMIT_STORAGE_KEY, String(parsed)); } catch { /* Still applies on this page. */ } }
  }

  const loaded = loadedFor === selected;
  const current = useMemo(() => loaded ? rows : [], [loaded, rows]);
  const unmatched = useMemo(() => unmatchedTables(current), [current]);
  const seating = useMemo(() => tableSeating(current, limit), [current, limit]);
  const captions = useMemo(() => new Map(seating.map(item => [item.table.label, `${item.count}/${limit}`])), [seating, limit]);
  const status = useMemo(() => new Map(seating.map(item => [item.table.label, item.status])), [seating]);
  const counts = useMemo(() => {
    const byStatus: Record<TableSeatStatus, number> = { empty: 0, partial: 0, full: 0, over: 0 };
    for (const item of seating) byStatus[item.status] += 1;
    return byStatus;
  }, [seating]);
  const seated = seating.reduce((sum, item) => sum + item.count, 0);
  const withTable = current.filter(row => row.no_meja && row.no_meja.trim()).length;
  const withoutTable = current.length - withTable;
  const unmatchedPeople = unmatched.reduce((sum, item) => sum + item.count, 0);
  const capacity = HALL_LAYOUT.tables.length * limit;
  const freeSeats = seating.reduce((sum, item) => sum + item.free, 0);
  const previewTable = findHallTable(preview);
  const detail = chosen ? seating.find(item => item.table.label === chosen) ?? null : null;
  const visible = filter === 'all' ? seating : seating.filter(item => item.status === filter);
  const lookupTable = findHallTable(lookup);

  function chooseTable(label: string) {
    setChosen(label);
    requestAnimationFrame(() => document.getElementById('table-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  const tiles: { label: string; value: string; hint?: string; tone?: string }[] = [
    { label: 'Peserta dipradaftar', value: String(current.length), hint: `${withTable} ada no. meja` },
    { label: 'Ditempatkan', value: String(seated), hint: `daripada ${capacity} tempat (${limit} semeja)` },
    { label: 'Tempat masih kosong', value: String(freeSeats), hint: `${counts.empty} meja belum diisi` },
    { label: 'Meja penuh', value: String(counts.full), hint: `${limit}/${limit} peserta`, tone: 'gold' },
    { label: 'Meja melebihi had', value: String(counts.over), hint: counts.over ? 'perlu semakan' : 'tiada', tone: counts.over ? 'red' : undefined },
    { label: 'Tanpa / tidak sepadan', value: `${withoutTable} / ${unmatchedPeople}`, hint: 'tiada no. meja / no. meja salah', tone: unmatchedPeople ? 'amber' : undefined },
  ];

  return <main className="hall-admin mx-auto max-w-7xl space-y-6 px-4 py-8 text-[#0c1d4b] sm:px-6">
    <header>
      <Link href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link>
      <h1 className="flex items-center gap-3 text-3xl font-semibold tracking-tight"><MapIcon className="size-7" />Pelan dewan</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">Susun atur {HALL_LAYOUT.tables.length - 1} meja dan 1 meja VVIP. Bilangan pada setiap meja dikira daripada lajur <code>NO. MEJA</code> dalam prapendaftaran dan dikemas kini setiap 30 saat. Klik mana-mana meja untuk melihat senarai peserta.</p>
    </header>
    <AdminModuleNav />
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

    <div className="hall-admin-panel grid gap-4 p-5 md:grid-cols-[2fr_1fr_2fr]">
      <div><label htmlFor="plan-session" className="mb-2 block text-sm font-semibold">Sesi majlis</label>
        <select id="plan-session" className="registration-input" value={selected} onChange={event => { setSelected(event.target.value); setChosen(null); }}>
          {!sessions.length && <option value="">Tiada sesi tersedia</option>}
          {sessions.map(item => <option key={item.id} value={item.id}>{item.tajuk} ({item.kod_sesi})</option>)}
        </select></div>
      <div><label htmlFor="plan-limit" className="mb-2 block text-sm font-semibold">Had semeja</label>
        <input id="plan-limit" type="number" inputMode="numeric" min={1} max={1000} step={1} className="registration-input" value={limitInput} onChange={event => updateLimit(event.target.value)} aria-describedby="plan-limit-hint" />
        <p id="plan-limit-hint" className="mt-1.5 text-xs text-slate-500">{parseTableLimit(limitInput) ? 'Sama seperti amaran di halaman Peserta.' : `Nombor tidak sah; had ${DEFAULT_TABLE_LIMIT} digunakan.`}</p></div>
      <div><label htmlFor="plan-preview" className="mb-2 block text-sm font-semibold">Pratonton paparan peserta</label>
        <input id="plan-preview" className="registration-input" value={preview} maxLength={20} placeholder="Cth: 12 atau VVIP" onChange={event => setPreview(event.target.value)} />
        <p className="mt-1.5 text-xs text-slate-500" aria-live="polite">{!preview.trim() ? 'Taip no. meja untuk melihat laluan seperti pada tiket peserta.' : previewTable ? `Dipaparkan sebagai Meja ${previewTable.label}.` : 'Tiada meja sepadan; butang pelan tidak dipaparkan pada tiket.'}</p></div>
    </div>

    <section aria-label="Ringkasan tempat duduk" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {tiles.map(tile => <div key={tile.label} className={'hall-admin-tile' + (tile.tone ? ` is-${tile.tone}` : '')}>
        <p className="text-xs font-semibold uppercase tracking-wide">{tile.label}</p>
        <p className="mt-1 text-3xl font-bold tabular-nums">{loaded ? tile.value : '…'}</p>
        {tile.hint && <p className="mt-0.5 text-xs">{tile.hint}</p>}
      </div>)}
    </section>

    {loaded && (unmatched.length
      ? <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <p className="flex items-center gap-2 font-semibold"><AlertTriangle className="size-4" />{unmatched.length} no. meja tidak sepadan dengan pelan ({unmatchedPeople} peserta)</p>
          <p className="mt-1">Peserta ini masih menerima tiket dengan no. meja, tetapi tanpa pelan dan tidak dikira di atas. Semak ejaan dalam Excel (meja sah: 1–104 atau VVIP).</p>
          <ul className="mt-3 space-y-1.5">{unmatched.map(item => <li key={item.value}><strong>{item.value}</strong> · {item.count} peserta{item.names.length ? `: ${item.names.slice(0, 5).join(', ')}${item.names.length > 5 ? ', …' : ''}` : ''}</li>)}</ul>
        </div>
      : <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800" role="status"><CheckCircle2 className="size-4" />Semua no. meja yang diisi sepadan dengan pelan.</p>)}

    <section aria-label="Pelan dewan penuh" className="hall-admin-panel min-w-0 p-4 sm:p-5">
      <HallPlan highlight={preview} captions={captions} status={status} onSelect={chooseTable} selected={chosen} title="Pelan dewan · bilangan prapendaftaran / had semeja" />
    </section>

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="table-list-title" className="hall-admin-panel p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="table-list-title" className="text-lg font-semibold">Bilangan setiap meja</h2>
            <p className="mt-1 text-sm text-slate-500">{loaded ? `${seating.length} meja · ${seated} peserta ditempatkan` : 'Memuatkan prapendaftaran…'}</p></div>
          <div className="hall-admin-filters" role="group" aria-label="Tapis meja">
            {FILTERS.map(item => <button key={item.value} type="button" aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>
              {item.label}<span>{item.value === 'all' ? seating.length : counts[item.value]}</span>
            </button>)}
          </div>
        </div>
        {visible.length
          ? <ul className="hall-admin-grid mt-4">
              {visible.map(item => <li key={item.table.label}>
                <button type="button" className={`is-${item.status}` + (chosen === item.table.label ? ' is-selected' : '')} onClick={() => chooseTable(item.table.label)} aria-label={`Meja ${item.table.label}: ${item.count} daripada ${item.limit}, ${STATUS_LABEL[item.status]}`}>
                  <span className="hall-admin-grid-label">{item.table.label}</span>
                  <span className="hall-admin-grid-count">{item.count}/{item.limit}</span>
                  <span className="hall-admin-grid-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (item.count / item.limit) * 100)}%` }} /></span>
                </button>
              </li>)}
            </ul>
          : <p className="mt-4 text-sm text-slate-500">Tiada meja dalam kategori ini.</p>}
      </section>
      <aside id="table-detail" aria-labelledby="table-detail-title" className="hall-admin-panel flex flex-col p-5 lg:sticky lg:top-24 lg:max-h-[calc(100svh-7rem)]">
        <h2 id="table-detail-title" className="text-lg font-semibold">Semak meja</h2>
        <form className="mt-3 flex gap-2" onSubmit={event => { event.preventDefault(); if (lookupTable) chooseTable(lookupTable.label); }}>
          <label htmlFor="table-lookup" className="sr-only">No. meja</label>
          <input id="table-lookup" className="registration-input" value={lookup} maxLength={20} placeholder="No. meja, cth 57" onChange={event => setLookup(event.target.value)} />
          <button type="submit" className="primary-action shrink-0" disabled={!lookupTable} aria-label="Semak meja"><Search className="size-4" /></button>
        </form>
        {lookup.trim() && !lookupTable && <p className="mt-1.5 text-xs text-amber-800">Tiada meja &quot;{lookup.trim()}&quot; dalam pelan.</p>}
        {!detail
          ? <p className="mt-4 text-sm text-slate-500">Klik meja pada pelan atau dalam senarai di bawah, atau taip no. meja.</p>
          : <div className="mt-4 flex min-h-0 flex-1 flex-col" aria-live="polite">
              <div className={`hall-admin-detail is-${detail.status}`}>
                <div><p className="text-xs font-semibold uppercase tracking-wide">Meja</p><p className="text-4xl font-bold leading-none tabular-nums">{detail.table.label}</p></div>
                <div className="text-right"><p className="text-3xl font-bold tabular-nums">{detail.count}<span className="text-lg font-semibold opacity-70">/{detail.limit}</span></p>
                  <p className="text-xs font-semibold">{STATUS_LABEL[detail.status]}{detail.status === 'over' ? ` (+${detail.count - detail.limit})` : detail.free ? ` · ${detail.free} tempat lagi` : ''}</p></div>
                <button type="button" className="hall-admin-detail-close" onClick={() => setChosen(null)} aria-label="Tutup"><X className="size-4" /></button>
              </div>
              <div className="hall-admin-meter mt-3" role="meter" aria-valuemin={0} aria-valuemax={detail.limit} aria-valuenow={detail.count} aria-label={`Meja ${detail.table.label}: ${detail.count} daripada ${detail.limit}`}>
                <span className={`is-${detail.status}`} style={{ width: `${Math.min(100, (detail.count / detail.limit) * 100)}%` }} />
              </div>
              {detail.people.length
                ? <ol className="mt-4 min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto text-sm">
                    {detail.people.map((person, index) => <li key={person.id} className={'flex gap-3 py-2' + (index >= detail.limit ? ' text-red-700' : '')}>
                      <span className="w-5 shrink-0 text-right text-xs font-semibold tabular-nums text-slate-400">{index + 1}</span>
                      <span className="min-w-0"><span className="block font-medium">{person.nama_pegawai}</span>
                        {(person.jawatan || person.bahagian_unit) && <span className="block text-xs text-slate-500">{[person.jawatan, person.bahagian_unit].filter(Boolean).join(' · ')}</span>}</span>
                    </li>)}
                  </ol>
                : <p className="mt-4 flex items-center gap-2 text-sm text-slate-500"><Users className="size-4" />Belum ada peserta dipradaftar pada meja ini.</p>}
            </div>}
      </aside>
    </div>
  </main>;
}
