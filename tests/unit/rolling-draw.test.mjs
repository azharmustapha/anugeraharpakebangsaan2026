import test from 'node:test';
import assert from 'node:assert/strict';
import * as rolling from '../../lib/rolling-draw.ts';

function clock() {
  let now = 0, nextId = 0;
  const tasks = new Map();
  const scheduler = {
    setTimeout(callback, delay) { const id = ++nextId; tasks.set(id, { callback, at: now + delay }); return id; },
    clearTimeout(id) { tasks.delete(id); },
    setInterval(callback, delay) { const id = ++nextId; tasks.set(id, { callback, at: now + delay, interval: delay }); return id; },
    clearInterval(id) { tasks.delete(id); },
  };
  return { scheduler, now: () => now, advance(ms) {
    const end = now + ms;
    for (;;) {
      const next = [...tasks].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, task] = next; now = task.at;
      if (task.interval) task.at += task.interval; else tasks.delete(id);
      task.callback();
    }
    now = end;
  } };
}

test('rolling changes complete number/name pairs and reveals exactly once after 2000 ms', () => {
  const time = clock(), frames = [];
  let finished = 0;
  rolling.startRollingPlayback([{ no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' }, { no_pasport: 7, nama_pegawai: 'SITI', bahagian_unit: 'B' }], person => frames.push(person), () => finished++, time.scheduler, 0, time.now);
  time.advance(1999);
  assert.equal(finished, 0);
  assert.ok(frames.length > 10);
  assert.ok(frames.every(person => person.no_pasport === 6 ? person.nama_pegawai === 'ALI' : person.no_pasport === 7 && person.nama_pegawai === 'SITI'));
  assert.ok(frames.some(person => person.nama_pegawai === 'ALI'));
  assert.ok(frames.some(person => person.nama_pegawai === 'SITI'));
  time.advance(1);
  assert.equal(finished, 1);
  const count = frames.length;
  time.advance(5000);
  assert.equal(finished, 1);
  assert.equal(frames.length, count);
});

test('leaving a rolling screen cancels both frame changes and the winner reveal', () => {
  const time = clock(); let frames = 0, finished = 0;
  const stop = rolling.startRollingPlayback([{ no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' }], () => frames++, () => finished++, time.scheduler);
  time.advance(1000); stop(); const count = frames;
  time.advance(5000);
  assert.equal(frames, count); assert.equal(finished, 0);
});

test('rolling candidates use registered names for snapshot IDs and saved winner details if attendance changed', () => {
  const winner = { peserta_id: 'b', no_pasport: 7, nama_pegawai: 'SITI SNAPSHOT', bahagian_unit: 'B' };
  const candidates = rolling.createRollingCandidates([{ id: 'a', no_pasport: 6 }, { id: 'b', no_pasport: 7 }, { id: 'missing', no_pasport: 8 }], [{ id: 'a', no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' }, { id: 'b', no_pasport: 99, nama_pegawai: 'RENAMED', bahagian_unit: 'OTHER' }], winner);
  assert.deepEqual(candidates, [{ no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' }, { no_pasport: 7, nama_pegawai: 'SITI SNAPSHOT', bahagian_unit: 'B' }]);
});

test('a delayed main screen catches up to the same frame and reveal deadline as the control tab', () => {
  const time = clock(), control = [], screen = [], candidates = [
    { no_pasport: 6, nama_pegawai: 'ALI', bahagian_unit: 'A' },
    { no_pasport: 7, nama_pegawai: 'SITI', bahagian_unit: 'B' },
  ];
  let controlDone = 0, screenDone = 0;
  rolling.startRollingPlayback(candidates, p => control.push(p), () => controlDone++, time.scheduler, 0, time.now);
  time.advance(350);
  rolling.startRollingPlayback(candidates, p => screen.push(p), () => screenDone++, time.scheduler, 0, time.now);
  time.advance(50);
  assert.deepEqual(screen.at(-1), control.at(-1));
  time.advance(1599);
  assert.equal(controlDone, 0); assert.equal(screenDone, 0);
  time.advance(1);
  assert.equal(controlDone, 1); assert.equal(screenDone, 1);
});

test('late delivery of an already completed animation reveals without another two-second roll', () => {
  const time = clock(); let finished = 0;
  time.advance(3000);
  rolling.startRollingPlayback([], () => {}, () => finished++, time.scheduler, 0, time.now);
  time.advance(0);
  assert.equal(finished, 1);
});

test('new results queue chronologically without replaying IDs already seen', () => {
  const history = [{ id: 'c', dicipta_pada: '2026-10-28T00:00:03Z' }, { id: 'a', dicipta_pada: '2026-10-28T00:00:01Z' }, { id: 'b', dicipta_pada: '2026-10-28T00:00:02Z' }];
  const seen = new Set(['a']);
  assert.deepEqual(rolling.getUnseenDraws(history, seen).map(row => row.id), ['b', 'c']);
  assert.deepEqual([...seen], ['a']);
  assert.deepEqual(rolling.getUnseenDraws(history, new Set(['a', 'b', 'c'])), []);
});
