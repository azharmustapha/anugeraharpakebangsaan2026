// Advisory seating checks for the secretariat's manual table plan. Warnings only:
// the database deliberately enforces no table capacity.

export const DEFAULT_TABLE_LIMIT = 10;
export const TABLE_LIMIT_STORAGE_KEY = 'arpa_had_peserta_semeja';

/** Matching key for a table label: case-insensitive, whitespace-collapsed. Null when empty. */
export function tableKey(value: string | null | undefined): string | null {
  const key = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ms') : '';
  return key || null;
}

/** A valid per-table limit (whole number 1–1000), or null. */
export function parseTableLimit(value: string | number | null | undefined): number | null {
  const text = typeof value === 'number' ? String(value) : (value ?? '').trim();
  if (!/^\d{1,4}$/.test(text)) return null;
  const limit = Number(text);
  return limit >= 1 && limit <= 1000 ? limit : null;
}

export interface OverfullTable { table: string; count: number }

/** Tables with more participants than the limit, in natural table order. */
export function overfullTables(rows: { no_meja?: string | null }[], limit: number): OverfullTable[] {
  const groups = new Map<string, OverfullTable>();
  for (const row of rows) {
    const key = tableKey(row.no_meja);
    if (!key) continue;
    const group = groups.get(key) || { table: row.no_meja!.trim().replace(/\s+/g, ' '), count: 0 };
    group.count++;
    groups.set(key, group);
  }
  return [...groups.values()].filter(group => group.count > limit)
    .sort((a, b) => a.table.localeCompare(b.table, 'ms', { numeric: true, sensitivity: 'base' }));
}

/** Participants at a table after saving one participant there (the edited record counted once). */
export function seatsAfterSave(rows: { id: string; no_meja?: string | null }[], table: string | null | undefined, editingId: string | null): number {
  const key = tableKey(table);
  if (!key) return 0;
  return rows.filter(row => row.id !== editingId && tableKey(row.no_meja) === key).length + 1;
}
