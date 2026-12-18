import { Calendar, Clock, Loader2, MapPin, Minimize, QrCode, ScanLine } from 'lucide-react';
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

export function AssemblyDisplay({
    event, loading, error, registrationUrl, clock, controlError, onExit, exitButtonRef,
}: AssemblyDisplayProps) {
    const active = Boolean(event) && !loading && !error;

    return (
        <div className={styles.display}>
            <video className={styles.bgVideo} src="/arpa-latar-tayangan.mp4" poster="/arpa-latar-tayangan.webp"
                autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
            <header className={styles.header}>
                <div className={styles.brand}>
                    <span className={styles.brandMark}><BrandLogo /></span>
                    <div>
                        <p>Majlis Pengiktirafan ARPA</p>
                        <span>Tahun 2026</span>
                    </div>
                </div>
                <div className={styles.controls}>
                    <div className={styles.clock}>
                        <Clock aria-hidden="true" />
                        <time aria-label="Waktu Malaysia">{clock || '--:--:--'}</time>
                    </div>
                    <button ref={exitButtonRef} type="button" onClick={onExit} className={styles.exit}
                        aria-label="Keluar skrin penuh" aria-pressed="true" title="Keluar skrin penuh (Esc)">
                        <Minimize aria-hidden="true" />
                        <span>Keluar</span><kbd>Esc</kbd>
                    </button>
                </div>
            </header>

            {controlError && <p role="alert" className={styles.notice}>{controlError}</p>}

            <main className={styles.main}>
                <section className={styles.event} aria-labelledby="display-event-title" aria-busy={loading}>
                    <div className={styles.eventInfo}>
                        <p className={styles.welcome}>Selamat datang ke majlis</p>
                        <h1 id="display-event-title" title={event?.tajuk}>{loading ? 'Menyediakan paparan dewan…' : error
                            ? 'Maklumat sesi tidak dapat dimuatkan' : event?.tajuk || 'Menantikan majlis seterusnya'}</h1>
                        {event && !error ? (
                            <div className={styles.details}>
                                <span><Calendar aria-hidden="true" />{formatDate(event.tarikh)}</span>
                                <span><MapPin aria-hidden="true" />{event.lokasi}</span>
                            </div>
                        ) : (
                            <p className={styles.eventMessage}>{error
                                ? 'Semak sambungan internet. Paparan akan mencuba semula secara automatik.'
                                : loading ? 'Maklumat sesi sedang dimuatkan.'
                                    : 'Maklumat akan dipaparkan apabila urus setia membuka sesi.'}</p>
                        )}
                    </div>
                </section>

                <div className={styles.stage}>
                    <section className={styles.registration} aria-labelledby="display-qr-title" aria-busy={loading}>
                        <h2 id="display-qr-title"><ScanLine aria-hidden="true" />{active ? 'Imbas & sahkan kehadiran'
                            : loading ? 'Menyediakan kod QR' : 'Kod QR belum tersedia'}</h2>
                        <div className={styles.qr}>
                            {active && registrationUrl ? (
                                <QRCodeSVG value={registrationUrl} size={640} level="M" marginSize={2} bgColor="#ffffff" fgColor="#091537"
                                    role="img" title="Kod QR pengesahan kehadiran sesi aktif" />
                            ) : (
                                <div className={styles.qrPlaceholder}>
                                    {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <QrCode aria-hidden="true" />}
                                    <p>{loading ? 'Memuatkan…' : error ? 'Menunggu sambungan pulih' : 'Menunggu sesi aktif'}</p>
                                </div>
                            )}
                        </div>
                        <p className={styles.scanHelp}>{active ? 'Imbas QR dan masukkan nombor kad pengenalan.' : 'Sila tunggu arahan daripada urus setia.'}</p>
                        {active && event && <div className={styles.session}><span>Kod sesi</span><strong>{event.kod_sesi}</strong></div>}
                    </section>
                </div>
            </main>

            <footer className={styles.footer}>
                <span>Urus Setia Majlis Pengiktirafan ARPA</span>
                <span>{error ? 'Mencuba semula secara automatik' : 'Meraikan kecemerlangan bersama'}</span>
            </footer>
        </div>
    );
}
