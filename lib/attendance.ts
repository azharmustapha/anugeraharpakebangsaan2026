import type { KehadiranPeserta } from '../types/database';

export function filterAttendance<T extends Pick<KehadiranPeserta, 'nama_pegawai' | 'bahagian_unit' | 'emel' | 'no_pasport'>>(rows: T[], query: string): T[] {
  const search = query.trim().toLocaleLowerCase('ms');
  if (!search) return rows;
  return rows.filter(row => [row.nama_pegawai, row.bahagian_unit, row.emel, row.no_pasport]
    .some(value => value != null && String(value).toLocaleLowerCase('ms').includes(search)));
}

export function isPassportToken(value: string): boolean {
  return /^PAS-(?:[A-F0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value);
}

/** Ticket label for a secretariat table value, or null when no table is assigned. */
export function tableLabel(value: string | null | undefined): string | null {
  const table = typeof value === 'string' ? value.trim() : '';
  if (!table) return null;
  return /^meja\b/i.test(table) ? table : `Meja ${table}`;
}

export function passportNumber(value: number | undefined): string {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? String(value) : '—';
}

export function forgetMissingPassport(
  storage: Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>,
  token: string,
  response: { data: unknown; error: unknown },
): boolean {
  // A successful null response confirms absence; a connection error does not.
  if (response.error || response.data !== null) return false;
  try {
    const matches: string[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if ((key?.startsWith('brsa_pasport_') || key?.startsWith('kelab_jpa_kad_')) && storage.getItem(key) === token) matches.push(key);
    }
    matches.forEach(key => storage.removeItem(key));
    return matches.length > 0;
  } catch { return false; }
}
