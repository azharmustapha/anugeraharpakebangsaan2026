import { Calendar, Clock, Loader2, MapPin, Minimize, QrCode } from 'lucide-react';
import { BrandLogo } from './brand-logo';
import { QRCodeSVG } from 'qrcode.react';
import type { Ref } from 'react';
import { formatDate } from '@/lib/date';
import type { Perhimpunan } from '@/types/database';
import styles from './assembly-display.module.css';

type AssemblyDisplayProps = {
    event: Perhimpunan | null;
    loading: boolean;
    error: string | null;
    registrationUrl: string;
    clock: string;
    controlError: string;
    onExit: () => void;
    exitButtonRef: Ref<HTMLButtonElement>;
};

const TITLE = 'Pengesahan Kehadiran Majlis Pengiktirafan ARPA 2026';
const STEPS = [
    'Buka kamera telefon dan imbas kod QR',
    'Masukkan nombor kad pengenalan',
    'Simpan tiket digital anda',
];

export function AssemblyDisplay({
    event, loading, error, registrationUrl, clock, controlError, onExit, exitButtonRef,
}: AssemblyDisplayProps) {
    const active = Boolean(event) && !loading && !error;

    return (
        <div className={styles.display}>
            <video className={styles.bgVideo} src="/arpa-latar-tayangan.mp4" poster="/arpa-latar-tayangan.webp"
                autoPlay muted loop playsInline preload="auto" aria-hidden="true" />

            <header className={styles.header}>
                <span className={styles.brandMark}><BrandLogo /></span>
                <h1 className={styles.title}>{TITLE}</h1>
                <div className={styles.controls}>
                    <time className={styles.clock} aria-label="Waktu Malaysia"><Clock aria-hidden="true" />{clock || '--:--:--'}</time>
                    <button ref={exitButtonRef} type="button" onClick={onExit} className={styles.exit}
                        aria-label="Keluar skrin penuh" aria-pressed="true" title="Keluar skrin penuh (Esc)">
                        <Minimize aria-hidden="true" />
                    </button>
                </div>
            </header>

            {controlError && <p role="alert" className={styles.notice}>{controlError}</p>}

            <main className={styles.main} aria-busy={loading}>
                <section className={styles.side} aria-label="Cara pengesahan">
                    <p className={styles.sideLabel}>Cara pengesahan</p>
                    <ol className={styles.steps}>
                        {STEPS.map((step, i) => <li key={step}><span>{i + 1}</span>{step}</li>)}
                    </ol>
                </section>

                <div className={styles.qr}>
                    {active && registrationUrl ? (
                        <QRCodeSVG value={registrationUrl} size={800} level="M" marginSize={2} bgColor="#ffffff" fgColor="#091537"
                            role="img" title="Kod QR pengesahan kehadiran sesi aktif" />
                    ) : (
                        <div className={styles.qrPlaceholder} role="status">
                            {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <QrCode aria-hidden="true" />}
                            <p>{loading ? 'Menyediakan kod QR…' : error ? 'Menunggu sambungan pulih' : 'Menunggu sesi dibuka'}</p>
                        </div>
                    )}
                </div>

                <section className={styles.side} aria-label="Maklumat majlis">
                    <p className={styles.sideLabel}>{active ? 'Imbas sekarang' : 'Sila tunggu arahan urus setia'}</p>
                    {event && !error ? (
                        <dl className={styles.facts}>
                            <div><dt><Calendar aria-hidden="true" />Tarikh</dt><dd>{formatDate(event.tarikh)}</dd></div>
                            <div><dt><MapPin aria-hidden="true" />Lokasi</dt><dd>{event.lokasi}</dd></div>
                            {active && <div><dt>Kod sesi</dt><dd className={styles.code}>{event.kod_sesi}</dd></div>}
                        </dl>
                    ) : (
                        <p className={styles.sideText}>{error ? 'Semak sambungan internet. Paparan akan mencuba semula secara automatik.'
                            : loading ? 'Maklumat sesi sedang dimuatkan.' : 'Kod QR akan dipaparkan apabila urus setia membuka sesi.'}</p>
                    )}
                </section>
            </main>
        </div>
    );
}
