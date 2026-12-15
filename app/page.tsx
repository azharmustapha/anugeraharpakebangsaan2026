'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowDown, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, ListOrdered, Loader2, MapPin, ShieldCheck, TicketCheck, Users } from 'lucide-react';
import { useActiveAssembly } from '@/hooks/use-active-assembly';
import { isPassportToken } from '@/lib/attendance';
import { RegistrationForm } from '@/components/registration-form';
import { LongSleeveShirt } from '@/components/long-sleeve-shirt-icon';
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
    <main className={`${styles.home} ceremony-home`}>
      <section className={styles.hero} aria-labelledby="home-title">
        <Image src="/arpa-kv-bg.webp" alt="" fill preload sizes="100vw" className={styles.backdrop} />
        <div className={styles.heroInner}>
          <div className={styles.introduction}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/arpa-kv-logo.webp" alt="" aria-hidden="true" className={styles.kvLogo} width={325} height={340} />
            <p className={styles.invitation}>Agenda Reformasi Perkhidmatan Awam (ARPA)</p>
            <h1 id="home-title" aria-label="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026">Majlis Pengiktirafan<br />ARPA Tahun 2026</h1>
            <div className={styles.goldRule} aria-hidden="true"><span />✦<span /></div>
            <p className={styles.lead}>Mempercepat Pelaksanaan,<br />Menyemarak Reformasi.</p>
            <p className={styles.welcome}>Selamat datang ke Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026. Kehadiran dan kebersamaan para jemputan menyerikan majlis.</p>
            <a href="#pengesahan" className={styles.heroAction}>{token ? 'Buka kad kehadiran' : 'Pengesahan kehadiran'}<ArrowDown aria-hidden="true" /></a>
            <div className={styles.dressCode}><LongSleeveShirt aria-hidden="true" /><span>Kod pakaian<strong>Batik Malaysia</strong></span><span className={styles.dressNote}>Identiti warisan.<br />Keanggunan majlis.</span></div>
          </div>

          <div className={styles.actions} id="pengesahan">
            {token ? <section className={styles.savedCard}><CheckCircle2 className={styles.successIcon} aria-hidden="true" /><p>Kehadiran disahkan</p><h2>Kad anda sudah tersedia.</h2><p>Buka kad digital untuk melihat nombor peserta dan kod QR anda.</p><Link href={`/kad/${encodeURIComponent(token)}`} className="primary-action w-full"><TicketCheck className="size-4" aria-hidden="true" />Buka kad saya<ArrowUpRight className="size-4" aria-hidden="true" /></Link></section>
              : loading ? <section className={styles.loading} role="status"><Loader2 className="size-7 animate-spin" aria-hidden="true" /><p>Memuatkan maklumat majlis…</p></section>
                : <RegistrationForm key={session?.kod_sesi || 'closed'} session={session} sessionError={error || ''} appearance="home" />}
            <p className={styles.privacy}><ShieldCheck aria-hidden="true" />Nombor KP anda tidak dipaparkan pada kad digital.</p>
          </div>
        </div>
        <div className={styles.heroFoot}><span>Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026</span><span className={styles.status} data-active={Boolean(session) && !error} role="status"><i aria-hidden="true" />{loading ? 'Memuatkan sesi' : error ? 'Sambungan terganggu' : session ? 'Pengesahan kehadiran dibuka' : 'Pengesahan akan dibuka oleh urus setia'}</span></div>
      </section>

      <section className={styles.eventSection} aria-labelledby="event-details-title">
        <div className={styles.sectionHeading}><div><p>Untuk makluman para jemputan</p><h2 id="event-details-title">Butiran majlis</h2></div><Link href="/atur-cara">Lihat atur cara<ListOrdered aria-hidden="true" /></Link></div>
        <dl className={styles.details}>
          <div><CalendarDays aria-hidden="true" /><dt>Tarikh</dt><dd>{session ? formatDate(session.tarikh) : 'Akan dimaklumkan'}</dd></div>
          <div><Clock3 aria-hidden="true" /><dt>Masa</dt><dd>{session ? formatTime(session.masa_mula) : 'Akan dimaklumkan'}</dd></div>
          <div><MapPin aria-hidden="true" /><dt>Tempat</dt><dd>{session?.lokasi || 'Akan dimaklumkan'}</dd></div>
          <div><LongSleeveShirt aria-hidden="true" /><dt>Kod pakaian</dt><dd>Batik Malaysia</dd></div>
        </dl>
        <div className={styles.detailsFooter}><p><Users aria-hidden="true" /><strong>{session && !error && !loading ? count : '—'}</strong> peserta telah hadir</p><span>{session?.kod_sesi || 'Maklumat rasmi akan dikemas kini oleh urus setia.'}</span></div>
      </section>

      <section className={styles.guestGuide} aria-labelledby="guest-guide-title">
        <div><p>Persediaan kehadiran</p><h2 id="guest-guide-title">Tiga langkah mudah.</h2><span>Pengesahan tersedia untuk jemputan yang telah dipradaftar.</span></div>
        <ol><li><span>01</span><div><h3>Masukkan nombor KP</h3><p>Gunakan nombor kad pengenalan yang telah dipradaftar.</p></div></li><li><span>02</span><div><h3>Sahkan kehadiran</h3><p>Semak dan lengkapkan pengesahan kehadiran anda.</p></div></li><li><span>03</span><div><h3>Simpan kad digital</h3><p>Kad dan kod QR anda tersedia selepas pengesahan.</p></div></li></ol>
      </section>
    </main>
  );
}
