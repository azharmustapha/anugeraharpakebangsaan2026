import type { SupabaseClient } from '@supabase/supabase-js';
import type { CabutanPemenang, KehadiranPeserta, Perhimpunan, PendaftaranPeserta } from '../types/database';

export async function loadPreregistrations(client: SupabaseClient, eventId: string): Promise<PendaftaranPeserta[]> {
  const rows: PendaftaranPeserta[] = [];
  let cursor: string | undefined;
  for (;;) {
    let query = client.from('pendaftaran_peserta').select('*').eq('perhimpunan_id', eventId).order('id', { ascending: true }).limit(500);
    if (cursor) query = query.gt('id', cursor);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data as PendaftaranPeserta[]);
    if (data.length < 500) return rows.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai));
    cursor = data[data.length - 1].id;
  }
}

export async function loadAdminSessions(client: SupabaseClient): Promise<Perhimpunan[]> {
  const { data, error } = await client.from('perhimpunan').select('*').order('dicipta_pada', { ascending: false });
  if (error) throw error;
  return data as Perhimpunan[];
}

export async function loadAttendance(client: SupabaseClient, eventId: string, signal?: AbortSignal): Promise<KehadiranPeserta[]> {
  const rows: KehadiranPeserta[] = [];
  const pageSize = 500;
  let cursor: string | undefined;
  for (;;) {
    let query = client.from('kehadiran_peserta').select('*')
      .eq('perhimpunan_id', eventId).order('id', { ascending: true }).limit(pageSize);
    if (cursor) query = query.gt('id', cursor);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data as KehadiranPeserta[]);
    if (data.length < pageSize) return rows.sort((a, b) =>
      (b.waktu_hadir || '').localeCompare(a.waktu_hadir || '') || b.id.localeCompare(a.id));
    cursor = data[data.length - 1].id;
  }
}

export async function loadCabutanWinners(client: SupabaseClient, eventId: string, signal?: AbortSignal): Promise<CabutanPemenang[]> {
  const rows: CabutanPemenang[] = [];
  const pageSize = 500;
  let cursor: string | undefined;
  for (;;) {
    let query = client.from('cabutan_pemenang').select('*')
      .eq('perhimpunan_id', eventId).order('id', { ascending: true }).limit(pageSize);
    if (cursor) query = query.gt('id', cursor);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data as CabutanPemenang[]);
    if (data.length < pageSize) return rows.sort((a, b) =>
      b.dicipta_pada.localeCompare(a.dicipta_pada) || b.id.localeCompare(a.id));
    cursor = data[data.length - 1].id;
  }
}

// The main display needs only public-facing labels, never registration identity fields.
export async function loadDrawParticipants(client: SupabaseClient, eventId: string, signal?: AbortSignal): Promise<Pick<KehadiranPeserta, 'id' | 'no_pasport' | 'nama_pegawai' | 'bahagian_unit' | 'kecuali_cabutan_slot' | 'kecuali_cabutan_utama'>[]> {
  const rows: Pick<KehadiranPeserta, 'id' | 'no_pasport' | 'nama_pegawai' | 'bahagian_unit' | 'kecuali_cabutan_slot' | 'kecuali_cabutan_utama'>[] = [];
  let cursor: string | undefined;
  for (;;) {
    let query = client.from('kehadiran_peserta').select('id,no_pasport,nama_pegawai,bahagian_unit,kecuali_cabutan_slot,kecuali_cabutan_utama')
      .eq('perhimpunan_id', eventId).order('id', { ascending: true }).limit(500);
    if (cursor) query = query.gt('id', cursor);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
    cursor = data[data.length - 1].id;
  }
}
