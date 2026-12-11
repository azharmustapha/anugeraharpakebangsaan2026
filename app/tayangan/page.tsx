'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import { useActiveAssembly } from '@/hooks/use-active-assembly';
import { startPolling } from '@/lib/polling';
import { formatDate, formatTime } from '@/lib/date';
import { AssemblyDisplay } from '@/components/assembly-display';
import { QRCodeSVG } from 'qrcode.react';
import styles from './tayangan.module.css';
import {
    Users,
    Clock,
    MapPin,
    Calendar,
    ArrowUpRight,
    ScanLine,
    Loader2,
    QrCode,
    Maximize,
    Smartphone,
    RectangleVertical
} from 'lucide-react';

export default function TayanganDewanPage() {
    const { event: perhimpunan, count: jumlahHadir, loading, error } = useActiveAssembly();
    const [waktuSemasa, setWaktuSemasa] = useState<string>('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [fullscreenError, setFullscreenError] = useState('');
    const screenRef = useRef<HTMLDivElement>(null);
    const enterButtonRef = useRef<HTMLButtonElement>(null);
    const exitButtonRef = useRef<HTMLButtonElement>(null);
    const previousFullscreen = useRef(false);
    const domainUrl = useSyncExternalStore(() => () => {}, () => window.location.origin, () => '');

    useEffect(() => startPolling(
        async () => formatTime(new Date(), true),
        setWaktuSemasa, () => {}, 1000,
    ), []);

    useEffect(() => {
        const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === screenRef.current);
        document.addEventListener('fullscreenchange', updateFullscreen);
        return () => document.removeEventListener('fullscreenchange', updateFullscreen);
    }, []);

    useEffect(() => {
        if (isFullscreen) exitButtonRef.current?.focus({ preventScroll: true });
        else if (previousFullscreen.current) enterButtonRef.current?.focus({ preventScroll: true });
        previousFullscreen.current = isFullscreen;
    }, [isFullscreen]);

    async function toggleFullscreen() {
        setFullscreenError('');
        try {
            if (document.fullscreenElement === screenRef.current) {
                await document.exitFullscreen();
            } else {
                await screenRef.current?.requestFullscreen();
            }
        } catch {
            setFullscreenError('Skrin penuh tidak tersedia. Gunakan pilihan skrin penuh pada pelayar anda.');
        }
    }

    const pautanDaftar = perhimpunan && domainUrl
        ? `${domainUrl}/daftar?sesi=${encodeURIComponent(perhimpunan.kod_sesi)}`
        : '';
    const active = Boolean(perhimpunan) && !loading && !error;
    const status = loading ? 'Memuatkan sesi' : error ? 'Sambungan terganggu'
        : active ? 'Pengesahan dibuka' : 'Pengesahan ditutup';

    return (
        <div ref={screenRef}
            style={isFullscreen ? { backgroundColor: '#091727', padding: 0 } : undefined}
            className={isFullscreen ? 'h-dvh w-full overflow-y-auto font-sans' : styles.page}>

            {isFullscreen ? <AssemblyDisplay event={perhimpunan} count={jumlahHadir} loading={loading}
                error={error} registrationUrl={pautanDaftar} clock={waktuSemasa}
                controlError={fullscreenError} onExit={toggleFullscreen} exitButtonRef={exitButtonRef} /> : <>

            <header className={styles.header}>
                <div>
                    <h1>Tayangan Dewan</h1>
                    <p>Paparan Kehadiran dan Paparan kod QR untuk peserta.</p>
                </div>
                <div className={styles.controls}>
                    <div className={styles.clock}>
                        <Clock aria-hidden="true" />
                        <time aria-label="Waktu Malaysia">{waktuSemasa || '--:--:--'}</time>
                    </div>
                    <Link href="/tayangan/potret" target="_blank" rel="noopener" className={styles.portraitLink}
                        title="Buka paparan potret 256×768 untuk standing LED dalam tab baharu">
                        <RectangleVertical aria-hidden="true" />
                        <span>Paparan potret LED</span>
                    </Link>
                    <button ref={enterButtonRef} type="button" onClick={toggleFullscreen}
                        aria-label="Skrin penuh" aria-pressed={false} title="Skrin penuh"
                        className={styles.fullscreen}>
                        <Maximize aria-hidden="true" />
                        <span>Buka skrin penuh</span>
                    </button>
                </div>
            </header>
            {fullscreenError && <p role="status" className={styles.notice}>{fullscreenError}</p>}
            {error && <p role="alert" className={styles.notice}>{error}</p>}

            <main>
                <div className={styles.poster}>
                    <Image src="/arpa-invitation.svg" alt="Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026" width={4094} height={1516} sizes="(max-width: 640px) calc(100vw - 2rem), (max-width: 1216px) calc(100vw - 4rem), 1152px" preload className={styles.banner} />
                </div>
                <div className={styles.stage}>
                    <section className={styles.invitation} aria-labelledby="event-title" aria-busy={loading}>
                        <div className={styles.invitationBody}>
                            <div className={styles.invitationTop}>
                                <span className={styles.status} data-active={active}>
                                    <span aria-hidden="true" />{status}
                                </span>
                            </div>
                            <h2 id="event-title" className={styles.eventTitle}>
                                {loading ? 'Menyediakan paparan majlis…' : error ? 'Menunggu sambungan pulih'
                                    : perhimpunan?.tajuk || 'Menunggu majlis seterusnya'}
                            </h2>
                            {active && perhimpunan ? (
                                <dl className={styles.details}>
                                    <div><dt><Calendar aria-hidden="true" />Tarikh</dt><dd>{formatDate(perhimpunan.tarikh)}</dd></div>
                                    <div><dt><Clock aria-hidden="true" />Masa</dt><dd>{formatTime(perhimpunan.masa_mula)}</dd></div>
                                    <div className={styles.venue}><dt><MapPin aria-hidden="true" />Lokasi</dt><dd>{perhimpunan.lokasi}</dd></div>
                                </dl>
                            ) : <p className={styles.eventMessage}>{loading ? 'Maklumat sesi sedang dimuatkan.'
                                : error ? 'Paparan akan mencuba semula secara automatik.'
                                    : 'Maklumat akan dipaparkan apabila urus setia membuka sesi.'}</p>}
                        </div>
                        <div className={styles.attendance}>
                            <div className={styles.attendanceCount}>
                                <Users aria-hidden="true" />
                                <div role="status" aria-label="Bilangan pegawai hadir" aria-atomic="true">
                                    <strong>{active ? jumlahHadir.toLocaleString('ms-MY') : '—'}</strong>
                                    <span>pegawai hadir</span>
                                </div>
                            </div>
                            <span className={styles.attendanceNote}>{active ? 'Dikemas kini secara automatik setiap 10 saat' : 'Bilangan tersedia apabila sesi dibuka'}</span>
                        </div>
                        <div className={styles.displayTip}><Maximize aria-hidden="true" /><div><strong>Sedia untuk tayangan di dewan</strong><p>Tekan “Buka skrin penuh” untuk paparan kehadiran dan QR yang lebih besar.</p></div></div>
                    </section>

                    <section className={styles.registration} aria-labelledby="qr-title" aria-busy={loading}>
                        <div className={styles.qrHeading}><ScanLine aria-hidden="true" /><h2 id="qr-title">{active ? 'Imbas untuk hadir' : loading ? 'Menyediakan kod QR' : 'Pengesahan belum dibuka'}</h2></div>
                        <p className={styles.qrIntro}>{active ? 'Buka kamera telefon dan imbas kod di bawah.' : 'Kod QR akan muncul apabila sesi dibuka.'}</p>
                        <div className={styles.qr}>
                            {active && pautanDaftar ? (
                                <QRCodeSVG value={pautanDaftar} size={320} level="M" marginSize={4}
                                    role="img" title="Kod QR pengesahan kehadiran sesi aktif" />
                            ) : <div className={styles.placeholder}>
                                {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <QrCode aria-hidden="true" />}
                                <p>{loading ? 'Memuatkan…' : error ? 'Menunggu sambungan pulih' : 'Tiada sesi aktif'}</p>
                            </div>}
                        </div>
                        <p className={styles.scanHelp}>{active ? 'Masukkan nombor KP yang dipradaftar, kemudian simpan tiket digital anda.'
                            : 'Sila tunggu arahan daripada urus setia.'}</p>
                        {active && perhimpunan && <div className={styles.session}><span>Kod sesi</span><strong>{perhimpunan.kod_sesi}</strong></div>}
                        {active && pautanDaftar && <a href={pautanDaftar} className={styles.registrationLink}>Buka halaman pengesahan<ArrowUpRight aria-hidden="true" /></a>}
                    </section>
                </div>
                <p className={styles.help}><Smartphone aria-hidden="true" />Tayangan ini memaparkan jumlah kehadiran sahaja. Maklumat peribadi peserta tidak dipaparkan.</p>
            </main>

            </>}

        </div>
    );
}
