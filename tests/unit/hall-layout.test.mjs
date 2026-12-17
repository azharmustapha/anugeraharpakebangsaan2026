import test from 'node:test';
import assert from 'node:assert/strict';
import { HALL_LAYOUT, findHallTable, hallLayoutIssues, tableSeating, hallRoute, hallTableLocation, hallTableKey, tableOccupancy, unmatchedTables } from '../../lib/hall-layout.ts';

test('hall layout is valid: unique labels, inside the canvas, no overlaps', () => {
  assert.deepEqual(hallLayoutIssues(), []);
  assert.equal(HALL_LAYOUT.tables.length, 101);
  assert.deepEqual(HALL_LAYOUT.tables.filter(table => table.kind === 'vip').map(table => table.label), ['VVIP']);
});

test('numbering follows the floor plan: VVIP then 1–100, eight per serpentine column pair', () => {
  const labels = HALL_LAYOUT.tables.map(table => table.label);
  assert.deepEqual(labels, ['VVIP', ...Array.from({ length: 100 }, (_, i) => String(i + 1))]);
  const at = label => findHallTable(label);
  // Spot checks against the attachment (17 Dec): serpentine columns, 7 left and 6 right of the carpet.
  assert.ok(at('8').y < at('5').y && at('8').x === at('5').x, 'column 1 above the carpet runs 8→5 downwards');
  assert.ok(at('4').x === at('1').x && at('4').y < at('1').y, 'column 1 below the carpet runs 4→1 downwards');
  assert.ok(at('9').x === at('12').x && at('9').y < at('12').y, 'column 2 above the carpet runs 9→12 downwards');
  assert.ok(at('29').x === at('32').x && at('29').y < at('32').y, 'column 4 below the carpet runs 29→32 downwards');
  assert.ok(at('56').x < HALL_LAYOUT.carpet.up.x && at('57').x > HALL_LAYOUT.carpet.up.x, '56 left, 57 right of the carpet');
  assert.ok(at('100').x === at('97').x && at('100').y < at('99').y && at('98').y < at('97').y, 'last column: 100, 99 above and 98, 97 below the carpet');
  const { up, across } = HALL_LAYOUT.carpet;
  const quadrant = table => `${table.y < across.y ? 'upper' : 'lower'}-${table.x < up.x ? 'left' : 'right'}`;
  const counts = {};
  for (const table of HALL_LAYOUT.tables.filter(table => table.kind === 'normal')) counts[quadrant(table)] = (counts[quadrant(table)] ?? 0) + 1;
  assert.deepEqual(counts, { 'upper-left': 28, 'lower-left': 28, 'upper-right': 22, 'lower-right': 22 });
  assert.equal(quadrant(at('92')), 'upper-right');
  assert.equal(quadrant(at('97')), 'lower-right');
});

test('main door is the foot of the red carpet', () => {
  const main = HALL_LAYOUT.doors.filter(door => door.main);
  assert.equal(main.length, 1);
  const { up } = HALL_LAYOUT.carpet;
  assert.equal(main[0].x, up.x + up.width / 2);
  assert.equal(HALL_LAYOUT.entrance.x + HALL_LAYOUT.entrance.width / 2, main[0].x);
});

test('route to every table starts at the entrance and passes no other table', () => {
  const r = HALL_LAYOUT.tableRadius;
  const distance = ([x1, y1], [x2, y2], { x, y }) => {
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len)) : 0;
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  for (const target of HALL_LAYOUT.tables) {
    const route = hallRoute(target);
    assert.equal(route[0][1], HALL_LAYOUT.entrance.y);
    const end = route.at(-1);
    assert.ok(Math.abs(Math.hypot(end[0] - target.x, end[1] - target.y) - r) < 0.001, `route ends at table ${target.label}`);
    for (let i = 1; i < route.length; i += 1) for (const other of HALL_LAYOUT.tables) {
      if (other === target) continue;
      assert.ok(distance(route[i - 1], route[i], other) > r, `route to ${target.label} crosses ${other.label}`);
    }
  }
});

test('table matching ignores case, spacing and a leading "Meja"', () => {
  for (const value of ['5', ' 5 ', 'Meja 5', 'MEJA 5', 'meja5', 5]) assert.equal(findHallTable(value)?.label, '5', String(value));
  for (const value of ['VVIP', 'vvip', ' Vvip ', 'Meja VVIP']) assert.equal(findHallTable(value)?.label, 'VVIP', value);
  for (const value of [null, undefined, '', '  ', 'Meja', '109', 'VIP 1', 'Mejaa 5', '05x']) assert.equal(findHallTable(value), null, String(value));
  assert.equal(hallTableKey('Meja  A 3'), 'a3');
});

test('layout issues catch duplicates, overlaps and off-canvas tables', () => {
  const layout = { ...HALL_LAYOUT, tables: [
    { label: '1', x: 200, y: 700, kind: 'normal' },
    { label: 'Meja 1', x: 400, y: 700, kind: 'normal' },
    { label: '2', x: 430, y: 700, kind: 'normal' },
    { label: '3', x: 10, y: 700, kind: 'normal' },
    { label: '4', x: 120, y: 450, kind: 'vip' },
  ] };
  const issues = hallLayoutIssues(layout);
  assert.ok(issues.some(issue => issue.includes('Label berganda')));
  assert.ok(issues.some(issue => issue.includes('bertindih.') && issue.includes('Meja 1') && issue.includes('2')));
  assert.ok(issues.some(issue => issue.includes('Meja 3 terkeluar')));
  assert.ok(issues.some(issue => issue.includes('Meja 4 bertindih dengan PENTAS UTAMA')));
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

test('table location is described from the entrance in plain words', () => {
  const where = label => hallTableLocation(findHallTable(label));
  assert.equal(where('VVIP').area, 'Sebelah pentas');
  assert.match(where('53').directions, /seberang karpet, sebelah kiri: barisan ke-1 dari karpet, meja ke-1 dari karpet/);
  assert.match(where('8').directions, /barisan ke-4 dari karpet, meja ke-7 dari karpet/);
  assert.match(where('57').directions, /seberang karpet, sebelah kanan: barisan ke-4 dari karpet, meja ke-1 dari karpet/);
  assert.match(where('49').directions, /sebelah kiri karpet: barisan ke-1 dari pintu, meja ke-1 dari karpet/);
  assert.match(where('4').directions, /barisan ke-4 dari pintu, meja ke-7 dari karpet/);
  assert.match(where('98').directions, /sebelah kanan karpet: barisan ke-4 dari pintu, meja ke-6 dari karpet/);
});

test('table seating counts preregistrations per table against the limit', () => {
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => ({ nama_pegawai: `A${i}`, no_meja: 'Meja 1' })),
    ...Array.from({ length: 11 }, (_, i) => ({ nama_pegawai: `B${i}`, no_meja: '2' })),
    { nama_pegawai: 'C', no_meja: 'vvip' }, { nama_pegawai: 'D', no_meja: '999' }, { nama_pegawai: 'E', no_meja: null },
  ];
  const seating = tableSeating(rows, 10);
  assert.equal(seating.length, HALL_LAYOUT.tables.length);
  const at = label => seating.find(item => item.table.label === label);
  assert.deepEqual([at('1').count, at('1').status, at('1').free], [10, 'full', 0]);
  assert.deepEqual([at('2').count, at('2').status, at('2').free], [11, 'over', 0]);
  assert.deepEqual([at('VVIP').count, at('VVIP').status, at('VVIP').free], [1, 'partial', 9]);
  assert.deepEqual([at('3').count, at('3').status, at('3').free], [0, 'empty', 10]);
  assert.deepEqual(at('VVIP').people.map(row => row.nama_pegawai), ['C']);
  assert.equal(seating.reduce((sum, item) => sum + item.count, 0), 22);
});
