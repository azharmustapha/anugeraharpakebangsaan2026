'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Maximize, Minimize, Pause, Play, Radio, Trophy } from 'lucide-react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadCabutanWinners, loadDrawParticipants } from '@/lib/admin-data';
import { getEligibleDrawParticipants, withDrawTimeout } from '@/lib/cabutan';
import { startPolling } from '@/lib/polling';
import { formatDrawNumber, formatDrawPosition, getDrawAssignment, getWinnerAssignment, getDrawSlotRange, getGrandPrizeWinners, getWinnerBoard, getNextDrawAssignment, getRestingDrawWinner, shouldReplayDraw, type ProjectorView } from '@/lib/cabutan-program';
import { connectDrawSync, mergeLiveDraw } from '@/lib/draw-sync';
import { createRollingCandidates, getUnseenDraws, type RollingParticipant } from '@/lib/rolling-draw';
import RollingNumberMachine from './rolling-number-machine';
import MainPrizePodium from './main-prize-podium';
import { MusicWave } from './concert-artwork';
import type { CabutanPemenang, Perhimpunan } from '@/types/database';
import './cabutan-projector.css';

export default function CabutanProjector() {
  const [session, setSession] = useState<Perhimpunan | null>(null);
  const [winners, setWinners] = useState<CabutanPemenang[]>([]);
  const [slot, setSlot] = useState<ProjectorView>('live');
  const [queue, setQueue] = useState<{ winner: CabutanPemenang; candidates: RollingParticipant[]; startedAt?: number; index: number }[]>([]);
  const [preparingIndex, setPreparingIndex] = useState<number | null>(null);
  const [holdingId, setHoldingId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fullscreenError, setFullscreenError] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const screenRef = useRef<HTMLElement>(null);
  const completedDraws = useRef(new Set<string>());

  useEffect(() => {
    const client = getBrowserSupabase();
    // Retain this event for the lifetime of the screen; do not silently mix events.
    let event: Perhimpunan | null = null;
    let people: Awaited<ReturnType<typeof loadDrawParticipants>> = [];
    let initialized = false;
    let statusGeneration = 0;
    const seen = new Set<string>();
    const finished = new Set<string>();
    let connection: ReturnType<typeof connectDrawSync> | null = null;
    const stopPolling = startPolling(() => withDrawTimeout(async signal => {
      const generation = statusGeneration;
      let currentEvent = event;
      if (!currentEvent) {
        const { data, error } = await client.from('perhimpunan').select('*').eq('status_aktif', true).abortSignal(signal).maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('Tiada sesi aktif.');
        currentEvent = data as Perhimpunan;
      }
      const history = await loadCabutanWinners(client, currentEvent.id, signal);
      const unseen = getUnseenDraws(history, seen);
      const currentPeople = !initialized ? await loadDrawParticipants(client, currentEvent.id, signal) : people;
      return { session: currentEvent, winners: history, unseen, people: currentPeople, generation };
    }), result => {
      if (result.generation!==statusGeneration) return;
      // Commit only accepted refreshes; an expired request may still finish late.
      event = result.session;
      people = result.people;
      setSession(result.session);
      if (!initialized) {
        result.winners.forEach(winner => seen.add(winner.id));
        result.winners.filter(winner=>!shouldReplayDraw(winner,true)).forEach(winner=>finished.add(winner.id));
        setWinners(result.winners);
        initialized = true;
        connection = connectDrawSync(client, result.session.id, message => {
          if (message.phase === 'preparing') {
            setPreparingIndex(message.index);
          } else if (message.phase === 'idle') {
            setPreparingIndex(null);
          } else if (message.phase === 'rolling') {
            setPreparingIndex(null);
            if (finished.has(message.drawId)) return;
            seen.add(message.drawId);
            setQueue(previous => mergeLiveDraw(previous.filter(item => !finished.has(item.winner.id)), message));
            setHoldingId(null);
          } else if (message.phase === 'resolved') {
            statusGeneration+=1;
            finished.add(message.drawId);
            seen.add(message.drawId);
            setPreparingIndex(null);
            setQueue(previous=>previous.filter(item=>item.winner.id!==message.drawId));
            setHoldingId(null);
            setWinners(previous=>[message.winner,...previous.filter(row=>row.id!==message.drawId)]);
          }
        });
      } else if (result.unseen.length) {
        const restored = result.unseen.filter(winner=>!shouldReplayDraw(winner,true));
        restored.forEach(winner=>{seen.add(winner.id);finished.add(winner.id);});
        if (restored.length) setWinners(previous=>[...restored,...previous.filter(row=>!restored.some(winner=>winner.id===row.id))]);
        const additions = result.unseen.filter(winner=>shouldReplayDraw(winner,true)).map(winner => {
          seen.add(winner.id);
          const index = (getWinnerAssignment(result.winners,winner.id)?.ordinal ?? 1)-1;
          const eligible = getEligibleDrawParticipants(result.people, result.winners.filter(row => row.id !== winner.id), getDrawAssignment(index)?.slot);
          const snapshot = eligible.map(person => ({ id: person.id, no_pasport: person.no_pasport! }));
          // A newly checked-in winner may be absent from a concurrently read attendance page.
          if (!snapshot.some(person => person.id === winner.peserta_id)) snapshot.push({ id: winner.peserta_id, no_pasport: winner.no_pasport });
          return { winner, candidates: createRollingCandidates(snapshot, result.people, winner), index };
        });
        setQueue(previous => {
          let next = previous;
          for (const addition of additions) if (!next.some(item => item.winner.id === addition.winner.id) && !finished.has(addition.winner.id)) next = [...next, addition];
          return next;
        });
        setPreparingIndex(null);
      }
      // Status changes are updates to an existing result, never new animations.
      // Do not expose newly saved winners until their queued rolling has finished.
      setWinners(previous=>previous.map(winner=>result.winners.find(row=>row.id===winner.id) ?? winner));
      setQueue(previous=>previous.map(item=>{
        const saved=result.winners.find(row=>row.id===item.winner.id);
        return saved && saved.status_pemenang!==item.winner.status_pemenang ? {...item,winner:saved} : item;
      }));
      setLoading(false);
      setError('');
    }, () => {
      setLoading(false);
      setError('Paparan belum dapat disegarkan. Semak sambungan dan sesi log masuk pentadbir. Percubaan semula berjalan secara automatik.');
    }, 500);
    // Keep completion IDs outside state so a late broadcast never replays a result.
    completedDraws.current = finished;
    return () => { stopPolling(); connection?.close(); };
  }, []);

  useEffect(() => {
    if (preparingIndex === null) return;
    // The controller may close or lose its connection before sending idle/result.
    // Two bounded requests can take 40 seconds; afterwards resume saved results.
    const timer = setTimeout(() => setPreparingIndex(null), 45000);
    return () => clearTimeout(timer);
  }, [preparingIndex]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === screenRef.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  useEffect(() => {
    if (!holdingId) return;
    // Every queued draw must visibly stop on its winner before the next roll.
    const timer = setTimeout(() => {
      setQueue(previous => previous.filter(item => item.winner.id !== holdingId));
      setHoldingId(null);
    }, 1500);
    return () => clearTimeout(timer);
  }, [holdingId]);

  const board = useMemo(() => getWinnerBoard(winners, slot === 2 ? 2 : 1), [winners, slot]);
  const grandPrizes = useMemo(() => getGrandPrizeWinners(winners), [winners]);
  const boardRange = getDrawSlotRange(slot === 2 ? 2 : 1);
  const filled = board.filter(cell => cell.winner).length;
  const lastBoardWinner = board.findLast(cell => cell.winner)?.winner;
  const title = slot === 'live' ? 'Cabutan langsung' : slot === 'grand' ? 'Hadiah utama' : `Slot ${slot}`;
  const activeDraw = queue[0];
  const isRolling = !!activeDraw && holdingId !== activeDraw.winner.id;
  const restingWinner = useMemo(() => getRestingDrawWinner(winners), [winners]);
  const currentWinner = preparingIndex !== null ? null : activeDraw?.winner ?? restingWinner;
  const currentAssignment = preparingIndex!==null ? getDrawAssignment(preparingIndex)
    : activeDraw ? getDrawAssignment(activeDraw.index) : currentWinner ? getWinnerAssignment(winners,currentWinner.id) : getNextDrawAssignment(winners);
  const idleCandidates = useMemo<RollingParticipant[]>(() => [], []);

  function finishCurrentDraw() {
    if (!activeDraw || holdingId === activeDraw.winner.id) return;
    completedDraws.current.add(activeDraw.winner.id);
    setWinners(previous => [activeDraw.winner, ...previous.filter(row => row.id !== activeDraw.winner.id)]);
    setHoldingId(activeDraw.winner.id);
  }

  async function toggleFullscreen() {
    setFullscreenError('');
    try {
      if (document.fullscreenElement === screenRef.current) await document.exitFullscreen();
      else if (screenRef.current?.requestFullscreen) await screenRef.current.requestFullscreen();
      else throw new Error('Fullscreen unavailable');
    } catch { setFullscreenError('Skrin penuh tidak tersedia. Gunakan pilihan skrin penuh pada pelayar.'); }
  }

  function selectSlot(value: ProjectorView) {
    setSlot(value);
    setPaused(false);
  }

  return <main ref={screenRef} className={`cabutan-projector${fullscreen ? ' is-fullscreen' : ''}`}>
    <nav className="projector-controls" aria-label="Kawalan paparan cabutan">
      <Link href="/admin/cabutan" aria-label="Kembali ke tablet VIP"><ArrowLeft aria-hidden="true" /><span>Tablet VIP</span></Link>
      <div className="projector-slot-controls">
        <button type="button" aria-pressed={slot === 'live'} onClick={() => selectSlot('live')}><Radio aria-hidden="true" />Cabutan langsung</button>
        <button type="button" aria-pressed={slot === 1} onClick={() => selectSlot(1)}>Slot 1 · 82</button>
        <button type="button" aria-pressed={slot === 2} onClick={() => selectSlot(2)}>Slot 2 · 82</button>
        <button type="button" aria-pressed={slot === 'grand'} onClick={() => selectSlot('grand')}><Trophy aria-hidden="true" />Hadiah utama · 10</button>
      </div>
      <div className="projector-view-controls">
        <button type="button" aria-pressed={paused} onClick={() => setPaused(value => !value)}>{paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}<span>{paused ? 'Sambung paparan' : 'Sela masa'}</span></button>
        <button type="button" onClick={toggleFullscreen} aria-pressed={fullscreen}>{fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}<span>{fullscreen ? 'Keluar skrin penuh' : 'Skrin penuh'}</span></button>
      </div>
    </nav>
    {(error || fullscreenError) && <div className="projector-alert" role="alert">{error && <p>{error}</p>}{fullscreenError && <p>{fullscreenError}</p>}</div>}
    <section className={`projector-screen${slot === 'grand' ? ' is-grand' : ''}${slot === 'live' ? ' is-live' : ''}${paused ? ' is-paused' : ''}`} aria-label={`Paparan utama ${paused ? 'sela masa' : title}`}>
      <header className="projector-heading">
        <div className="projector-wordmark"><strong>ARPA</strong><span>Kebangsaan<br />2026</span></div>
        <div className="projector-title"><p>{session?.tajuk || 'Anugerah ARPA Kebangsaan 2026'}</p><h1>Cabutan Bertuah</h1></div>
        <div className="projector-slot-label"><strong>{paused ? 'Sela masa' : title}</strong><span>{paused ? 'Cabutan akan bersambung' : slot === 'live' ? preparingIndex !== null ? 'Menyediakan cabutan…' : isRolling ? 'Cabutan sedang berlangsung' : currentWinner ? 'Pemenang cabutan' : 'Sedia untuk cabutan VIP' : slot === 'grand' ? `${grandPrizes.length} hadiah dicabut` : `${filled} / ${boardRange.total} nombor`}</span></div>
      </header>
      <div className="projector-live" hidden={loading || paused || slot !== 'live'}>
        <p className="projector-live-assignment">{formatDrawPosition(currentAssignment)}</p>
        <RollingNumberMachine drawId={isRolling && preparingIndex === null ? activeDraw.winner.id : null} candidates={activeDraw?.candidates ?? idleCandidates} winner={currentWinner} startedAt={activeDraw?.startedAt} preparing={preparingIndex !== null} onComplete={finishCurrentDraw} loading={loading} />
        {!isRolling && currentWinner && currentAssignment?.slot==='grand' && <p className={`projector-winner-status ${currentWinner.status_pemenang ?? 'disahkan'}`}>{currentWinner.status_pemenang==='menunggu'?'Menunggu pengesahan kehadiran':currentWinner.status_pemenang==='tidak_hadir'?`Pemenang tidak hadir · hadiah ${currentAssignment.prizeNumber} akan dicabut semula`:'Pemenang disahkan'}</p>}
        {!isRolling && currentWinner && currentAssignment?.slot === 'grand' && <p className="projector-stage-invitation">Dipersilakan naik ke pentas untuk menerima hadiah.</p>}
      </div>
      {loading ? <div className="projector-intermission" role="status"><Trophy aria-hidden="true" /><h2>Memuatkan keputusan cabutan…</h2></div>
        : paused ? <div className="projector-intermission"><Trophy aria-hidden="true" /><h2>Rezeki anda menanti.</h2><p>Cabutan bertuah akan bersambung sebentar lagi.</p><span>Selamat menikmati acara majlis</span></div>
          : slot === 'live' ? null : slot === 'grand' ? <MainPrizePodium winners={winners} />
            : <section className="projector-board-section" aria-label={`Keputusan Slot ${slot}`}>
              <div className="projector-board-heading">
                <div><h2>Senarai pemenang <span>Slot {slot}</span></h2><p>Cabutan {boardRange.firstPrize}–{boardRange.lastPrize}</p></div>
                <div className="projector-board-progress"><span>{filled === boardRange.total && <Check aria-hidden="true" />}<strong>{filled}</strong> / {boardRange.total} <span>{filled === boardRange.total ? 'lengkap' : 'dicabut'}</span></span><progress value={filled} max={boardRange.total} aria-label={`Kemajuan Slot ${slot}`} /></div>
              </div>
              <div className="projector-board-key"><span>No. cabutan <span className="projector-key-sample">No. peserta</span></span><span><i aria-hidden="true" />{filled ? 'Pemenang terkini ditandakan' : 'Menanti cabutan pertama'}</span></div>
              <ol className="projector-number-board" aria-label={`${boardRange.total} nombor pemenang Slot ${slot}`} start={boardRange.firstPrize}>
                {board.map(cell => <li key={cell.ordinal} className={`${cell.winner ? 'is-drawn' : 'is-waiting'}${cell.winner && cell.winner.id === lastBoardWinner?.id ? ' is-latest' : ''}`} aria-label={`Cabutan ${cell.prizeNumber}: ${cell.winner ? `nombor peserta ${formatDrawNumber(cell.winner.no_pasport)}${cell.winner.id === lastBoardWinner?.id ? ', pemenang terkini dalam slot' : ''}` : 'belum dicabut'}`}>
                  <span className="projector-draw-ordinal" aria-hidden="true">{cell.prizeNumber}</span><strong className="projector-participant-number" aria-hidden="true">{cell.winner ? formatDrawNumber(cell.winner.no_pasport) : '—'}</strong>
                </li>)}
              </ol>
            </section>}
      <footer className="projector-footer"><span>Urus Setia Anugerah ARPA</span><MusicWave /><span>{paused ? 'Anugerah ARPA Kebangsaan 2026' : 'Tahniah kepada semua pemenang'}</span><span>Anugerah ARPA Kebangsaan 2026</span></footer>
    </section>
    <p className={`projector-sync-note${error ? ' has-error' : ''}`} role="status"><i aria-hidden="true" />{loading ? 'Memuatkan rekod…' : error ? 'Sambungan terganggu · keputusan terakhir dikekalkan' : 'Paparan disegerakkan dengan tablet VIP'}</p>
  </main>;
}
