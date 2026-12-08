import { CheckCircle2, Clock3, Users, UserRoundCheck } from 'lucide-react';
import { buildAdminOverview } from '@/lib/admin-overview';
import type { KehadiranPeserta, PendaftaranPeserta } from '@/types/database';

export function AdminOverview({ registrations, attendance, ready }: { registrations: PendaftaranPeserta[]; attendance: KehadiranPeserta[]; ready: boolean }) {
  const data = buildAdminOverview(registrations, attendance);
  const stats = [
    { label: 'Dipradaftar', value: data.registered, note: 'Jemputan dalam senarai', icon: Users },
    { label: 'Telah hadir', value: data.attended, note: 'Semua pengesahan kehadiran', icon: UserRoundCheck },
    { label: 'Belum hadir', value: data.pending, note: 'Jemputan menunggu pengesahan', icon: Clock3 },
    { label: 'Kadar kehadiran', value: data.rate === null ? '—' : `${data.rate}%`, note: 'Daripada peserta dipradaftar', icon: CheckCircle2 },
  ];
  const maxDivision = Math.max(1, ...data.divisions.map(row => Math.max(row.registered, row.attended)));
  const maxArrival = Math.max(1, ...data.arrivals.map(row => row.count));

  return <div className="space-y-5" aria-busy={!ready}>
    <section aria-label="Statistik peserta" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map(({ label, value, note, icon: Icon }, index) => <div key={label} className={'rounded-xl border p-4 sm:p-5 ' + (index === 1 ? 'border-[#101e35] bg-[#101e35] text-white' : 'border-slate-200 bg-white')}>
        <div className="flex items-start justify-between gap-2"><h2 className={'text-sm font-medium ' + (index === 1 ? 'text-slate-200' : 'text-slate-600')}>{label}</h2><Icon className="size-4 shrink-0 opacity-60" /></div>
        <p className="my-3 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{ready ? value : '—'}</p>
        <p className={'text-xs leading-relaxed ' + (index === 1 ? 'text-slate-300' : 'text-slate-500')}>{note}</p>
      </div>)}
    </section>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="division-chart-title">
        <h2 id="division-chart-title" className="text-lg font-semibold">Kehadiran mengikut kementerian/agensi</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">Perbandingan jemputan dan pegawai hadir bagi sesi dipilih.</p>
        <div className="mt-5 flex gap-5 text-xs text-slate-600"><span className="flex items-center gap-2"><i aria-hidden="true" className="size-2.5 rounded-sm bg-[#ddd3b9]" />Dipradaftar</span><span className="flex items-center gap-2"><i aria-hidden="true" className="size-2.5 rounded-sm bg-[#101e35]" />Hadir</span></div>
        {!ready ? <p className="py-12 text-center text-sm text-slate-500">Statistik belum tersedia.</p> : !data.divisions.length ? <p className="py-12 text-center text-sm text-slate-500">Daftar peserta untuk melihat pecahan kementerian/agensi.</p> : <ul className="mt-5 max-h-96 space-y-5 overflow-y-auto pr-2">
          {data.divisions.map(row => <li key={row.name}>
            <div className="mb-2 flex items-start justify-between gap-4 text-xs"><span className="break-words font-medium">{row.name}</span><span className="shrink-0 tabular-nums text-slate-500">{row.attended} hadir / {row.registered} dipradaftar</span></div>
            <div aria-hidden="true" className="space-y-1"><div className="h-2 rounded-r bg-[#ddd3b9]" style={{ width: `${row.registered / maxDivision * 100}%` }} /><div className="h-2 rounded-r bg-[#101e35]" style={{ width: `${row.attended / maxDivision * 100}%` }} /></div>
          </li>)}
        </ul>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="status-chart-title">
        <h2 id="status-chart-title" className="text-lg font-semibold">Status jemputan</h2>
        <p className="mt-1 text-xs text-slate-500">Pengesahan peserta yang telah dipradaftar.</p>
        <div className="my-7 flex justify-center"><div aria-hidden="true" className="flex size-40 items-center justify-center rounded-full" style={{ background: `conic-gradient(#101e35 0 ${ready ? data.rate || 0 : 0}%, #e2e8f0 0 100%)` }}><div className="flex size-28 flex-col items-center justify-center rounded-full bg-white"><strong className="text-3xl font-semibold tabular-nums">{ready && data.rate !== null ? `${data.rate}%` : '—'}</strong><span className="mt-1 text-xs text-slate-500">telah hadir</span></div></div></div>
        <dl className="space-y-3 text-sm"><div className="flex justify-between gap-3"><dt className="flex items-center gap-2"><span aria-hidden="true" className="size-2 rounded-full bg-[#101e35]" />Telah hadir</dt><dd className="font-semibold tabular-nums">{ready ? data.checkedIn : '—'}</dd></div><div className="flex justify-between gap-3"><dt className="flex items-center gap-2"><span aria-hidden="true" className="size-2 rounded-full bg-slate-200" />Belum hadir</dt><dd className="font-semibold tabular-nums">{ready ? data.pending : '—'}</dd></div></dl>
        {ready && data.legacy > 0 && <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">{data.legacy} rekod kehadiran lama tanpa prapendaftaran disertakan dalam jumlah hadir dan carta kementerian/agensi, serta dikecualikan daripada kadar jemputan.</p>}
        {ready && !data.registered && <p className="mt-5 text-xs leading-relaxed text-slate-500">Kadar kehadiran tersedia selepas peserta dipradaftar.</p>}
      </section>
    </div>
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="arrival-chart-title">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 id="arrival-chart-title" className="text-lg font-semibold">Aliran ketibaan peserta</h2><p className="mt-1 text-xs text-slate-500">Bilangan pengesahan setiap jam · Waktu Malaysia</p></div><span className="text-xs text-slate-500">{ready ? `${data.attended} kehadiran` : 'Statistik belum tersedia'}</span></div>
      {!ready || !data.arrivals.length ? <p className="py-14 text-center text-sm text-slate-500">{ready ? 'Carta akan dipaparkan selepas pengesahan kehadiran pertama.' : 'Statistik belum tersedia.'}</p> : <div className="mt-6 overflow-x-auto"><ol className="flex min-w-full items-end gap-3 border-b border-slate-200 pb-2">
        {data.arrivals.map(row => <li key={row.hour} className="min-w-20 flex-1 text-center sm:min-w-24"><div className="flex h-40 flex-col justify-end"><span className="mb-2 text-xs font-semibold tabular-nums">{row.count}</span><div aria-hidden="true" className="mx-auto w-full max-w-16 rounded-t bg-[#987b3c]" style={{ height: `${row.count / maxArrival * 112}px` }} /></div><span className="mt-3 block px-1 text-xs leading-relaxed tabular-nums text-slate-500">{row.label}</span><span className="sr-only">: {row.count} peserta hadir</span></li>)}
      </ol></div>}
    </section>
  </div>;
}
