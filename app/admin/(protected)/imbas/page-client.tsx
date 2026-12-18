'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { ArrowLeft, ArrowRightLeft, Armchair, CheckCircle2, CircleAlert, Clock3, ExternalLink, Loader2, Pencil, Trash2, ScanLine, Search, Smartphone, UserCheck, UserPlus, Users, X } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { findRegistrationSession } from '@/lib/assembly';
import { loadAttendance, loadPreregistrations } from '@/lib/admin-data';
import { buildParticipantList, type ParticipantRow } from '@/lib/admin-overview';
import { parseCounterQuery, searchCounter } from '@/lib/counter-search';
import { APP_ORIGINS, extractCardToken, maskIdentity, preparePreregistration } from '@/lib/preregistration';
import { isPassportToken, passportNumber, tableLabel } from '@/lib/attendance';
import { startPolling } from '@/lib/polling';
import { formatTime } from '@/lib/date';
import { openTables, type OpenTable } from '@/lib/hall-layout';
import type { KehadiranPeserta, PendaftaranPeserta, Perhimpunan } from '@/types/database';

type Panel =
  | { kind: 'idle' }
  | { kind: 'person'; id: string; note?: string }
  | { kind: 'add' }
  | { kind: 'replace'; id: string }
  | { kind: 'edit'; id: string };
type Data = { registrations: PendaftaranPeserta[]; attendance: KehadiranPeserta[] };

const emptyForm = { nama_pegawai: '', no_kp: '', jawatan: '', bahagian_unit: '', no_telefon_bimbit: '', emel: '', no_meja: '' };
const methodLabel: Record<string, string> = { kendiri: 'Pengesahan kendiri', admin: 'Disahkan di kaunter', legasi: 'Rekod lama' };

function CardScanner({ onScan }: { onScan: (value: string) => Promise<void> }) {
  useEffect(() => {
    let disposed = false, scanned = false, cleared = false;
    const scanner = new Html5QrcodeScanner('card-reader', { fps: 10, qrbox: { width: 230, height: 230 } }, false);
    const clear = async () => { if (cleared) return; cleared = true; await scanner.clear().catch(() => {}); };
    scanner.render(async value => { if (disposed || scanned) return; scanned = true; await clear(); if (!disposed) await onScan(value); }, () => {});
    return () => { disposed = true; void clear(); };
  }, [onScan]);
  return <div id="card-reader" className="mt-4 overflow-hidden rounded-lg border border-slate-200" />;
}

function StatusBadge({ row }: { row: ParticipantRow }) {
  return row.attendance
    ? <span className="counter-badge counter-badge-done"><CheckCircle2 className="size-3.5" />Hadir</span>
    : <span className="counter-badge"><Clock3 className="size-3.5" />Belum hadir</span>;
}

function Field({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label htmlFor={id} className="mb-2 block text-sm">{label}</label><input id={id} className="registration-input" {...input} />{hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}</div>;
}

function tableOptionLabel(entry: OpenTable) {
  return `Meja ${entry.table.label} · ${entry.free} kerusi kosong (${entry.count}/${entry.table.seats})`;
}

function TableSelect({ id, label, tables, value, onChange, required, hint, current }: { id: string; label: string; tables: OpenTable[]; value: string; onChange: (value: string) => void; required?: boolean; hint?: string; current?: string | null }) {
  const keep = current?.trim() && !tables.some(entry => entry.table.label === current.trim()) ? current.trim() : '';
  return <div><label htmlFor={id} className="mb-2 block text-sm">{label}</label>
    <select id={id} className="registration-input" required={required} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">{required ? 'Pilih meja yang masih kosong' : 'Tiada meja'}</option>
      {keep && <option value={keep}>{tableLabel(keep)} (meja semasa)</option>}
      {tables.map(entry => <option key={entry.table.label} value={entry.table.label}>{tableOptionLabel(entry)}</option>)}
    </select>
    {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}</div>;
}

function readError(error: { code?: string; message?: string } | null, fallback: string) {
  if (!error) return fallback;
  if (error.code === '23505') return 'Nombor KP ini sudah dipradaftar dalam sesi ini. Cari nombor KP tersebut untuk melihat rekodnya.';
  if (error.code === '42501') return 'Akses pentadbir ditolak. Log masuk semula dan cuba lagi.';
  if (error.code === 'PGRST202') return 'Fungsi ini belum tersedia pada pangkalan data. Pastikan migrasi terkini telah dipasang.';
  if ((error.code === '22023' || error.code === 'P0002' || error.code === 'P0001') && error.message) return error.message;
  return fallback;
}

export default function CheckInDeskPage() {
  const [event, setEvent] = useState<Perhimpunan | null>(null);
  const [data, setData] = useState<Data>({ registrations: [], attendance: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel>({ kind: 'idle' });
  const [form, setForm] = useState(emptyForm);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<KehadiranPeserta | null>(null);
  const [tableChoice, setTableChoice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const load = useCallback(async (): Promise<{ event: Perhimpunan | null } & Data> => {
    const client = getBrowserSupabase();
    const active = await findRegistrationSession(client, null);
    if (!active) return { event: null, registrations: [], attendance: [] };
    const [registrations, attendance] = await Promise.all([loadPreregistrations(client, active.id), loadAttendance(client, active.id)]);
    return { event: active, registrations, attendance };
  }, []);
  const apply = useCallback((result: { event: Perhimpunan | null } & Data) => {
    setEvent(result.event); setData({ registrations: result.registrations, attendance: result.attendance }); setLoadError(''); setLoading(false);
  }, []);
  useEffect(() => startPolling(load, apply, () => { setLoadError('Senarai peserta tidak dapat dimuatkan. Semak sambungan dan akses pentadbir.'); setLoading(false); }, 15000), [load, apply]);
  async function refresh() { const result = await load(); apply(result); return result; }

  const participants = useMemo(() => buildParticipantList(data.registrations, data.attendance), [data]);
  const parsed = parseCounterQuery(query);
  const results = useMemo(() => searchCounter(participants, parsed), [participants, parsed?.mode, parsed?.value]); // eslint-disable-line react-hooks/exhaustive-deps
  const attended = participants.filter(row => row.registration && row.attendance).length;
  // Seats are taken by every preregistered participant with a table, attended or not.
  const freeTables = useMemo(() => openTables(participants), [participants]);
  const selected = panel.kind === 'person' || panel.kind === 'replace' || panel.kind === 'edit' ? participants.find(row => row.id === panel.id) : undefined;
  const origin = typeof window === 'undefined' ? '' : window.location.origin;

  function open(next: Panel) {
    setPanel(next); setError(''); setScanned(null); setConfirmReplace(false); setTableChoice(''); setConfirmDelete(false); setNotice('');
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  function startAdd() {
    setForm({ ...emptyForm, ...(parsed?.mode === 'ic' && parsed.value.length === 12 ? { no_kp: parsed.value } : parsed?.mode === 'name' ? { nama_pegawai: query.trim().toUpperCase() } : {}) });
    open({ kind: 'add' });
  }
  function startReplace(row: ParticipantRow) {
    setForm({ ...emptyForm, bahagian_unit: row.bahagian_unit || '' });
    open({ kind: 'replace', id: row.id });
  }
  function startEdit(row: ParticipantRow) {
    const r = row.registration; if (!r) return;
    setForm({ nama_pegawai: r.nama_pegawai, no_kp: r.no_kp, jawatan: r.jawatan || '', bahagian_unit: r.bahagian_unit || '', no_telefon_bimbit: r.no_telefon_bimbit || '', emel: r.emel || '', no_meja: (row.no_meja ?? r.no_meja ?? '').trim() });
    open({ kind: 'edit', id: row.id });
  }
  function clearSearch() { setQuery(''); setPanel({ kind: 'idle' }); setError(''); searchRef.current?.focus(); }

  async function checkIn(row: ParticipantRow) {
    if (!event || !row.no_kp || busy) return;
    setBusy(true); setError('');
    try {
      const client = getBrowserSupabase();
      const { data: token, error } = await client.rpc('admin_check_in_participant', { event_id: event.id, identity_number: row.no_kp });
      if (error || typeof token !== 'string' || !isPassportToken(token)) throw new Error(readError(error, 'Kehadiran belum dapat disahkan. Pastikan sesi masih aktif. Cuba semula tidak menggandakan rekod.'));
      await refresh();
      setPanel({ kind: 'person', id: row.id, note: 'Kehadiran disahkan oleh kaunter bagi pihak peserta.' });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pengesahan gagal.'); }
    finally { setBusy(false); }
  }

  async function assignTable(row: ParticipantRow) {
    if (!row.registration || !tableChoice || busy) return;
    setBusy(true); setError('');
    try {
      // Re-read first: another counter may have filled the table or seated this participant.
      const fresh = await refresh();
      const current = fresh.registrations.find(item => item.id === row.registration!.id);
      if (!current) throw new Error('Rekod peserta tidak lagi wujud. Cari semula peserta.');
      if (current.no_meja?.trim()) { open({ kind: 'person', id: current.id, note: `Peserta ini sudah ditetapkan ke ${tableLabel(current.no_meja)}.` }); return; }
      const stillOpen = openTables(buildParticipantList(fresh.registrations, fresh.attendance)).find(entry => entry.table.label === tableChoice);
      if (!stillOpen) throw new Error(`Meja ${tableChoice} baru sahaja penuh. Pilih meja lain.`);
      const { error } = await getBrowserSupabase().rpc('update_preregistered_participant', {
        registration_id: current.id, officer_name: current.nama_pegawai, identity_number: current.no_kp,
        division: current.bahagian_unit ?? '', email_address: current.emel ?? '',
        job_title: current.jawatan ?? null, mobile_number: current.no_telefon_bimbit ?? null, table_number: stillOpen.table.label,
      });
      if (error) throw new Error(readError(error, 'No. meja tidak dapat disimpan. Muat semula dan cuba lagi.'));
      await refresh();
      open({ kind: 'person', id: current.id, note: `Meja ${stillOpen.table.label} ditetapkan.${row.attendance ? ' Tiket peserta kini memaparkan no. meja ini.' : ''}` });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'No. meja tidak dapat disimpan.'); }
    finally { setBusy(false); }
  }

  async function submitEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!selected?.registration || busy) return;
    setError('');
    try {
      const details = preparePreregistration(form);
      setBusy(true);
      const { error } = await getBrowserSupabase().rpc('update_preregistered_participant', {
        registration_id: selected.registration.id, officer_name: details.nama_pegawai, identity_number: details.no_kp,
        division: details.bahagian_unit ?? '', email_address: details.emel ?? '', job_title: details.jawatan, mobile_number: details.no_telefon_bimbit,
        // An empty string clears the table; a checked-in ticket is updated in the same call.
        table_number: details.no_meja ?? '',
      });
      if (error) throw new Error(readError(error, 'Maklumat tidak dapat disimpan. Semak maklumat dan cuba lagi.'));
      await refresh();
      if (parsed?.mode === 'ic') setQuery(details.no_kp);
      open({ kind: 'person', id: selected.id, note: `Maklumat dikemas kini.${selected.attendance ? ' Tiket peserta turut memaparkan maklumat baharu.' : ''}` });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Simpanan gagal.'); }
    finally { setBusy(false); }
  }

  async function deleteParticipant(row: ParticipantRow) {
    if (!row.registration || !confirmDelete || busy) return;
    setBusy(true); setError('');
    try {
      const { data: removed, error } = await getBrowserSupabase().rpc('delete_preregistered_participant', { registration_id: row.registration.id });
      if (error) throw new Error(readError(error, 'Peserta tidak dapat dipadam. Muat semula dan cuba lagi.'));
      await refresh();
      setPanel({ kind: 'idle' }); setConfirmDelete(false); setQuery('');
      setNotice(`${row.nama_pegawai} telah dipadam${removed?.kehadiran_dibatalkan ? ' bersama kehadiran dan tiketnya' : ''}. Tindakan ini direkod dalam jejak audit.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Padam gagal.'); }
    finally { setBusy(false); }
  }

  async function submitAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!event || busy) return;
    setError('');
    try {
      const participant = preparePreregistration(form);
      setBusy(true);
      const { error } = await getBrowserSupabase().rpc('preregister_participants', { event_id: event.id, participants: [participant] });
      if (error) throw new Error(readError(error, 'Peserta tidak dapat dipradaftar. Semak maklumat dan cuba lagi.'));
      const result = await refresh();
      const created = result.registrations.find(row => row.no_kp === participant.no_kp);
      setQuery(participant.no_kp);
      if (created) open({ kind: 'person', id: created.id, note: 'Peserta baharu dipradaftar. Kehadiran belum disahkan.' });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pradaftar gagal.'); }
    finally { setBusy(false); }
  }

  async function submitReplace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!selected?.registration || busy) return;
    setError('');
    try {
      const replacement = preparePreregistration({ ...form, no_meja: null });
      if (!confirmReplace) throw new Error('Tandakan pengesahan penggantian dahulu.');
      setBusy(true);
      const { data: saved, error } = await getBrowserSupabase().rpc('replace_preregistered_participant', {
        registration_id: selected.registration.id, officer_name: replacement.nama_pegawai, identity_number: replacement.no_kp,
        division: replacement.bahagian_unit, email_address: replacement.emel, job_title: replacement.jawatan, mobile_number: replacement.no_telefon_bimbit,
      });
      if (error || !saved?.id) throw new Error(readError(error, 'Penggantian tidak dapat disimpan. Muat semula dan semak rekod sebelum mencuba lagi.'));
      await refresh();
      setQuery(replacement.no_kp);
      open({ kind: 'person', id: saved.id, note: `Menggantikan ${selected.nama_pegawai}.${saved.kehadiran_dibatalkan ? ' Kehadiran dan tiket peserta asal telah dibatalkan.' : ''} Peserta pengganti kini boleh mengesahkan kehadiran sendiri.` });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Penggantian gagal.'); }
    finally { setBusy(false); }
  }

  const handleScan = useCallback(async (value: string) => {
    setScanning(false); setBusy(true); setError(''); setPanel({ kind: 'idle' }); setScanned(null);
    try {
      const token = extractCardToken(value, [window.location.origin, ...APP_ORIGINS]);
      if (!token) throw new Error('QR tidak sah. Gunakan QR Tiket Kehadiran Majlis Pengiktirafan ARPA 2026 atau token kad asal.');
      const client = getBrowserSupabase();
      const active = await findRegistrationSession(client, null);
      if (!active) throw new Error('Tiada sesi aktif untuk semakan kad.');
      const { data, error } = await client.from('kehadiran_peserta').select('*').eq('perhimpunan_id', active.id).eq('token_pasport', token).maybeSingle();
      if (error) throw new Error('Semakan tidak dapat dilakukan. Semak sambungan dan akses pentadbir.');
      if (!data) throw new Error('Kad ini tidak sah untuk sesi aktif, atau telah dibatalkan kerana penggantian.');
      setScanned(data as KehadiranPeserta);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'QR tidak dapat disemak.'); }
    finally { setBusy(false); }
  }, []);

  if (!loading && !loadError && !event) return <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6"><Link href="/admin" className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link><h1 className="text-3xl font-semibold tracking-tight">Kaunter pengesahan</h1><p role="alert" className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Tiada sesi aktif. Aktifkan sesi majlis dahulu sebelum membuka kaunter.</p></main>;

  const reg = selected?.registration;
  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link><h1 className="text-3xl font-semibold tracking-tight">Kaunter pengesahan</h1><p className="mt-2 text-sm text-slate-500">{event ? <><span className="session-code">{event.kod_sesi}</span> · {event.tajuk}</> : 'Memuatkan sesi…'}</p></div>
      <dl className="grid grid-cols-3 gap-2 text-center" aria-live="polite">{[['Dipradaftar', data.registrations.length], ['Hadir', attended], ['Belum hadir', data.registrations.length - attended]].map(([label, value]) => <div key={label} className="denim-stat min-w-24 !p-3"><dt>{label}</dt><dd className="mt-1 text-2xl font-semibold text-[#0c1d4b] tabular-nums">{loading ? '—' : value}</dd></div>)}</dl>
    </header>

    <ol className="counter-steps max-sm:!hidden" aria-label="Aliran kaunter">
      <li><strong>1</strong>Cari nama atau No. KP</li>
      <li><strong>2</strong>Belum dipradaftar? Tambah peserta</li>
      <li><strong>3</strong>Wakil? Ganti peserta asal</li>
      <li><strong>4</strong>Peserta sahkan sendiri, atau kaunter bantu</li>
    </ol>

    {notice && !error && <p role="status" className="flex gap-2 rounded-lg border border-emerald-100 bg-emerald-50 p-4 text-sm leading-relaxed text-emerald-800"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{notice}</p>}
    {(error || loadError) && <p role="alert" className="flex gap-2 rounded-lg border border-red-100 bg-red-50 p-4 text-sm leading-relaxed text-red-700"><CircleAlert className="mt-0.5 size-4 shrink-0" />{error || loadError}</p>}

    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="denim-panel min-w-0 space-y-4" aria-labelledby="counter-search-title">
        <h2 id="counter-search-title" className="flex items-center gap-2 text-lg font-semibold"><Search className="size-5" />Semak prapendaftaran</h2>
        <div className="relative"><label htmlFor="counter-search" className="sr-only">Nama atau nombor kad pengenalan</label><Search className="pointer-events-none absolute left-3 top-4 size-4 text-slate-400" />
          <input id="counter-search" ref={searchRef} type="search" autoFocus autoComplete="off" spellCheck={false} className="registration-input" style={{ paddingLeft: '2.5rem', paddingRight: '2.75rem' }} placeholder="Taip nama atau No. KP" value={query} disabled={loading && !participants.length} onChange={e => { setQuery(e.target.value); setScanned(null); if (panel.kind === 'idle' || panel.kind === 'person') setPanel({ kind: 'idle' }); }} />
          {query && <button type="button" aria-label="Kosongkan carian" className="absolute right-1 top-1 inline-flex size-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100" onClick={clearSearch}><X className="size-4" /></button>}</div>
        <p className="text-xs text-slate-500">{!parsed ? 'Nombor (sekurang-kurangnya 4 digit) dicari sebagai No. KP; perkataan dicari sebagai nama.' : parsed.mode === 'ic' ? 'Mencari mengikut No. KP' : 'Mencari mengikut nama'}{loading ? ' · memuatkan senarai…' : ''}</p>

        {parsed && <div aria-live="polite">
          {results.length > 0 ? <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">{results.map(row => <li key={row.id}>
            <button type="button" aria-current={selected?.id === row.id} className="counter-result" onClick={() => open({ kind: 'person', id: row.id })}>
              <span className="min-w-0"><strong className="block truncate font-semibold">{row.nama_pegawai}</strong><span className="mt-0.5 block truncate text-xs text-slate-500">{[row.bahagian_unit, row.no_kp && maskIdentity(row.no_kp), tableLabel(row.no_meja)].filter(Boolean).join(' · ')}</span></span>
              <StatusBadge row={row} />
            </button></li>)}</ul>
            : !loading && <div className="rounded-lg border border-dashed border-slate-300 p-4 text-sm">
              <p className="font-semibold">Tiada peserta dipradaftar sepadan dengan &ldquo;{query.trim()}&rdquo;.</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Cuba carian lain (nama atau No. KP). Jika peserta mewakili orang lain, cari nama peserta asal dan pilih <em>Ganti peserta</em>.</p>
              <button type="button" className="primary-action mt-3 w-full" onClick={startAdd}><UserPlus className="size-4" />Pradaftar peserta baharu</button>
            </div>}
          {results.length >= 25 && <p className="mt-2 text-xs text-slate-500">25 padanan pertama dipaparkan. Taip nama penuh atau No. KP untuk mengecilkan carian.</p>}
          {results.length > 0 && <button type="button" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4" onClick={startAdd}><UserPlus className="size-4" />Peserta tiada dalam senarai? Pradaftar baharu</button>}
        </div>}

        <div className="border-t border-slate-200 pt-4"><button type="button" disabled={busy} className="secondary-action w-full" onClick={() => { setScanning(!scanning); setError(''); }}><ScanLine className="size-4" />{scanning ? 'Tutup kamera' : 'Imbas QR tiket'}</button><p className="mt-2 text-xs text-slate-500">Untuk menyemak tiket peserta yang sudah hadir.</p>{scanning && <CardScanner onScan={handleScan} />}</div>
      </section>

      <section ref={panelRef} className="min-w-0 scroll-mt-6" aria-live="polite">
        {scanned && <div className="denim-panel border-emerald-200"><p role="status" className="mb-3 flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="size-5" />Tiket sah</p><h2 className="text-2xl font-semibold">{scanned.nama_pegawai}</h2><p className="mt-1 text-sm text-slate-500">{scanned.bahagian_unit}</p><dl className="counter-facts"><div><dt>No. peserta</dt><dd>{passportNumber(scanned.no_pasport)}</dd></div><div><dt>Meja</dt><dd>{scanned.no_meja?.trim() || '—'}</dd></div><div><dt>Waktu hadir</dt><dd className="!text-base">{formatTime(scanned.waktu_hadir, true)}</dd></div></dl>{!scanned.no_meja?.trim() && scanned.pendaftaran_id && participants.some(row => row.id === scanned.pendaftaran_id && row.registration) && <button type="button" className="primary-action mb-3 w-full" onClick={() => open({ kind: 'person', id: scanned.pendaftaran_id! })}><Armchair className="size-4" />Tiada no. meja: tetapkan meja</button>}<Link href={`/kad/${encodeURIComponent(scanned.token_pasport)}`} className="secondary-action w-full"><ExternalLink className="size-4" />Buka kad kehadiran</Link></div>}

        {!scanned && panel.kind === 'idle' && <div className="denim-panel text-sm leading-relaxed text-slate-600"><h2 className="mb-3 text-lg font-semibold text-[#0c1d4b]">Panduan kaunter</h2><ul className="list-disc space-y-2 pl-5"><li><strong>Ada dalam senarai, belum hadir:</strong> minta peserta sahkan sendiri di laman utama dengan No. KP. Jika tidak dapat (tiada telefon/data), tekan <em>Sahkan hadir bagi pihak peserta</em>.</li><li><strong>Tiada dalam senarai:</strong> pradaftar peserta baharu, kemudian sahkan kehadiran.</li><li><strong>Salah maklumat atau perlu dibuang:</strong> cari peserta, pilih <em>Edit maklumat peserta</em> atau <em>Padam peserta</em> (perlu pengesahan).</li><li><strong>Tiket tanpa no. meja:</strong> cari peserta, pilih meja yang masih ada kerusi kosong dan tekan <em>Tetapkan meja</em>. Tiket dikemas kini serta-merta.</li><li><strong>Mewakili orang lain:</strong> cari nama peserta asal, pilih <em>Ganti peserta</em>. Rekod dan tiket peserta asal dibatalkan; no. meja dikekalkan untuk pengganti.</li></ul><p className="mt-4 text-xs text-slate-500">Semua tindakan direkod dalam jejak audit bersama akaun pentadbir anda.</p></div>}

        {!scanned && panel.kind === 'person' && selected && <div className="denim-panel space-y-5">
          {panel.note && <p role="status" className="flex gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{panel.note}</p>}
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-2xl font-semibold leading-tight">{selected.nama_pegawai}</h2><p className="mt-1 text-sm text-slate-500">{[reg?.jawatan, selected.bahagian_unit].filter(Boolean).join(' · ') || '—'}</p>{reg?.menggantikan_nama && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#e9eff8] px-2.5 py-1 text-xs font-medium text-[#0c1d4b]"><ArrowRightLeft className="size-3.5" />Menggantikan {reg.menggantikan_nama}</p>}</div><StatusBadge row={selected} /></div>
          <dl className="counter-facts"><div><dt>No. KP</dt><dd className="!text-base">{selected.no_kp ? maskIdentity(selected.no_kp) : '—'}</dd></div><div><dt>Meja</dt><dd>{selected.no_meja?.trim() || '—'}</dd></div>{selected.attendance && <><div><dt>No. peserta</dt><dd>{passportNumber(selected.attendance.no_pasport)}</dd></div><div><dt>Waktu hadir</dt><dd className="!text-base">{formatTime(selected.attendance.waktu_hadir, true)}<span className="block text-xs font-normal text-slate-500">{methodLabel[selected.attendance.kaedah_pengesahan || 'legasi']}</span></dd></div></>}</dl>

          {reg && !tableLabel(selected.no_meja) && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
            <p className="flex items-center gap-2 font-semibold"><Armchair className="size-4" />Tiada no. meja</p>
            {freeTables.length > 0 ? <div className="mt-3 space-y-3">
              <TableSelect id="assign-table" label="Tetapkan meja (hanya meja yang masih ada kerusi kosong)" required tables={freeTables} value={tableChoice} onChange={setTableChoice} hint={`${freeTables.length} meja masih ada kerusi kosong. Meja VVIP tidak disenaraikan.`} />
              <button type="button" className="primary-action w-full" disabled={busy || !tableChoice} onClick={() => void assignTable(selected)}>{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Armchair className="size-4" />}{busy ? 'Menyimpan…' : tableChoice ? `Tetapkan Meja ${tableChoice}` : 'Tetapkan meja'}</button>
              {selected.attendance && <p className="text-xs">Peserta telah hadir: no. meja dipaparkan terus pada tiketnya selepas disimpan.</p>}
            </div> : <p className="mt-1">Semua meja dalam pelan dewan telah penuh. Rujuk ketua urus setia.</p>}
          </div>}

          {!selected.attendance && reg && <div className="space-y-3">
            <div className="rounded-lg border border-[#b1cde5] bg-[#f4f7fc] p-4 text-sm leading-relaxed"><p className="flex items-center gap-2 font-semibold"><Smartphone className="size-4" />Pengesahan kendiri (disyorkan)</p><p className="mt-1 text-slate-600">Minta peserta buka <strong className="break-all">{origin.replace(/^https?:\/\//, '')}</strong> dan masukkan No. KP mereka untuk mendapatkan tiket.</p></div>
            <button type="button" className="primary-action w-full" disabled={busy} onClick={() => void checkIn(selected)}>{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <UserCheck className="size-4" />}{busy ? 'Mengesahkan…' : 'Sahkan hadir bagi pihak peserta'}</button>
            <p className="text-xs text-slate-500">Gunakan jika peserta tidak dapat mengesahkan sendiri. Pastikan identiti peserta sepadan.</p>
          </div>}
          {selected.attendance && <Link href={`/kad/${encodeURIComponent(selected.attendance.token_pasport)}`} className="secondary-action w-full"><ExternalLink className="size-4" />Buka kad kehadiran</Link>}
          {reg && <div className="border-t border-slate-200 pt-4"><button type="button" className="secondary-action w-full" disabled={busy} onClick={() => startEdit(selected)}><Pencil className="size-4" />Edit maklumat peserta</button></div>}
          {reg && <div className="border-t border-slate-200 pt-4"><button type="button" className="secondary-action w-full" disabled={busy} onClick={() => startReplace(selected)}><ArrowRightLeft className="size-4" />Ganti peserta (wakil hadir)</button><p className="mt-2 text-xs text-slate-500">Untuk wakil yang hadir menggantikan {selected.nama_pegawai}.</p></div>}
          {reg && <div className="rounded-lg border border-red-100 p-4">
            {!confirmDelete ? <button type="button" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-semibold text-red-700 hover:bg-red-50" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" />Padam peserta</button>
            : <div className="space-y-3 text-sm text-red-900">
              <p className="font-semibold">Padam {selected.nama_pegawai}?</p>
              <p className="text-xs leading-relaxed">Prapendaftaran{selected.attendance ? ', kehadiran dan tiket (QR tidak lagi sah)' : ''} peserta ini akan dipadam dan tidak boleh dipulihkan dari kaunter. Tindakan direkod dalam jejak audit.</p>
              <div className="grid grid-cols-2 gap-2"><button type="button" className="secondary-action" disabled={busy} onClick={() => setConfirmDelete(false)}>Batal</button><button type="button" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" disabled={busy} onClick={() => void deleteParticipant(selected)}>{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="size-4" />}Ya, padam</button></div>
            </div>}
          </div>}
          {!reg && <p className="text-xs text-slate-500">Rekod kehadiran lama tanpa prapendaftaran; tidak boleh diganti di kaunter.</p>}
        </div>}

        {!scanned && panel.kind === 'add' && <form onSubmit={submitAdd} className="denim-panel"><fieldset disabled={busy} className="space-y-4">
          <legend className="mb-1 flex items-center gap-2 text-lg font-semibold"><UserPlus className="size-5" />Pradaftar peserta baharu</legend>
          <p className="text-xs text-slate-500">Untuk peserta yang tiada dalam senarai. Jika peserta mewakili orang lain, gunakan <em>Ganti peserta</em> pada rekod peserta asal.</p>
          <Field id="add-name" label="Nama penuh" required maxLength={200} value={form.nama_pegawai} onChange={e => setForm({ ...form, nama_pegawai: e.target.value })} />
          <Field id="add-ic" label="Nombor kad pengenalan" required inputMode="numeric" autoComplete="off" maxLength={20} placeholder="000000-00-0000" value={form.no_kp} onChange={e => setForm({ ...form, no_kp: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2"><Field id="add-job" label="Jawatan (pilihan)" maxLength={200} value={form.jawatan} onChange={e => setForm({ ...form, jawatan: e.target.value })} /><Field id="add-unit" label="Kementerian/Agensi (pilihan)" maxLength={200} value={form.bahagian_unit} onChange={e => setForm({ ...form, bahagian_unit: e.target.value })} /></div>
          <div className="grid gap-4 sm:grid-cols-2"><TableSelect id="add-table" label="No. meja (pilihan)" tables={freeTables} value={form.no_meja} onChange={value => setForm({ ...form, no_meja: value })} /><Field id="add-mobile" label="No. telefon bimbit (pilihan)" type="tel" maxLength={30} value={form.no_telefon_bimbit} onChange={e => setForm({ ...form, no_telefon_bimbit: e.target.value })} /></div>
          <button className="primary-action w-full">{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <UserPlus className="size-4" />}{busy ? 'Menyimpan…' : 'Pradaftar peserta'}</button>
          <button type="button" className="secondary-action w-full" onClick={() => setPanel({ kind: 'idle' })}>Batal</button>
        </fieldset></form>}

        {!scanned && panel.kind === 'edit' && selected && reg && <form onSubmit={submitEdit} className="denim-panel"><fieldset disabled={busy} className="space-y-4">
          <legend className="mb-1 flex items-center gap-2 text-lg font-semibold"><Pencil className="size-5" />Edit maklumat peserta</legend>
          <Field id="edit-name" label="Nama penuh" required maxLength={200} value={form.nama_pegawai} onChange={e => setForm({ ...form, nama_pegawai: e.target.value })} />
          <Field id="edit-ic" label="Nombor kad pengenalan" required inputMode="numeric" autoComplete="off" maxLength={20} value={form.no_kp} readOnly={!!selected.attendance} hint={selected.attendance ? 'No. KP tidak boleh ditukar selepas kehadiran disahkan. Gunakan Ganti peserta jika orang lain yang hadir.' : undefined} onChange={e => setForm({ ...form, no_kp: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2"><Field id="edit-job" label="Jawatan (pilihan)" maxLength={200} value={form.jawatan} onChange={e => setForm({ ...form, jawatan: e.target.value })} /><Field id="edit-unit" label="Kementerian/Agensi (pilihan)" maxLength={200} value={form.bahagian_unit} onChange={e => setForm({ ...form, bahagian_unit: e.target.value })} /></div>
          <div className="grid gap-4 sm:grid-cols-2"><Field id="edit-mobile" label="No. telefon bimbit (pilihan)" type="tel" maxLength={30} value={form.no_telefon_bimbit} onChange={e => setForm({ ...form, no_telefon_bimbit: e.target.value })} /><Field id="edit-email" label="E-mel (pilihan)" type="email" maxLength={254} value={form.emel} onChange={e => setForm({ ...form, emel: e.target.value })} /></div>
          <TableSelect id="edit-table" label="No. meja" tables={freeTables} current={selected.no_meja} value={form.no_meja} onChange={value => setForm({ ...form, no_meja: value })} hint={selected.attendance ? 'Peserta telah hadir: perubahan nama dan meja dipaparkan terus pada tiket.' : 'Hanya meja yang masih ada kerusi kosong disenaraikan.'} />
          <button className="primary-action w-full">{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <CheckCircle2 className="size-4" />}{busy ? 'Menyimpan…' : 'Simpan perubahan'}</button>
          <button type="button" className="secondary-action w-full" onClick={() => open({ kind: 'person', id: selected.id })}>Batal</button>
        </fieldset></form>}

        {!scanned && panel.kind === 'replace' && selected && reg && <form onSubmit={submitReplace} className="denim-panel"><fieldset disabled={busy} className="space-y-4">
          <legend className="mb-1 flex items-center gap-2 text-lg font-semibold"><ArrowRightLeft className="size-5" />Ganti peserta</legend>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950"><p className="text-xs uppercase tracking-wide text-amber-800">Peserta asal (akan dibatalkan)</p><p className="mt-1 font-semibold">{selected.nama_pegawai}</p><p className="text-xs">{[selected.bahagian_unit, selected.no_kp && maskIdentity(selected.no_kp), tableLabel(selected.no_meja)].filter(Boolean).join(' · ')}</p>{selected.attendance && <p className="mt-2 text-xs font-semibold">Peserta ini telah hadir (No. peserta {passportNumber(selected.attendance.no_pasport)}). Kehadiran dan tiketnya akan dibatalkan.</p>}</div>
          <p className="text-sm font-semibold">Maklumat peserta pengganti</p>
          <Field id="rep-name" label="Nama penuh" required maxLength={200} value={form.nama_pegawai} onChange={e => setForm({ ...form, nama_pegawai: e.target.value })} />
          <Field id="rep-ic" label="Nombor kad pengenalan" required inputMode="numeric" autoComplete="off" maxLength={20} placeholder="000000-00-0000" value={form.no_kp} onChange={e => setForm({ ...form, no_kp: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2"><Field id="rep-job" label="Jawatan (pilihan)" maxLength={200} value={form.jawatan} onChange={e => setForm({ ...form, jawatan: e.target.value })} /><Field id="rep-unit" label="Kementerian/Agensi" maxLength={200} value={form.bahagian_unit} onChange={e => setForm({ ...form, bahagian_unit: e.target.value })} /></div>
          <Field id="rep-mobile" label="No. telefon bimbit (pilihan)" type="tel" maxLength={30} value={form.no_telefon_bimbit} onChange={e => setForm({ ...form, no_telefon_bimbit: e.target.value })} />
          <p className="text-xs text-slate-500">{tableLabel(selected.no_meja) ? `${tableLabel(selected.no_meja)} dikekalkan untuk peserta pengganti.` : 'Peserta asal tiada no. meja.'}</p>
          <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm leading-relaxed"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={confirmReplace} onChange={e => setConfirmReplace(e.target.checked)} /><span>Saya sahkan {selected.nama_pegawai} tidak hadir dan diganti. Prapendaftaran{selected.attendance ? ', kehadiran dan tiket' : ''} peserta asal dibatalkan.</span></label>
          <button className="primary-action w-full" disabled={!confirmReplace}>{busy ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <ArrowRightLeft className="size-4" />}{busy ? 'Menyimpan…' : 'Batalkan peserta asal & pradaftar pengganti'}</button>
          <button type="button" className="secondary-action w-full" onClick={() => open({ kind: 'person', id: selected.id })}>Batal</button>
        </fieldset></form>}
      </section>
    </div>
    <Link href="/admin/peserta" className="inline-flex min-h-11 items-center gap-2 text-sm underline underline-offset-4"><Users className="size-4" />Urus prapendaftaran peserta</Link>
  </main>;
}
