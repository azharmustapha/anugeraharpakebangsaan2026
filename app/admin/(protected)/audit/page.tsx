import Link from 'next/link';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { AdminModuleNav } from '@/components/admin-module-nav';
import { requireAdmin } from '@/lib/auth/admin';
import { createServerSupabase } from '@/lib/supabase/server';
import { auditModules, auditOperations, loadAuditTrail } from '@/lib/audit-trail';
import { formatDate, formatTime } from '@/lib/date';
import type { AuditEntry } from '@/types/database';

type Params = Record<string, string | string[] | undefined>;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  await requireAdmin();
  const params = await searchParams;
  const table = typeof params.modul === 'string' && Object.hasOwn(auditModules, params.modul) ? params.modul : '';
  const operation = typeof params.tindakan === 'string' && Object.hasOwn(auditOperations, params.tindakan) ? params.tindakan : '';
  const cursor = typeof params.sebelum === 'string' ? params.sebelum : '';
  const filters = new URLSearchParams();
  if (table) filters.set('modul', table);
  if (operation) filters.set('tindakan', operation);
  const refreshUrl = `/admin/audit?${filters}`;
  let rows: AuditEntry[] = [];
  let nextCursor: string | null = null;
  let failed = false;
  try {
    ({ rows, nextCursor } = await loadAuditTrail(await createServerSupabase(), { table, operation, cursor }));
  } catch { failed = true; }
  if (nextCursor) filters.set('sebelum', nextCursor);

  return <main className="min-h-[calc(100svh-8rem)] px-4 py-7 text-[#101e35] sm:px-6 lg:px-10 lg:py-10">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="mb-1.5 text-sm text-slate-500">Panel urus setia</p><h1 className="flex items-center gap-3 text-2xl font-bold sm:text-3xl"><ShieldCheck className="size-7" />Jejak Audit</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">Sejarah perubahan sesi, peserta, kehadiran, tentatif, cabutan dan akses pentadbir.</p></div>
        <Link href={refreshUrl} className="secondary-action"><RefreshCw className="size-4" />Muat semula</Link>
      </header>
      <AdminModuleNav />
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><ShieldCheck className="mt-0.5 size-5 shrink-0" /><div><p className="font-semibold">Rekod kekal · Paparan sahaja</p><p className="mt-1 leading-relaxed">Rekod dijana secara automatik dan tidak boleh diedit atau dipadam oleh pentadbir. Sejarah bermula selepas fungsi audit diaktifkan. Masa dipaparkan mengikut waktu Malaysia (MYT).</p></div></div>
      <form action="/admin/audit" method="get" className="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="min-w-48 flex-1"><label htmlFor="audit-module" className="mb-2 block text-sm font-semibold">Modul</label><select id="audit-module" name="modul" defaultValue={table} className="registration-input"><option value="">Semua modul</option>{Object.entries(auditModules).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="min-w-40 flex-1"><label htmlFor="audit-operation" className="mb-2 block text-sm font-semibold">Tindakan</label><select id="audit-operation" name="tindakan" defaultValue={operation} className="registration-input"><option value="">Semua tindakan</option>{Object.entries(auditOperations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <button type="submit" className="primary-action">Tapis rekod</button><Link href="/admin/audit" className="secondary-action">Set semula</Link>
      </form>
      {failed ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">Jejak audit tidak dapat dimuatkan. Semak sambungan, akses pentadbir dan pastikan migrasi audit telah digunakan. <Link href={refreshUrl} className="font-semibold underline">Cuba lagi</Link></p> : <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" aria-label="Sejarah audit">
        <div className="flex flex-wrap justify-between gap-2 p-5 text-sm"><h2 className="font-semibold">{cursor ? 'Rekod terdahulu' : 'Rekod terkini'}</h2><span className="text-slate-500">{rows.length} rekod · Maksimum 50 setiap halaman</span></div>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Jadual jejak audit"><table className="w-full min-w-[64rem] text-left text-sm"><thead className="border-y border-slate-200 bg-slate-50 text-xs text-slate-500"><tr>{['Masa (MYT)', 'Pengguna', 'Modul / rekod', 'Tindakan', 'Butiran'].map(label => <th key={label} scope="col" className="px-5 py-3">{label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.id} className="align-top">
            <td className="whitespace-nowrap px-5 py-4 text-xs tabular-nums"><time dateTime={row.occurred_at}>{formatDate(row.occurred_at)}<span className="mt-1 block text-slate-500">{formatTime(row.occurred_at, true)}</span></time></td>
            <td className="max-w-64 break-words px-5 py-4"><span className="font-semibold">{row.actor_email || (row.actor_id ? 'Pengguna berdaftar' : row.actor_role === 'anon' ? 'Peserta awam' : 'Sistem')}</span>{row.actor_id && <span className="mt-1 block font-mono text-[11px] text-slate-500">{row.actor_id}</span>}<span className="mt-1 block text-xs text-slate-500">{row.actor_role}</span></td>
            <td className="max-w-72 break-words px-5 py-4"><p className="font-semibold">{auditModules[row.table_name] || row.table_name}</p><p className="mt-1 text-xs text-slate-500">{row.record_label || row.record_id}</p></td>
            <td className="whitespace-nowrap px-5 py-4"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (row.operation === 'DELETE' ? 'bg-red-50 text-red-700' : row.operation === 'UPDATE' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-700')}>{auditOperations[row.operation]}</span></td>
            <td className="w-80 px-5 py-4"><details><summary className="cursor-pointer text-xs font-semibold underline underline-offset-4 focus-visible:outline-2">Lihat perubahan<span className="sr-only">: {row.record_label || row.record_id}</span></summary><div className="mt-3 space-y-3 text-xs text-slate-600"><p className="break-all">ID audit: {row.id}</p><p className="break-all">ID rekod: {row.record_id}</p>{row.event_id && <p className="break-all">ID sesi: {row.event_id}</p>}{([['Sebelum', row.before_data], ['Selepas', row.after_data]] as const).map(([label, data]) => <div key={label}><h3 className="mb-1 font-semibold">{label}</h3><pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 font-mono text-[11px]">{data ? JSON.stringify(data, null, 2) : 'Tiada'}</pre></div>)}<p>No. KP dan token pasport tidak disimpan dalam jejak audit.</p></div></details></td>
          </tr>)}{!rows.length && <tr><td colSpan={5} className="px-5 py-14 text-center text-slate-500">Tiada rekod audit untuk tapisan ini.</td></tr>}</tbody>
        </table></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 p-5"><Link href={refreshUrl} className="secondary-action">Rekod terkini</Link>{nextCursor && <Link href={`/admin/audit?${filters}`} className="primary-action">Rekod terdahulu →</Link>}</div>
      </section>}
    </div>
  </main>;
}
