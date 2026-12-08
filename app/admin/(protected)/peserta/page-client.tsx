'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, FileUp, Pencil, Plus, Search, Users, PlusCircle } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadAdminSessions, loadAttendance, loadPreregistrations } from '@/lib/admin-data';
import { preparePreregistration, parsePreregistrationExcel, createPreregistrationExcelTemplate, EXCEL_FILE_ACCEPT, maskIdentity, type PreregistrationInput } from '@/lib/preregistration';
import { startPolling } from '@/lib/polling';
import { createParticipantReportExcel } from '@/lib/participant-report';
import { formatDate, formatTime } from '@/lib/date';
import { passportNumber } from '@/lib/attendance';
import { DEFAULT_TABLE_LIMIT, TABLE_LIMIT_STORAGE_KEY, overfullTables, parseTableLimit, seatsAfterSave, tableKey } from '@/lib/table-capacity';
import { buildAdminOverview, buildParticipantList } from '@/lib/admin-overview';
import { AdminModuleNav } from '@/components/admin-module-nav';
import { AdminParticipantActions } from '@/components/admin-participant-actions';
import { AdminPassportDialog } from '@/components/admin-passport-dialog';
import { ParticipantDrawExclusions } from '@/components/participant-draw-exclusions';
import type { KehadiranPeserta, PendaftaranPeserta, Perhimpunan, PassportData } from '@/types/database';

const emptyForm = { nama_pegawai: '', no_kp: '', bahagian_unit: '', emel: '', jawatan: '', no_telefon_bimbit: '', no_meja: '' };

function downloadFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ParticipantManager({ event }: { event: Perhimpunan }) {
  const [rows, setRows] = useState<PendaftaranPeserta[]>([]);
  const [attendance, setAttendance] = useState<KehadiranPeserta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreregistrationInput[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [reload, setReload] = useState(0);
  const [readingFile, setReadingFile] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [passportPreview, setPassportPreview] = useState<PassportData | null>(null);
  // Rendered only after client-side session loading, so browser storage is available here.
  const [tableLimitInput, setTableLimitInput] = useState(() => {
    try { return String(parseTableLimit(localStorage.getItem(TABLE_LIMIT_STORAGE_KEY)) ?? DEFAULT_TABLE_LIMIT); } catch { return String(DEFAULT_TABLE_LIMIT); }
  });
  useEffect(() => startPolling(async () => {
    const client = getBrowserSupabase();
    const [registrations, attended] = await Promise.all([loadPreregistrations(client, event.id), loadAttendance(client, event.id)]);
    return { registrations, attended };
  }, result => { setRows(result.registrations); setAttendance(result.attended); setLoadError(''); setLoading(false); },
  () => { setLoadError('Data peserta tidak dapat dimuatkan. Semak migrasi, sambungan dan akses pentadbir.'); setLoading(false); }), [event.id, reload]);

  const byRegistration = new Map(attendance.filter(item => item.pendaftaran_id).map(item => [item.pendaftaran_id, item]));
  const overview = buildAdminOverview(rows, attendance);
  const participants = buildParticipantList(rows, attendance);
  const currentAttended = Boolean(editing && byRegistration.has(editing));
  // Seating warnings are advisory: the secretariat's Excel plan is never blocked.
  const tableLimit = parseTableLimit(tableLimitInput);
  const previewTables = new Set(preview.map(row => tableKey(row.no_meja)).filter(Boolean));
  const previewOverfull = tableLimit ? overfullTables([...rows, ...preview], tableLimit).filter(row => previewTables.has(tableKey(row.table))) : [];
  const formSeats = tableLimit ? seatsAfterSave(rows, form.no_meja, editing) : 0;
  function updateTableLimit(value: string) {
    setTableLimitInput(value);
    const limit = parseTableLimit(value);
    if (limit) { try { localStorage.setItem(TABLE_LIMIT_STORAGE_KEY, String(limit)); } catch { /* The limit still applies for this page. */ } }
  }
  const visible = participants.filter(row => {
    const hasAttended = Boolean(row.attendance);
    const matches = [row.nama_pegawai, row.bahagian_unit, row.registration?.jawatan, row.registration?.no_telefon_bimbit, row.emel, row.no_kp, row.no_meja, row.no_pasport == null ? null : String(row.no_pasport)].some(value => value?.toLowerCase().includes(search.trim().toLowerCase()));
    return matches && (filter === 'all' || (filter === 'attended' ? hasAttended : !hasAttended));
  });

  function reset() { setForm(emptyForm); setEditing(null); }
  async function saveSingle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (saving || loading || loadError || readingFile) return;
    setError(''); setMessage('');
    try {
      const participant = preparePreregistration(form);
      setSaving(true);
      const client = getBrowserSupabase();
      const response = editing ? await client.rpc('update_preregistered_participant', {
        registration_id: editing, officer_name: participant.nama_pegawai, identity_number: participant.no_kp,
        division: participant.bahagian_unit, email_address: participant.emel,
        job_title: participant.jawatan, mobile_number: participant.no_telefon_bimbit,
        // An empty string clears the table; a checked-in ticket is updated in the same call.
        table_number: participant.no_meja ?? '',
      }) : await client.rpc('preregister_participants', { event_id: event.id, participants: [participant] });
      if (response.error) throw new Error(response.error.code === '23505' ? 'Nombor KP sudah dipradaftar dalam sesi ini.' : 'Maklumat tidak dapat disimpan. Semak akses dan pastikan identiti peserta hadir tidak ditukar.');
      setMessage(editing ? (currentAttended ? 'Rekod dikemas kini. Meja pada tiket peserta turut dikemas kini.' : 'Rekod prapendaftaran dikemas kini.') : 'Peserta dipradaftar. Kehadiran masih belum disahkan.');
      reset(); setReload(value => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Simpanan gagal.'); }
    finally { setSaving(false); }
  }
  async function readExcel(file: File | undefined) {
    if (saving || readingFile || loading || loadError) return;
    setPreview([]); setMessage(''); setError(''); if (!file) return;
    setReadingFile(true);
    try {
      if (file.size > 2_000_000) throw new Error('Fail terlalu besar. Maksimum 2 MB.');
      const parsed = await parsePreregistrationExcel(await file.arrayBuffer(), file.name);
      const existing = new Set(rows.map(row => row.no_kp));
      if (parsed.some(row => existing.has(row.no_kp))) throw new Error('Fail mengandungi peserta yang sudah dipradaftar dalam sesi ini. Betulkan fail sebelum import.');
      setPreview(parsed);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Fail Excel tidak dapat dibaca.'); }
    finally { setReadingFile(false); }
  }
  async function downloadTemplate() {
    try {
      const template = await createPreregistrationExcelTemplate();
      downloadFile(new Blob([template], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Templat_Prapendaftaran.xlsx');
    } catch { setError('Templat Excel tidak dapat dimuat turun. Cuba lagi.'); }
  }
  async function importExcel() {
    if (!preview.length || saving || readingFile || loading || loadError) return;
    setSaving(true); setError(''); setMessage('');
    try {
      const { data, error } = await getBrowserSupabase().rpc('preregister_participants', { event_id: event.id, participants: preview });
      if (error) {
        const messages: Record<string, string> = {
          '23505': 'Peserta bertindih dengan rekod semasa. Tiada baris baharu diimport; semak semula fail.',
          '42501': 'Akses import ditolak. Log masuk semula sebagai pentadbir dan cuba lagi.',
          'PGRST202': 'Fungsi import belum tersedia. Pastikan migrasi prapendaftaran telah dipasang pada pangkalan data.',
          '22023': 'Maklumat Excel ditolak. Semak nama penuh, jawatan, kementerian/agensi, nombor kad pengenalan, nombor telefon bimbit dan no. meja dalam pratonton.',
        };
        throw new Error(messages[error.code] || 'Import belum dapat disahkan. Muat semula senarai sebelum mencuba semula.');
      }
      if (data !== preview.length) throw new Error('Import belum dapat disahkan. Muat semula senarai sebelum mencuba semula.');
      setMessage(`${data} peserta dipradaftar. Jumlah hadir tidak berubah.`); setPreview([]); setReload(value => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Import gagal.'); }
    finally { setSaving(false); }
  }
  async function exportReport(attendanceOnly = false) {
    if (loading || loadError || exporting) return;
    setExporting(true); setError('');
    try {
      const records = attendanceOnly ? participants.filter(row => row.attendance) : participants;
      const report = await createParticipantReportExcel(records.map(row => {
        const attended = row.attendance;
        return [attended?.nama_pegawai || row.nama_pegawai,attended?.bahagian_unit || row.bahagian_unit,attended?.emel || row.emel || '',attended ? 'Hadir' : 'Belum hadir',attended ? passportNumber(attended.no_pasport) : '',row.no_meja || '',attended ? `${formatDate(attended.waktu_hadir)} ${formatTime(attended.waktu_hadir,true)}` : ''];
      }), attendanceOnly);
      downloadFile(new Blob([report], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${attendanceOnly ? 'Laporan_Kehadiran' : 'Status_Peserta'}_${event.kod_sesi}.xlsx`);
    } catch { setError('Laporan Excel tidak dapat dimuat turun. Cuba lagi.'); }
    finally { setExporting(false); }
  }

  return <div className="space-y-6">
    <div className="grid gap-3 sm:grid-cols-3">{[['Dipradaftar', overview.registered], ['Telah hadir', overview.attended], ['Belum hadir', overview.pending]].map(([label, value]) => <div key={label} className="denim-stat"><p>{label}</p><strong>{loading || loadError ? '—' : value}</strong></div>)}</div>
    {!loading && !loadError && overview.legacy > 0 && <p className="text-xs leading-relaxed text-slate-500">Senarai turut menyertakan {overview.legacy} rekod kehadiran lama tanpa prapendaftaran. Kad dan laporan kehadiran tersedia bagi semua peserta hadir.</p>}
    {(error || loadError) && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error || loadError}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="denim-panel"><h2 className="mb-5 text-lg font-semibold">{editing ? 'Edit prapendaftaran' : 'Pradaftar peserta'}</h2>
        <form onSubmit={saveSingle}><fieldset disabled={saving || loading || readingFile || Boolean(loadError)} className="space-y-4">
          <div><label htmlFor="participant-name" className="mb-2 block text-sm">Nama penuh</label><input id="participant-name" className="registration-input" required maxLength={200} value={form.nama_pegawai} onChange={e => setForm({...form,nama_pegawai:e.target.value})} /></div>
          <div><label htmlFor="participant-job" className="mb-2 block text-sm">Jawatan (pilihan)</label><input id="participant-job" className="registration-input" maxLength={200} value={form.jawatan} onChange={e => setForm({...form,jawatan:e.target.value})} /></div>
          <div><label htmlFor="participant-ic" className="mb-2 block text-sm">Nombor kad pengenalan</label><input id="participant-ic" className="registration-input" autoComplete="off" inputMode="numeric" required maxLength={20} readOnly={currentAttended} value={form.no_kp} onChange={e => setForm({...form,no_kp:e.target.value})} /><p className="mt-2 text-xs text-slate-500">{currentAttended ? 'Identiti peserta yang hadir dikunci.' : '12 digit; sifar di hadapan dikekalkan.'}</p></div>
          <div><label htmlFor="participant-mobile" className="mb-2 block text-sm">No. telefon bimbit (pilihan)</label><input id="participant-mobile" className="registration-input" type="tel" maxLength={30} value={form.no_telefon_bimbit} onChange={e => setForm({...form,no_telefon_bimbit:e.target.value})} /></div>
          <div><label htmlFor="participant-unit" className="mb-2 block text-sm">Kementerian/Agensi (pilihan)</label><input id="participant-unit" className="registration-input" maxLength={200} value={form.bahagian_unit} onChange={e => setForm({...form,bahagian_unit:e.target.value})} /></div>
          <div><label htmlFor="participant-table" className="mb-2 block text-sm">No. meja (pilihan)</label><input id="participant-table" className="registration-input" maxLength={20} autoComplete="off" aria-describedby="participant-table-hint" value={form.no_meja} onChange={e => setForm({...form,no_meja:e.target.value})} /><p id="participant-table-hint" className="mt-2 text-xs text-slate-500">Ditetapkan oleh urus setia, contohnya 12, VIP 1 atau A3. Biarkan kosong jika tiada meja.{currentAttended ? ' Peserta telah hadir: perubahan dipaparkan terus pada tiket.' : ''}</p>{tableLimit && formSeats > tableLimit && <p role="status" className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Amaran: Meja {form.no_meja.trim()} akan mempunyai {formSeats} peserta (had {tableLimit}). Simpanan masih dibenarkan.</p>}</div>
          <div><label htmlFor="participant-email" className="mb-2 block text-sm">E-mel (pilihan)</label><input id="participant-email" className="registration-input" type="email" maxLength={254} value={form.emel} onChange={e => setForm({...form,emel:e.target.value})} /></div>
          <button className="primary-action w-full" disabled={saving}>{!editing && <Plus className="size-4" />}{saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Pradaftar peserta'}</button>
          {editing && <button type="button" className="secondary-action w-full" onClick={reset}>Batal edit</button>}
        </fieldset></form>
      </section>
      <section className="denim-panel"><h2 className="mb-3 text-lg font-semibold">Import Excel</h2><p className="mb-3 text-sm leading-relaxed text-slate-500">Import sehingga 1,000 peserta setiap fail (maksimum 2 MB). Semua baris disemak sebelum disimpan.</p><p className="mb-3 text-xs leading-relaxed text-slate-500">Format: XLSX, XLS, XLSM, XLSB, XLTX, XLTM, XLT, XLAM, XLA, XLM, XLW dan XML Excel. Helaian peserta dikenal pasti melalui header nama dan nombor kad pengenalan.</p><p className="mb-5 text-xs leading-relaxed text-slate-500">Lajur: NAMA PENUH, JAWATAN, KEMENTERIAN/AGENSI, NO. KAD PENGENALAN, NO. TELEFON BIMBIT, NO. MEJA. Hanya nama dan nombor kad pengenalan wajib. Jawatan, kementerian/agensi, telefon bimbit, e-mel dan no. meja boleh dibiarkan kosong. Susunan meja disediakan oleh urus setia dalam Excel; meja peserta disalin ke tiket semasa pengesahan kehadiran.</p>
        <div className="mb-5"><label htmlFor="table-limit" className="mb-2 block text-sm">Had peserta semeja (untuk amaran)</label><input id="table-limit" type="number" inputMode="numeric" min={1} max={1000} step={1} className="registration-input" style={{ maxWidth: '8rem' }} aria-describedby="table-limit-hint" value={tableLimitInput} onChange={e => updateTableLimit(e.target.value)} /><p id="table-limit-hint" className="mt-2 text-xs text-slate-500">{tableLimit ? 'Amaran dipaparkan jika meja melebihi had ini, termasuk peserta sedia ada dalam sesi. Import tidak disekat.' : 'Masukkan nombor bulat 1–1000 untuk menyemak meja.'}</p></div>
        <button type="button" className="secondary-action mb-5" onClick={() => void downloadTemplate()}><Download className="size-4" />Muat turun templat Excel</button>
        <label htmlFor="participant-excel" className="mb-2 flex items-center gap-2 text-sm"><FileUp className="size-4" />Pilih fail Excel</label><input id="participant-excel" type="file" accept={EXCEL_FILE_ACCEPT} className="block max-w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-3" disabled={saving || loading || readingFile || Boolean(loadError)} onChange={e => { void readExcel(e.target.files?.[0]); e.target.value = ''; }} />
        {readingFile && <p role="status" className="mt-4 text-sm">Menyemak fail…</p>}
        {preview.length > 0 && <div className="mt-5"><h3 className="mb-3 font-medium">Pratonton {preview.length} peserta</h3><ul className="divide-y divide-slate-100 text-xs">{preview.slice(0,8).map(row => <li key={row.no_kp} className="flex flex-wrap justify-between gap-2 py-2"><span>{row.nama_pegawai}{row.jawatan && <span className="ml-2 text-slate-500">{row.jawatan}</span>}{row.bahagian_unit && <span className="ml-2 text-slate-500">{row.bahagian_unit}</span>}{row.no_meja && <span className="ml-2 font-medium text-slate-700">Meja {row.no_meja}</span>}</span><span className="text-slate-500">{maskIdentity(row.no_kp)}</span></li>)}</ul>{preview.length > 8 && <p className="my-3 text-xs text-slate-500">Dan {preview.length - 8} peserta lagi.</p>}{previewOverfull.length > 0 && <div role="status" className="mt-4 rounded-lg bg-amber-50 p-4 text-xs leading-relaxed text-amber-900"><p className="font-semibold">Amaran: {previewOverfull.length} meja melebihi had {tableLimit} peserta (termasuk peserta sedia ada).</p><ul className="mt-2 list-disc space-y-1 pl-5">{previewOverfull.map(row => <li key={tableKey(row.table)}>Meja {row.table}: {row.count} peserta (had {tableLimit})</li>)}</ul><p className="mt-2">Import masih dibenarkan. Semak susunan meja dalam Excel jika ini tidak dijangka.</p></div>}<button type="button" className="primary-action mt-4 w-full" disabled={saving} onClick={importExcel}>{saving ? 'Mengimport…' : `Import ${preview.length} peserta`}</button><button type="button" className="secondary-action mt-2 w-full" disabled={saving} onClick={() => setPreview([])}>Batal import</button></div>}
        <p className="mt-5 text-xs leading-relaxed text-slate-500">Tetapkan lajur kad pengenalan, telefon bimbit dan no. meja sebagai teks supaya sifar di hadapan tidak hilang. Templat Excel telah menyediakan format teks untuk ketiga-tiganya. Hasil formula yang telah disimpan dalam fail diterima. Jika hasil formula belum tersedia, kira semula dan simpan fail dalam Excel, atau tampal sebagai nilai sebelum import. Fail dan nombor KP tidak disimpan pada storan pelayar.</p>
      </section>
    </div>
    <section id="participant-list" aria-labelledby="participant-list-title" className="denim-panel min-w-0 scroll-mt-6 overflow-hidden">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div><h2 id="participant-list-title" className="flex items-center gap-2 text-lg font-semibold"><Users className="size-5" />Senarai peserta & tindakan</h2><p className="mt-2 text-xs leading-relaxed text-slate-500">Edit prapendaftaran, buka kad, salin pautan atau jana semula kad sebagai PNG/PDF.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className="secondary-action disabled:opacity-50" disabled={loading || exporting || Boolean(loadError) || !participants.length} onClick={() => void exportReport()}><Download className="size-4" />Excel status (tanpa KP)</button><button type="button" className="secondary-action disabled:opacity-50" disabled={loading || exporting || Boolean(loadError) || !attendance.length} onClick={() => void exportReport(true)}><Download className="size-4" />Laporan Excel kehadiran</button></div>
      </div>
      <div className="mb-4 flex flex-wrap gap-3"><div className="relative min-w-0 flex-1"><label htmlFor="participant-search" className="sr-only">Cari nama, kementerian/agensi, e-mel, nombor KP, nombor peserta atau no. meja</label><Search className="absolute left-3 top-4 size-4 text-slate-400" /><input id="participant-search" type="search" className="registration-input" style={{ paddingLeft: '2.5rem' }} placeholder="Cari nama, kementerian/agensi, e-mel, KP, no. peserta, meja…" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} /></div><label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm">Status<select className="registration-input" style={{ width: 'auto', minWidth: '8rem' }} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Semua</option><option value="attended">Hadir</option><option value="pending">Belum hadir</option></select></label></div>
      <p role="status" className="mb-4 text-xs text-slate-500">{loading ? 'Memuatkan peserta…' : loadError ? 'Data peserta tidak tersedia' : `${visible.length} daripada ${participants.length} peserta`}</p>
      <p className="mb-4 text-xs leading-relaxed text-slate-500">Pengecualian cabutan bertuah: tandakan untuk mengecualikan peserta daripada cabutan bertuah. Secara lalai, peserta yang hadir layak menyertai cabutan.</p>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Jadual peserta dan tindakan" aria-busy={loading}><table className="w-full min-w-[76rem] text-left text-sm"><thead className="border-b border-slate-200 text-xs text-slate-500"><tr><th scope="col" className="py-3 pr-4">Nama / kementerian/agensi / e-mel</th><th scope="col" className="px-4 py-3 whitespace-nowrap">No. KP</th><th scope="col" className="px-4 py-3">Status / waktu hadir</th><th scope="col" className="whitespace-nowrap px-4 py-3">No. peserta</th><th scope="col" className="whitespace-nowrap px-4 py-3">No. meja</th><th scope="col" className="px-4 py-3">Pengecualian cabutan</th><th scope="col" className="px-4 py-3">Tindakan</th></tr></thead><tbody className="divide-y divide-slate-100">
        {!loading && !loadError && visible.map(row => <tr key={row.id}>
          <th scope="row" className="min-w-56 py-4 pr-4 font-normal"><strong className="block font-semibold">{row.nama_pegawai}</strong><span className="mt-1 block text-xs text-slate-500">{row.registration?.jawatan}</span><span className="mt-1 block text-xs text-slate-500">{row.registration?.no_telefon_bimbit}</span><span className="mt-1 block text-xs text-slate-500">{row.bahagian_unit}</span><span className="mt-1 block max-w-64 break-words text-xs text-slate-500">{row.emel || '—'}</span>{!row.registration && <span className="mt-2 block text-xs text-slate-400">Rekod kehadiran lama</span>}</th>
          <td className="px-4 py-4 whitespace-nowrap text-xs">{row.no_kp ? maskIdentity(row.no_kp) : '—'}</td>
          <td className="px-4 py-4 whitespace-nowrap"><span className={'inline-flex rounded-full px-2.5 py-1 text-xs font-medium ' + (row.attendance ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{row.attendance ? 'Hadir' : 'Belum hadir'}</span>{row.attendance && <span className="mt-2 block text-xs tabular-nums text-slate-500">{formatDate(row.attendance.waktu_hadir)}<br />{formatTime(row.attendance.waktu_hadir, true)}</span>}</td>
          <td className="px-4 py-4 tabular-nums">{passportNumber(row.no_pasport)}</td>
          <td className="px-4 py-4 whitespace-nowrap">{row.no_meja || '—'}</td>
          <td className="px-4 py-4"><ParticipantDrawExclusions eventId={event.id} participant={row} disabled={saving || readingFile || Boolean(loadError)} onSaved={value => {
            setRows(current => current.map(item => item.id === row.registration?.id ? { ...item, kecuali_cabutan_slot: value, kecuali_cabutan_utama: value } : item));
            setAttendance(current => current.map(item => item.id === row.attendance?.id ? { ...item, kecuali_cabutan_slot: value, kecuali_cabutan_utama: value } : item));
            setReload(current => current + 1);
          }} /></td>
          <td className="px-4 py-4"><div className="space-y-2">{row.registration && <button type="button" disabled={saving || readingFile} aria-label={`Edit ${row.nama_pegawai}`} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50" onClick={() => { const registration = row.registration!; setEditing(registration.id); setForm({...registration,bahagian_unit:registration.bahagian_unit || '',emel:registration.emel || '',jawatan:registration.jawatan || '',no_telefon_bimbit:registration.no_telefon_bimbit || '',no_meja:registration.no_meja || ''}); setError(''); setMessage(''); document.getElementById('participant-name')?.focus(); }}><Pencil className="size-3.5" />Edit peserta</button>}{row.attendance ? <AdminParticipantActions participant={row.attendance} onPreview={participant => setPassportPreview({ ...participant, perhimpunan: event })} /> : <p className="min-w-40 text-xs leading-relaxed text-slate-500">Kad tersedia selepas pengesahan kehadiran.</p>}</div></td>
        </tr>)}
        {(loading || loadError || !visible.length) && <tr><td colSpan={7} className="py-10 text-center text-slate-500">{loading ? 'Memuatkan peserta…' : loadError ? 'Data tidak tersedia' : 'Tiada peserta sepadan.'}</td></tr>}
      </tbody></table></div>
    </section>
    {passportPreview && <AdminPassportDialog data={passportPreview} onClose={() => setPassportPreview(null)} />}
  </div>;
}

export default function PreregistrationPage() {
  const [sessions,setSessions] = useState<Perhimpunan[]>([]);
  const [selected,setSelected] = useState('');
  const [error,setError] = useState('');
  useEffect(() => startPolling(() => loadAdminSessions(getBrowserSupabase()), data => {
    setSessions(data); setError('');
    const requested = new URLSearchParams(window.location.search).get('sesi');
    setSelected(current => data.some(event => event.id === current) ? current : (data.find(event => event.id === requested) || data.find(event => event.status_aktif) || data[0])?.id || '');
  }, () => setError('Senarai sesi tidak dapat dimuatkan.')), []);
  const event = sessions.find(item => item.id === selected);
  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6"><header className="flex flex-wrap items-center justify-between gap-4"><div><Link href="/admin" className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm"><ArrowLeft className="size-4" />Dashboard</Link><h1 className="text-3xl font-semibold tracking-tight">Pengurusan peserta</h1><p className="mt-2 text-sm text-slate-500">Daftar jemputan, semak kehadiran dan urus tiket peserta Majlis Pengiktirafan ARPA 2026.</p></div><div className="flex flex-wrap gap-2"><Link href="/admin/sesi-baru" className="secondary-action"><PlusCircle className="size-4" />Daftar sesi</Link><Link href="/admin/imbas" className="primary-action">Kaunter pengesahan</Link></div></header>
    <AdminModuleNav />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="denim-panel"><label htmlFor="prereg-session" className="mb-2 block text-sm">Sesi majlis</label><select id="prereg-session" className="registration-input" value={selected} onChange={e => setSelected(e.target.value)}>{!sessions.length && <option value="">Tiada sesi tersedia</option>}{sessions.map(item => <option key={item.id} value={item.id}>{item.tajuk} ({item.kod_sesi})</option>)}</select></div>
    {event && <ParticipantManager key={event.id} event={event} />}
  </main>;
}
