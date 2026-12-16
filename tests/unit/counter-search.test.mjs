import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCounterQuery, searchCounter } from '../../lib/counter-search.ts';

const rows = [
  { id: '1', nama_pegawai: 'AHMAD BIN ALI', no_kp: '800101141111' },
  { id: '2', nama_pegawai: 'SITI AMINAH BINTI AHMAD', no_kp: '850202142222' },
  { id: '3', nama_pegawai: 'LEGACY', no_kp: null },
];

test('counter query: digits search IC, text searches name', () => {
  assert.deepEqual(parseCounterQuery(' 800101-14-1111 '), { mode: 'ic', value: '800101141111' });
  assert.deepEqual(parseCounterQuery('ahmad  ali'), { mode: 'name', value: 'AHMAD ALI' });
  assert.equal(parseCounterQuery('12'), null);
  assert.equal(parseCounterQuery('a'), null);
  assert.equal(parseCounterQuery('   '), null);
});

test('counter search ranks exact IC and name prefix first, words in any order', () => {
  assert.deepEqual(searchCounter(rows, parseCounterQuery('800101141111')).map(r => r.id), ['1']);
  assert.deepEqual(searchCounter(rows, parseCounterQuery('2222')).map(r => r.id), ['2']);
  assert.deepEqual(searchCounter(rows, parseCounterQuery('ahmad')).map(r => r.id), ['1', '2']);
  assert.deepEqual(searchCounter(rows, parseCounterQuery('ali ahmad')).map(r => r.id), ['1']);
  assert.deepEqual(searchCounter(rows, parseCounterQuery('tiada')), []);
  assert.equal(searchCounter(rows, parseCounterQuery('ahmad'), 1).length, 1);
});
