import test from 'node:test';
import assert from 'node:assert/strict';
import * as attendance from '../../lib/attendance.ts';
const { isPassportToken } = attendance;

test('accepts legacy and full UUID passport tokens only', () => {
  assert.equal(isPassportToken('PAS-ABCDEF12'), true);
  assert.equal(isPassportToken('PAS-550e8400-e29b-41d4-a716-446655440000'), true);
  for (const token of ['', 'https://example.org', 'PAS-123', 'PAS-ABCDEF12-extra']) {
    assert.equal(isPassportToken(token), false);
  }
});

function stored(values) {
  const items = new Map(Object.entries(values));
  return {
    get length() { return items.size; },
    key: index => [...items.keys()][index] ?? null,
    getItem: key => items.get(key) ?? null,
    removeItem: key => items.delete(key),
  };
}

test('a missing passport removes only matching saved links, allowing registration again', () => {
  const storage = stored({
    brsa_pasport_OCT: 'PAS-11111111',
    brsa_pasport_OTHER: 'PAS-11111111',
    brsa_pasport_NOV: 'PAS-22222222',
    unrelated: 'PAS-11111111',
  });
  assert.equal(attendance.forgetMissingPassport(storage, 'PAS-11111111', { data: null, error: null }), true);
  assert.equal(storage.getItem('brsa_pasport_OCT'), null);
  assert.equal(storage.getItem('brsa_pasport_OTHER'), null);
  assert.equal(storage.getItem('brsa_pasport_NOV'), 'PAS-22222222');
  assert.equal(storage.getItem('unrelated'), 'PAS-11111111');
});

test('connection errors and found passports preserve saved links', () => {
  for (const response of [{ data: null, error: { code: 'NETWORK' } }, { data: { token_pasport: 'PAS-11111111' }, error: null }]) {
    const storage = stored({ brsa_pasport_OCT: 'PAS-11111111' });
    assert.equal(attendance.forgetMissingPassport(storage, 'PAS-11111111', response), false);
    assert.equal(storage.getItem('brsa_pasport_OCT'), 'PAS-11111111');
  }
});

test('an unavailable browser storage does not block the missing-passport screen', () => {
  const storage = { get length() { throw new Error('Storage unavailable'); } };
  assert.equal(attendance.forgetMissingPassport(storage, 'PAS-11111111', { data: null, error: null }), false);
});

test('table labels appear only for assigned secretariat tables', () => {
  assert.equal(attendance.tableLabel('12'), 'Meja 12');
  assert.equal(attendance.tableLabel(' VIP 1 '), 'Meja VIP 1');
  assert.equal(attendance.tableLabel('meja A3'), 'meja A3');
  assert.equal(attendance.tableLabel('Mejar'), 'Meja Mejar');
  for (const empty of [null, undefined, '', '   ']) assert.equal(attendance.tableLabel(empty), null);
});
