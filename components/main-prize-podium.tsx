'use client';

import type { CSSProperties } from 'react';
import { useEffect, useRef } from 'react';
import { Check, Clock3, Crown } from 'lucide-react';
import { formatDrawNumber, getMainPrizeChoices, MAIN_PRIZE_COUNT } from '@/lib/cabutan-program';
import type { CabutanPemenang } from '@/types/database';
import styles from './main-prize-podium.module.css';

const stageOrder = [10, 8, 6, 4, 2, 1, 3, 5, 7, 9];

export default function MainPrizePodium({ winners }: { winners: CabutanPemenang[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const prizes = getMainPrizeChoices(winners).reverse();
  const confirmed = prizes.filter(prize => prize.winner && prize.winner.status_pemenang !== 'menunggu').length;

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport) viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
  }, []);

  return <section className={styles.podium} aria-labelledby="main-prize-podium-title">
    <header className={styles.heading}>
      <h2 id="main-prize-podium-title">Pentas pemenang</h2>
      <div className={styles.progress} role="status"><Check aria-hidden="true" /><strong>{confirmed}</strong><span>/ {MAIN_PRIZE_COUNT} disahkan</span></div>
    </header>
    <div ref={viewportRef} className={styles.viewport} tabIndex={0} role="region" aria-label="Podium sepuluh hadiah utama; leret untuk melihat semua hadiah pada skrin kecil">
      <ol className={styles.stage} aria-label="Pemenang hadiah utama">
        {prizes.map(({ prizeNumber, winner }) => {
          const pending = winner?.status_pemenang === 'menunggu';
          const status = !winner ? 'Belum dicabut' : pending ? 'Menunggu pengesahan' : 'Disahkan';
          return <li key={prizeNumber} value={prizeNumber}
            className={`${styles.place}${prizeNumber === 1 ? ` ${styles.first}` : ''}${!winner ? ` ${styles.empty}` : ''}${pending ? ` ${styles.pending}` : ''}`}
            style={{ order: stageOrder.indexOf(prizeNumber), '--podium-level': 11 - prizeNumber } as CSSProperties}
            aria-live="polite" aria-atomic="true"
            aria-label={`Hadiah ${prizeNumber}: ${winner ? `${winner.nama_pegawai}, nombor peserta ${formatDrawNumber(winner.no_pasport)}, ${winner.bahagian_unit}. ` : ''}${status}`}>
            <div key={winner?.id ?? 'empty'} className={styles.details}>
              <span className={styles.numberLabel}>No. Peserta</span>
              <strong className={styles.number}>{winner ? formatDrawNumber(winner.no_pasport) : '––––'}</strong>
              <h3 className={styles.name}>{winner?.nama_pegawai ?? 'Menanti pemenang'}</h3>
              {winner && <p className={styles.division}>{winner.bahagian_unit}</p>}
              {winner && <span className={styles.status}>{pending ? <Clock3 aria-hidden="true" /> : <Check aria-hidden="true" />}{status}</span>}
            </div>
            <div className={styles.step} aria-hidden="true">
              {prizeNumber === 1 && <Crown className={styles.crown} />}
              <strong>{prizeNumber}</strong>
            </div>
          </li>;
        })}
      </ol>
    </div>
    <p className={styles.scrollHint}>Leret podium untuk melihat semua 10 hadiah.</p>
  </section>;
}

