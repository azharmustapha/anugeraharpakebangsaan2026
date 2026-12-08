import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

test('participant report produces a real XLSX with intact text and all report rows', async () => {
  const { createParticipantReportExcel } = await import('../../lib/participant-report.ts');
  const rows = [
    ['ALI, "AHMAD"', 'Unit A\nIbu Pejabat', 'ali@example.com', 'Hadir', '12', 'VIP 1', '31 October 2026 08:15:00 AM'],
    ['=1+1', '+Unit', '@example.com', 'Belum hadir', '', '', ''],
    ...Array.from({ length: 1100 }, (_, index) => [`Peserta ${index}`, 'Unit é', '', 'Hadir', String(index + 13), String(index % 50 + 1), '']),
  ];
  const data = await createParticipantReportExcel(rows, true);
  assert.ok(data instanceof ArrayBuffer);
  assert.deepEqual([...new Uint8Array(data).slice(0, 2)], [0x50, 0x4b]);
  const book = XLSX.read(data, { type: 'array' });
  assert.deepEqual(book.SheetNames, ['Kehadiran']);
  const sheet = book.Sheets.Kehadiran;
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1 }), [
    ['NAMA PEGAWAI', 'KEMENTERIAN/AGENSI', 'E-MEL', 'STATUS', 'NO. PESERTA', 'NO. MEJA', 'WAKTU HADIR'],
    ...rows,
  ]);
  for (const cell of ['A3', 'B3', 'C3']) {
    assert.equal(sheet[cell].t, 's');
    assert.equal(sheet[cell].f, undefined);
  }
});

test('participant status workbook preserves blank attendance fields', async () => {
  const { createParticipantReportExcel } = await import('../../lib/participant-report.ts');
  const data = await createParticipantReportExcel([['AIN', 'Unit B', '', 'Belum hadir', '', '', '']]);
  const book = XLSX.read(data, { type: 'array' });
  assert.deepEqual(book.SheetNames, ['Status Peserta']);
  const rows = XLSX.utils.sheet_to_json(book.Sheets['Status Peserta'], { header: 1 });
  assert.deepEqual(rows[1], ['AIN', 'Unit B', '', 'Belum hadir', '', '', '']);
});
