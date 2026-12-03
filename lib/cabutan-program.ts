import type { CabutanPemenang } from '../types/database';

export type DrawSlot = 1 | 2 | 'grand';
export type ProjectorView = DrawSlot | 'live';
export const DRAW_SLOT_COUNTS = { 1: 82, 2: 82 } as const;
export const MAIN_PRIZE_COUNT = 10;
export const ORDINARY_DRAW_COUNT = DRAW_SLOT_COUNTS[1] + DRAW_SLOT_COUNTS[2];
export const TOTAL_DRAW_COUNT = ORDINARY_DRAW_COUNT + MAIN_PRIZE_COUNT;

export function getDrawSlotRange(slot: 1 | 2) {
  const offset = slot === 1 ? 0 : DRAW_SLOT_COUNTS[1];
  return { firstOrdinal: offset + 1, lastOrdinal: offset + DRAW_SLOT_COUNTS[slot], firstPrize: MAIN_PRIZE_COUNT + offset + 1, lastPrize: MAIN_PRIZE_COUNT + offset + DRAW_SLOT_COUNTS[slot], total: DRAW_SLOT_COUNTS[slot] };
}
export interface DrawAssignment {
  slot: DrawSlot;
  ordinal: number;
  prizeNumber: number;
}

export function getDrawAssignment(index: number): DrawAssignment | null {
  if (!Number.isSafeInteger(index) || index < 0 || index >= TOTAL_DRAW_COUNT) return null;
  const slot = index < DRAW_SLOT_COUNTS[1] ? 1 : index < ORDINARY_DRAW_COUNT ? 2 : 'grand';
  return { slot, ordinal: index + 1, prizeNumber: slot === 'grand' ? TOTAL_DRAW_COUNT - index : MAIN_PRIZE_COUNT + index + 1 };
}

export function getPrizeAssignment(prizeNumber: number): DrawAssignment | null {
  if (!Number.isSafeInteger(prizeNumber) || prizeNumber < 1 || prizeNumber > TOTAL_DRAW_COUNT) return null;
  return getDrawAssignment(prizeNumber <= MAIN_PRIZE_COUNT ? TOTAL_DRAW_COUNT - prizeNumber : prizeNumber - MAIN_PRIZE_COUNT - 1);
}

export function formatDrawPosition(assignment: DrawAssignment | null): string {
  if (!assignment) return 'Cabutan ke - —';
  const slot = assignment.slot === 'grand' ? 'Hadiah utama' : `Slot ${assignment.slot}`;
  return `Cabutan ke - ${String(assignment.prizeNumber).padStart(2, '0')} · ${slot}`;
}

export function chronologicalWinners(winners: CabutanPemenang[]): CabutanPemenang[] {
  return [...winners].sort((a, b) => a.dicipta_pada.localeCompare(b.dicipta_pada) || a.id.localeCompare(b.id));
}

function assignedWinners(winners: CabutanPemenang[]) {
  return chronologicalWinners(winners).map((winner, index) => ({ winner,
    assignment: typeof winner.nombor_hadiah === 'number' ? getPrizeAssignment(winner.nombor_hadiah) : getDrawAssignment(index),
  }));
}

export function getWinnerAssignment(winners: CabutanPemenang[], id: string): DrawAssignment | null {
  return assignedWinners(winners).find(row => row.winner.id === id)?.assignment ?? null;
}

// Clear between ordinary slots and after confirming a main prize. Queued
// rolling/reveal still shows its winner before using this resting state.
export function getRestingDrawWinner(winners: CabutanPemenang[]): CabutanPemenang | null {
  const assigned = assignedWinners(winners);
  const latest = assigned.at(-1);
  if (!latest) return null;
  const slot = latest.assignment?.slot;
  if (slot === 'grand' && (!latest.winner.status_pemenang || latest.winner.status_pemenang === 'disahkan')) return null;
  if (slot === 1 || slot === 2) {
    const prizes = new Set(assigned.filter(row => row.assignment?.slot === slot && row.winner.status_pemenang !== 'tidak_hadir')
      .map(row => row.assignment!.prizeNumber));
    if (prizes.size === DRAW_SLOT_COUNTS[slot]) return null;
  }
  return latest.winner;
}

export function shouldReplayDraw(winner: CabutanPemenang, recovering: boolean): boolean {
  if (winner.status_pemenang==='tidak_hadir') return false;
  return !(recovering && typeof winner.nombor_hadiah==='number' && winner.nombor_hadiah<=10 && winner.status_pemenang==='disahkan');
}

export function getMainPrizeChoices(winners: CabutanPemenang[]) {
  const active = new Map(assignedWinners(winners).filter(row => row.winner.status_pemenang !== 'tidak_hadir')
    .map(row => [row.assignment?.prizeNumber, row.winner]));
  return Array.from({ length: 10 }, (_, index) => ({
    prizeNumber: 10 - index,
    winner: active.get(10 - index) ?? null,
  }));
}

export function getNextDrawAssignment(winners: CabutanPemenang[], selectedPrize?: number): DrawAssignment | null {
  const assigned = assignedWinners(winners);
  const occupied = new Set(assigned.filter(row => row.winner.status_pemenang !== 'tidak_hadir').map(row => row.assignment?.prizeNumber));
  // An upgraded event may already be resolving a main prize while the added
  // ordinary prizes are still empty. Finish that same prize before continuing.
  if (selectedPrize !== undefined && selectedPrize >= 1 && selectedPrize <= MAIN_PRIZE_COUNT && !occupied.has(selectedPrize)
    && assigned.some(row => row.winner.status_pemenang === 'tidak_hadir' && row.assignment?.prizeNumber === selectedPrize)) {
    return getPrizeAssignment(selectedPrize);
  }
  for (let prize = MAIN_PRIZE_COUNT + 1; prize <= TOTAL_DRAW_COUNT; prize++) {
    if (!occupied.has(prize)) return getPrizeAssignment(prize);
  }
  const choices = getMainPrizeChoices(winners);
  const selected = choices.find(choice => choice.prizeNumber === selectedPrize && !choice.winner) ?? choices.find(choice => !choice.winner);
  return selected ? getPrizeAssignment(selected.prizeNumber) : null;
}

export function getWinnerBoard(winners: CabutanPemenang[], slot: 1 | 2) {
  const byPrize = new Map(assignedWinners(winners).filter(row => row.winner.status_pemenang !== 'tidak_hadir')
    .map(row => [row.assignment?.prizeNumber, row.winner]));
  const { firstOrdinal, total } = getDrawSlotRange(slot);
  const offset = firstOrdinal - 1;
  return Array.from({ length: total }, (_, index) => ({
    ordinal: offset + index + 1,
    prizeNumber: MAIN_PRIZE_COUNT + offset + index + 1,
    winner: byPrize.get(MAIN_PRIZE_COUNT + offset + index + 1) ?? null,
  }));
}

export function getGrandPrizeWinners(winners: CabutanPemenang[]): CabutanPemenang[] {
  return assignedWinners(winners).filter(row => row.winner.status_pemenang !== 'tidak_hadir' && row.assignment?.slot === 'grand').map(row => row.winner);
}

export function formatDrawNumber(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? String(value).padStart(4, '0') : '—';
}
