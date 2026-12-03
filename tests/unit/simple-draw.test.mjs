import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDrawQueue, getSimpleDrawIndex, getSimpleDrawProgress, parseDrawTotal, reconcileDisplayedWinner } from '../../lib/simple-draw.ts';
import { readPendingDrawEvent } from '../../lib/draw-state.ts';

test('totals are whole numbers from 1 to 10000', () => {
  for (const value of ['', '0', '-1', '1.5', '1e2', '10001', 'Infinity']) assert.equal(parseDrawTotal(value),null);
  assert.equal(parseDrawTotal('25'),25);
  assert.equal(parseDrawTotal('10000'),10000);
});
test('each queued draw receives its own animation time when promoted', () => {
  const queue = [{drawId:'first',startedAt:1000},{drawId:'second',startedAt:1000},{drawId:'third',startedAt:1000}];
  assert.deepEqual(advanceDrawQueue(queue,4000),[{drawId:'second',startedAt:4000},{drawId:'third',startedAt:1000}]);
  assert.equal(queue[1].startedAt,1000);
});
test('missed draws retain their own chronological position when recovered together', () => {
  const winners = [{id:'third',dicipta_pada:'2026-12-03T00:03Z'},{id:'first',dicipta_pada:'2026-12-03T00:01Z'},
    {id:'absent',dicipta_pada:'2026-12-03T00:02Z',status_pemenang:'tidak_hadir'},{id:'second',dicipta_pada:'2026-12-03T00:02Z'}];
  assert.equal(getSimpleDrawIndex(winners,'second'),1);
  assert.equal(getSimpleDrawIndex(winners,'third'),2);
});
test('polling reconciles a missed winner resolution without showing an absentee', () => {
  const previous = {id:'one',status_pemenang:'menunggu'};
  assert.equal(reconcileDisplayedWinner(previous,[{...previous,status_pemenang:'tidak_hadir'}]),null);
  assert.equal(reconcileDisplayedWinner(previous,[{...previous,status_pemenang:'disahkan'}]).status_pemenang,'disahkan');
  assert.equal(reconcileDisplayedWinner(previous,[]),previous);
});
test('pending event recovery locates a closed session before querying active sessions', () => {
  const event = '00000000-0000-4000-8000-000000000001';
  const id = '00000000-0000-4000-8000-000000000002';
  const entries = new Map([[`kelab-jpa:pending-draw:${event}`,id]]);
  const storage = {getItem:key=>entries.get(key)??null,key:index=>[...entries.keys()][index]??null,get length(){return entries.size;}};
  assert.equal(readPendingDrawEvent(storage),event);
  entries.clear();
  assert.equal(readPendingDrawEvent(storage),null);
});
test('progress preserves old winners, ignores absent attempts and never has negative remaining', () => {
  const winners = [{status_pemenang:'disahkan'},{status_pemenang:'tidak_hadir'},{status_pemenang:'menunggu'},{}];
  assert.deepEqual(getSimpleDrawProgress(winners,5),{completed:3,remaining:2,total:5,finished:false});
  assert.equal(getSimpleDrawProgress(winners,null).finished,false);
  assert.equal(getSimpleDrawProgress(winners,2).remaining,0);
  assert.equal(getSimpleDrawProgress(winners,2).finished,true);
});
