'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Gift, LayoutDashboard, ListOrdered, LogOut, Map as MapIcon, ScanLine, ShieldCheck, Tv, Users } from 'lucide-react';

const modules = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/peserta', label: 'Peserta', icon: Users },
  { href: '/admin/imbas', label: 'Sahkan kehadiran', icon: ScanLine },
  { href: '/admin/tentatif', label: 'Urus tentatif', icon: ListOrdered },
  { href: '/admin/pelan', label: 'Pelan dewan', icon: MapIcon },
  { href: '/admin/cabutan', label: 'Cabutan bertuah', icon: Gift },
  { href: '/admin/audit', label: 'Jejak audit', icon: ShieldCheck },
  { href: '/tayangan', label: 'Skrin projektor', icon: Tv },
];

export function AdminModuleNav({ onLogout, loggingOut = false }: { onLogout?: () => void; loggingOut?: boolean }) {
  const pathname = usePathname();
  return <nav aria-label="Modul pentadbiran" className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
    {modules.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
      className={'group flex min-h-14 items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101e35] ' + (pathname === href ? 'border-[#101e35] bg-[#101e35] text-white' : 'border-slate-200 bg-white text-[#101e35] hover:border-[#987b3c] hover:bg-[#f6f3eb]')}>
      <Icon className="size-4 shrink-0" />{label}<ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-60" />
    </Link>)}
    {onLogout && <button type="button" onClick={onLogout} disabled={loggingOut}
      className="flex min-h-14 items-center gap-2 rounded-xl border border-[#783c42] bg-[#783c42] px-3 py-3 text-left text-xs font-semibold text-white transition-colors hover:border-[#612e34] hover:bg-[#612e34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#783c42] disabled:cursor-wait disabled:opacity-50">
      <LogOut className="size-4 shrink-0" />{loggingOut ? 'Sedang log keluar…' : 'Log keluar'}
    </button>}
  </nav>;
}
