'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { formatDate } from '@/lib/date';
import { SeatingFields } from '@/components/seating-fields';
import { TimeInput } from '@/components/time-input';
import { EventTheme } from '@/components/event-theme';

import { ArrowLeft, PlusCircle, CheckCircle2, AlertCircle, CalendarDays } from 'lucide-react';

export default function TambahSesiPage() {
    const router = useRouter();
    const [mesej, setMesej] = useState<{ jenis: 'sukses' | 'ralat'; teks: string } | null>(null);

    const [tajuk, setTajuk] = useState('Anugerah ARPA Kebangsaan 2026');
    const [tema, setTema] = useState('Anugerah ARPA Kebangsaan 2026');

    const [tarikh, setTarikh] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }));
    const [masaMula, setMasaMula] = useState('08:30:00');
    const [lokasi, setLokasi] = useState('');
    const [kodSesi, setKodSesi] = useState('');
    const [tables, setTables] = useState('');
    const [seats, setSeats] = useState('');
    const [saving, setSaving] = useState(false);
    const selectedTheme = tema;

    const handleTambahSesi = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        setMesej(null);
        try {
            setSaving(true);
            const { error } = await getBrowserSupabase().rpc('create_event_with_seating', {
                event_title: tajuk.trim(), event_theme: selectedTheme.trim() || null, event_date: tarikh,
                table_count: Number(tables), seats_per_table: Number(seats),
                start_time: masaMula, venue: lokasi.trim(), session_code: kodSesi.trim().toUpperCase(),
            });
            if (error) throw new Error(error.code === '23505' ? 'Kod sesi telah digunakan.' : 'Sesi tidak dapat disimpan. Semak maklumat dan akses pentadbir.');
            setMesej({ jenis: 'sukses', teks: 'Sesi perhimpunan berjaya didaftarkan! Mengalih semula...' });
            setTimeout(() => router.push('/admin'), 2000);
        } catch (err) {
            setMesej({ jenis: 'ralat', teks: err instanceof Error ? err.message : 'Gagal menyimpan sesi.' });
            setSaving(false);
        }
    };

    return (
        <div className="min-h-[calc(100svh-8rem)] bg-slate-50 text-slate-900 p-6 md:p-10 font-sans selection:bg-slate-200">
            <div className="max-w-3xl mx-auto">

                <div className="flex items-center gap-4 mb-8">
                    <Link href="/admin" className="p-3 bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors">
                        <ArrowLeft className="w-5 h-5 text-[#101e35]" />
                    </Link>
                    <h1 className="text-2xl font-bold text-[#101e35] tracking-tight">Daftar Sesi Perhimpunan</h1>
                </div>

                {mesej && (
                    <div className={`p-4 mb-6 rounded-2xl text-sm font-bold flex items-center gap-2 border ${mesej.jenis === 'sukses' ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-red-50 border-red-100 text-red-600'
                        }`}>
                        {mesej.jenis === 'sukses' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                        <span>{mesej.teks}</span>
                    </div>
                )}

                <div className="rounded-2xl bg-white border border-slate-100 p-8 md:p-10 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                    <form onSubmit={handleTambahSesi} className="space-y-6">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 mb-2 ml-1">Tajuk Majlis</label>
                            <input type="text" required maxLength={200} placeholder="Cth: Anugerah ARPA Kebangsaan 2026" value={tajuk} onChange={(e) => setTajuk(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-[#101e35] focus:outline-none focus:border-black transition-all" />
                        </div>
                        <fieldset disabled={saving} className="min-w-0">
                            <legend className="mb-3 text-sm font-semibold">Tema majlis</legend>
                            <label htmlFor="session-theme" className="sr-only">Tema</label>
                            <textarea id="session-theme" rows={2} maxLength={500} value={tema} onChange={e => setTema(e.target.value)} className="registration-input min-h-24" />
                            <p className="mt-2 text-xs text-slate-500">Anjuran Urus Setia Anugerah ARPA. Tema lalai: Anugerah ARPA Kebangsaan 2026.</p>
                            <EventTheme tema={selectedTheme} label="Pratonton tema" />
                        </fieldset>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="session-date" className="block text-xs font-bold text-slate-500 mb-2 ml-1">Tarikh</label>
                                <div className="relative w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-[#101e35] focus-within:border-black transition-all">
                                    <span aria-hidden="true">{formatDate(tarikh)}</span>
                                    <CalendarDays aria-hidden="true" className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2" />
                                    <input id="session-date" type="date" required value={tarikh} onChange={(e) => setTarikh(e.target.value)}
                                        onClick={(e) => e.currentTarget.showPicker?.()}
                                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="session-time" className="block text-xs font-bold text-slate-500 mb-2 ml-1">Masa Mula</label>
                                <TimeInput id="session-time" required value={masaMula} onChange={setMasaMula} />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-2 ml-1">Kod Sesi (Unik & Pendek)</label>
                                <input type="text" required placeholder="Cth: ARPA-2026" value={kodSesi} onChange={(e) => setKodSesi(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-[#101e35] focus:outline-none focus:border-black transition-all uppercase" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-2 ml-1">Lokasi Majlis</label>
                                <input type="text" required value={lokasi} onChange={(e) => setLokasi(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 text-sm font-medium text-[#101e35] focus:outline-none focus:border-black transition-all" />
                            </div>
                        </div>

                        <SeatingFields tables={tables} seats={seats} onTablesChange={setTables} onSeatsChange={setSeats} disabled={saving} />
                        <div className="pt-4">
                            <button type="submit" disabled={saving} className="w-full flex items-center justify-center gap-2 py-4 rounded-full bg-[#101e35] text-white text-sm font-bold shadow-lg hover:bg-[#101e35]/90 transition-colors disabled:opacity-50">
                                <PlusCircle className="w-5 h-5" />
                                <span>Simpan Sesi Perhimpunan</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}
