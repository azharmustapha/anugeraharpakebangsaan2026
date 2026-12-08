'use client';

import { useEffect, useRef, useState } from 'react';
import { formatDrawNumber } from '@/lib/cabutan-program';
import { startRollingPlayback, type RollingParticipant } from '@/lib/rolling-draw';
import type { CabutanPemenang } from '@/types/database';
import './rolling-number-machine.css';

interface Props {
  drawId: string | null;
  candidates: RollingParticipant[];
  winner: CabutanPemenang | null;
  onComplete?: () => void;
  loading?: boolean;
  startedAt?: number;
  preparing?: boolean;
  idleMessage?: string;
}

export default function RollingNumberMachine({ drawId, candidates, winner, onComplete, loading, startedAt, preparing, idleMessage = 'Tekan butang Mula cabutan pada tablet' }: Props) {
  const [frame, setFrame] = useState<{ drawId: string; person: RollingParticipant | null } | null>(null);
  const completion = useRef(onComplete);
  useEffect(() => { completion.current = onComplete; }, [onComplete]);
  useEffect(() => {
    if (!drawId) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return startRollingPlayback(candidates, person => {
      if (!reducedMotion) setFrame({ drawId, person });
    }, () => completion.current?.(), globalThis, startedAt);
  }, [drawId, candidates, startedAt]);

  const rolling = !!drawId;
  const person = rolling ? (frame?.drawId === drawId ? frame.person : candidates[0] ?? null) : winner;
  const number = person ? formatDrawNumber(person.no_pasport) : '––––';
  const label = loading ? 'Memuatkan peserta' : preparing ? 'Menyediakan cabutan…' : rolling ? 'Nombor dan nama sedang bergilir' : winner ? 'Tahniah kepada pemenang!' : 'Menanti cabutan VIP';

  return <div className={`rolling-machine${rolling ? ' is-rolling' : ''}${winner && !rolling ? ' has-winner' : ''}`} data-state={rolling ? 'rolling' : winner ? 'winner' : 'waiting'}>
    <p className="rolling-machine-label">{label}</p>
    <div className="rolling-machine-window" aria-hidden={rolling || undefined}>
      <div className="rolling-machine-digits" aria-label={`Nombor peserta ${number}`}>
        {Array.from(number).map((digit, index) => <span className="rolling-machine-reel" key={index}><strong key={`${drawId}-${digit}`}>{digit}</strong></span>)}
      </div>
      <div className="rolling-machine-person" aria-live="off"><h3>{person?.nama_pegawai || (preparing ? 'Menyediakan cabutan…' : rolling ? 'Cabutan sedang berlangsung…' : idleMessage)}</h3><p>{person?.bahagian_unit || 'Majlis Pengiktirafan ARPA 2026'}</p></div>
    </div>
    <p className="rolling-machine-duration">{rolling ? 'Rolling selama 2 saat' : winner ? 'No. Peserta dan nama pemenang' : 'Nombor dan nama hadirin akan dipaparkan di sini'}</p>
    <span className="rolling-machine-announcement" role="status" aria-live="polite" aria-atomic="true">{rolling ? 'Cabutan sedang berlangsung selama dua saat.' : winner ? `Pemenang nombor ${number}, ${winner.nama_pegawai}, ${winner.bahagian_unit}.` : label}</span>
  </div>;
}
