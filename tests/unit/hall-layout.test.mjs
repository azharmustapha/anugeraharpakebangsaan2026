import test from 'node:test';
import assert from 'node:assert/strict';
import { HALL_LAYOUT, findHallTable, hallLayoutIssues, hallTableKey, tableOccupancy, unmatchedTables } from '../../lib/hall-layout.ts';

test('hall layout is valid: unique labels, inside the canvas, no overlaps', () => {
  assert.deepEqual(hallLayoutIssues(), []);
  assert.equal(HALL_LAYOUT.tables.length, 60);
  assert.equal(HALL_LAYOUT.tables.filter(table => table.kind === 'vip').length, 8);
});

test('provisional numbering: VIP 1–8 and tables 1–52', () => {
  const labels = HALL_LAYOUT.tables.map(table => table.label);
  const expected = [...Array.from({ length: 8 }, (_, i) => `VIP ${i + 1}`), ...Array.from({ length: 52 }, (_, i) => String(i + 1))];
  assert.deepEqual(labels, expected);
  // Left block (1–24) sits left of the aisle; right block (25–52) to the right.
  const aisleX = HALL_LAYOUT.aisle.x + HALL_LAYOUT.aisle.width / 2;
  for (const table of HALL_LAYOUT.tables.filter(table => table.kind === 'normal')) {
    assert.equal(Number(table.label) <= 24, table.x < aisleX, `table ${table.label}`);
  }
});

test('table matching ignores case, spacing and a leading "Meja"', () => {
  for (const value of ['5', ' 5 ', 'Meja 5', 'MEJA 5', 'meja5', 5]) assert.equal(findHallTable(value)?.label, '5', String(value));
  for (const value of ['VIP 1', 'vip1', ' Vip  1 ', 'Meja VIP 1']) assert.equal(findHallTable(value)?.label, 'VIP 1', value);
  for (const value of [null, undefined, '', '  ', 'Meja', '53', 'VIP 9', 'Mejaa 5', '05x']) assert.equal(findHallTable(value), null, String(value));
  assert.equal(hallTableKey('Meja  A 3'), 'a3');
});

test('layout issues catch duplicates, overlaps and off-canvas tables', () => {
  const layout = { ...HALL_LAYOUT, tables: [
    { label: '1', x: 200, y: 700, kind: 'normal' },
    { label: 'Meja 1', x: 400, y: 700, kind: 'normal' },
    { label: '2', x: 430, y: 700, kind: 'normal' },
    { label: '3', x: 10, y: 700, kind: 'normal' },
    { label: '4', x: 300, y: 70, kind: 'vip' },
  ] };
  const issues = hallLayoutIssues(layout);
  assert.ok(issues.some(issue => issue.includes('Label berganda')));
  assert.ok(issues.some(issue => issue.includes('bertindih.') && issue.includes('Meja 1') && issue.includes('2')));
  assert.ok(issues.some(issue => issue.includes('Meja 3 terkeluar')));
  assert.ok(issues.some(issue => issue.includes('Meja 4 bertindih dengan PENTAS')));
});

test('unmatched preregistered tables are grouped for the secretariat', () => {
  const rows = [
    { nama_pegawai: 'A', no_meja: '12' }, { nama_pegawai: 'B', no_meja: 'Meja 12' },
    { nama_pegawai: 'C', no_meja: '120' }, { nama_pegawai: 'D', no_meja: ' 120 ' },
    { nama_pegawai: 'E', no_meja: 'VIP9' }, { nama_pegawai: 'F', no_meja: null }, { nama_pegawai: 'G', no_meja: '' },
  ];
  assert.deepEqual(unmatchedTables(rows), [
    { value: '120', count: 2, names: ['C', 'D'] },
    { value: 'VIP9', count: 1, names: ['E'] },
  ]);
  assert.deepEqual([...tableOccupancy(rows)], [['12', 2]]);
});
