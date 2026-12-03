import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuditEntry } from '../types/database';

export const auditModules: Record<string, string> = {
  perhimpunan: 'Sesi perhimpunan',
  pendaftaran_peserta: 'Prapendaftaran peserta',
  kehadiran_peserta: 'Kehadiran peserta',
  atur_cara: 'Tentatif majlis',
  cabutan_pemenang: 'Cabutan bertuah',
  admin_users: 'Akses pentadbir',
};
export const auditOperations: Record<string, string> = {
  INSERT: 'Tambah', UPDATE: 'Kemas kini', DELETE: 'Padam',
};

export interface AuditFilters { table?: string; operation?: string; cursor?: string }

export async function loadAuditTrail(client: SupabaseClient, filters: AuditFilters = {}): Promise<{ rows: AuditEntry[]; nextCursor: string | null }> {
  let query = client.from('audit_trail').select('*')
    .order('occurred_at', { ascending: false }).order('id', { ascending: false }).limit(51);
  if (filters.table && Object.hasOwn(auditModules, filters.table)) query = query.eq('table_name', filters.table);
  if (filters.operation && Object.hasOwn(auditOperations, filters.operation)) query = query.eq('operation', filters.operation);
  // Preserve PostgreSQL microseconds: converting the cursor to a JS Date loses
  // precision and can skip entries. Strictly validate before using an OR filter.
  const cursor = filters.cursor?.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2}))\|([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i);
  if (cursor && Number.isFinite(Date.parse(cursor[1]))) {
    const [, time, id] = cursor;
    query = query.or(`occurred_at.lt.${time},and(occurred_at.eq.${time},id.lt.${id})`);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data as AuditEntry[]).slice(0, 50);
  const last = rows.at(-1);
  return { rows, nextCursor: data.length > 50 && last ? `${last.occurred_at}|${last.id}` : null };
}
