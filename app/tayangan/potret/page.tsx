'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Loader2, QrCode } from 'lucide-react';

import { useActiveAssembly } from '@/hooks/use-active-assembly';
import { startPolling } from '@/lib/polling';
import { formatTime } from '@/lib/date';
import { BrandLogo } from '@/components/brand-logo';
import styles from './potret.module.css';

/**
 * Standing LED poster: a P2.5 640×1920 mm cabinet is 256×768 LED pixels. Other
 * panels pass `?saiz=LEBARxTINGGI` (e.g. 256x512, 320x960); the design scales
 * with the width and drops decorative rows on shorter panels.
 */
const DEFAULT_SIZE = { width: 256, height: 768 };
/** Design unit: every size in the stylesheet is drawn for a 256-pixel-wide panel. */
const BASE_WIDTH = 256;
/** Panel padding, and the QR card's gold frame plus white mat, per side at base width. */
const PANEL_PADDING = 12;
const QR_FRAME = 3 + 4;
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

function parsePanelSize(value: string | null) {
    const match = value?.match(/^(\d{3,4})\s*[x×]\s*(\d{3,4})$/i);
    if (!match) return DEFAULT_SIZE;
    const width = Math.min(1080, Math.max(192, Number(match[1])));
    const height = Math.min(1920, Math.max(width, Number(match[2])));
    return { width, height };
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
 * Renders the panel canvas at exactly one CSS pixel per LED pixel, whatever the
 * Windows display scaling, so text stays sharp on the low-resolution panel.
 * `?skala=2` (or 3, 4) enlarges it by a whole number for previewing on a monitor.
 */
export default function TayanganPotretPage() {
    const { event, count, loading, error } = useActiveAssembly();
    const search = useSyncExternalStore(() => () => {}, () => window.location.search, () => '');
    const params = new URLSearchParams(search);
    const scaleParam = params.get('skala');
    const { width: panelWidth, height: panelHeight } = parsePanelSize(params.get('saiz'));
    const unit = panelWidth / BASE_WIDTH;
    // Below 2.5:1 there is no room for the stacked crest, subtitle and dividers.
    const layout = panelHeight / panelWidth >= 2.5 ? 'tall' : 'compact';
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
    const qrMax = Math.floor(panelWidth - 2 * (PANEL_PADDING + QR_FRAME) * unit);
    const qrModules = registrationUrl ? qrModuleCount(registrationUrl) : 0;
    const qrSize = qrModules ? Math.floor(qrMax / qrModules) * qrModules : qrMax;

    const countText = active ? countFormatter.format(count) : '—';
    const status = loading ? 'Memuatkan' : error ? 'Luar talian' : active ? 'Sesi dibuka' : 'Sesi ditutup';

    return (
        <div ref={rootRef} className={styles.root} data-preview={scale > 1}>
            <div className={styles.panel} data-layout={layout}
                style={{ zoom: scale / pixelRatio, width: panelWidth, height: panelHeight, '--u': unit } as CSSProperties}
                onDoubleClick={toggleFullscreen} aria-busy={loading}>
                <header className={styles.header}>
                    <span className={styles.logo}><BrandLogo /></span>
                    <div className={styles.titles}>
                        <p>Majlis Pengiktirafan</p>
                        <h1>ARPA <span>2026</span></h1>
                        <small>Agenda Reformasi Perkhidmatan Awam</small>
                    </div>
                </header>

                <div className={styles.divider} aria-hidden="true"><span /></div>

                <p className={styles.qrHeading}>Sahkan kehadiran</p>

                <div className={styles.qrFrame}>
                    <div className={styles.qr} style={{ width: qrSize, height: qrSize }}>
                        {active && registrationUrl ? (
                            <QRCodeSVG value={registrationUrl} size={qrSize} level="M" marginSize={QR_MARGIN}
                                bgColor="#ffffff" fgColor="#091727" role="img"
                                title="Kod QR pengesahan kehadiran sesi aktif" />
                        ) : (
                            <div className={styles.qrPlaceholder}>
                                {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <QrCode aria-hidden="true" />}
                                <p>{loading ? 'Memuatkan…' : error ? 'Menunggu sambungan' : 'QR dipaparkan apabila sesi dibuka'}</p>
                            </div>
                        )}
                    </div>
                </div>

                <p className={styles.scanLabel} data-active={active} style={{ width: qrSize + 2 * QR_FRAME * unit }}>{active ? 'Imbas untuk hadir' : 'Sila tunggu'}</p>

                <section className={styles.attendance} aria-label="Kehadiran">
                    <span className={styles.attendanceLabel}>Jumlah hadir</span>
                    <strong role="status" aria-label="Bilangan pegawai hadir" aria-atomic="true"
                        className={styles.count} data-active={active} data-length={Math.min(7, Math.max(4, countText.length))}>
                        {countText}
                    </strong>
                    <span className={styles.attendanceUnit}>Pegawai</span>
                </section>

                <footer className={styles.footer}>
                    <span className={styles.status} data-active={active}><span aria-hidden="true" />{status}</span>
                    <time aria-label="Waktu Malaysia">{clock || '--:--'}</time>
                </footer>
            </div>

            {!isFullscreen && (
                <aside className={styles.help}>
                    <h2>Paparan potret LED {panelWidth}×{panelHeight}</h2>
                    <p>Kotak di penjuru kiri atas ialah kawasan yang dihantar ke skrin LED.</p>
                    <ol>
                        <li><button type="button" onClick={toggleFullscreen}>Buka skrin penuh</button> (atau tekan F11).</li>
                        <li>Pada pengawal LED, petakan kawasan {panelWidth}×{panelHeight} bermula dari titik (0, 0).</li>
                        <li>Saiz lain: tambah <code>?saiz=256x512</code> (lebar×tinggi panel) pada alamat.</li>
                        <li>Pratonton lebih besar: tambah <code>?skala=2</code> pada alamat.</li>
                    </ol>
                    <p>Skala paparan Windows {Math.round(pixelRatio * 100)}% telah diambil kira.</p>
                </aside>
            )}
        </div>
    );
}
