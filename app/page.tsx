'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowDown, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, ListOrdered, Loader2, MapPin, Award, ShieldCheck, TicketCheck, Users } from 'lucide-react';
import { useActiveAssembly } from '@/hooks/use-active-assembly';
import { isPassportToken } from '@/lib/attendance';
import { RegistrationForm } from '@/components/registration-form';
import { formatDate, formatTime } from '@/lib/date';
import styles from './home.module.css';

function subscribeStorage(notify: () => void) {
  window.addEventListener('storage', notify);
  return () => window.removeEventListener('storage', notify);
}

export default function HomePage() {
  const { event: session, count, loading, error } = useActiveAssembly();
  const token = useSyncExternalStore(subscribeStorage, () => {
    if (!session) return null;
    try {
      for (const prefix of ['kelab_jpa_kad_', 'brsa_pasport_']) {
        const saved = localStorage.getItem(`${prefix}${session.kod_sesi}`);
        if (saved && isPassportToken(saved)) return saved;
      }
      return null;
    } catch { return null; }
  }, () => null);

  return (
    <main className={styles.home}>
      <header className={styles.pageHeader}>
        <div><p className={styles.organizer}>Majlis penganugerahan rasmi</p><h1 id="home-title">Anugerah ARPA Kebangsaan 2026</h1></div>
        <div className={styles.headerActions}><span className={styles.status} data-active={Boolean(session) && !error} role="status"><span aria-hidden="true" />{loading ? 'Memuatkan sesi' : error ? 'Sambungan terganggu' : session ? 'Pengesahan dibuka' : 'Menunggu sesi aktif'}</span>{session && <a href="#pengesahan" className={styles.mobileShortcut}>{token ? 'Buka kad' : 'Sahkan hadir'}<ArrowDown aria-hidden="true" /></a>}</div>
      </header>
      <div className={styles.layout}>
        <section className={styles.event} aria-labelledby="home-title">
          <div className={styles.cover}>
            <Image src="/arpa-banner.svg" alt="Anugerah ARPA Kebangsaan 2026" width={2400} height={889} unoptimized preload className={styles.coverImage} />
          </div>
          <div className={styles.musicStrip}><span><Award aria-hidden="true" />Malam penghargaan dan kecemerlangan</span><span>Anugerah ARPA Kebangsaan 2026</span></div>
          <div className={styles.eventBody}>
            <dl className={styles.details}>
              <div><CalendarDays aria-hidden="true" /><div><dt>Tarikh majlis</dt><dd>{formatDate(session?.tarikh)}</dd></div></div>
              <div><Clock3 aria-hidden="true" /><div><dt>Masa mula</dt><dd>{formatTime(session?.masa_mula)}</dd></div></div>
              <div className={styles.venue}><MapPin aria-hidden="true" /><div><dt>Lokasi</dt><dd>{session?.lokasi || 'Akan dimaklumkan apabila sesi dibuka.'}</dd></div></div>
            </dl>
            <div className={styles.dressCode}><div className={styles.swatches} aria-hidden="true"><i /><i /></div><div><span>Kod pakaian</span><strong>Rujuk jemputan rasmi</strong></div><span className={styles.sessionCode}>{session?.kod_sesi || 'Anugerah ARPA Kebangsaan 2026'}</span></div>
          </div>
          <div className={styles.eventFooter}><div className={styles.attendance}><Users aria-hidden="true" /><strong>{loading || error ? '—' : count}</strong><span>peserta telah hadir</span></div><span className={styles.refresh}>Kemas kini setiap 10 saat</span></div>
        </section>
        <div className={styles.actions} id="pengesahan">
          {token ? <section className={styles.savedCard}><span className={styles.successIcon}><CheckCircle2 aria-hidden="true" /></span><p className={styles.savedLabel}>Kehadiran disahkan</p><h2>Tiket anda sudah sedia.</h2><p>Buka tiket digital untuk melihat nombor peserta dan kod QR anda. Simpan sebagai kenangan majlis.</p><Link href={`/kad/${encodeURIComponent(token)}`} className="primary-action w-full"><TicketCheck className="size-4" aria-hidden="true" />Buka tiket saya<ArrowUpRight className="size-4" aria-hidden="true" /></Link></section>
          : loading ? <section className={styles.loading} role="status"><Loader2 className="size-7 animate-spin" aria-hidden="true" /><p>Memuatkan maklumat majlis…</p></section>
          : <RegistrationForm key={session?.kod_sesi || 'closed'} session={session} sessionError={error || ''} appearance="home" />}
          <Link href="/atur-cara" className={styles.agenda}><span className={styles.agendaIcon}><ListOrdered aria-hidden="true" /></span><span><strong>Atur cara majlis</strong><span>Ikuti perjalanan majlis dan persembahan.</span></span><ArrowUpRight aria-hidden="true" /></Link>
          <div className={styles.privacy}><ShieldCheck aria-hidden="true" /><p>Untuk peserta yang telah dipradaftar. Nombor KP tidak dipaparkan pada tiket anda.</p></div>
        </div>
      </div>
      <div className={styles.steps} aria-label="Cara pengesahan kehadiran"><p><span>1</span>Masukkan nombor KP</p><i aria-hidden="true" /><p><span>2</span>Sahkan kehadiran</p><i aria-hidden="true" /><p><span>3</span>Simpan tiket digital</p></div>
    </main>
  );
}
