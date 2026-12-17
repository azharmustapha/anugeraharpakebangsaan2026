'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, IdCard, ListOrdered, Loader2, MapPin, QrCode, ShieldCheck, TicketCheck, Users } from 'lucide-react';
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
  const { event: session, count, loading, error } = useActiveAssembly(30000);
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

  const ready = Boolean(session) && !error && !loading;
  const facts = [
    { icon: CalendarDays, label: 'Tarikh', value: session ? formatDate(session.tarikh) : 'Akan dimaklumkan' },
    { icon: Clock3, label: 'Masa', value: session ? formatTime(session.masa_mula) : 'Akan dimaklumkan' },
    { icon: MapPin, label: 'Tempat', value: session?.lokasi || 'Akan dimaklumkan' },
  ];
  const steps = [
    { icon: IdCard, title: 'Masukkan nombor KP', text: 'Gunakan nombor kad pengenalan yang telah dipradaftar.' },
    { icon: CheckCircle2, title: 'Sahkan kehadiran', text: 'Kehadiran anda direkodkan serta-merta selepas padanan berjaya.' },
    { icon: QrCode, title: 'Simpan tiket digital', text: 'Tiket dengan kod QR dan nombor meja tersedia untuk ditunjukkan di pintu masuk.' },
  ];

  return (
    <main className={`${styles.home} ceremony-home`}>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.heroInner}>
          <div className={styles.introduction}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/arpa-logo-r.webp" alt="" aria-hidden="true" className={styles.kvLogo} width={640} height={666} />
            <p className={styles.eyebrow}>Agenda Reformasi Perkhidmatan Awam</p>
            <h1 id="home-title" aria-label="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026">Majlis Pengiktirafan<br />ARPA Tahun 2026</h1>
            <p className={styles.lead}>Mempercepat Pelaksanaan, Memperhebat Reformasi</p>
            <dl className={styles.facts}>
              {facts.map(({ icon: Icon, label, value }) => <div key={label}><Icon aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            <div className={styles.heroButtons}>
              <a href="#pengesahan" className={styles.buttonPrimary}>{token ? 'Buka kad kehadiran' : 'Sahkan kehadiran'}<ArrowRight aria-hidden="true" /></a>
              <Link href="/atur-cara" className={styles.buttonSecondary}><ListOrdered aria-hidden="true" />Atur cara majlis</Link>
            </div>
          </div>

          <div className={styles.actions} id="pengesahan">
            {token ? <section className={styles.savedCard}><CheckCircle2 className={styles.successIcon} aria-hidden="true" /><p>Kehadiran disahkan</p><h2>Kad anda sudah tersedia.</h2><p>Buka kad digital untuk melihat nombor meja dan kod QR anda.</p><Link href={`/kad/${encodeURIComponent(token)}`} className="primary-action w-full"><TicketCheck className="size-4" aria-hidden="true" />Buka kad saya<ArrowUpRight className="size-4" aria-hidden="true" /></Link></section>
              : loading ? <section className={styles.loading} role="status"><Loader2 className="size-7 animate-spin" aria-hidden="true" /><p>Memuatkan maklumat majlis…</p></section>
                : <RegistrationForm key={session?.kod_sesi || 'closed'} session={session} sessionError={error || ''} appearance="home" />}
            <p className={styles.privacy}><ShieldCheck aria-hidden="true" />Nombor KP anda tidak dipaparkan pada kad digital.</p>
          </div>
        </div>
      </section>

      <section className={styles.statusBand} aria-label="Status majlis">
        <div>
          <p className={styles.status} data-active={ready} role="status"><i aria-hidden="true" />{loading ? 'Memuatkan sesi' : error ? 'Sambungan terganggu' : session ? 'Pengesahan kehadiran dibuka' : 'Pengesahan akan dibuka oleh urus setia'}</p>
          <p className={styles.count}><Users aria-hidden="true" /><strong>{ready ? count.toLocaleString('ms-MY') : '—'}</strong> jemputan telah hadir</p>
          <p className={styles.dress}><LongSleeveShirt aria-hidden="true" />Kod pakaian: <strong>Batik Malaysia</strong></p>
        </div>
      </section>

      <section className={styles.guide} aria-labelledby="guest-guide-title">
        <div className={styles.guideHeading}>
          <h2 id="guest-guide-title">Cara pengesahan kehadiran</h2>
          <p>Pengesahan tersedia untuk jemputan yang telah mengesahkan kehadiran. Jika belum mendaftar atau memerlukan bantuan, sila ke kaunter pendaftaran yang disediakan.</p>
        </div>
        <ol className={styles.steps}>
          {steps.map(({ icon: Icon, title, text }) => <li key={title}><span><Icon aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></li>)}
        </ol>
      </section>
    </main>
  );
}
