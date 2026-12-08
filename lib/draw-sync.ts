import type { SupabaseClient } from '@supabase/supabase-js';
import type { CabutanPemenang } from '../types/database';
import type { RollingParticipant } from './rolling-draw';
import { TOTAL_DRAW_COUNT } from './cabutan-program.ts';

export interface LiveDraw {
  phase: 'rolling'; eventId: string; drawId: string; index: number;
  startedAt: number; winner: CabutanPemenang; candidates: RollingParticipant[];
}
export type DrawMessage = LiveDraw | { phase:'resolved';eventId:string;index:number;drawId:string;winner:CabutanPemenang }
  | { phase: 'preparing' | 'idle'; eventId: string; index: number };

export function parseDrawMessage(value: unknown, eventId: string, maximumDraws = TOTAL_DRAW_COUNT): DrawMessage | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (data.eventId !== eventId || !Number.isSafeInteger(data.index) || (data.index as number) < 0 || (data.index as number) >= maximumDraws) return null;
  if (data.phase === 'preparing' || data.phase === 'idle') return data as unknown as DrawMessage;
  if ((data.phase !== 'rolling' && data.phase !== 'resolved') || typeof data.drawId !== 'string') return null;
  const winner = data.winner as CabutanPemenang | undefined;
  if (!winner || winner.id !== data.drawId || winner.perhimpunan_id !== eventId || typeof winner.peserta_id !== 'string' ||
    typeof winner.dicipta_pada !== 'string' || typeof winner.nama_pegawai !== 'string' || typeof winner.bahagian_unit !== 'string' ||
    !Number.isSafeInteger(winner.no_pasport) || winner.no_pasport <= 0) return null;
  if (winner.status_pemenang !== undefined && !['menunggu','disahkan','tidak_hadir'].includes(winner.status_pemenang)) return null;
  if (data.phase === 'resolved') return data as unknown as DrawMessage;
  if (typeof data.startedAt !== 'number' || !Number.isFinite(data.startedAt)) return null;
  if (!Array.isArray(data.candidates) || !data.candidates.length || !data.candidates.every(person => person &&
    Number.isSafeInteger(person.no_pasport) && person.no_pasport > 0 && typeof person.nama_pegawai === 'string' && typeof person.bahagian_unit === 'string')) return null;
  return data as unknown as LiveDraw;
}

export function mergeLiveDraw<T extends { winner: CabutanPemenang }>(queue: T[], draw: T): T[] {
  return queue.some(item => item.winner.id === draw.winner.id)
    ? queue.map(item => item.winner.id === draw.winner.id ? draw : item) : [...queue, draw];
}

// Only subscribed admin clients receive participant labels. Polling recovers
// committed results if a broadcast is lost or the connection is unavailable.
export function connectDrawSync(client: SupabaseClient, eventId: string, receive: (message: DrawMessage) => void, maximumDraws = TOTAL_DRAW_COUNT) {
  // The SDK argument remains for callers, but authentication lives only on the server.
  void client;
  let closed = false;
  const url = `/api/admin/draw-sync?event=${encodeURIComponent(eventId)}`;
  const stream = new EventSource(url);
  const pending = new Set<AbortController>();
  stream.onmessage = event => {
    if (closed) return;
    try {
      const message = parseDrawMessage(JSON.parse(event.data), eventId, maximumDraws);
      if (message) receive(message);
    } catch { /* Polling recovers malformed or missed broadcasts. */ }
  };
  return {
    send(message: DrawMessage) {
      if (closed) return;
      const controller = new AbortController(); pending.add(controller);
      void fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message), signal: controller.signal }).catch(() => {}).finally(() => pending.delete(controller));
    },
    close() { closed = true; stream.close(); pending.forEach(controller => controller.abort()); pending.clear(); },
  };
}
