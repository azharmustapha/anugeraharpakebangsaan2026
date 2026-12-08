'use client';

import { PassportCard } from '@/components/passport-card';
import React, { useEffect, useState, useRef, use } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { passportToPng } from '@/lib/passport-image';
import { isPassportToken, forgetMissingPassport } from '@/lib/attendance';
import { findHallTable } from '@/lib/hall-layout';
import { HallPlan } from '@/components/hall-plan';
import type { PassportData } from '@/types/database';
import {
    ArrowLeft,
    Loader2,
    Share2,
    Download,
    FileDown,
    ArrowRight,
    MapPin
} from 'lucide-react';

export default function PasportPage({ params }: { params: Promise<{ token: string }> }) {
    const resolvedParams = use(params);
    const token = resolvedParams.token;

    const [data, setData] = useState<PassportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [notFound, setNotFound] = useState(false);
    const [retryAttempt, setRetryAttempt] = useState(0);
    const [actionError, setActionError] = useState('');
    const [savingImage, setSavingImage] = useState(false);
    const [savingPdf, setSavingPdf] = useState(false);
    const [showPlan, setShowPlan] = useState(false);
    const [copied, setCopied] = useState(false);

    const passportCardRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let cancelled = false;
        async function muatTurunPasport() {
            try {
                setLoading(true);
                setData(null);
                setErrorMsg('');
                setNotFound(false);
                if (!isPassportToken(token)) {
                    setNotFound(true);
                    setErrorMsg('Format pautan kad tidak sah. Semak pautan yang diterima selepas pendaftaran.');
                    return;
                }
                const response = await getBrowserSupabase().rpc('get_passport', { passport_token: token });
                const { data: rekod, error } = response;
                if (cancelled) return;
                if (error) {
                    setErrorMsg('Maklumat kad tidak dapat dimuatkan. Sila cuba lagi.');
                } else if (rekod === null) {
                    setNotFound(true);
                    setErrorMsg('Pautan ini tidak sepadan dengan rekod kad semasa. Gunakan pautan yang diterima selepas pendaftaran terkini atau hubungi urus setia.');
                    try {
                        if (forgetMissingPassport(localStorage, token, response)) window.dispatchEvent(new Event('storage'));
                    } catch { /* Storage may be disabled; the registration link remains available. */ }
                } else if (!rekod || rekod.token_pasport !== token || !rekod.perhimpunan) {
                    setErrorMsg('Respons kad tidak lengkap. Sila cuba lagi atau hubungi urus setia.');
                } else {
                    setData(rekod as PassportData);
                }
            } catch {
                if (!cancelled) setErrorMsg('Kad kehadiran tidak sah atau tidak dapat dimuatkan.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        void muatTurunPasport();
        return () => { cancelled = true; };
    }, [token, retryAttempt]);

    const handleSimpanKeGaleri = async () => {
        if (!passportCardRef.current || !data || savingImage || savingPdf) return;
        try {
            setSavingImage(true);
            setActionError('');
            const dataUrl = await passportToPng(passportCardRef.current);

            const res = await fetch(dataUrl);
            const blob = await res.blob();
            const file = new File([blob], `Kad-ARPA-${data.nama_pegawai.replace(/\s+/g, '_')}.png`, { type: 'image/png' });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    files: [file],
                    title: 'Kad Kehadiran ARPA | Majlis Pengiktirafan ARPA 2026',
                    text: `Tiket Kehadiran - ${data.nama_pegawai}`,
                });
            } else {
                const pautan = document.createElement('a');
                pautan.download = file.name;
                pautan.href = dataUrl;
                pautan.click();
            }
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) setActionError('Imej tidak dapat disimpan. Sila cuba lagi.');
        } finally {
            setSavingImage(false);
        }
    };

    const handleSimpanPdf = async () => {
        if (!passportCardRef.current || !data || savingImage || savingPdf) return;
        try {
            setSavingPdf(true);
            setActionError('');
            const { downloadPassportPdf } = await import('@/lib/passport-pdf');
            await downloadPassportPdf(passportCardRef.current, data.nama_pegawai);
        } catch {
            setActionError('PDF tidak dapat disimpan. Sila cuba lagi.');
        } finally {
            setSavingPdf(false);
        }
    };

    const handleKongsi = async () => {
        setActionError('');
        try {
            if (navigator.share) {
                await navigator.share({ title: 'Kad Kehadiran ARPA | Majlis Pengiktirafan ARPA 2026', url: window.location.href });
            } else {
                await navigator.clipboard.writeText(window.location.href);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            }
        } catch (error) {
            if (!(error instanceof DOMException && error.name === 'AbortError')) setActionError('Pautan tidak dapat dikongsi. Sila cuba lagi.');
        }
    };

    if (loading) {
        return (
            <div className="min-h-[calc(100svh-8rem)] bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#101e35]" />
                <p className="text-sm font-bold tracking-tight">Menyediakan tiket anda…</p>
            </div>
        );
    }

    if (errorMsg || !data) {
        return (
            <div className="min-h-[calc(100svh-8rem)] bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
                <h1 className="text-xl font-bold text-[#101e35] mb-2">{notFound ? 'Kad Tidak Ditemui' : 'Kad Belum Dapat Dimuatkan'}</h1>
                <p role="alert" className="text-sm text-slate-500 max-w-xs mb-8">{errorMsg}</p>
                {!notFound && <button type="button" onClick={() => setRetryAttempt(value => value + 1)} className="primary-action mb-4">Cuba Lagi</button>}
                <Link href="/daftar" className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#101e35] text-white text-sm font-bold hover:bg-[#101e35]/90 transition-colors">
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali ke Pengesahan</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="ticket-page min-h-[calc(100svh-8rem)] flex flex-col items-center p-4 py-8 font-sans selection:bg-slate-200">
            <div className="w-full max-w-md">

                {/* Bar Navigasi Atas */}
                <div className="flex items-center justify-between mb-6 px-2">
                    <Link href="/" className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-[#101e35] transition-colors">
                        <ArrowLeft className="w-5 h-5" />
                        <span>Utama</span>
                    </Link>
                    <button
                        onClick={handleKongsi}
                        className="flex items-center gap-1.5 text-xs font-bold bg-white shadow-sm border border-slate-200 px-4 py-2 rounded-full text-[#101e35] hover:bg-slate-50 transition-colors"
                    >
                        <Share2 className="w-4 h-4" />
                        <span>{copied ? 'Disalin!' : 'Kongsi'}</span>
                    </button>
                </div>

                <div className="ticket-page-intro"><p>Kehadiran anda telah disahkan</p><h2>Ini tiket anda.</h2><span>Simpan tiket digital dan rujuk maklumat majlis rasmi.</span></div>
                {/* This complete ticket is shared by the PNG and PDF exporters. */}
                <div className="mb-8"><PassportCard data={data} cardRef={passportCardRef} /></div>

                {/* Hall plan stays outside the card so PNG/PDF exports are unchanged. */}
                {findHallTable(data.no_meja) && <div className="mb-8">
                    <button type="button" onClick={() => setShowPlan(value => !value)} aria-expanded={showPlan} aria-controls="hall-plan-panel" className="secondary-action w-full">
                        <MapPin className="w-4 h-4" /><span>{showPlan ? 'Tutup pelan dewan' : 'Lihat lokasi meja'}</span>
                    </button>
                    {showPlan && <section id="hall-plan-panel" className="mt-4" aria-label="Lokasi meja anda">
                        <p className="mb-3 text-sm text-slate-600">Masuk melalui pintu di bawah kiri, ikut laluan tengah ke meja yang bercahaya. Seret pelan ke kiri/kanan jika perlu.</p>
                        <HallPlan highlight={data.no_meja} title="Pelan dewan majlis" />
                    </section>}
                </div>}

                {/* Butang Tindakan */}
                <div className="space-y-3">
                    <button
                        onClick={handleSimpanKeGaleri}
                        disabled={savingImage || savingPdf}
                        className="primary-action w-full disabled:opacity-50"
                    >
                        {savingImage ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /><span>Menyimpan Imej...</span></>
                        ) : (
                            <><Download className="w-4 h-4" /><span>Simpan sebagai PNG</span></>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={handleSimpanPdf}
                        disabled={savingImage || savingPdf}
                        className="secondary-action w-full disabled:opacity-50"
                    >
                        {savingPdf ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /><span>Menyimpan PDF...</span></>
                        ) : (
                            <><FileDown className="w-4 h-4" /><span>Simpan sebagai PDF</span></>
                        )}
                    </button>
                    <p className="text-center text-xs text-slate-500">Pilih PDF untuk klik kod QR selepas dimuat turun. Kod QR dalam PNG boleh diimbas.</p>

                    {actionError && <p role="alert" className="text-sm text-red-600">{actionError}</p>}

                    <div className="pt-4 flex justify-center">
                        <Link
                            href="/atur-cara"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#101e35] transition-colors"
                        >
                            <span>Lihat Tentatif Majlis</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>

            </div>
        </div>
    );
}
