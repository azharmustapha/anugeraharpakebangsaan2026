import test from 'node:test';
import assert from 'node:assert/strict';
import * as sync from '../../lib/draw-sync.ts';

const winner = { id: 'draw-a', perhimpunan_id: 'event-a', peserta_id: 'person-a', no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A', dicipta_pada: '2026-11-03T00:00:00Z' };
const candidates = [{ no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' }];
const live = { phase: 'rolling', eventId: 'event-a', drawId: 'draw-a', index: 0, startedAt: 1000, winner, candidates };

test('live messages accept matching saved results and reject other sessions or malformed pairs', () => {
  assert.deepEqual(sync.parseDrawMessage(live, 'event-a'), live);
  for (const value of [null, {}, { ...live, eventId: 'other' }, { ...live, winner: { ...winner, id: 'other' } },
    { ...live, candidates: [{ ...candidates[0], no_pasport: 0 }] }, { ...live, startedAt: NaN }, { ...live, index: -1 }]) {
    assert.equal(sync.parseDrawMessage(value, 'event-a'), null);
  }
});

test('a live result upgrades a polled draw instead of queuing the same winner twice', () => {
  const old = { ...live, startedAt: undefined, candidates: [] };
  assert.deepEqual(sync.mergeLiveDraw([old], live), [live]);
  assert.deepEqual(sync.mergeLiveDraw([], live), [live]);
});

test('resolution broadcasts carry the existing winner and do not require animation candidates', () => {
  const message = { phase:'resolved',eventId:'event-a',index:161,winner:{...winner,nombor_hadiah:3,status_pemenang:'tidak_hadir'},drawId:'draw-a' };
  assert.deepEqual(sync.parseDrawMessage(message,'event-a'),message);
  assert.equal(sync.parseDrawMessage({...message,winner:{...message.winner,status_pemenang:'invalid'}},'event-a'),null);
});

test('broadcasts support all 174 draw positions and stop at the programme limit', () => {
  for (const index of [163, 164, 173]) assert.deepEqual(sync.parseDrawMessage({ ...live, index }, 'event-a'), { ...live, index });
  assert.equal(sync.parseDrawMessage({ ...live, index: 174 }, 'event-a'), null);
});

test('configurable broadcasts support the new maximum without changing legacy validation', () => {
  assert.equal(sync.parseDrawMessage({...live,index:9999},'event-a',10000)?.index,9999);
  assert.equal(sync.parseDrawMessage({...live,index:10000},'event-a',10000),null);
});
