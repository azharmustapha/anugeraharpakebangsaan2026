'use client';

import { useState, type FormEvent } from 'react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { SeatingFields } from '@/components/seating-fields';
import { TimeInput } from '@/components/time-input';
import { toTimeInput } from '@/lib/date';
import type { Perhimpunan } from '@/types/database';

export function SessionEditor({ session, onSaved }: { session: Perhimpunan; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState(session.tajuk);
  const [theme, setTheme] = useState(session.tema === '/metamorfosis.png' ? 'Anugerah ARPA Kebangsaan 2026' : session.tema || 'Anugerah ARPA Kebangsaan 2026');
  const [date, setDate] = useState(session.tarikh);
  const [time, setTime] = useState(toTimeInput(session.masa_mula));
  const [venue, setVenue] = useState(session.lokasi);
  const [tables, setTables] = useState(String(session.jumlah_meja ?? ''));
  const [seats, setSeats] = useState(String(session.peserta_semeja ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setError(''); setSaved(false); setBusy(true);
    try {
      const { error } = await getBrowserSupabase().rpc('update_event_with_seating', {
        table_count: Number(tables), seats_per_table: Number(seats),
        event_id: session.id, event_title: title.trim(), event_theme: theme.trim(), event_date: date, start_time: time, venue: venue.trim(),
      });
      if (error?.code === '22023') throw new Error('Semak maklumat sesi dan kapasiti meja. Kapasiti mesti mencukupi dan meja peserta sedia ada tidak boleh diubah.');
      if (error) throw new Error('Maklumat sesi belum dapat dikemas kini. Semak medan, migrasi dan akses pentadbir.');
      await onSaved(); setSaved(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Simpanan gagal.'); }
    finally { setBusy(false); }
  }
  return <details className="mt-4 border-t border-slate-200 pt-4"><summary className="min-h-11 cursor-pointer text-sm font-semibold">Edit maklumat sesi dan penganjur</summary><form onSubmit={save} className="mt-4"><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
    <div className="sm:col-span-2"><label htmlFor="edit-event-title" className="mb-2 block text-xs">Tajuk majlis</label><input id="edit-event-title" required maxLength={200} className="registration-input" value={title} onChange={e => setTitle(e.target.value)} /></div>
    <div className="sm:col-span-2"><label htmlFor="edit-event-theme" className="mb-2 block text-xs">Tema</label><input id="edit-event-theme" maxLength={500} className="registration-input" value={theme} onChange={e => setTheme(e.target.value)} /></div>
    <div><label htmlFor="edit-event-date" className="mb-2 block text-xs">Tarikh</label><input id="edit-event-date" type="date" required className="registration-input" value={date} onChange={e => setDate(e.target.value)} /></div>
    <div><label htmlFor="edit-event-time" className="mb-2 block text-xs">Masa mula</label><TimeInput id="edit-event-time" required value={time} onChange={setTime} /></div>
    <div className="sm:col-span-2"><label htmlFor="edit-event-venue" className="mb-2 block text-xs">Lokasi</label><input id="edit-event-venue" required maxLength={200} className="registration-input" value={venue} onChange={e => setVenue(e.target.value)} /></div>
    <SeatingFields tables={tables} seats={seats} onTablesChange={setTables} onSeatsChange={setSeats} />
    <p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">Simpanan ini mengemas kini maklumat sesi Anugerah ARPA. Kod sesi, status aktif dan rekod peserta dikekalkan.</p>
    <button className="primary-action sm:col-span-2">{busy ? 'Menyimpan…' : 'Simpan maklumat sesi'}</button>
  </fieldset>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}{saved && <p role="status" className="mt-3 text-sm text-emerald-700">Maklumat sesi dikemas kini.</p>}</form></details>;
}
