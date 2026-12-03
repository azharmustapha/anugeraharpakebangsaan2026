import type { CabutanPemenang } from '../types/database';

export const MAX_SIMPLE_DRAWS = 10000;

export function getSimpleDrawIndex(winners: Pick<CabutanPemenang,'id'|'dicipta_pada'|'status_pemenang'>[], id: string): number {
  return winners.filter(row=>row.status_pemenang !== 'tidak_hadir')
    .sort((a,b)=>a.dicipta_pada.localeCompare(b.dicipta_pada) || a.id.localeCompare(b.id))
    .findIndex(row=>row.id === id);
}

export function advanceDrawQueue<T extends { startedAt: number }>(queue: T[], now: number): T[] {
  return queue.slice(1).map((draw,index) => index === 0 ? {...draw,startedAt:now} : draw);
}

export function reconcileDisplayedWinner<T extends Pick<CabutanPemenang,'id' | 'status_pemenang'>>(winner: T | null, history: T[]): T | null {
  if (!winner) return null;
  const current = history.find(row => row.id === winner.id) ?? winner;
  return current.status_pemenang === 'tidak_hadir' ? null : current;
}

export function parseDrawTotal(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const total = Number(value);
  return Number.isSafeInteger(total) && total >= 1 && total <= MAX_SIMPLE_DRAWS ? total : null;
}

export function getSimpleDrawProgress(winners: Pick<CabutanPemenang, 'status_pemenang'>[], total: number | null) {
  const completed = winners.filter(winner => winner.status_pemenang !== 'tidak_hadir').length;
  return { completed, total, remaining: total === null ? null : Math.max(0,total-completed), finished: total !== null && completed >= total };
}
