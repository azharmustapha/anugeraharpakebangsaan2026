'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ChevronDown, Circle, Clock3, Loader2, Maximize, Minimize, Monitor, PanelRightClose, PanelRightOpen, RotateCw, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import type { Perhimpunan, KehadiranPeserta, CabutanPemenang } from '@/types/database';
import { passportNumber } from '@/lib/attendance';
import { createDrawId, getDrawErrorMessage, getEligibleDrawParticipants, withDrawTimeout } from '@/lib/cabutan';
import { loadAttendance, loadCabutanWinners } from '@/lib/admin-data';
import { DRAW_SLOT_COUNTS, formatDrawPosition, getDrawAssignment, getDrawSlotRange, getWinnerAssignment, getWinnerBoard, getMainPrizeChoices, getNextDrawAssignment, shouldReplayDraw, TOTAL_DRAW_COUNT } from '@/lib/cabutan-program';
import { createRollingCandidates, type RollingParticipant } from '@/lib/rolling-draw';
import RollingNumberMachine from '@/components/rolling-number-machine';
import { MusicWave } from '@/components/concert-artwork';
import { startPolling } from '@/lib/polling';
import { completePendingDraw, ensurePendingDraw, ensurePendingPrize, readPendingDraw, readPendingPrize, validateDrawSnapshot } from '@/lib/draw-state';
import { connectDrawSync } from '@/lib/draw-sync';
import './cabutan.css';

export default function CabutanBertuahPage() {
    const [session, setSession] = useState<Perhimpunan | null>(null);
    const [attendance, setAttendance] = useState<KehadiranPeserta[]>([]);
    const [winners, setWinners] = useState<CabutanPemenang[]>([]);
    const [winner, setWinner] = useState<CabutanPemenang | null>(null);
    const [rollingCandidates, setRollingCandidates] = useState<RollingParticipant[]>([]);
    const [rollingWinner, setRollingWinner] = useState<CabutanPemenang | null>(null);
    const [rollingStartedAt, setRollingStartedAt] = useState<number>();
    const [rollingIndex, setRollingIndex] = useState<number | null>(null);
    const sync = useRef<ReturnType<typeof connectDrawSync> | null>(null);
    const [pendingId, setPendingId] = useState<string | null>(null);
    const [selectedPrize, setSelectedPrize] = useState(10);
    const [loading, setLoading] = useState(true);
    const [phase, setPhase] = useState<'idle' | 'requesting' | 'rolling' | 'resolving'>('idle');
    const [error, setError] = useState('');
    const [drawError, setDrawError] = useState('');
    const [syncError, setSyncError] = useState('');
    const [showHistory, setShowHistory] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [fullscreenError, setFullscreenError] = useState('');
    const [celebrating, setCelebrating] = useState(false);
    const screenRef = useRef<HTMLElement>(null);
    const rollingFinished = useRef<(() => void) | null>(null);
    const busy = useRef(false);
    const refreshGeneration = useRef(0);
    const mounted = useRef(false);

    const missingNumbers = attendance.some(person => passportNumber(person.no_pasport) === '—');
    const prizeChoices = useMemo(() => getMainPrizeChoices(winners), [winners]);
    const awaitingWinner = winners.find(person => person.status_pemenang === 'menunggu') ?? null;
    const assignment = (pendingId ? getWinnerAssignment(winners, pendingId) : null)
        ?? (awaitingWinner ? getWinnerAssignment(winners, awaitingWinner.id) : getNextDrawAssignment(winners, selectedPrize));
    const pendingIndex = assignment ? assignment.ordinal - 1 : -1;
    const drawSlot = assignment?.slot ?? 1;
    const eligible = getEligibleDrawParticipants(attendance, winners, drawSlot);
    const winnerAssignment = winner && winner.id === rollingWinner?.id && rollingIndex !== null
        ? getDrawAssignment(rollingIndex) : winner ? getWinnerAssignment(winners,winner.id) : null;
    const displayAssignment = rollingIndex !== null && (phase === 'rolling' || (winner && winner.id === rollingWinner?.id))
        ? getDrawAssignment(rollingIndex) : phase === 'idle' && !pendingId && winnerAssignment ? winnerAssignment : assignment;

    useEffect(() => {
        mounted.current = true;
        let cancelled = false;
        async function load() {
            try {
                const client = getBrowserSupabase();
                const { active, people, history } = await withDrawTimeout(async signal => {
                    const { data: active, error: sessionError } = await client.from('perhimpunan').select('*').eq('status_aktif', true).abortSignal(signal).maybeSingle();
                    if (sessionError) throw sessionError;
                    if (!active) throw new Error('Tiada sesi aktif. Aktifkan sesi melalui halaman pentadbir.');
                    const [people, history] = await Promise.all([loadAttendance(client, active.id, signal), loadCabutanWinners(client, active.id, signal)]);
                    return { active, people, history };
                });
                // Storage must be readable before another draw can be authorized.
                const stored = readPendingDraw(localStorage, active.id);
                if (cancelled) return;
                setSession(active as Perhimpunan);
                setAttendance(people);
                setWinners(history);
                setWinner(stored ? null : history.find(row => row.status_pemenang === 'menunggu') ?? history[0] ?? null);
                setPendingId(stored);
                if (stored) setSelectedPrize(readPendingPrize(localStorage,active.id,stored) ?? 10);
                else if (history.find(row=>row.status_pemenang==='menunggu')?.nombor_hadiah) setSelectedPrize(history.find(row=>row.status_pemenang==='menunggu')!.nombor_hadiah!);
                else if (history[0]?.status_pemenang==='tidak_hadir' && history[0].nombor_hadiah) setSelectedPrize(history[0].nombor_hadiah);
                setRollingCandidates(getEligibleDrawParticipants(people, history, getNextDrawAssignment(history)?.slot));
            } catch (failure) {
                if (!cancelled) setError(getDrawErrorMessage(failure));
            } finally { if (!cancelled) setLoading(false); }
        }
        void load();
        return () => { cancelled = true; mounted.current = false; rollingFinished.current?.(); };
    }, []);

    useEffect(() => {
        if (!session) return;
        const connection = connectDrawSync(getBrowserSupabase(), session.id, () => {});
        sync.current = connection;
        return () => { connection.close(); sync.current = null; };
    }, [session]);

    useEffect(() => {
        if (!session) return;
        const client = getBrowserSupabase();
        return startPolling(async () => {
            if (busy.current) return null;
            const generation = refreshGeneration.current;
            const [people, history] = await withDrawTimeout(signal => Promise.all([loadAttendance(client, session.id, signal), loadCabutanWinners(client, session.id, signal)]));
            return { people, history, generation };
        }, result => {
            // A draw may have started while the background request was in flight.
            if (!result || busy.current || result.generation !== refreshGeneration.current) return;
            setAttendance(result.people);
            setWinners(result.history);
            const pendingWinner=result.history.find(row=>row.status_pemenang==='menunggu');
            if (pendingWinner?.nombor_hadiah) setSelectedPrize(pendingWinner.nombor_hadiah);
            setWinner(previous => result.history.find(row => row.status_pemenang === 'menunggu')
                ?? (previous ? result.history.find(row => row.id === previous.id) ?? previous : null));
            setSyncError('');
        }, () => {
            if (!busy.current) setSyncError('Kemajuan belum dapat disegarkan. Semak sambungan; senarai disemak semula sebelum setiap cabutan.');
        }, 5000);
    }, [session]);

    useEffect(() => {
        const update = () => setIsFullscreen(document.fullscreenElement === screenRef.current);
        document.addEventListener('fullscreenchange', update);
        return () => document.removeEventListener('fullscreenchange', update);
    }, []);

    useEffect(() => {
        if (!celebrating) return;
        const timer = setTimeout(() => setCelebrating(false), 3500);
        return () => clearTimeout(timer);
    }, [celebrating]);

    async function toggleFullscreen() {
        setFullscreenError('');
        try {
            if (document.fullscreenElement === screenRef.current) await document.exitFullscreen();
            else {
                if (!screenRef.current?.requestFullscreen) throw new Error('Fullscreen unavailable');
                await screenRef.current.requestFullscreen();
            }
        } catch { setFullscreenError('Skrin penuh tidak tersedia. Gunakan pilihan skrin penuh pada pelayar anda.'); }
    }

    async function draw() {
        if (!session || busy.current || loading || error) return;
        if (!assignment && !pendingId) return;
        busy.current = true;
        refreshGeneration.current += 1;
        setPhase('requesting');
        setDrawError('');
        setWinner(null);
        setRollingIndex(null);
        setCelebrating(false);
        sync.current?.send({ phase: 'preparing', eventId: session.id, index: Math.max(0,pendingIndex) });
        let requestId = pendingId;
        try {
            const client = getBrowserSupabase();
            // Fresh attendance and history inform the preview. The RPC takes the
            // definitive, atomic snapshot and selects the winner itself.
            const [people, history] = await withDrawTimeout(signal => Promise.all([loadAttendance(client, session.id, signal), loadCabutanWinners(client, session.id, signal)]));
            if (!mounted.current) return;
            setAttendance(people);
            setWinners(history);
            setSyncError('');
            const nextAssignment = getNextDrawAssignment(history,selectedPrize);
            const candidates = getEligibleDrawParticipants(people, history, nextAssignment?.slot);
            if (!requestId) {
                // A second tab may have started a request since this page loaded.
                requestId = readPendingDraw(localStorage, session.id);
            }
            const recoveringRequest = !!requestId;
            if (!requestId) {
                const awaiting = history.find(row => row.status_pemenang==='menunggu');
                if (awaiting) { setWinner(awaiting); return; }
                if (!nextAssignment) throw new Error(`Semua ${TOTAL_DRAW_COUNT} hadiah telah dicabut.`);
                const intendedPrize=assignment?.slot==='grand' ? assignment.prizeNumber : null;
                if (intendedPrize!==null && nextAssignment.prizeNumber!==intendedPrize) throw new Error('Hadiah ini telah dicabut pada peranti lain. Pilih hadiah yang masih tersedia.');
                setRollingCandidates(candidates);
                if (people.some(person => passportNumber(person.no_pasport) === '—')) throw new Error('Nombor peserta belum tersedia. Semak migrasi nombor peserta sebelum cabutan.');
                if (!candidates.length) throw new Error('Tiada calon layak selepas senarai dikemas kini.');
                // Persist before the request: a timeout or refresh must retry
                // this exact ID, even when the server already committed it.
                requestId = ensurePendingDraw(localStorage, session.id, createDrawId);
            }
            setPendingId(requestId);
            const storedPrize = readPendingPrize(localStorage,session.id,requestId);
            const prize = storedPrize ?? (!recoveringRequest && nextAssignment?.slot==='grand'
                ? ensurePendingPrize(localStorage,session.id,requestId,nextAssignment.prizeNumber) : null);
            if (prize) setSelectedPrize(prize);
            const response = await withDrawTimeout(async signal =>
                await (prize ? client.rpc('draw_main_prize', {draw_id:requestId,event_id:session.id,prize_number:prize})
                    : client.rpc('draw_cabutan_winner', { draw_id: requestId, event_id: session.id })).abortSignal(signal));
            if (response.error) {
                if (['P0001','P0002','22023','42501'].includes(response.error.code)) {
                    setPendingId(completePendingDraw(localStorage,session.id,requestId));
                    requestId=null;
                }
                throw response.error;
            }
            const saved = validateDrawSnapshot(response.data, requestId, session.id);
            if (!mounted.current) return;
            const playbackCandidates = createRollingCandidates(saved.candidates, people, saved.winner);
            const startedAt = Date.now();
            const savedAssignment = getWinnerAssignment([...history.filter(row=>row.id!==saved.winner.id),saved.winner],saved.winner.id);
            const drawIndex = saved.drawIndex ?? (savedAssignment ? savedAssignment.ordinal-1 : history.length);
            if (!shouldReplayDraw(saved.winner,recoveringRequest)) {
                setPendingId(completePendingDraw(localStorage,session.id,requestId));
                setWinner(saved.winner);
                setWinners(previous=>[saved.winner,...previous.filter(row=>row.id!==saved.winner.id)]);
                sync.current?.send({phase:'resolved',eventId:session.id,index:drawIndex,drawId:saved.winner.id,winner:saved.winner});
                return;
            }
            sync.current?.send({ phase: 'rolling', eventId: session.id, drawId: saved.winner.id,
                index: drawIndex, startedAt, winner: saved.winner, candidates: playbackCandidates });
            setRollingIndex(drawIndex);
            setRollingStartedAt(startedAt);
            setRollingCandidates(playbackCandidates);
            setRollingWinner(saved.winner);
            setPhase('rolling');
            await new Promise<void>(resolve => { rollingFinished.current = resolve; });
            rollingFinished.current = null;
            if (!mounted.current) return;
            // Do not unlock another request until the saved result has finished
            // displaying and its pending key has been removed successfully.
            setPendingId(completePendingDraw(localStorage, session.id, requestId));
            setWinner(saved.winner);
            setWinners(previous => [saved.winner, ...previous.filter(item => item.id !== saved.winner.id)]);
            setCelebrating(true);
        } catch (failure) {
            sync.current?.send({ phase: 'idle', eventId: session.id, index: Math.max(0,pendingIndex) });
            if (mounted.current) setDrawError(requestId
                ? `${getDrawErrorMessage(failure)} Cuba semula untuk mendapatkan keputusan cabutan yang sama.`
                : getDrawErrorMessage(failure));
        } finally {
            busy.current = false;
            if (mounted.current) setPhase('idle');
        }
    }

    async function resolveWinner(attended: boolean) {
        if (!session || !awaitingWinner || busy.current) return;
        busy.current=true;
        refreshGeneration.current+=1;
        setPhase('resolving');
        setDrawError('');
        if (awaitingWinner.nombor_hadiah) setSelectedPrize(awaitingWinner.nombor_hadiah);
        try {
            const response=await withDrawTimeout(async signal=>await getBrowserSupabase().rpc('resolve_main_prize',{
                draw_id:awaitingWinner.id,event_id:session.id,attended,
            }).abortSignal(signal));
            if (response.error) throw response.error;
            if (!mounted.current) return;
            const updated=response.data as CabutanPemenang;
            setWinner(updated);
            setWinners(previous=>previous.map(row=>row.id===updated.id?updated:row));
            const prize=updated.nombor_hadiah!;
            setSelectedPrize(prize);
            sync.current?.send({phase:'resolved',eventId:session.id,index:TOTAL_DRAW_COUNT-prize,drawId:updated.id,winner:updated});
        } catch (failure) {
            if (mounted.current) setDrawError(`${getDrawErrorMessage(failure)} Semak status atau cuba semula; keputusan yang sama akan dipulihkan.`);
        } finally {
            busy.current=false;
            if (mounted.current) setPhase('idle');
        }
    }

    const active = phase !== 'idle';
    const confirmedCount = winners.filter(row => !row.status_pemenang || row.status_pemenang === 'disahkan').length;
    const mainPrizesComplete = prizeChoices.filter(choice => choice.winner && choice.winner.status_pemenang !== 'menunggu').length;
    const slotProgress = useMemo(() => [
        ...([1, 2] as const).map(slot => ({ slot, label: `Slot ${slot}`, range: `Hadiah ${getDrawSlotRange(slot).firstPrize}–${getDrawSlotRange(slot).lastPrize}`, complete: getWinnerBoard(winners, slot).filter(row => row.winner).length, total: DRAW_SLOT_COUNTS[slot] })),
        { slot: 'grand', label: 'Hadiah utama', range: 'Hadiah 10–1', complete: mainPrizesComplete, total: 10 },
    ], [winners, mainPrizesComplete]);
    const status = loading ? 'Memuatkan cabutan' : error ? 'Cabutan tidak tersedia' : phase === 'requesting' ? 'Menyediakan cabutan' : phase === 'rolling' ? 'Cabutan berlangsung' : phase === 'resolving' ? 'Menyimpan keputusan' : pendingId ? 'Cabutan perlu disambung' : awaitingWinner ? 'Menunggu pengesahan' : !assignment ? 'Semua hadiah selesai' : eligible.length ? 'Sedia untuk cabutan' : 'Tiada calon layak';
    const buttonText = loading ? 'Memuatkan…' : phase === 'resolving' ? 'Menyimpan keputusan…' : phase === 'requesting' ? 'Menyediakan…' : phase === 'rolling' ? 'Sedang mencabut…' : pendingId ? 'Sambung cabutan yang sama' : !assignment ? 'Semua hadiah telah dicabut' : assignment.slot === 'grand' ? `Cabut hadiah ${assignment.prizeNumber}` : 'Mula cabutan';
    const stageHint = loading ? 'Peserta dan rekod cabutan sedang dimuatkan.' : error ? 'Selesaikan ralat di atas sebelum meneruskan cabutan.' : phase === 'rolling' ? 'Nombor dan nama dipaparkan serentak pada skrin utama.' : phase === 'requesting' ? 'Senarai peserta sedang disemak sebelum pemenang dipilih.' : pendingId ? 'Pulihkan keputusan yang sama tanpa memulakan cabutan baharu.' : awaitingWinner ? 'Pastikan pemenang berada di dewan sebelum mengesahkan hadiah.' : !assignment ? `Kesemua ${TOTAL_DRAW_COUNT} hadiah telah selesai. Lihat keputusan dalam senarai pemenang.` : winner?.status_pemenang === 'tidak_hadir' ? 'Cabut pengganti untuk hadiah yang sama.' : 'Tekan butang di bawah apabila VIP bersedia. Keputusan akan dipaparkan pada kedua-dua skrin.';

    return (
        <main ref={screenRef} className={`cabutan-page${showHistory ? ' has-history' : ''}`}>
            <div className="cabutan-toolbar">
                <Link href="/admin" className="cabutan-back"><ArrowLeft aria-hidden="true" /><span>Kembali ke admin</span></Link>
                <span className="cabutan-brand">Urus Setia Anugerah ARPA <span>Anugerah ARPA Kebangsaan 2026</span></span>
                <div className="cabutan-view-controls">
                    <Link href="/admin/cabutan/paparan" target="_blank" rel="noopener noreferrer" className="cabutan-view-button cabutan-projector-link" aria-label="Buka paparan utama dalam tab baharu" title="Buka paparan utama dalam tab baharu"><Monitor aria-hidden="true" /><span>Paparan utama</span></Link>
                    <button type="button" className="cabutan-view-button" onClick={() => setShowHistory(value => !value)} aria-expanded={showHistory} aria-controls="cabutan-history" aria-label={showHistory ? 'Sembunyikan pemenang' : 'Senarai pemenang'}>
                        {showHistory ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}<span>Senarai pemenang</span>
                    </button>
                    <button type="button" className="cabutan-view-button" onClick={toggleFullscreen} aria-pressed={isFullscreen} aria-label={isFullscreen ? 'Keluar skrin penuh' : 'Skrin penuh'} title={isFullscreen ? 'Keluar skrin penuh' : 'Skrin penuh'}>
                        {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}<span>{isFullscreen ? 'Keluar skrin penuh' : 'Skrin penuh'}</span>
                    </button>
                </div>
            </div>
            <header className="cabutan-header">
                <div><p className="cabutan-eyebrow">Anugerah ARPA Kebangsaan 2026</p><h1>Cabutan Bertuah</h1><p>{session?.tajuk || 'Anugerah ARPA Kebangsaan 2026'}</p></div>
                <dl className="cabutan-stats">
                    <div><dt><Users aria-hidden="true" />Sudah hadir</dt><dd>{loading || error ? '—' : attendance.length}</dd></div>
                    <div><dt><RotateCw aria-hidden="true" />Masih layak</dt><dd>{loading || error ? '—' : eligible.length}</dd></div>
                    <div><dt><Trophy aria-hidden="true" />Disahkan</dt><dd>{loading || error ? '—' : confirmedCount}<span> / {TOTAL_DRAW_COUNT}</span></dd></div>
                </dl>
            </header>
            {(error || drawError || syncError || fullscreenError || missingNumbers) && <div className="cabutan-alert" role="alert">
                {error && <p>{error}</p>}{drawError && <p>{drawError}</p>}{syncError && <p>{syncError}</p>}{fullscreenError && <p>{fullscreenError}</p>}
                {missingNumbers && <p>Nombor peserta belum tersedia. Semak migrasi nombor peserta sebelum cabutan.</p>}
            </div>}
            <ol className="cabutan-progress" aria-label="Kemajuan cabutan">
                {slotProgress.map(item => {
                    const current = !loading && !error && assignment?.slot === item.slot;
                    const complete = item.complete === item.total;
                    return <li key={item.slot} className={`${current ? 'is-current' : ''}${complete ? ' is-complete' : ''}`} aria-current={current ? 'step' : undefined}>
                        <span className="cabutan-progress-icon">{complete ? <CheckCircle2 aria-hidden="true" /> : item.slot === 'grand' ? <Trophy aria-hidden="true" /> : <Circle aria-hidden="true" />}</span>
                        <div><strong>{item.label}</strong><span>{item.range}</span></div>
                        <span className="cabutan-progress-count">{loading || error ? '—' : item.complete}<span> / {item.total}</span></span>
                        <progress max={item.total} value={loading || error ? 0 : item.complete} aria-label={`Kemajuan ${item.label}`} />
                    </li>;
                })}
            </ol>
            <div className="cabutan-layout">
                <section className={`cabutan-stage${celebrating ? ' is-celebrating' : ''}`} aria-labelledby="cabutan-stage-title" aria-busy={active}>
                    <div className="cabutan-stage-meta"><span><Sparkles aria-hidden="true" />Ruang cabutan</span><span className={`cabutan-status${awaitingWinner || pendingId || error ? ' needs-attention' : ''}`}><i aria-hidden="true" />{status}</span></div>
                    {celebrating && <div className="cabutan-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, index) => <i key={index} style={{ '--piece-x': `${index * 37 % 100}%`, '--piece-delay': `${index % 6 * 0.08}s` } as React.CSSProperties} />)}</div>}
                    <div className="cabutan-stage-body">
                        <div className="cabutan-machine-area">
                            <p className="cabutan-draw-position">{loading ? 'Memuatkan cabutan…' : error ? 'Cabutan tidak tersedia' : displayAssignment ? formatDrawPosition(displayAssignment) : 'Semua hadiah selesai'}</p>
                            <RollingNumberMachine drawId={phase === 'rolling' ? rollingWinner?.id ?? null : null} candidates={rollingCandidates} winner={phase === 'rolling' ? rollingWinner : winner} loading={loading} startedAt={rollingStartedAt} preparing={phase === 'requesting'} idleMessage="Nombor pemenang akan muncul di sini" onComplete={() => rollingFinished.current?.()} />
                            {winner && !active && <p className={`cabutan-result-status ${winner.status_pemenang ?? 'disahkan'}`}>
                                {winner.status_pemenang === 'menunggu' ? <Clock3 aria-hidden="true" /> : winner.status_pemenang === 'tidak_hadir' ? <RotateCw aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}
                                {winner.status_pemenang === 'menunggu' ? 'Menunggu pengesahan kehadiran' : winner.status_pemenang === 'tidak_hadir' ? 'Tidak hadir · cabut pengganti' : 'Pemenang disahkan'}
                            </p>}
                            {winner && !active && winnerAssignment?.slot === 'grand' && winner.status_pemenang !== 'tidak_hadir' && <p className="cabutan-stage-invitation">Dipersilakan naik ke pentas untuk menerima hadiah.</p>}
                        </div>
                        <div className="cabutan-result">
                            <p className="cabutan-action-label">{awaitingWinner ? 'Pengesahan hadiah' : pendingId ? 'Pemulihan cabutan' : active ? 'Cabutan semasa' : 'Cabutan seterusnya'}</p>
                            <p className="cabutan-action-prize">{loading || error ? '—' : assignment ? `${assignment.slot === 'grand' ? 'Hadiah utama' : 'Hadiah'} ${String(assignment.prizeNumber).padStart(2, '0')}` : `${TOTAL_DRAW_COUNT} hadiah selesai`}{assignment && !loading && !error && <span>{assignment.slot === 'grand' ? 'Pilihan VIP' : `Slot ${assignment.slot}`}</span>}</p>
                            <h2 id="cabutan-stage-title">{loading ? 'Sebentar lagi…' : error ? 'Semak sambungan anda.' : phase === 'rolling' ? 'Siapa yang bertuah?' : phase === 'requesting' ? 'Menyediakan cabutan…' : pendingId ? 'Sambung cabutan anda.' : awaitingWinner ? 'Pemenang ada di dewan?' : !assignment ? 'Terima kasih, semua!' : winner?.status_pemenang==='tidak_hadir' ? 'Pilih pemenang pengganti.' : 'Sedia untuk cabutan?'}</h2>
                            <div className="cabutan-winner">
                                <p className="cabutan-stage-hint">{stageHint}</p>
                            </div>
                            {awaitingWinner && !pendingId && phase!=='rolling' && phase!=='requesting' ? <div className="cabutan-resolution-actions">
                                <button type="button" className="cabutan-confirm-button" disabled={active} onClick={()=>void resolveWinner(true)}><CheckCircle2 aria-hidden="true" />{phase==='resolving'?'Menyimpan…':'Sahkan pemenang'}</button>
                                <button type="button" className="cabutan-redraw-button" disabled={active} onClick={()=>void resolveWinner(false)}><RotateCw aria-hidden="true" />Tidak hadir</button>
                                <p>Hadiah {awaitingWinner.nombor_hadiah ?? assignment?.prizeNumber} kekal dipilih untuk cabutan pengganti.</p>
                            </div> : <button type="button" className="cabutan-draw-button" onClick={() => void draw()} disabled={loading || active || !!error || ((!assignment || missingNumbers) && !pendingId)} aria-describedby="cabutan-rules">
                                {active || loading ? <Loader2 className="cabutan-spinner" aria-hidden="true" /> : pendingId ? <RotateCw aria-hidden="true" /> : <Sparkles aria-hidden="true" />}{buttonText}
                            </button>}
                            <p className="cabutan-save-note"><ShieldCheck aria-hidden="true" />Setiap cabutan direkodkan secara automatik.</p>
                            <details className="cabutan-rules"><summary>Syarat kelayakan<ChevronDown aria-hidden="true" /></summary><p id="cabutan-rules">Peserta yang sudah hadir layak mengikut tetapan pengecualian cabutan slot / utama di halaman Peserta. Pemenang terdahulu dikecualikan.</p></details>
                        </div>
                    </div>

                </section>
                <aside id="cabutan-history" className="cabutan-history" hidden={!showHistory} aria-labelledby="cabutan-history-title">
                    <header><Trophy aria-hidden="true" /><h2 id="cabutan-history-title">Senarai pemenang</h2><span>{winners.length}</span></header>
                    <p>Cabutan terkini dipaparkan dahulu.</p>
                    {loading ? <p>Memuatkan sejarah…</p> : winners.length ? <ol className="cabutan-history-list" tabIndex={0} aria-label="Pemenang mengikut cabutan terkini">{winners.map(person => <li key={person.id}><span className="cabutan-history-rank"><small>Hadiah</small>{getWinnerAssignment(winners,person.id)?.prizeNumber ?? '—'}</span><div><span className="cabutan-history-number">No. {passportNumber(person.no_pasport)}</span><h3>{person.nama_pegawai}</h3><p>{person.bahagian_unit}</p><span className={`cabutan-history-status ${person.status_pemenang ?? 'disahkan'}`}>{person.status_pemenang==='tidak_hadir'?'Tidak hadir · cabutan diganti':person.status_pemenang==='menunggu'?'Menunggu pengesahan':'Disahkan'}</span></div></li>)}</ol> : <div className="cabutan-history-empty"><Trophy aria-hidden="true" /><p>Belum ada pemenang</p><span>Keputusan akan muncul di sini selepas cabutan pertama.</span></div>}
                    <div className="cabutan-history-note"><CheckCircle2 aria-hidden="true" /><p>Sejarah kekal selepas refresh. Pemenang terdahulu dikecualikan.</p></div>
                </aside>
            </div>
            <footer className="cabutan-footer"><span>Urus Setia Anugerah ARPA</span><MusicWave /><span>Anugerah ARPA Kebangsaan 2026</span></footer>
            <div className="cabutan-announcement" role="status" aria-live="polite" aria-atomic="true">{winner && !active ? `Pemenang ${winner.nama_pegawai}, nombor peserta ${passportNumber(winner.no_pasport)}.` : status}</div>
        </main>
    );
}
