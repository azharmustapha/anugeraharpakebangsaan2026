import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIdentity, maskIdentity, preparePreregistration, parsePreregistrationCsv, extractCardToken } from '../../lib/preregistration.ts';

test('only name and IC are required; blank optional fields normalize to null independently', () => {
  const base = { nama_pegawai: ' Ali ', no_kp: '001231-14-0001' };
  const expected = { nama_pegawai: 'ALI', no_kp: '001231140001', bahagian_unit: null, emel: null, jawatan: null, no_telefon_bimbit: null, no_meja: null };
  assert.deepEqual(preparePreregistration(base), expected);
  assert.deepEqual(preparePreregistration({ ...base, bahagian_unit: ' ', jawatan: null, no_telefon_bimbit: '', emel: null }), expected);
  assert.deepEqual(preparePreregistration({ ...base, jawatan: 'Pegawai' }), { ...expected, jawatan: 'Pegawai' });
  assert.deepEqual(preparePreregistration({ ...base, no_telefon_bimbit: '0123456789' }), { ...expected, no_telefon_bimbit: '0123456789' });
  assert.throws(() => preparePreregistration({ ...base, nama_pegawai: '' }));
  assert.throws(() => preparePreregistration({ ...base, no_kp: '' }));
});

test('IC normalization preserves leading zeroes and rejects malformed identifiers', () => {
  assert.equal(normalizeIdentity(' 001231-14-0001 '), '001231140001');
  for (const value of ['', '123', '00123114000a', '=001231140001', '001231/14/0001']) assert.throws(() => normalizeIdentity(value));
  assert.equal(maskIdentity('001231140001'), '******-**-0001');
});
test('preregistration normalizes names but does not require email or invent attendance', () => {
  assert.deepEqual(preparePreregistration({nama_pegawai:' ali ',no_kp:'001231-14-0001',bahagian_unit:' Unit A ',emel:''}),
    {nama_pegawai:'ALI',no_kp:'001231140001',bahagian_unit:'Unit A',emel:null,jawatan:null,no_telefon_bimbit:null,no_meja:null});
  assert.throws(() => preparePreregistration({nama_pegawai:'Ali',no_kp:'001231140001',bahagian_unit:'Unit',emel:'not-email'}));
});
test('CSV imports quoted commas/newlines, BOM and leading zeroes without losing identity', () => {
  const rows=parsePreregistrationCsv('\ufeffnama_pegawai,no_kp,bahagian_unit,emel\r\n"Ali, Ahmad",001231-14-0001,"Unit\nA",\r\n');
  assert.deepEqual(rows,[{nama_pegawai:'ALI, AHMAD',no_kp:'001231140001',bahagian_unit:'Unit\nA',emel:null,jawatan:null,no_telefon_bimbit:null,no_meja:null}]);
});

test('CSV accepts Excel semicolons, separator hints and readable Malay headers', () => {
  for (const source of [
    'Nama Pegawai;No. KP;Bahagian / Unit;E-mel\r\nAli;001231-14-0001;"Unit A; HQ";ali@example.com',
    '\ufeffsep=;\r\nnama_pegawai;no_kp;bahagian_unit;emel\r\nAli;001231-14-0001;"Unit A; HQ";ali@example.com',
    'Nama Pegawai,No KP,Bahagian/Unit,Emel (pilihan)\nAli,001231-14-0001,Unit A; HQ,ali@example.com',
    'Nama Pegawai\tNo. KP\tBahagian / Unit\tE-mel\nAli\t001231-14-0001\tUnit A; HQ\tali@example.com',
  ]) {
    assert.deepEqual(parsePreregistrationCsv(source), [{nama_pegawai:'ALI',no_kp:'001231140001',bahagian_unit:'Unit A; HQ',emel:'ali@example.com',jawatan:null,no_telefon_bimbit:null,no_meja:null}]);
  }
});

test('CSV still rejects ambiguous aliases and mismatched separators without guessing identity digits', () => {
  assert.throws(() => parsePreregistrationCsv('Nama Pegawai,nama_pegawai,No KP,Bahagian/Unit\nAli,Ali,001231140001,Unit A'), /Lajur CSV/);
  assert.throws(() => parsePreregistrationCsv('Nama Pegawai;No KP;Bahagian/Unit\nAli;1231140001;Unit A'), /Baris 2.*12 digit/);
  assert.throws(() => parsePreregistrationCsv('Nama Pegawai;No KP;Bahagian/Unit\nAli;001231140001'), /lajur baris 2/);
});
test('CSV preview refuses duplicate identities, bad headers, partial quotes and oversized batches', () => {
  const header='nama_pegawai,no_kp,bahagian_unit\n';
  assert.throws(() => parsePreregistrationCsv(header+'Ali,001231140001,A\nAbu,001231-14-0001,B'), /berulang/);
  assert.throws(() => parsePreregistrationCsv('name,ic,unit\nAli,001231140001,A'));
  assert.throws(() => parsePreregistrationCsv(header+'"Ali,001231140001,A'));
  assert.throws(() => parsePreregistrationCsv(header+'Ali,001231140001,A,extra'));
  assert.throws(() => parsePreregistrationCsv(header));
});
test('scanner accepts legacy tokens and same-origin card URLs, never arbitrary hosts or identity strings', () => {
  const token='PAS-550e8400-e29b-41d4-a716-446655440000';
  assert.equal(extractCardToken(token,'https://app.test'),token);
  assert.equal(extractCardToken(`https://app.test/kad/${token}`,'https://app.test'),token);
  assert.equal(extractCardToken('https://app.test/pasport/PAS-ABCDEF12','https://app.test'),'PAS-ABCDEF12');
  for(const value of [`https://other.test/kad/${token}`,`https://app.test/other/${token}`,'001231140001',`https://app.test/kad/${token}?kp=123`]) assert.equal(extractCardToken(value,'https://app.test'),null);
});
test('scanner accepts cards from every official domain after a domain change', () => {
  const token='PAS-ABCDEF12';
  const origins=['https://pengiktirafanarpa2026.vercel.app','https://anugeraharpakebangsaan2026.vercel.app'];
  assert.equal(extractCardToken(`https://anugeraharpakebangsaan2026.vercel.app/kad/${token}`,origins),token);
  assert.equal(extractCardToken(`https://pengiktirafanarpa2026.vercel.app/kad/${token}`,origins),token);
  assert.equal(extractCardToken(`https://other.vercel.app/kad/${token}`,origins),null);
});

test('table numbers are optional text labels of at most 20 characters', () => {
  const base = { nama_pegawai: 'Ali', no_kp: '001231140001' };
  assert.equal(preparePreregistration({ ...base, no_meja: '  VIP   1 ' }).no_meja, 'VIP 1');
  assert.equal(preparePreregistration({ ...base, no_meja: '   ' }).no_meja, null);
  assert.equal(preparePreregistration({ ...base, no_meja: 'X'.repeat(20) }).no_meja, 'X'.repeat(20));
  assert.throws(() => preparePreregistration({ ...base, no_meja: 'X'.repeat(21) }), /No\. meja maksimum 20 aksara/);
  assert.throws(() => preparePreregistration({ ...base, bahagian_unit: 'K'.repeat(201) }), /kementerian\/agensi maksimum 200 aksara/);
  assert.deepEqual(parsePreregistrationCsv('Nama Penuh,No. KP,Kementerian/Agensi,No. Meja\nAli,001231140001,Agensi A,12').map(row => [row.bahagian_unit, row.no_meja]), [['Agensi A', '12']]);
});
