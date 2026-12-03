import type { CabutanPemenang, DrawExclusions, KehadiranPeserta } from '../types/database';

export async function withDrawTimeout<T>(operation: (signal: AbortSignal) => Promise<T>, timeoutMs = 20000): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Sambungan cabutan mengambil terlalu lama. Semak internet anda dan cuba semula.'));
      controller.abort();
    }, timeoutMs);
  });
  try { return await Promise.race([operation(controller.signal), deadline]); }
  finally { clearTimeout(timer); }
}

export function getDrawErrorMessage(failure: unknown): string {
  if (typeof failure === 'object' && failure !== null && 'message' in failure &&
    typeof failure.message === 'string' && failure.message.trim()) return failure.message;
  return 'Cabutan tidak dapat diselesaikan. Semak sambungan dan cuba semula.';
}

export function isExcludedFromLuckyDraw(flags: DrawExclusions | null | undefined): boolean {
  return Boolean(flags?.kecuali_cabutan_slot || flags?.kecuali_cabutan_utama);
}

export function getEligibleDrawParticipants<T extends Pick<KehadiranPeserta, 'id' | 'no_pasport' | 'kecuali_cabutan_slot' | 'kecuali_cabutan_utama'>>(
  participants: T[], winners: Pick<CabutanPemenang, 'peserta_id'>[],
): T[] {
  const winnerIds = new Set(winners.map(winner => winner.peserta_id));
  return participants.filter(participant =>
    typeof participant.no_pasport === 'number' && Number.isSafeInteger(participant.no_pasport) &&
    participant.no_pasport > 0 && !winnerIds.has(participant.id) &&
    !isExcludedFromLuckyDraw(participant));
}

// getRandomValues is also available on local-network HTTP pages.
export function createDrawId(randomSource: Pick<Crypto, 'getRandomValues'> = globalThis.crypto): string {
  const bytes = randomSource.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
