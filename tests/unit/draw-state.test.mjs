import test from 'node:test';
import assert from 'node:assert/strict';

import * as draw from '../../lib/draw-state.ts';

const winner = {
  id: 'draw-a', perhimpunan_id: 'event-a', peserta_id: 'person-b',
  nama_pegawai: 'Peserta Contoh', bahagian_unit: 'Unit Contoh', no_pasport: 9,
  dicipta_pada: '2026-10-27T01:00:00Z',
};
const result = { winner, candidates: [{ id: 'person-a', no_pasport: 6 }, { id: 'person-b', no_pasport: 9 }] };

test('RPC snapshot preserves original candidate order and identifies the saved winner', () => {
  assert.equal(typeof draw.validateDrawSnapshot, 'function');
  const saved = draw.validateDrawSnapshot(result, 'draw-a', 'event-a');
  assert.equal(saved.winnerIndex, 1);
  assert.deepEqual(saved.candidates, result.candidates);
  assert.deepEqual(saved.winner, winner);
});

test('server-assigned draw index overrides stale client history while old saved snapshots remain readable', () => {
  assert.equal(draw.validateDrawSnapshot({ ...result, drawIndex: 173 }, 'draw-a', 'event-a').drawIndex, 173);
  assert.equal(draw.validateDrawSnapshot(result, 'draw-a', 'event-a').drawIndex, undefined);
  for (const drawIndex of [-1, 174, 0.5, NaN]) assert.throws(() => draw.validateDrawSnapshot({ ...result, drawIndex }, 'draw-a', 'event-a'));
});

test('configurable snapshots support more than 174 winners with a strict session cap', () => {
  assert.equal(draw.validateDrawSnapshot({...result,drawIndex:9999},'draw-a','event-a',10000).drawIndex,9999);
  assert.throws(()=>draw.validateDrawSnapshot({...result,drawIndex:10000},'draw-a','event-a',10000));
});

test('RPC snapshots accept each of the earliest five attendees as a candidate and winner', () => {
  const candidates = [1, 2, 3, 4, 5].map(no_pasport => ({ id: `person-${no_pasport}`, no_pasport }));
  for (const candidate of candidates) {
    const saved = draw.validateDrawSnapshot({
      winner: { ...winner, peserta_id: candidate.id, no_pasport: candidate.no_pasport }, candidates,
    }, 'draw-a', 'event-a');
    assert.deepEqual(saved.candidates, candidates);
    assert.equal(saved.winnerIndex, candidate.no_pasport - 1);
  }
});

test('missing winner, mismatched number, duplicate candidates and another draw are rejected before celebration', () => {
  assert.equal(typeof draw.validateDrawSnapshot, 'function');
  const invalid = [null, {}, { ...result, candidates: [] },
    { ...result, candidates: [result.candidates[0]] },
    { ...result, candidates: [{ id: 'person-b', no_pasport: 10 }] },
    { ...result, candidates: [result.candidates[1], result.candidates[1]] },
    ...[0, -1, 1.5, NaN, Infinity].map(no_pasport => ({ ...result, candidates: [result.candidates[1], { id: 'invalid', no_pasport }] })),
    { ...result, winner: { ...winner, id: 'another-draw' } },
    { ...result, winner: { ...winner, perhimpunan_id: 'another-event' } },
  ];
  for (const value of invalid) assert.throws(() => draw.validateDrawSnapshot(value, 'draw-a', 'event-a'));
});

test('pending draw survives a failed attempt and refresh without creating another request', () => {
  const records = new Map();
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value), removeItem: key => records.delete(key) };
  const original = '00000000-0000-4000-8000-000000000001';
  assert.equal(typeof draw.ensurePendingDraw, 'function');
  assert.equal(draw.ensurePendingDraw(storage, 'event-a', () => original), original);
  assert.equal(draw.readPendingDraw(storage, 'event-a'), original);
  assert.equal(draw.ensurePendingDraw(storage, 'event-a', () => { throw new Error('must not create a new draw'); }), original);
  assert.equal(draw.readPendingDraw(storage, 'event-b'), null);
  draw.completePendingDraw(storage, 'event-a', original);
  assert.equal(draw.readPendingDraw(storage, 'event-a'), null);
});

test('completing one draw cannot remove a different pending request created by another tab', () => {
  const records = new Map([['kelab-jpa:pending-draw:event-a', '00000000-0000-4000-8000-000000000002']]);
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => records.set(key, value), removeItem: key => records.delete(key) };
  assert.equal(typeof draw.completePendingDraw, 'function');
  assert.equal(draw.completePendingDraw(storage, 'event-a', '00000000-0000-4000-8000-000000000001'), '00000000-0000-4000-8000-000000000002');
  assert.equal(records.size, 1);
});

test('unavailable persistence rejects a new draw before an ID is returned to the caller', () => {
  const storage = { getItem: () => null, setItem: () => { throw new Error('storage unavailable'); }, removeItem: () => {} };
  assert.equal(typeof draw.ensurePendingDraw, 'function');
  assert.throws(() => draw.ensurePendingDraw(storage, 'event-a', () => '00000000-0000-4000-8000-000000000001'), /storage unavailable/);
});

test('a pending main prize survives refresh and cannot change when another prize button is selected', () => {
  const records = new Map();
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key,value) => records.set(key,value), removeItem: key => records.delete(key) };
  const id = draw.ensurePendingDraw(storage,'event-a',()=>'00000000-0000-4000-8000-000000000001');
  assert.equal(draw.ensurePendingPrize(storage,'event-a',id,3),3);
  assert.equal(draw.ensurePendingPrize(storage,'event-a',id,10),3);
  assert.equal(draw.readPendingPrize(storage,'event-a',id),3);
  draw.completePendingDraw(storage,'event-a',id);
  assert.equal(draw.readPendingPrize(storage,'event-a',id),null);
});
