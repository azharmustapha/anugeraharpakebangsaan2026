'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabaseClient';
import { loadCabutanWinners, loadDrawParticipants } from '@/lib/admin-data';
import { createDrawId, getDrawErrorMessage, getEligibleDrawParticipants, withDrawTimeout } from '@/lib/cabutan';
import { completePendingDraw, ensurePendingDraw, readPendingDraw, readPendingDrawEvent, rememberPendingDrawEvent, validateDrawSnapshot } from '@/lib/draw-state';
import { connectDrawSync, type LiveDraw } from '@/lib/draw-sync';
import { createRollingCandidates } from '@/lib/rolling-draw';
import { advanceDrawQueue, getSimpleDrawIndex, getSimpleDrawProgress, MAX_SIMPLE_DRAWS, reconcileDisplayedWinner } from '@/lib/simple-draw';
import { startPolling } from '@/lib/polling';
import type { CabutanPemenang, Perhimpunan } from '@/types/database';

type People = Awaited<ReturnType<typeof loadDrawParticipants>>;

export function useSimpleDraw(projector: boolean) {
  const [session, setSession] = useState<Perhimpunan | null>(null);
  const [people, setPeople] = useState<People>([]);
  const [winners, setWinners] = useState<CabutanPemenang[]>([]);
  const [winner, setWinner] = useState<CabutanPemenang | null>(null);
  const [queue, setQueue] = useState<LiveDraw[]>([]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busy = useRef(false);
  const generation = useRef(0);
  const alive = useRef(true);
  const seen = useRef(new Set<string>());
  const sync = useRef<ReturnType<typeof connectDrawSync> | null>(null);
  const playback = queue[0] ?? null;

  const enqueue = useCallback((draw: LiveDraw) => {
    if (seen.current.has(draw.drawId)) return;
    seen.current.add(draw.drawId);
    setPreparing(false);
    setQueue(previous => [...previous,draw]);
  }, []);

  useEffect(() => {
    alive.current = true;
    let eventId: string | null = null;
    let initialized = false;
    const stop = startPolling(async () => {
      if (busy.current) return null;
      const version = generation.current;
      const client = getBrowserSupabase();
      return withDrawTimeout(async signal => {
        if (!eventId && !projector) eventId = readPendingDrawEvent(localStorage);
        let query = client.from('perhimpunan').select('*');
        query = eventId ? query.eq('id',eventId) : query.eq('status_aktif',true);
        const { data, error: failure } = await query.abortSignal(signal).maybeSingle();
        if (failure) throw failure;
        if (!data) throw new Error('Tiada sesi aktif. Aktifkan sesi di halaman pentadbir.');
        if (!Object.hasOwn(data,'jumlah_cabutan')) throw new Error('Naik taraf database cabutan diperlukan sebelum skrin ini boleh digunakan.');
        const event = data as Perhimpunan;
        const [attendees, history] = await Promise.all([
          loadDrawParticipants(client,event.id,signal),loadCabutanWinners(client,event.id,signal),
        ]);
        const stored = projector ? null : readPendingDraw(localStorage,event.id);
        return { event, attendees, history, stored, version };
      }).catch(failure => { if (alive.current) setError(getDrawErrorMessage(failure)); throw failure; });
    }, result => {
      if (!result || busy.current || result.version !== generation.current) return;
      eventId = result.event.id;
      setSession(result.event);
      setPeople(result.attendees);
      setWinners(result.history);
      setPendingId(result.stored);
      setLoading(false);
      setError('');
      if (projector && initialized) {
        setWinner(previous => reconcileDisplayedWinner(previous,result.history));
        setQueue(previous => previous.flatMap(item => {
          const updated = reconcileDisplayedWinner(item.winner,result.history);
          return updated ? [{...item,winner:updated}] : [];
        }));
        const unseen = result.history.filter(row => !seen.current.has(row.id) && row.status_pemenang !== 'tidak_hadir')
          .sort((a,b) => a.dicipta_pada.localeCompare(b.dicipta_pada) || a.id.localeCompare(b.id));
        for (const row of unseen) enqueue({ phase:'rolling',eventId,drawId:row.id,
          index:Math.max(0,getSimpleDrawIndex(result.history,row.id)),
          startedAt:Date.now(),winner:row,candidates:createRollingCandidates(
            result.attendees.flatMap(p=>typeof p.no_pasport === 'number' ? [{id:p.id,no_pasport:p.no_pasport}] : []),result.attendees,row) });
      } else {
        result.history.forEach(row => seen.current.add(row.id));
        setWinner(result.history.find(row => row.status_pemenang !== 'tidak_hadir') ?? null);
      }
      initialized = true;
    }, () => {
      setLoading(false);
    },3000);
    return () => { alive.current = false; stop(); };
  }, [projector,enqueue]);

  const sessionId = session?.id;
  useEffect(() => {
    if (!sessionId) return;
    const connection = connectDrawSync(getBrowserSupabase(),sessionId,message => {
      if (!projector) return;
      if (message.phase === 'rolling') enqueue(message);
      else if (message.phase === 'preparing') setPreparing(true);
      else if (message.phase === 'idle') setPreparing(false);
      else if (message.phase === 'resolved') {
        setWinner(message.winner.status_pemenang === 'tidak_hadir' ? null : message.winner);
        setQueue(previous => previous.filter(item => item.drawId !== message.drawId));
        setWinners(previous => [message.winner,...previous.filter(row => row.id !== message.drawId)]);
      }
    },MAX_SIMPLE_DRAWS);
    sync.current = connection;
    return () => { connection.close(); sync.current = null; };
  }, [sessionId,projector,enqueue]); // Keep the same channel across session refreshes.

  useEffect(() => {
    if (!preparing || !projector) return;
    const timeout = setTimeout(() => setPreparing(false),22000);
    return () => clearTimeout(timeout);
  },[preparing,projector]);

  function finishPlayback() {
    if (!playback) return;
    setWinner(playback.winner);
    setQueue(previous => advanceDrawQueue(previous,Date.now()));
    if (!projector && session) {
      try { setPendingId(completePendingDraw(localStorage,session.id,playback.drawId)); }
      catch (failure) { setError(getDrawErrorMessage(failure)); }
      busy.current = false;
      setWorking(false);
      sync.current?.send({phase:'idle',eventId:session.id,index:playback.index});
    }
  }

  async function draw() {
    if (!session || projector || busy.current) return;
    busy.current = true;
    generation.current++;
    setWorking(true);
    setPreparing(true);
    setError('');
    setNotice('');
    let requestId: string | null = null;
    let rolling = false;
    const index = Math.min(MAX_SIMPLE_DRAWS-1,getSimpleDrawProgress(winners,session.jumlah_cabutan ?? null).completed);
    sync.current?.send({phase:'preparing',eventId:session.id,index});
    try {
      // Persist before sending; a timed-out request must use this same ID.
      rememberPendingDrawEvent(localStorage,session.id);
      requestId = ensurePendingDraw(localStorage,session.id,createDrawId);
      setPendingId(requestId);
      const response = await withDrawTimeout(async signal => await getBrowserSupabase()
        .rpc('draw_simple_winner',{draw_id:requestId,event_id:session.id}).abortSignal(signal));
      if (response.error) {
        if (['P0001','P0002','22023','42501'].includes(response.error.code)) {
          setPendingId(completePendingDraw(localStorage,session.id,requestId));
        }
        throw response.error;
      }
      const saved = validateDrawSnapshot(response.data,requestId,session.id,MAX_SIMPLE_DRAWS);
      if (!alive.current) return;
      setWinners(previous => [saved.winner,...previous.filter(row => row.id !== saved.winner.id)]);
      if (saved.winner.status_pemenang === 'tidak_hadir') {
        setPendingId(completePendingDraw(localStorage,session.id,requestId));
        setNotice('Cabutan terdahulu telah diselesaikan. Anda boleh memulakan cabutan seterusnya.');
        return;
      }
      const draw: LiveDraw = {phase:'rolling',eventId:session.id,drawId:requestId,
        index:saved.drawIndex ?? index,startedAt:Date.now(),winner:saved.winner,
        candidates:createRollingCandidates(saved.candidates,people,saved.winner)};
      // Local recovery deliberately replays even when this ID is in seen.
      setQueue([draw]);
      rolling = true;
      sync.current?.send(draw);
    } catch (failure) { if (alive.current) setError(getDrawErrorMessage(failure)); }
    finally {
      setPreparing(false);
      if (!rolling) {
        busy.current = false;
        setWorking(false);
        sync.current?.send({phase:'idle',eventId:session.id,index});
      }
    }
  }

  async function saveTotal(total: number): Promise<boolean> {
    if (!session || busy.current || projector) return false;
    busy.current = true;
    generation.current++;
    setWorking(true);
    setError('');
    setNotice('');
    try {
      const { data, error: failure } = await withDrawTimeout(async signal => await getBrowserSupabase()
        .rpc('set_draw_total',{event_id:session.id,winner_total:total}).abortSignal(signal));
      if (failure) throw failure;
      if (!alive.current) return false;
      setSession(data as Perhimpunan);
      setNotice(`Jumlah ${total} cabutan telah disimpan.`);
      return true;
    } catch (failure) { setError(getDrawErrorMessage(failure)); return false; }
    finally { busy.current = false; setWorking(false); }
  }

  async function resolveLegacy(attended: boolean) {
    const pending = winners.find(row => row.status_pemenang === 'menunggu');
    if (!session || !pending || busy.current || projector) return;
    busy.current = true;
    generation.current++;
    setWorking(true);
    setError('');
    try {
      const { data,error: failure } = await withDrawTimeout(async signal => await getBrowserSupabase()
        .rpc('resolve_main_prize',{draw_id:pending.id,event_id:session.id,attended}).abortSignal(signal));
      if (failure) throw failure;
      const resolved = data as CabutanPemenang;
      setWinners(previous => previous.map(row => row.id === resolved.id ? resolved : row));
      setWinner(attended ? resolved : null);
      sync.current?.send({phase:'resolved',eventId:session.id,index:0,drawId:resolved.id,winner:resolved});
    } catch (failure) { setError(getDrawErrorMessage(failure)); }
    finally { busy.current = false; setWorking(false); }
  }

  return { session,people,winners,winner,playback,pendingId,loading,working,preparing,error,notice,
    eligible:getEligibleDrawParticipants(people,winners),
    progress:getSimpleDrawProgress(winners,session?.jumlah_cabutan ?? null),
    awaiting:winners.find(row => row.status_pemenang === 'menunggu') ?? null,
    draw,saveTotal,finishPlayback,resolveLegacy };
}

