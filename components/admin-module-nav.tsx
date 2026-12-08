'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUpRight, ChevronDown, CircleUser, Ellipsis, Gift, LayoutDashboard, ListOrdered, LogOut, Map as MapIcon, PlusCircle, ScanLine, ShieldCheck, Tv, Users } from 'lucide-react';
import { useAdminIdentity } from './admin-identity';

const modules = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/peserta', label: 'Peserta', icon: Users },
  { href: '/admin/tentatif', label: 'Urus tentatif', icon: ListOrdered },
];

// Ordered by importance for urus setia on the day of the event.
const moreLinks = [
  { href: '/admin/sesi-baru', label: 'Daftar sesi', icon: PlusCircle },
  { href: '/admin/imbas', label: 'Sahkan kehadiran', icon: ScanLine },
  { href: '/admin/cabutan', label: 'Cabutan bertuah', icon: Gift },
  { href: '/admin/pelan', label: 'Pelan dewan', icon: MapIcon },
  { href: '/tayangan', label: 'Skrin projektor', icon: Tv },
  { href: '/admin/audit', label: 'Jejak audit', icon: ShieldCheck },
];

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101e35]';
const tileBase = `flex min-h-14 w-full items-center gap-2 rounded-xl border px-3 py-3 text-left text-xs font-semibold transition-colors ${focusRing} `;
const tileActive = 'border-[#101e35] bg-[#101e35] text-white';

export function AdminModuleNav() {
  const pathname = usePathname();
  return <nav aria-label="Modul pentadbiran" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
    {modules.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}
      className={tileBase + (pathname === href ? tileActive : 'border-slate-200 bg-white text-[#101e35] hover:border-[#987b3c] hover:bg-[#f6f3eb]')}>
      <Icon className="size-4 shrink-0" />{label}<ArrowUpRight className="ml-auto size-3.5 shrink-0 opacity-60" />
    </Link>)}
    <MoreMenu pathname={pathname} />
    <AccountMenu />
  </nav>;
}

function useDropdown() {
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!containerRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const triggerProps = { ref: buttonRef, type: 'button' as const, 'aria-haspopup': true, 'aria-expanded': open, 'aria-controls': menuId, onClick: () => setOpen(value => !value) };
  return { menuId, containerRef, open, setOpen, triggerProps };
}

const panelClass = 'absolute right-0 z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg';

function MoreMenu({ pathname }: { pathname: string }) {
  const { menuId, containerRef, open, setOpen, triggerProps } = useDropdown();
  const activeInMenu = moreLinks.some(link => link.href === pathname);
  return <div ref={containerRef} className="relative">
    <button {...triggerProps} className={tileBase + (activeInMenu ? tileActive : 'border-slate-200 bg-white text-[#101e35] hover:border-[#987b3c] hover:bg-[#f6f3eb]')}>
      <Ellipsis className="size-4 shrink-0" />Menu lain<ChevronDown className={'ml-auto size-3.5 shrink-0 opacity-70 transition-transform ' + (open ? 'rotate-180' : '')} />
    </button>
    {open && <ul id={menuId} className={panelClass}>
      {moreLinks.map(({ href, label, icon: Icon }) => <li key={href}>
        <Link href={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => setOpen(false)}
          className={`flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium transition-colors ${focusRing} ` + (pathname === href ? 'bg-[#101e35] text-white' : 'text-[#101e35] hover:bg-[#f6f3eb]')}>
          <Icon className="size-4 shrink-0" />{label}
        </Link>
      </li>)}
    </ul>}
  </div>;
}

function AccountMenu() {
  const router = useRouter();
  const { displayName } = useAdminIdentity();
  const { menuId, containerRef, open, triggerProps } = useDropdown();
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');

  async function logout() {
    setLoggingOut(true); setError('');
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
      if (!response.ok && response.headers.get('x-local-logout') !== 'complete') throw new Error('Logout failed');
      router.replace('/admin/login'); router.refresh();
    } catch { setError('Log keluar gagal. Sila cuba lagi.'); setLoggingOut(false); }
  }

  return <div ref={containerRef} className="relative col-span-2 sm:col-span-1">
    <button {...triggerProps} title={displayName} className={tileBase + 'border-[#987b3c] bg-[#f6f3eb] text-[#101e35] hover:bg-[#efe8d8]'}>
      <CircleUser className="size-4 shrink-0" /><span className="truncate">{displayName}</span><ChevronDown className={'ml-auto size-3.5 shrink-0 opacity-70 transition-transform ' + (open ? 'rotate-180' : '')} />
    </button>
    {open && <div id={menuId} className={panelClass}>
      <p className="truncate px-4 pb-2 pt-1 text-xs text-slate-500">Log masuk sebagai <span className="font-semibold text-[#101e35]">{displayName}</span></p>
      <div className="border-t border-slate-100 pt-1.5">
        <button type="button" onClick={logout} disabled={loggingOut}
          className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-[#783c42] transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#783c42] disabled:cursor-wait disabled:opacity-50">
          <LogOut className="size-4 shrink-0" />{loggingOut ? 'Sedang log keluar…' : 'Log keluar'}
        </button>
        {error && <p role="alert" className="px-4 pb-2 text-xs text-red-700">{error}</p>}
      </div>
    </div>}
  </div>;
}
