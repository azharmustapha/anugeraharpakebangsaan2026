import test from 'node:test';
import assert from 'node:assert/strict';

import * as cabutan from '../../lib/cabutan.ts';
const { createDrawId } = cabutan;

test('a stalled draw request times out even when its transport ignores abort', async () => {
  assert.equal(typeof cabutan.withDrawTimeout, 'function');
  let signal, finish;
  const result = cabutan.withDrawTimeout(abortSignal => {
    signal = abortSignal;
    return new Promise(resolve => { finish = resolve; });
  }, 5);
  await assert.rejects(result, /terlalu lama/);
  assert.equal(signal.aborted, true);
  finish({ winner: 'late result' });
  await assert.rejects(result, /terlalu lama/);
});

test('draw deadline preserves a completed result and database failures', async () => {
  assert.equal(typeof cabutan.withDrawTimeout, 'function');
  assert.deepEqual(await cabutan.withDrawTimeout(async () => ({ winner: 'saved' })), { winner: 'saved' });
  const failure = { code: 'P0002', message: 'Tiada peserta layak untuk cabutan.' };
  await assert.rejects(cabutan.withDrawTimeout(async () => { throw failure; }), error => error === failure);
});

test('draw errors preserve the database message returned as a plain object', () => {
  assert.equal(typeof cabutan.getDrawErrorMessage, 'function');
  assert.equal(cabutan.getDrawErrorMessage({ code: 'P0002', message: 'Tiada peserta layak untuk cabutan.' }), 'Tiada peserta layak untuk cabutan.');
  assert.equal(cabutan.getDrawErrorMessage(new Error('Sambungan terputus')), 'Sambungan terputus');
  assert.equal(cabutan.getDrawErrorMessage(null), 'Cabutan tidak dapat diselesaikan. Semak sambungan dan cuba semula.');
});

test('draw pool includes the earliest five attendees and excludes invalid numbers and previous winners', () => {
  const participants = [1, 2, 3, 4, 5, 6, 7, 1200, undefined, 0, -1, 6.5, NaN, Infinity]
    .map((no_pasport, index) => ({ id: String(index), no_pasport }));
  assert.deepEqual(cabutan.getEligibleDrawParticipants(participants, [{ peserta_id: '6' }]), [...participants.slice(0, 6), participants[7]]);
});

test('draw pool is empty when only previous winners remain, including early attendees', () => {
  assert.deepEqual(cabutan.getEligibleDrawParticipants([{ id: 'a', no_pasport: 5 }, { id: 'b', no_pasport: 6 }], [{ peserta_id: 'a' }, { peserta_id: 'b' }]), []);
  assert.deepEqual(cabutan.getEligibleDrawParticipants([], []), []);
});

test('draw exclusions apply independently to both ordinary slots and the main draw', () => {
  const people = [
    { id: 'default', no_pasport: 1 },
    { id: 'slot', no_pasport: 2, kecuali_cabutan_slot: true },
    { id: 'main', no_pasport: 3, kecuali_cabutan_utama: true },
    { id: 'both', no_pasport: 4, kecuali_cabutan_slot: true, kecuali_cabutan_utama: true },
  ];
  for (const slot of [1, 2]) assert.deepEqual(cabutan.getEligibleDrawParticipants(people, [], slot).map(p => p.id), ['default', 'main']);
  assert.deepEqual(cabutan.getEligibleDrawParticipants(people, [], 'grand').map(p => p.id), ['default', 'slot']);
  assert.deepEqual(cabutan.getEligibleDrawParticipants(people, [{ peserta_id: 'default' }], 'grand').map(p => p.id), ['slot']);
});

test('draw IDs remain valid UUIDs when randomUUID is unavailable on HTTP', () => {
  const randomSource = { getRandomValues: bytes => {
    bytes.set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    return bytes;
  } };
  assert.equal(createDrawId(randomSource), '00010203-0405-4607-8809-0a0b0c0d0e0f');
});

test('different draws receive independent IDs', () => {
  const ids = Array.from({ length: 100 }, () => createDrawId());
  assert.equal(new Set(ids).size, 100);
  for (const id of ids) assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
});
