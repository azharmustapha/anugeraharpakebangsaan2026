'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, QrCode } from 'lucide-react';

import { useActiveAssembly } from '@/hooks/use-active-assembly';
import { startPolling } from '@/lib/polling';
import { formatTime } from '@/lib/date';
import { BrandLogo } from '@/components/brand-logo';
import styles from './potret.module.css';

/** Physical size of the portrait LED panel, in device pixels. */
const PANEL_WIDTH = 256;
const PANEL_HEIGHT = 512;
/** Largest QR (including its quiet zone) that fits the panel, in panel pixels. */
const QR_MAX = 224;
const QR_MARGIN = 2;
/** Byte-mode capacity per QR version at error level M (versions 1–10). */
const BYTE_CAPACITY_M = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
const countFormatter = new Intl.NumberFormat('ms-MY');

/** Modules across the QR (quiet zone included), matching qrcode.react's version choice. */
function qrModuleCount(value: string) {
    const bytes = new TextEncoder().encode(value).length;
    const index = BYTE_CAPACITY_M.findIndex(capacity => bytes <= capacity);
    return index === -1 ? 0 : 17 + 4 * (index + 1) + 2 * QR_MARGIN;
}

function subscribeToPixelRatio(onChange: () => void) {
    let query: MediaQueryList | null = null;
    const listen = () => {
        query?.removeEventListener('change', handle);
        query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
        query.addEventListener('change', handle);
    };
    const handle = () => { listen(); onChange(); };
    listen();
    return () => query?.removeEventListener('change', handle);
}

/**
 * Renders a 256×512 canvas at exactly one CSS pixel per LED pixel, whatever the
 * Windows display scaling, so text stays sharp on the low-resolution panel.
 * `?skala=2` (or 3, 4) enlarges it by a whole number for previewing on a monitor.
 */
export default function TayanganPotretPage() {
    const { event, count, loading, error } = useActiveAssembly();
    const scaleParam = useSyncExternalStore(() => () => {},
        () => new URLSearchParams(window.location.search).get('skala'), () => null);
    const scale = Math.min(4, Math.max(1, Math.floor(Number(scaleParam)) || 1));
    const pixelRatio = useSyncExternalStore(subscribeToPixelRatio, () => window.devicePixelRatio || 1, () => 1);
    const domainUrl = useSyncExternalStore(() => () => {}, () => window.location.origin, () => '');
    const [clock, setClock] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    useEffect(() => startPolling(async () => formatTime(new Date()), setClock, () => {}, 1000), []);

    useEffect(() => {
        const update = () => setIsFullscreen(document.fullscreenElement === rootRef.current);
        document.addEventListener('fullscreenchange', update);
        return () => document.removeEventListener('fullscreenchange', update);
    }, []);

    const toggleFullscreen = useCallback(async () => {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await rootRef.current?.requestFullscreen();
        } catch { /* F11 remains available */ }
    }, []);

    const active = Boolean(event) && !loading && !error;
    const registrationUrl = event && domainUrl
        ? `${domainUrl}/daftar?sesi=${encodeURIComponent(event.kod_sesi)}`
        : '';

    // Size the QR so every module is a whole number of LED pixels.
    const qrModules = registrationUrl ? qrModuleCount(registrationUrl) : 0;
    const qrSize = qrModules ? Math.floor(QR_MAX / qrModules) * qrModules : QR_MAX;

    const countText = active ? countFormatter.format(count) : '—';
    const status = loading ? 'Memuatkan' : error ? 'Luar talian' : active ? 'Sesi dibuka' : 'Sesi ditutup';

    return (
        <div ref={rootRef} className={styles.root} data-preview={scale > 1}>
            <div className={styles.panel}
                style={{ zoom: scale / pixelRatio, width: PANEL_WIDTH, height: PANEL_HEIGHT } as CSSProperties}
                onDoubleClick={toggleFullscreen} aria-busy={loading}>
                <header className={styles.header}>
                    <span className={styles.logo}><BrandLogo /></span>
                    <div>
                        <p>Majlis Pengiktirafan</p>
                        <h1>ARPA 2026</h1>
                    </div>
                </header>

                <div className={styles.qr} style={{ width: qrSize, height: qrSize }}>
                    {active && registrationUrl ? (
                        <div className={styles.qrCode}>
                            <QRCodeSVG value={registrationUrl} size={qrSize} level="M" marginSize={QR_MARGIN}
                                bgColor="#ffffff" fgColor="#091727" role="img"
                                title="Kod QR pengesahan kehadiran sesi aktif" />
                        </div>
                    ) : (
                        <div className={styles.qrPlaceholder}>
                            {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <QrCode aria-hidden="true" />}
                            <p>{loading ? 'Memuatkan…' : error ? 'Menunggu sambungan' : 'QR dipaparkan apabila sesi dibuka'}</p>
                        </div>
                    )}
                </div>

                <p className={styles.scanLabel} data-active={active} style={{ width: qrSize }}>{active ? 'Imbas untuk hadir' : 'Sila tunggu'}</p>

                <section className={styles.attendance} aria-label="Kehadiran">
                    <strong role="status" aria-label="Bilangan pegawai hadir" aria-atomic="true"
                        className={styles.count} data-active={active} data-length={Math.min(7, Math.max(4, countText.length))}>
                        {countText}
                    </strong>
                    <span>Pegawai hadir</span>
                </section>

                <footer className={styles.footer}>
                    <span className={styles.status} data-active={active}><span aria-hidden="true" />{status}</span>
                    <time aria-label="Waktu Malaysia">{clock || '--:--'}</time>
                </footer>
            </div>

            {!isFullscreen && (
                <aside className={styles.help}>
                    <h2>Paparan potret LED 256×512</h2>
                    <p>Kotak di penjuru kiri atas ialah kawasan yang dihantar ke skrin LED.</p>
                    <ol>
                        <li><button type="button" onClick={toggleFullscreen}>Buka skrin penuh</button> (atau tekan F11).</li>
                        <li>Pada pengawal LED, petakan kawasan 256×512 bermula dari titik (0, 0).</li>
                        <li>Pratonton lebih besar: tambah <code>?skala=2</code> pada alamat.</li>
                    </ol>
                    <p>Skala paparan Windows {Math.round(pixelRatio * 100)}% telah diambil kira.</p>
                </aside>
            )}
        </div>
    );
}
