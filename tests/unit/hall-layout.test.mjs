import test from 'node:test';
import assert from 'node:assert/strict';
import { HALL_LAYOUT, findHallTable, hallLayoutIssues, hallRoute, hallTableLocation, hallTableKey, tableOccupancy, unmatchedTables } from '../../lib/hall-layout.ts';

test('hall layout is valid: unique labels, inside the canvas, no overlaps', () => {
  assert.deepEqual(hallLayoutIssues(), []);
  assert.equal(HALL_LAYOUT.tables.length, 109);
  assert.deepEqual(HALL_LAYOUT.tables.filter(table => table.kind === 'vip').map(table => table.label), ['VVIP']);
});

test('proposed numbering: VVIP, upper block 1–59, lower-left 60–83, right block 84–108', () => {
  const labels = HALL_LAYOUT.tables.map(table => table.label);
  assert.deepEqual(labels, ['VVIP', ...Array.from({ length: 108 }, (_, i) => String(i + 1))]);
  const { up, across } = HALL_LAYOUT.carpet;
  for (const table of HALL_LAYOUT.tables.filter(table => table.kind === 'normal')) {
    const n = Number(table.label);
    const block = table.y < across.y ? 'upper' : table.x < up.x ? 'lower' : 'right';
    assert.equal(block, n <= 59 ? 'upper' : n <= 83 ? 'lower' : 'right', `table ${n}`);
  }
  // Within each block: rows top to bottom, each row left to right.
  for (const [from, to] of [[1, 59], [60, 83], [84, 108]]) {
    const block = HALL_LAYOUT.tables.slice(from, to + 1);
    for (let i = 1; i < block.length; i += 1) {
      const prev = block[i - 1], cur = block[i];
      assert.ok(cur.y > prev.y || (cur.y === prev.y && cur.x > prev.x), `table ${cur.label}`);
    }
  }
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
    { label: '4', x: 200, y: 400, kind: 'vip' },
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
  assert.match(where('1').directions, /seberang karpet: barisan ke-5 dari karpet, meja ke-1 dari arah pentas/);
  assert.match(where('49').directions, /barisan ke-1 dari karpet, meja ke-1 dari arah pentas/);
  assert.match(where('83').directions, /sebelah kiri karpet: barisan ke-1 dari pintu masuk, meja ke-1 dari karpet/);
  assert.match(where('60').directions, /barisan ke-4 dari pintu masuk, meja ke-6 dari karpet/);
  assert.match(where('84').directions, /sebelah kanan karpet: barisan ke-5 dari pintu masuk, meja ke-1 dari karpet/);
  assert.match(where('108').directions, /barisan ke-1 dari pintu masuk, meja ke-5 dari karpet/);
});
