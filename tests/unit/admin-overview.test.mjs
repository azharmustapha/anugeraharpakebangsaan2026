import test from 'node:test';
import assert from 'node:assert/strict';
import * as overview from '../../lib/admin-overview.ts';

const registrations = [
  { id:'r1', nama_pegawai:'ALI', bahagian_unit:'Unit A', no_kp:'001231140001' },
  { id:'r2', nama_pegawai:'ABU', bahagian_unit:'Unit A', no_kp:'001231140002' },
  { id:'r3', nama_pegawai:'AIN', bahagian_unit:'Unit B', no_kp:'001231140003' },
];
const attendance = [
  { id:'a1', pendaftaran_id:'r1', nama_pegawai:'ALI', bahagian_unit:'Unit A', waktu_hadir:'2026-10-29T00:15:00Z', no_pasport:1 },
  { id:'a2', pendaftaran_id:null, nama_pegawai:'LEGACY', bahagian_unit:'Unit C', waktu_hadir:'2026-10-28T23:45:00Z', no_pasport:6 },
];

test('overview accepts preregistrations with a null division', () => {
  const result = overview.buildAdminOverview([{ ...registrations[0], bahagian_unit: null }], []);
  assert.deepEqual(result.divisions, [{ name: 'Tanpa kementerian/agensi', registered: 1, attended: 0 }]);
});

test('overview separates preregistration attendance from legacy records and groups Malaysian hours', () => {
  assert.equal(typeof overview.buildAdminOverview, 'function');
  const result = overview.buildAdminOverview(registrations, attendance);
  assert.equal(result.registered, 3);
  assert.equal(result.attended, 2);
  assert.equal(result.checkedIn, 1);
  assert.equal(result.pending, 2);
  assert.equal(result.legacy, 1);
  assert.equal(result.rate, 33);
  assert.deepEqual(result.divisions, [
    { name:'Unit A', registered:2, attended:1 },
    { name:'Unit B', registered:1, attended:0 },
    { name:'Unit C', registered:0, attended:1 },
  ]);
  assert.deepEqual(result.arrivals.map(row => [row.label,row.count]), [['07:00 pagi',1],['08:00 pagi',1]]);
});

test('participant list retains pending registrations and every unlinked attendance record', () => {
  assert.equal(typeof overview.buildParticipantList, 'function');
  const rows = overview.buildParticipantList(registrations, attendance);
  assert.equal(rows.length, 4);
  assert.equal(rows.find(row => row.registration?.id === 'r1').attendance.id, 'a1');
  assert.equal(rows.find(row => row.registration?.id === 'r2').attendance, null);
  assert.equal(rows.find(row => row.attendance?.id === 'a2').registration, null);
});

test('arrival labels show full Malay dates and day periods across local midnight', () => {
  const result = overview.buildAdminOverview([], [
    { ...attendance[0], waktu_hadir: '2026-12-02T15:45:00Z' },
    { ...attendance[1], waktu_hadir: '2026-12-02T16:15:00Z' },
  ]);
  assert.deepEqual(result.arrivals.map(row => row.label), ['2 Disember 2026 · 11:00 malam', '3 Disember 2026 · 12:00 pagi']);
});

test('empty and legacy-only sessions have no invented attendance percentage', () => {
  assert.equal(typeof overview.buildAdminOverview, 'function');
  assert.equal(overview.buildAdminOverview([], []).rate, null);
  const result = overview.buildAdminOverview([], attendance);
  assert.equal(result.pending, 0);
  assert.equal(result.legacy, 2);
  assert.equal(result.rate, null);
});

test('participant list shows the ticket table once attended, otherwise the preregistered table', () => {
  const rows = overview.buildParticipantList([
    { ...registrations[0], no_meja: 'A1' }, { ...registrations[1], no_meja: 'B2' }, { ...registrations[2], no_meja: null },
  ], [{ ...attendance[0], no_meja: 'C3' }, { ...attendance[1], no_meja: '7' }]);
  assert.deepEqual(Object.fromEntries(rows.map(row => [row.nama_pegawai, row.no_meja])), { ABU: 'B2', AIN: null, ALI: 'C3', LEGACY: '7' });
});
