import Link from 'next/link';
import { BrandLogo } from './brand-logo';
import { MusicWave } from './concert-artwork';

const footerLinks = [
  { href: '/', label: 'Utama' },
  { href: '/daftar', label: 'Sahkan Kehadiran' },
  { href: '/atur-cara', label: 'Atur Cara' },
  { href: '/tayangan', label: 'Tayangan' },
];

export function SiteFooter() {
  return (
    <footer className="site-footer" aria-label="Maklumat laman">
      <div className="footer-content">
        <div className="footer-brand">
          <Link href="/" className="footer-brand-link">
            <BrandLogo />
            <span>
              <span className="footer-brand-name">Urus Setia Majlis Pengiktirafan ARPA</span>
              <span className="footer-brand-subtitle">Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026</span>
            </span>
          </Link>
          <p className="footer-description">Menghargai pencapaian dan meraikan kecemerlangan. Sahkan kehadiran dan simpan kad digital anda.</p>
        </div>
        <nav className="footer-navigation" aria-labelledby="footer-navigation-title">
          <h2 id="footer-navigation-title">Pautan pantas</h2>
          <ul className="footer-links">
            {footerLinks.map(({ href, label }) => (
              <li key={href}><Link href={href}>{label}</Link></li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="footer-bottom">
        <div className="footer-bottom-content">
          <p>Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026 <MusicWave /></p>
          <p>Pengesahan kehadiran · Tiket digital · Cabutan bertuah</p>
        </div>
      </div>
    </footer>
  );
}
