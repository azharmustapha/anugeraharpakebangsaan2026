import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as XLSX from 'xlsx';
import * as registration from '../../lib/preregistration.ts';

const headers = ['Nama Pegawai', 'No. KP', 'Bahagian / Unit', 'E-mel (pilihan)'];
const participant = [' Ali, Ahmad ', '001231-14-0001', 'Unit A\nHQ', 'ALI@EXAMPLE.COM'];
const expected = [{ nama_pegawai: 'ALI, AHMAD', no_kp: '001231140001', bahagian_unit: 'Unit A\nHQ', emel: 'ali@example.com', jawatan: null, no_telefon_bimbit: null, no_meja: null }];

function workbook(rows, bookType = 'xlsx', customize) {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  customize?.(sheet);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Peserta');
  return XLSX.write(book, { type: 'array', bookType });
}

test('Excel imports workbook, binary, macro, template and legacy formats with intact identities', async () => {
  for (const [extension, bookType] of [
    ['xlsx', 'xlsx'], ['xlsm', 'xlsm'], ['xlsb', 'xlsb'], ['xls', 'biff8'],
    ['xltx', 'xlsx'], ['xltm', 'xlsm'], ['xlt', 'biff8'],
    ['xlam', 'xlsm'], ['xla', 'biff8'], ['xlm', 'biff8'], ['xlw', 'biff8'], ['xml', 'xlml'],
  ]) {
    assert.deepEqual(await registration.parsePreregistrationExcel(workbook([headers, participant], bookType), `peserta.${extension.toUpperCase()}`), expected, extension);
  }
});

test('Excel reads the first worksheet, optional email and blank rows', async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    headers.slice(0, 3), [], participant.slice(0, 3), [],
  ]), 'Peserta');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Notes']]), 'Nota');
  const result = await registration.parsePreregistrationExcel(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), 'peserta.xlsx');
  assert.deepEqual(result, [{ ...expected[0], emel: null }]);
});

test('legacy Excel decodes Windows codepage characters without corrupting participant names', async () => {
  // BIFF5 fixture: the euro sign is encoded as byte 0x80 in Windows-1252.
  const file = await readFile(new URL('../fixtures/preregistration-legacy.xls', import.meta.url));
  const rows = await registration.parsePreregistrationExcel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), 'peserta.xls');
  assert.deepEqual(rows, [{ nama_pegawai: 'ALI €', no_kp: '001231140001', bahagian_unit: 'Unit A', emel: null, jawatan: null, no_telefon_bimbit: null, no_meja: null }]);
});

test('Excel preserves explicit numeric KP formatting but never guesses missing digits', async () => {
  const data = [headers, ['Ali', 1231140001, 'Unit A', '']];
  const formatted = workbook(data, 'xlsx', sheet => { sheet.B2.z = '000000000000'; });
  assert.equal((await registration.parsePreregistrationExcel(formatted, 'peserta.xlsx'))[0].no_kp, '001231140001');
  await assert.rejects(() => registration.parsePreregistrationExcel(workbook(data), 'peserta.xlsx'), /Baris 2.*12 digit/);
});

test('Excel never rounds or substitutes numeric KP values through display formats', async () => {
  for (const [value, format] of [[123456789012.4, '000000000000'], [1, '"001231140001"']]) {
    const data = workbook([headers, participant], 'xlsx', sheet => { sheet.B2 = { t: 'n', v: value, z: format }; });
    await assert.rejects(() => registration.parsePreregistrationExcel(data, 'peserta.xlsx'), /Baris 2.*KP/);
  }
});

test('Excel counts participants across blank separators and ignores distant empty formatting', async () => {
  const data = workbook([headers, participant], 'xlsx', sheet => {
    sheet.B100000 = { t: 's', v: '', z: '@' };
    sheet['!ref'] = 'A1:D100000';
  });
  assert.deepEqual(await registration.parsePreregistrationExcel(data, 'peserta.xlsx'), expected);
  const rows = Array.from({ length: 1000 }, (_, index) => [[], ['Peserta', String(990000000000 + index), 'Unit', '']]).flat();
  assert.equal((await registration.parsePreregistrationExcel(workbook([headers, ...rows]), 'peserta.xlsx')).length, 1000);
});

test('Excel rejects invalid headers, duplicate KP, invalid emails and empty imports', async () => {
  for (const rows of [
    [['name', 'ic', 'unit'], participant.slice(0, 3)],
    [[...headers, 'Nama'], [...participant, 'Ali']],
    [headers, participant, ['Abu', '001231140001', 'B', '']],
    [headers, [...participant.slice(0, 3), 'invalid-email']],
    [headers],
  ]) {
    await assert.rejects(() => registration.parsePreregistrationExcel(workbook(rows), 'peserta.xlsx'));
  }
});

test('Excel imports saved formula results in row 4 while preserving IC and mobile leading zeroes', async () => {
  const data = workbook([
    ['NAMA PENUH', 'JAWATAN', 'BAHAGIAN', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT'],
    [], [], ['ALI', 'Pegawai', 'Unit A', '001231140001', '0123456789'],
  ], 'xlsx', sheet => {
    sheet.A4 = { t: 's', v: 'ALI', f: 'UPPER("ali")' };
    sheet.D4 = { t: 's', v: '001231140001', f: 'TEXT(1231140001,"000000000000")' };
    sheet.E4 = { t: 's', v: '0123456789', f: 'TEXT(123456789,"0000000000")' };
  });
  assert.deepEqual(await registration.parsePreregistrationExcel(data, 'peserta.xlsx'), [
    { nama_pegawai: 'ALI', jawatan: 'Pegawai', bahagian_unit: 'Unit A', no_kp: '001231140001', no_telefon_bimbit: '0123456789', emel: null, no_meja: null },
  ]);
});

test('Excel validates saved numeric formula identities without rounding or inventing digits', async () => {
  for (const [value, format, valid] of [[1231140001, '000000000000', true], [1231140001, 'General', false], [123456789012.4, '000000000000', false]]) {
    const data = workbook([headers, participant], 'xlsx', sheet => {
      sheet.B2 = { t: 'n', v: value, f: '1+1', z: format };
    });
    if (valid) assert.equal((await registration.parsePreregistrationExcel(data, 'peserta.xlsx'))[0].no_kp, '001231140001');
    else await assert.rejects(() => registration.parsePreregistrationExcel(data, 'peserta.xlsx'), /Baris 2.*12 digit/);
  }
});

test('Excel identifies the cell when a formula has no saved result', async () => {
  const data = workbook([headers, [], [], participant], 'xlsx', sheet => {
    sheet.A4 = { t: 'n', f: '1+1' };
  });
  await assert.rejects(() => registration.parsePreregistrationExcel(data, 'peserta.xlsx'), /Baris 4.*A4.*[Hh]asil formula/);
});

test('Excel rejects error cells instead of importing an Excel error as a participant name', async () => {
  for (const formula of [undefined, '1/0']) {
    const data = workbook([headers, [], [], participant], 'xlsx', sheet => {
      sheet.A4 = { t: 'e', v: 7, ...(formula ? { f: formula } : {}) };
    });
    await assert.rejects(() => registration.parsePreregistrationExcel(data, 'peserta.xlsx'), /Baris 4.*A4.*ralat Excel/);
  }
});

test('Excel ignores saved empty formula results in optional fields and trailing rows', async () => {
  const data = workbook([headers, participant], 'xlsx', sheet => {
    sheet.D2 = { t: 's', v: '', f: 'IF(TRUE,"","")' };
    sheet.A1000 = { t: 's', v: '', f: 'IF(TRUE,"","")' };
    sheet['!ref'] = 'A1:D1000';
  });
  assert.deepEqual(await registration.parsePreregistrationExcel(data, 'peserta.xlsx'), [{ ...expected[0], emel: null }]);
});

test('Excel rejects CSV, renamed text, corrupt workbooks and oversized files', async () => {
  const text = new TextEncoder().encode('Nama Pegawai,No. KP,Bahagian / Unit\nAli,001231140001,Unit A').buffer;
  await assert.rejects(() => registration.parsePreregistrationExcel(text, 'peserta.csv'), /Excel/);
  await assert.rejects(() => registration.parsePreregistrationExcel(text, 'peserta.xlsx'), /Excel/);
  await assert.rejects(() => registration.parsePreregistrationExcel(new ArrayBuffer(0), 'peserta.xlsx'));
  await assert.rejects(() => registration.parsePreregistrationExcel(new ArrayBuffer(2_000_001), 'peserta.xlsx'), /2 MB/);
});

test('Excel accepts 1000 participants and rejects a batch of 1001 without truncating it', async () => {
  const rows = Array.from({ length: 1001 }, (_, index) => ['Peserta', String(990000000000 + index), 'Unit', '']);
  assert.equal((await registration.parsePreregistrationExcel(workbook([headers, ...rows.slice(0, 1000)]), 'peserta.xlsx')).length, 1000);
  await assert.rejects(() => registration.parsePreregistrationExcel(workbook([headers, ...rows]), 'peserta.xlsx'), /1,000/);
});

test('Excel imports the full name, job title, IC and mobile headers with whitespace variations', async () => {
  const rows = await registration.parsePreregistrationExcel(workbook([
    ['NAMA   PENUH', 'JAWATAN', 'NO. KAD\nPENGENALAN', 'NO. TELEFON   BIMBIT'],
    [' Ali ', ' Pegawai Tadbir ', '001231-14-0001', '012-345 6789'],
  ]), 'peserta.xlsx');
  assert.deepEqual(rows, [{ nama_pegawai: 'ALI', jawatan: 'Pegawai Tadbir', no_kp: '001231140001', no_telefon_bimbit: '012-345 6789', bahagian_unit: null, emel: null, no_meja: null }]);
});

test('Excel imports BAHAGIAN separately from job title with the five-column header', async () => {
  const rows = await registration.parsePreregistrationExcel(workbook([
    ['NAMA   PENUH', 'JAWATAN', ' BAHAGIAN ', 'NO. KAD\nPENGENALAN', 'NO. TELEFON   BIMBIT'],
    [' Ali ', ' Pegawai Tadbir ', ' Bahagian Khidmat Pengurusan ', '001231-14-0001', '012-345 6789'],
  ]), 'peserta.xlsx');
  assert.deepEqual(rows, [{ nama_pegawai: 'ALI', jawatan: 'Pegawai Tadbir', bahagian_unit: 'Bahagian Khidmat Pengurusan', no_kp: '001231140001', no_telefon_bimbit: '012-345 6789', emel: null, no_meja: null }]);
});

test('Excel identifies IC by header after adding the division column', async () => {
  const data = workbook([
    ['NAMA PENUH', 'JAWATAN', 'BAHAGIAN', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT'],
    ['Ali', 'Pegawai', 'Unit A', 1231140001, '0123456789'],
  ], 'xlsx', sheet => { sheet.D2.z = '000000000000'; });
  assert.equal((await registration.parsePreregistrationExcel(data, 'peserta.xlsx'))[0].no_kp, '001231140001');
});

test('Excel accepts null optional values in the five-column format', async () => {
  assert.deepEqual(await registration.parsePreregistrationExcel(workbook([
    ['NAMA PENUH', 'JAWATAN', 'BAHAGIAN', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT'],
    ['Ali', '', ' ', '001231140001', ''],
  ]), 'peserta.xlsx'), [{ nama_pegawai: 'ALI', no_kp: '001231140001', bahagian_unit: null, jawatan: null, no_telefon_bimbit: null, emel: null, no_meja: null }]);
});

test('Excel rejects malformed mobile numbers when provided', async () => {
  for (const [job, phone] of [['Pegawai', 'hello'], ['Pegawai', '1'.repeat(31)]]) {
    await assert.rejects(() => registration.parsePreregistrationExcel(workbook([
      ['NAMA PENUH', 'JAWATAN', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT'],
      ['Ali', job, '001231140001', phone],
    ]), 'peserta.xlsx'), /Baris 2/);
  }
});

test('Excel finds the participant sheet after unrelated worksheets containing errors', async () => {
  const book = XLSX.utils.book_new();
  const quota = XLSX.utils.aoa_to_sheet([['KUOTA']]);
  quota.D4 = { t: 'e', v: 23, f: '#REF!' };
  quota['!ref'] = 'A1:D4';
  XLSX.utils.book_append_sheet(book, quota, 'KUOTA');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['NAMA PENUH', 'NO. KAD PENGENALAN'], ['Ali', '001231-14-0001'],
  ]), 'MASTER LIST ');
  const rows = await registration.parsePreregistrationExcel(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), 'peserta.xlsx');
  assert.deepEqual(rows, [{ nama_pegawai: 'ALI', no_kp: '001231140001', bahagian_unit: null, jawatan: null, no_telefon_bimbit: null, emel: null, no_meja: null }]);
});

test('Excel preserves zero padding in explicit numeric IC formats with hyphens', async () => {
  for (const format of ['000000\\-00\\-0000', '000000-00-0000', '000000"-"00"-"0000']) {
    const data = workbook([headers, participant], 'xlsx', sheet => { sheet.B2 = { t: 'n', v: 1231140001, z: format }; });
    assert.equal((await registration.parsePreregistrationExcel(data, 'peserta.xlsx'))[0].no_kp, '001231140001');
  }
});

test('downloadable Excel template round trips and stores IC, mobile and table numbers as text', async () => {
  const buffer = await registration.createPreregistrationExcelTemplate();
  const book = XLSX.read(buffer, { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1 })[0], ['NAMA PENUH', 'JAWATAN', 'KEMENTERIAN/AGENSI', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT', 'NO. MEJA']);
  assert.equal(sheet.D2.t, 's');
  assert.equal(sheet.E2.t, 's');
  assert.equal(sheet.F2.t, 's');
  const rows = await registration.parsePreregistrationExcel(buffer, 'Templat_Prapendaftaran.xlsx');
  assert.deepEqual(rows, [{ nama_pegawai: 'PESERTA CONTOH', jawatan: 'PEGAWAI CONTOH', no_kp: '001231140001', no_telefon_bimbit: '0123456789', bahagian_unit: 'KEMENTERIAN CONTOH', emel: null, no_meja: '1' }]);
});

test('Excel imports KEMENTERIAN/AGENSI and the secretariat NO. MEJA column', async () => {
  const rows = await registration.parsePreregistrationExcel(workbook([
    ['NAMA PENUH', 'JAWATAN', 'KEMENTERIAN/AGENSI', 'NO. KAD PENGENALAN', 'NO. TELEFON BIMBIT', 'NO. MEJA', 'E-MEL'],
    ['Ali', 'Pegawai', ' Kementerian Contoh ', '001231140001', '0123456789', ' VIP  1 ', 'ali@example.com'],
    ['Abu', '', 'Agensi B', '001231140002', '', 12, ''],
    ['Ain', '', '', '001231140003', '', '', ''],
  ]), 'peserta.xlsx');
  assert.deepEqual(rows.map(row => [row.bahagian_unit, row.no_meja]), [['Kementerian Contoh', 'VIP 1'], ['Agensi B', '12'], [null, null]]);
  assert.equal(rows[0].emel, 'ali@example.com');
});

test('Excel without NO. MEJA still imports, and old BAHAGIAN headers map to Kementerian/Agensi', async () => {
  for (const division of ['BAHAGIAN', 'Bahagian / Unit', 'UNIT', 'Kementerian', 'AGENSI', 'kementerian_agensi']) {
    const rows = await registration.parsePreregistrationExcel(workbook([
      ['NAMA PENUH', division, 'NO. KAD PENGENALAN'],
      ['Ali', 'Agensi A', '001231140001'],
    ]), 'peserta.xlsx');
    assert.deepEqual(rows.map(row => [row.bahagian_unit, row.no_meja]), [['Agensi A', null]], division);
  }
  for (const table of ['No Meja', 'MEJA', 'Nombor Meja']) {
    const rows = await registration.parsePreregistrationExcel(workbook([['NAMA PENUH', 'NO. KAD PENGENALAN', table], ['Ali', '001231140001', 'A3']]), 'peserta.xlsx');
    assert.equal(rows[0].no_meja, 'A3', table);
  }
});

test('Excel rejects a table label longer than 20 characters with its row number', async () => {
  await assert.rejects(registration.parsePreregistrationExcel(workbook([
    ['NAMA PENUH', 'NO. KAD PENGENALAN', 'NO. MEJA'],
    ['Ali', '001231140001', 'X'.repeat(21)],
  ]), 'peserta.xlsx'), /Baris 2: No\. meja maksimum 20 aksara/);
});
