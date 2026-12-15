'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, TicketCheck, X } from 'lucide-react';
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

  function navigationLinks(mobile = false) {
    return links.map(({ href, label }) => {
      const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
      const cta = href === '/daftar';
      return (
        <Link key={href} href={href} onClick={() => setOpenPath(null)}
          aria-current={active ? 'page' : undefined}
          className={cta ? 'kv-nav-cta' : 'kv-nav-link'} data-mobile={mobile || undefined}>
          {cta && <TicketCheck aria-hidden="true" size={16} />}
          {label}
        </Link>
      );
    });
  }

  const desktopLinks = navigationLinks();
  const cta = desktopLinks.find(link => link.key === '/daftar');

  return (
    <header className="site-navbar kv-nav" onKeyDown={event => { if (event.key === 'Escape') setOpenPath(null); }}>
      <nav aria-label="Navigasi utama" className="kv-nav-inner">
        <Link href="/" onClick={() => setOpenPath(null)} className="kv-nav-brand" title="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026">
          <BrandLogo />
          <span className="kv-nav-divider" aria-hidden="true" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/arpa-logo-r.webp" alt="" aria-hidden="true" className="kv-nav-r" width={640} height={666} />
          <span className="navbar-wordmark kv-nav-wordmark"><span>Majlis Pengiktirafan ARPA</span><small><span className="kv-nav-long">Agenda Reformasi Perkhidmatan Awam · </span><span className="kv-nav-short">Tahun </span>2026</small></span>
        </Link>
        <div className="kv-nav-desktop">
          <div className="kv-nav-pill">{desktopLinks.filter(link => link.key !== '/daftar')}</div>
          {cta}
        </div>
        <button type="button" aria-label={open ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
          aria-expanded={open} aria-controls="mobile-navigation"
          onClick={() => setOpenPath(open ? null : pathname)} className="kv-nav-toggle">
          {open ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
        </button>
      </nav>
      {open && <div id="mobile-navigation" className="kv-nav-mobile">{navigationLinks(true)}</div>}
    </header>
  );
}
