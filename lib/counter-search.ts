import type { ParticipantRow } from './admin-overview.ts';

export type CounterQuery = { mode: 'ic' | 'name'; value: string } | null;

/** Digits (with optional - or spaces) are an IC search; anything else is a name search. */
export function parseCounterQuery(input: string): CounterQuery {
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text) return null;
  if (/^[\d\s-]+$/.test(text)) {
    const digits = text.replace(/\D/g, '');
    return digits.length >= 4 ? { mode: 'ic', value: digits } : null;
  }
  return text.length >= 2 ? { mode: 'name', value: text.toLocaleUpperCase('ms') } : null;
}

const rank = (row: ParticipantRow, query: NonNullable<CounterQuery>) =>
  query.mode === 'ic' ? (row.no_kp === query.value ? 0 : row.no_kp?.endsWith(query.value) ? 1 : 2)
    : (row.nama_pegawai.toLocaleUpperCase('ms').startsWith(query.value) ? 0 : 1);

/**
 * Counter lookup. An IC search matches a full IC, its last digits or any part of it.
 * A name search needs every word somewhere in the name, in any order.
 */
export function searchCounter(rows: ParticipantRow[], query: CounterQuery, limit = 25): ParticipantRow[] {
  if (!query) return [];
  const words = query.mode === 'name' ? query.value.split(' ') : [];
  return rows.filter(row => query.mode === 'ic'
    ? Boolean(row.no_kp?.includes(query.value))
    : words.every(word => row.nama_pegawai.toLocaleUpperCase('ms').includes(word)))
    .sort((a, b) => rank(a, query) - rank(b, query) || a.nama_pegawai.localeCompare(b.nama_pegawai, 'ms'))
    .slice(0, limit);
}
