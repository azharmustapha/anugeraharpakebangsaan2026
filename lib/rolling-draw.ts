import type { CabutanPemenang, KehadiranPeserta } from '../types/database';

export const ROLLING_DURATION_MS = 2000;
export const ROLLING_FRAME_MS = 80;
export type RollingParticipant = Pick<KehadiranPeserta, 'no_pasport' | 'nama_pegawai' | 'bahagian_unit'>;
type NamedParticipant = RollingParticipant & { id: string };

export function createRollingCandidates(
  snapshot: { id: string; no_pasport: number }[],
  attendance: NamedParticipant[],
  winner: Pick<CabutanPemenang, 'peserta_id' | 'no_pasport' | 'nama_pegawai' | 'bahagian_unit'>,
): RollingParticipant[] {
  const people = new Map(attendance.map(person => [person.id, person]));
  return snapshot.flatMap(candidate => {
    const person = candidate.id === winner.peserta_id ? winner : people.get(candidate.id);
    if (!person || person.no_pasport !== candidate.no_pasport) return [];
    return [{ no_pasport: person.no_pasport, nama_pegawai: person.nama_pegawai, bahagian_unit: person.bahagian_unit }];
  });
}

export function getUnseenDraws<T extends Pick<CabutanPemenang, 'id' | 'dicipta_pada'>>(history: T[], seen: ReadonlySet<string>): T[] {
  return history.filter(winner => !seen.has(winner.id))
    .sort((a, b) => a.dicipta_pada.localeCompare(b.dicipta_pada) || a.id.localeCompare(b.id));
}

type RollingScheduler = Pick<typeof globalThis, 'setTimeout' | 'clearTimeout' | 'setInterval' | 'clearInterval'>;

// Both screens use the same duration. Never use animation ticks to select a winner.
export function startRollingPlayback(
  candidates: RollingParticipant[], onFrame: (person: RollingParticipant | null) => void,
  onFinish: () => void, scheduler: RollingScheduler = globalThis,
  startedAt: number = Date.now(), now: () => number = Date.now,
): () => void {
  let frameTimer: ReturnType<typeof setTimeout>;
  const renderFrame = () => {
    const elapsed = Math.max(0, now() - startedAt);
    const index = Math.floor(elapsed / ROLLING_FRAME_MS);
    onFrame(candidates.length ? candidates[index % candidates.length] : null);
    frameTimer = scheduler.setTimeout(renderFrame, ROLLING_FRAME_MS - elapsed % ROLLING_FRAME_MS);
  };
  renderFrame();
  const deadline = scheduler.setTimeout(() => {
    scheduler.clearTimeout(frameTimer);
    onFinish();
  }, Math.max(0, startedAt + ROLLING_DURATION_MS - now()));
  return () => { scheduler.clearTimeout(frameTimer); scheduler.clearTimeout(deadline); };
}
