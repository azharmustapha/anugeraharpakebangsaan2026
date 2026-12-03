import type { CabutanPemenang } from '../types/database';
import { TOTAL_DRAW_COUNT } from './cabutan-program.ts';

interface DrawCandidate { id: string; no_pasport: number }

export interface DrawSnapshot {
  winner: CabutanPemenang;
  candidates: DrawCandidate[];
  winnerIndex: number;
  drawIndex?: number;
}

type DrawStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const pendingKey = (eventId: string) => `kelab-jpa:pending-draw:${eventId}`;
const prizeKey = (eventId: string,drawId: string) => `kelab-jpa:pending-prize:${eventId}:${drawId}`;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const pendingEventKey = 'arpa:pending-draw-event';

// Recover the event before looking for an active session: it may have closed
// after committing the draw. Also discover IDs written by the legacy screen.
export function readPendingDrawEvent(storage: Pick<Storage,'getItem'|'key'|'length'>): string | null {
  const remembered = storage.getItem(pendingEventKey);
  if (remembered && readPendingDraw(storage,remembered)) return remembered;
  const prefix = 'kelab-jpa:pending-draw:';
  for (let index = storage.length-1; index>=0; index--) {
    const key = storage.key(index);
    if (key?.startsWith(prefix) && readPendingDraw(storage,key.slice(prefix.length))) return key.slice(prefix.length);
  }
  return null;
}

export function rememberPendingDrawEvent(storage: Pick<Storage,'setItem'>,eventId: string) {
  storage.setItem(pendingEventKey,eventId);
}

export function readPendingDraw(storage: Pick<Storage,'getItem'>, eventId: string): string | null {
  const stored = storage.getItem(pendingKey(eventId));
  if (stored && !uuidPattern.test(stored)) throw new Error('ID cabutan tertunda tidak sah. Hubungi pentadbir sebelum meneruskan.');
  return stored;
}

export function ensurePendingDraw(storage: DrawStorage, eventId: string, createId: () => string): string {
  const stored = readPendingDraw(storage, eventId);
  if (stored) return stored;
  const id = createId();
  if (!uuidPattern.test(id)) throw new Error('ID cabutan tidak sah.');
  storage.setItem(pendingKey(eventId), id);
  return id;
}

export function completePendingDraw(storage: DrawStorage, eventId: string, drawId: string): string | null {
  const current = readPendingDraw(storage, eventId);
  if (current === drawId) { storage.removeItem(pendingKey(eventId)); storage.removeItem(prizeKey(eventId,drawId)); }
  return current === drawId ? null : current;
}

export function readPendingPrize(storage: DrawStorage,eventId: string,drawId: string): number | null {
  const stored = storage.getItem(prizeKey(eventId,drawId));
  if (stored === null) return null;
  const prize = Number(stored);
  if (!Number.isSafeInteger(prize) || prize<1 || prize>10) throw new Error('Hadiah cabutan tertunda tidak sah.');
  return prize;
}

export function ensurePendingPrize(storage: DrawStorage,eventId: string,drawId: string,prize: number): number {
  const stored = readPendingPrize(storage,eventId,drawId);
  if (stored !== null) return stored;
  if (!Number.isSafeInteger(prize) || prize<1 || prize>10) throw new Error('Hadiah utama tidak sah.');
  storage.setItem(prizeKey(eventId,drawId),String(prize));
  return prize;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Fail closed: only display a saved winner that belongs to this draw's snapshot.
export function validateDrawSnapshot(value: unknown, drawId: string, eventId: string, maximumDraws = TOTAL_DRAW_COUNT): DrawSnapshot {
  if (!isRecord(value) || !isRecord(value.winner) || !Array.isArray(value.candidates) || !value.candidates.length) {
    throw new Error('Snapshot calon cabutan tidak sah.');
  }
  const winner = value.winner;
  if (value.drawIndex !== undefined && (typeof value.drawIndex !== 'number' || !Number.isSafeInteger(value.drawIndex) || value.drawIndex < 0 || value.drawIndex >= maximumDraws)) {
    throw new Error('Turutan cabutan tidak sah.');
  }
  if (winner.id !== drawId || winner.perhimpunan_id !== eventId || typeof winner.peserta_id !== 'string' ||
    typeof winner.nama_pegawai !== 'string' || !winner.nama_pegawai.trim() ||
    typeof winner.bahagian_unit !== 'string' || typeof winner.dicipta_pada !== 'string') {
    throw new Error('Rekod pemenang tidak sepadan dengan cabutan ini.');
  }
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const candidates = value.candidates.map(candidate => {
    if (!isRecord(candidate) || typeof candidate.id !== 'string' || !candidate.id ||
      typeof candidate.no_pasport !== 'number' || !Number.isSafeInteger(candidate.no_pasport) ||
      candidate.no_pasport <= 0 || ids.has(candidate.id) || numbers.has(candidate.no_pasport)) {
      throw new Error('Snapshot calon cabutan tidak sah.');
    }
    ids.add(candidate.id);
    numbers.add(candidate.no_pasport);
    return { id: candidate.id, no_pasport: candidate.no_pasport };
  });
  const winnerIndex = candidates.findIndex(candidate => candidate.id === winner.peserta_id && candidate.no_pasport === winner.no_pasport);
  if (winnerIndex < 0) throw new Error('Pemenang tiada dalam snapshot calon. Cabutan tidak boleh dipaparkan.');
  return { winner: winner as unknown as CabutanPemenang, candidates, winnerIndex, drawIndex: value.drawIndex as number | undefined };
}
