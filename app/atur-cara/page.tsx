'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { getCurrentAgendaId, groupAgenda, getAgendaDescription } from '@/lib/agenda';
import { formatDate, formatTime } from '@/lib/date';
import { EventTheme } from '@/components/event-theme';
import { MusicWave } from '@/components/concert-artwork';
import { AturCara, Perhimpunan } from '@/types/database';
import {
    Clock,
    ArrowLeft,
    Calendar,
    MapPin,
    CheckCircle2,
    Loader2
} from 'lucide-react';

function subscribeClock(notify: () => void) {
    const timer = window.setInterval(notify, 1000);
    window.addEventListener('focus', notify);
    document.addEventListener('visibilitychange', notify);
    return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', notify);
        document.removeEventListener('visibilitychange', notify);
    };
}

function getClockSnapshot() { return Math.floor(Date.now() / 1000) * 1000; }
function getServerClockSnapshot() { return null; }

export default function AturCaraPage() {
    const [senaraiAgenda, setSenaraiAgenda] = useState<AturCara[]>([]);
    const [perhimpunan, setPerhimpunan] = useState<Perhimpunan | null>(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const now = useSyncExternalStore(subscribeClock, getClockSnapshot, getServerClockSnapshot);
    const currentAgendaId = getCurrentAgendaId(senaraiAgenda, perhimpunan?.tarikh ?? null, now);
    const agendaGroups = groupAgenda(senaraiAgenda);
    const themeText = perhimpunan?.tema?.trim();
    const normalizeTitle = (value: string) => value.replace(/\s+/g, ' ').toLocaleLowerCase('ms');
    const showTheme = Boolean(themeText && normalizeTitle(themeText) !== normalizeTitle(perhimpunan?.tajuk ?? ''));

    useEffect(() => {
        async function muatAturCara() {
            try {
                setLoading(true);
                if (!getSupabaseConfig()) {
                    setErrorMsg('Atur cara rasmi akan dimaklumkan oleh urus setia.');
                    return;
                }
                const { data: sesiAktif, error: errSesi } = await getBrowserSupabase()
                    .from('perhimpunan')
                    .select('*')
                    .eq('status_aktif', true)
                    .maybeSingle();

                if (errSesi) { setErrorMsg('Maklumat sesi tidak dapat dimuatkan. Sila cuba lagi.'); return; }
                if (!sesiAktif) {
                    setErrorMsg('Atur cara rasmi akan dimaklumkan oleh urus setia.');
                    return;
                }

                setPerhimpunan(sesiAktif as Perhimpunan);

                const { data: agenda, error: errAgenda } = await getBrowserSupabase()
                    .from('atur_cara')
                    .select('*')
                    .eq('perhimpunan_id', sesiAktif.id)
                    .order('turutan', { ascending: true });

                if (errAgenda) {
                    setErrorMsg('Gagal memuatkan senarai atur cara.');
                } else {
                    setSenaraiAgenda(agenda as AturCara[]);
                }
            } catch {
                setErrorMsg('Atur cara belum dapat dimuatkan. Sila cuba lagi sebentar.');
            } finally {
                setLoading(false);
            }
        }

        muatAturCara();
    }, []);

    return (
        <div className="min-h-[calc(100svh-8rem)] bg-[#f6f3eb] flex flex-col items-center p-4 py-8 font-sans selection:bg-slate-200">
            <div className="w-full max-w-2xl">

                {/* Bar Navigasi Atas */}
                <div className="flex items-center justify-between mb-8 px-2">
                    <Link
                        href="/"
                        className="flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-[#101e35] transition-colors"
                    >
                        <ArrowLeft className="w-5 h-5" />
                        <span>Utama</span>
                    </Link>
                    <div className="inline-flex items-center gap-1 bg-[#101e35] text-white px-3 py-1.5 rounded-full text-[10px] font-bold ">
                        Atur cara majlis
                    </div>
                </div>

                {/* Kepala Tajuk & Info Majlis */}
                <div className="mb-10 px-2">
                    <header className="agenda-concert-header denim-surface"><h1>Atur cara</h1><p>Susunan rasmi perjalanan majlis.</p><MusicWave /></header>

                    {perhimpunan && (
                        <div className="registration-panel p-5 space-y-3">
                            <p className="session-code">{perhimpunan.kod_sesi}</p>
                            <h2 className="font-bold text-[#101e35] text-base leading-snug">
                                {perhimpunan.tajuk}
                            </h2>
                            {showTheme && <EventTheme tema={perhimpunan.tema} />}
                            <div className="flex flex-col gap-2 text-xs font-medium text-slate-500">
                                <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-slate-500" />
                                    <span>{formatDate(perhimpunan.tarikh)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-slate-500" />
                                    <span>{perhimpunan.lokasi}</span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Kandungan Garis Masa (Timeline) */}
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-12 text-slate-500 gap-3">
                        <Loader2 className="w-8 h-8 animate-spin text-[#101e35]" />
                        <span className="text-sm font-bold">Memuatkan atur cara...</span>
                    </div>
                ) : errorMsg ? (
                    <div className="rounded-2xl border border-red-100 bg-red-50 p-5 text-center text-sm font-medium text-red-600">
                        {errorMsg}
                    </div>
                ) : (
                    <div className="relative pl-8 space-y-6 before:absolute before:left-3 before:top-3 before:bottom-3 before:w-[2px] before:bg-slate-200">
                        {agendaGroups.map(group => {
                            const isCurrent = group.id === currentAgendaId;
                            const isDone = group.items.every(item => item.status_selesai);
                            const endTime = group.items[0].masa_tamat;

                            return (
                                <section key={group.id} className="relative group" aria-current={isCurrent ? 'step' : undefined} aria-labelledby={`agenda-group-${group.id}`}>
                                    {/* Penunjuk Garis Masa */}
                                    <div className="absolute -left-8 top-1.5 flex items-center justify-center bg-slate-50 py-1">
                                        {isDone ? (
                                            <div className="h-6 w-6 rounded-full bg-[#101e35] text-white flex items-center justify-center shadow-md">
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                            </div>
                                        ) : isCurrent ? (
                                            <div className="h-6 w-6 rounded-full bg-white border-2 border-[#987b3c] flex items-center justify-center shadow-md">
                                                <div className="h-2 w-2 rounded-full bg-[#101e35] animate-pulse motion-reduce:animate-none"></div>
                                            </div>
                                        ) : (
                                            <div className="h-6 w-6 rounded-full bg-white border-2 border-slate-200 flex items-center justify-center">
                                                <div className="h-1.5 w-1.5 rounded-full bg-slate-300"></div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Kad Agenda */}
                                    <div className={`rounded-2xl border p-5 transition-all ${isDone
                                        ? 'bg-slate-50/50 border-slate-100'
                                        : 'bg-white border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:border-slate-300 hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)]'
                                        }`}>

                                        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                                            <h2 id={`agenda-group-${group.id}`} className="inline-flex items-center gap-1.5 text-xs font-bold font-mono tracking-wider">
                                                <Clock className={`w-3.5 h-3.5 ${isDone ? 'text-slate-500' : 'text-[#101e35]'}`} />
                                                <span className={isDone ? 'text-slate-500' : 'text-[#101e35]'}>
                                                    {group.masa_mula ? `${formatTime(group.masa_mula)}${endTime ? ` - ${formatTime(endTime)}` : ''}` : 'Mengikut turutan'}
                                                </span>
                                            </h2>

                                            {isDone && (
                                                <span className="text-[10px] font-bold  text-slate-500">
                                                    Selesai
                                                </span>
                                            )}
                                            {isCurrent && (
                                                <span className="text-[10px] font-bold  text-[#101e35]">
                                                    Blok masa semasa
                                                </span>
                                            )}
                                        </div>

                                        <ol className="divide-y divide-slate-100">
                                            {group.items.map(item => {
                                                const description = getAgendaDescription(item, group.items);
                                                return (
                                                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                                                    <h3 className={`text-base font-bold leading-snug ${item.status_selesai ? 'text-slate-500 line-through decoration-slate-300 decoration-2' : 'text-[#101e35]'}`}>
                                                        {item.tajuk_agenda}
                                                    </h3>
                                                    {description && <p className="mt-2 text-sm leading-relaxed text-slate-500 whitespace-pre-line">{description}</p>}
                                                </li>
                                                );
                                            })}
                                        </ol>
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}

                <div className="mt-12 text-center text-[10px] font-bold text-slate-500 ">
                    Tertakluk kepada pindaan
                </div>
                <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">Penunjuk mengikut blok masa jadual. Aktiviti dalam setiap blok dijalankan mengikut turutan.</p>

            </div>
        </div>
    );
}
