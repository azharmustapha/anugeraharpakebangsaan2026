import test from 'node:test';
import assert from 'node:assert/strict';
import { HALL_LAYOUT, findHallTable, hallLayoutIssues, tableSeating, hallRoute, hallTableLocation, hallTableKey, tableOccupancy, unmatchedTables, openTables } from '../../lib/hall-layout.ts';

test('hall layout is valid: unique labels, inside the canvas, no overlaps', () => {
  assert.deepEqual(hallLayoutIssues(), []);
  assert.equal(HALL_LAYOUT.tables.length, 95);
  assert.deepEqual([...new Set(HALL_LAYOUT.tables.map(table => `${table.kind}:${table.seats}`))].sort(), ['normal:8', 'vip:5']);
  assert.deepEqual(HALL_LAYOUT.tables.filter(table => table.kind === 'vip').map(table => table.label), ['VVIP']);
});

test('numbering follows the floor plan: VVIP then 1–94, serpentine columns', () => {
  const labels = HALL_LAYOUT.tables.map(table => table.label);
  assert.deepEqual(labels, ['VVIP', ...Array.from({ length: 94 }, (_, i) => String(i + 1))]);
  const at = label => findHallTable(label);
  // Spot checks against the PDF (17 Dec): 7 columns left and 6 right of the carpet.
  assert.ok(at('6').y < at('4').y && at('6').x === at('4').x, 'column 1 above the carpet runs 6→4 downwards');
  assert.ok(at('3').x === at('1').x && at('3').y < at('1').y, 'column 1 below the carpet runs 3→1 downwards');
  assert.ok(at('17').x === at('20').x && at('20').y < at('17').y && at('16').y < at('13').y, 'column 3: 20→17 above, 16→13 below');
  assert.ok(at('51').x < HALL_LAYOUT.carpet.up.x && at('52').x > HALL_LAYOUT.carpet.up.x, '51 left, 52 right of the carpet');
  assert.ok(at('94').x === at('91').x && at('94').y < at('93').y && at('92').y < at('91').y, 'last column: 94, 93 above and 92, 91 below the carpet');
  const { up, across } = HALL_LAYOUT.carpet;
  const quadrant = table => `${table.y < across.y ? 'upper' : 'lower'}-${table.x < up.x ? 'left' : 'right'}`;
  const counts = {};
  for (const table of HALL_LAYOUT.tables.filter(table => table.kind === 'normal')) counts[quadrant(table)] = (counts[quadrant(table)] ?? 0) + 1;
  assert.deepEqual(counts, { 'upper-left': 25, 'lower-left': 26, 'upper-right': 21, 'lower-right': 22 });
  for (const label of ['95', '96', '97', '98', '99', '100']) assert.equal(at(label), null, `table ${label} removed`);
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
    { label: '1', x: 300, y: 700, kind: 'normal', seats: 8 },
    { label: 'Meja 1', x: 500, y: 700, kind: 'normal', seats: 8 },
    { label: '2', x: 530, y: 700, kind: 'normal', seats: 8 },
    { label: '3', x: 10, y: 700, kind: 'normal', seats: 8 },
    { label: '4', x: 80, y: 450, kind: 'vip', seats: 5 },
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

test('table location is described from the entrance in plain words', () => {
  const where = label => hallTableLocation(findHallTable(label));
  assert.equal(where('VVIP').area, 'Sebelah pentas');
  assert.match(where('49').directions, /seberang karpet, sebelah kiri: barisan ke-1 dari karpet, meja ke-1 dari karpet/);
  assert.match(where('6').directions, /barisan ke-4 dari karpet, meja ke-6 dari karpet/);
  assert.match(where('66').directions, /seberang karpet, sebelah kanan: barisan ke-4 dari karpet, meja ke-1 dari karpet/);
  assert.match(where('45').directions, /sebelah kiri karpet: barisan ke-1 dari pintu, meja ke-1 dari karpet/);
  assert.match(where('92').directions, /sebelah kanan karpet: barisan ke-4 dari pintu, meja ke-6 dari karpet/);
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

test('openTables lists tables with an empty seat, in number order, without VVIP by default', () => {
  const full = Array.from({ length: 8 }, () => ({ no_meja: '1' }));
  const rows = [...full, { no_meja: 'Meja 2' }, { no_meja: ' 2 ' }, { no_meja: null }, { no_meja: 'tiada' }];
  const open = openTables(rows);
  const normal = HALL_LAYOUT.tables.filter(table => table.kind !== 'vip');
  assert.equal(open.length, normal.length - 1, 'only the full table drops out');
  assert.ok(!open.some(entry => entry.table.label === '1'), 'a table with 8 of 8 seats is not offered');
  assert.ok(!open.some(entry => entry.table.kind === 'vip'), 'VVIP is not offered by default');
  const two = open.find(entry => entry.table.label === '2');
  assert.deepEqual([two.count, two.free], [2, 6]);
  assert.deepEqual(open.slice(0, 3).map(entry => entry.table.label), ['2', '3', '4']);
  const vip = HALL_LAYOUT.tables.find(table => table.kind === 'vip');
  assert.ok(openTables(rows, { includeVip: true }).some(entry => entry.table.label === vip.label));
});
