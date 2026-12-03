import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDate, formatTime, toTimeInput } from '../../lib/date.ts';

test('formats calendar dates with unpadded days and full Malay month names', () => {
  const months = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  for (let month = 1; month <= 12; month++) {
    assert.equal(formatDate(`2026-${String(month).padStart(2, '0')}-05`), `5 ${months[month - 1]} 2026`);
  }
  assert.equal(formatDate('2026-11-03'), '3 November 2026');
  assert.equal(formatDate('2028-02-29'), '29 Februari 2028');
});

test('uses the Malaysia calendar day for timestamps across midnight and year boundaries', () => {
  assert.equal(formatDate('2026-10-12T16:00:00Z'), '13 Oktober 2026');
  assert.equal(formatDate('2026-12-31T16:00:00Z'), '1 Januari 2027');
  assert.equal(formatDate('2026-10-13T00:00:00+08:00'), '13 Oktober 2026');
  assert.equal(formatDate(new Date('2026-10-12T15:59:59Z')), '12 Oktober 2026');
});

test('missing and invalid dates show a placeholder instead of crashing or rolling into another month', () => {
  for (const value of [null, undefined, '', 'invalid', '2026-02-29', '2026-04-31', '2026-13-01', new Date('invalid')]) {
    assert.equal(formatDate(value), '—');
  }
});

test('time previews convert 24-hour, compact and AM/PM values, including noon and midnight', () => {
  for (const [value, expected] of [
    ['00:00:00', '12:00 pagi'], ['08:30', '08:30 pagi'], ['12:00', '12:00 tengah hari'],
    ['14:05:59', '02:05 petang'], ['23:59', '11:59 malam'], ['0830', '08:30 pagi'],
    [' 2:05 pm ', '02:05 petang'], ['12:00 am', '12:00 pagi'], ['0930 AM', '09:30 pagi'],
  ]) assert.equal(formatTime(value), expected);
  assert.equal(formatTime('14:05:59', true), '02:05:59 petang');
});

test('timestamp time previews use Malaysia time with Malay day periods', () => {
  assert.equal(formatTime('2026-10-12T16:00:00Z'), '12:00 pagi');
  assert.equal(formatTime('2026-10-13T04:05:06Z', true), '12:05:06 tengah hari');
  assert.equal(formatTime(new Date('2026-10-13T15:59:59Z')), '11:59 malam');
});

test('Malay day periods switch at noon, 2 pm and 7 pm for clocks and Malaysia timestamps', () => {
  for (const [clock, expected] of [
    ['00:00', '12:00 pagi'], ['11:59', '11:59 pagi'],
    ['12:00', '12:00 tengah hari'], ['13:59', '01:59 tengah hari'],
    ['14:00', '02:00 petang'], ['18:59', '06:59 petang'],
    ['19:00', '07:00 malam'], ['23:59', '11:59 malam'],
  ]) {
    assert.equal(formatTime(clock), expected);
    assert.equal(formatTime(`2026-12-03T${clock}:00+08:00`), expected);
    assert.equal(formatTime(new Date(`2026-12-03T${clock}:00+08:00`)), expected);
  }
});

test('missing or invalid time previews show a placeholder', () => {
  for (const value of [null, undefined, '', 'invalid', '24:00', '08:60', '08:30:60', '00:30 AM', '13:00 PM', new Date('invalid')]) {
    assert.equal(formatTime(value), '—');
  }
});

test('agenda editing converts stored 12-hour and compact times to native time input values', () => {
  for (const [value, expected] of [['2:05 PM', '14:05'], ['12:00 AM', '00:00'], ['12:00 PM', '12:00'], ['0830', '08:30'], ['08:30:00', '08:30'], [null, ''], ['invalid', '']]) {
    assert.equal(toTimeInput(value), expected);
  }
});
