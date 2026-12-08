'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from './brand-logo';

const links = [
  { href: '/', label: 'Utama' },
  { href: '/atur-cara', label: 'Atur Cara' },
  { href: '/daftar', label: 'Sahkan Kehadiran' },
  { href: '/tayangan', label: 'Tayangan' },
  { href: '/admin', label: 'Admin' },
];

export function SiteNavbar() {
  const pathname = usePathname();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const open = openPath === pathname;

  function navigationLinks() {
    return links.map(({ href, label }) => {
      const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
      return (
        <Link key={href} href={href} onClick={() => setOpenPath(null)}
          aria-current={active ? 'page' : undefined}
          className={`flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#101e35] ${active ? 'bg-[#f6f3eb] text-[#101e35] underline decoration-[#987b3c] decoration-2 underline-offset-8' : 'text-[#626878] hover:bg-[#f6f3eb]'}`}>
          {label}
        </Link>
      );
    });
  }

  return (
    <header className="site-navbar bg-white text-[#18263b]" onKeyDown={event => { if (event.key === 'Escape') setOpenPath(null); }}>
      <nav aria-label="Navigasi utama" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex min-h-20 items-center justify-between gap-3">
          <Link href="/" onClick={() => setOpenPath(null)} className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-[#101e35]">
            <BrandLogo />
            <span className="navbar-wordmark" title="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026"><span>Majlis Pengiktirafan ARPA</span><small>Tahun 2026</small></span>
          </Link>
          <div className="hidden items-center gap-1 lg:flex">{navigationLinks()}</div>
          <button type="button" aria-label={open ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={open} aria-controls="mobile-navigation"
            onClick={() => setOpenPath(open ? null : pathname)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#ddd3b9] hover:bg-[#f6f3eb] focus-visible:outline-2 focus-visible:outline-[#101e35] lg:hidden">
            {open ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
          </button>
        </div>
        {open && <div id="mobile-navigation" className="grid gap-1 border-t border-[#ddd3b9] py-3 lg:hidden">{navigationLinks()}</div>}
      </nav>
    </header>
  );
}
