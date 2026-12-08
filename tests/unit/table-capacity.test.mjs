import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TABLE_LIMIT, overfullTables, parseTableLimit, seatsAfterSave, tableKey } from '../../lib/table-capacity.ts';

test('table keys ignore case and spacing; empty tables have no key', () => {
  assert.equal(tableKey(' VIP   1 '), 'vip 1');
  assert.equal(tableKey('vip 1'), tableKey('VIP 1'));
  for (const empty of [null, undefined, '', '   ']) assert.equal(tableKey(empty), null);
});

test('table limit accepts whole numbers 1–1000 only, defaulting to 10', () => {
  assert.equal(DEFAULT_TABLE_LIMIT, 10);
  assert.equal(parseTableLimit('10'), 10);
  assert.equal(parseTableLimit(' 1000 '), 1000);
  assert.equal(parseTableLimit(1), 1);
  for (const invalid of ['', '0', '1001', '2.5', '-3', 'abc', null, undefined]) assert.equal(parseTableLimit(invalid), null, String(invalid));
});

test('over-full tables combine file and existing rows case-insensitively, warning only above the limit', () => {
  const existing = [{ no_meja: 'vip 1' }, { no_meja: '5' }, { no_meja: null }];
  const file = [{ no_meja: 'VIP  1' }, { no_meja: 'VIP 1' }, { no_meja: '5' }, { no_meja: '' }, { no_meja: '10' }, { no_meja: '10' }, { no_meja: '10' }];
  assert.deepEqual(overfullTables([...existing, ...file], 2), [{ table: '10', count: 3 }, { table: 'vip 1', count: 3 }]);
  assert.deepEqual(overfullTables([...existing, ...file], 3), []);
  assert.deepEqual(overfullTables([{ no_meja: '12' }, { no_meja: '2' }, { no_meja: '12' }, { no_meja: '2' }], 1).map(row => row.table), ['2', '12']);
});

test('saving one participant counts the edited record once', () => {
  const rows = [{ id: 'a', no_meja: 'A3' }, { id: 'b', no_meja: 'a3' }, { id: 'c', no_meja: 'B1' }];
  assert.equal(seatsAfterSave(rows, 'A3', null), 3);
  assert.equal(seatsAfterSave(rows, ' a3 ', 'a'), 2);
  assert.equal(seatsAfterSave(rows, 'B1', 'a'), 2);
  assert.equal(seatsAfterSave(rows, '', null), 0);
});
