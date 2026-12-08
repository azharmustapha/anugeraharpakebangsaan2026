import type { KehadiranPeserta, PendaftaranPeserta } from '../types/database';
import { formatDate, formatTime } from './date.ts';

export interface ParticipantRow {
  id: string;
  registration: PendaftaranPeserta | null;
  attendance: KehadiranPeserta | null;
  nama_pegawai: string;
  bahagian_unit: string;
  emel: string | null;
  no_kp: string | null;
  no_pasport?: number;
  /** The ticket's table once attended, otherwise the preregistered table. */
  no_meja: string | null;
}

export function buildParticipantList(registrations: PendaftaranPeserta[], attendance: KehadiranPeserta[]): ParticipantRow[] {
  const byRegistration = new Map(attendance.filter(row => row.pendaftaran_id).map(row => [row.pendaftaran_id, row]));
  const registrationIds = new Set(registrations.map(row => row.id));
  const rows: ParticipantRow[] = registrations.map(registration => {
    const attended = byRegistration.get(registration.id) || null;
    return { id: registration.id, registration, attendance: attended, nama_pegawai: registration.nama_pegawai,
      bahagian_unit: registration.bahagian_unit || '', emel: registration.emel, no_kp: registration.no_kp, no_pasport: attended?.no_pasport,
      no_meja: (attended ? attended.no_meja : registration.no_meja) ?? null };
  });
  for (const attended of attendance) {
    if (attended.pendaftaran_id && registrationIds.has(attended.pendaftaran_id)) continue;
    rows.push({ id: attended.id, registration: null, attendance: attended, nama_pegawai: attended.nama_pegawai,
      bahagian_unit: attended.bahagian_unit, emel: attended.emel || null, no_kp: null, no_pasport: attended.no_pasport, no_meja: attended.no_meja ?? null });
  }
  return rows.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai, 'ms'));
}

export function buildAdminOverview(registrations: PendaftaranPeserta[], attendance: KehadiranPeserta[]) {
  const participants = buildParticipantList(registrations, attendance);
  const checkedIn = participants.filter(row => row.registration && row.attendance).length;
  const divisions = new Map<string, { name: string; registered: number; attended: number }>();
  for (const row of participants) {
    const name = row.bahagian_unit.trim() || 'Tanpa kementerian/agensi';
    const group = divisions.get(name) || { name, registered: 0, attended: 0 };
    if (row.registration) group.registered++;
    if (row.attendance) group.attended++;
    divisions.set(name, group);
  }
  const hours = new Map<number, number>();
  for (const row of attendance) {
    const time = Date.parse(row.waktu_hadir);
    if (!Number.isFinite(time)) continue;
    const hour = Math.floor(time / 3_600_000) * 3_600_000;
    hours.set(hour, (hours.get(hour) || 0) + 1);
  }
  const multipleDays = new Set([...hours.keys()].map(hour => formatDate(new Date(hour)))).size > 1;
  return {
    registered: registrations.length, attended: attendance.length, checkedIn,
    pending: registrations.length - checkedIn, legacy: attendance.length - checkedIn,
    rate: registrations.length ? Math.round(checkedIn / registrations.length * 100) : null,
    divisions: [...divisions.values()].sort((a, b) => b.registered - a.registered || b.attended - a.attended || a.name.localeCompare(b.name, 'ms')),
    arrivals: [...hours].sort((a, b) => a[0] - b[0]).map(([hour, count]) => ({
      hour, count, label: `${multipleDays ? formatDate(new Date(hour)) + ' · ' : ''}${formatTime(new Date(hour))}`,
    })),
  };
}
