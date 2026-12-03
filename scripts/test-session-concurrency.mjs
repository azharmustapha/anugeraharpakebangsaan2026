import pg from 'pg';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

if (!process.env.TEST_DATABASE_URL || process.env.ALLOW_DATABASE_TESTS !== 'true') {
  console.log('SKIPPED: multi-connection concurrency checks require a disposable TEST_DATABASE_URL and ALLOW_DATABASE_TESTS=true.');
  process.exit(0);
}

const adminId = randomUUID();
const firstId = randomUUID();
const secondId = randomUUID();
const code = `TEST-${randomUUID()}`;
const clients = Array.from({length:3}, () => new pg.Client({ connectionString: process.env.TEST_DATABASE_URL, statement_timeout:15000 }));
const [owner, first, second] = clients;
let originalId = null;
let closePending;
await Promise.all(clients.map(client => client.connect()));

async function beginAdmin(client) {
  await client.query('BEGIN');
  await client.query('SET LOCAL ROLE authenticated');
  await client.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[adminId]);
}
async function activate(client, eventId) {
  await beginAdmin(client);
  try {
    await client.query('SELECT public.set_active_event($1)',[eventId]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function waitForLock(pid) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await owner.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[pid]);
    if (rows[0]?.wait_event_type === 'Lock') return;
    await pause(50);
  }
  throw new Error('Competing operation did not wait for the event transaction lock.');
}

try {
  originalId = (await owner.query('SELECT id FROM public.perhimpunan WHERE status_aktif')).rows[0]?.id ?? null;
  await owner.query('INSERT INTO auth.users(id,email) VALUES ($1,$2)',[adminId,`concurrency-${adminId}@test.invalid`]);
  await owner.query('INSERT INTO public.admin_users(user_id) VALUES ($1)',[adminId]);
  await owner.query(`INSERT INTO public.perhimpunan(id,tajuk,tarikh,masa_mula,lokasi,kod_sesi,status_aktif)
    VALUES ($1,'Concurrency A',current_date,'08:30','Hall',$3,false),($2,'Concurrency B',current_date,'08:30','Hall',$4,false)`,[firstId,secondId,code,`${code}-B`]);
  await Promise.all([activate(first,firstId),activate(second,secondId)]);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM public.perhimpunan WHERE status_aktif')).rows[0].n,1);
  console.log('PASS: simultaneous activation commits leave exactly one active event.');

  await activate(first,firstId);
  await owner.query(`INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit)
    VALUES ($1,'RACE OFFICER','001231140001','Unit'),($1,'PARALLEL A','001231140002','Unit'),($1,'PARALLEL B','001231140003','Unit')`,[firstId]);
  await first.query('BEGIN');
  await first.query('SET LOCAL ROLE anon');
  await first.query('SELECT public.check_in_participant($1,$2)',[code,'001231140001']);
  await beginAdmin(second);
  const secondPid = (await second.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  closePending = second.query('SELECT public.set_active_event(null)').then(result => ({result}), error => ({error}));
  await waitForLock(secondPid);
  await first.query('COMMIT');
  const closed = await closePending;
  if (closed.error) throw closed.error;
  await second.query('COMMIT');
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM public.kehadiran_peserta WHERE perhimpunan_id=$1',[firstId])).rows[0].n,1);
  await first.query('SET ROLE anon');
  await assert.rejects(first.query('SELECT public.check_in_participant($1,$2)',[code,'001231140002']),{code:'P0001'});
  await first.query('RESET ROLE');
  console.log('PASS: close waits for accepted registration and rejects subsequent registration.');
  await activate(first,firstId);
  await Promise.all([
    first.query('SELECT public.check_in_participant($1,$2)',[code,'001231140002']),
    second.query('SELECT public.check_in_participant($1,$2)',[code,'001231140003']),
  ]);
  const numbers = (await owner.query('SELECT no_pasport FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport',[firstId])).rows;
  assert.deepEqual(numbers.map(row=>Number(row.no_pasport)),[1,2,3]);
  console.log('PASS: simultaneous check-ins allocate distinct consecutive participant numbers.');

  await beginAdmin(first);
  await first.query('SELECT public.set_event_seating($1,1,4)', [firstId]);
  await first.query('COMMIT');
  await owner.query(`INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp)
    VALUES ($1,'FINAL SEAT A','001231140004'),($1,'FINAL SEAT B','001231140005')`, [firstId]);
  await first.query('BEGIN; SET LOCAL ROLE anon');
  const accepted = (await first.query('SELECT public.check_in_participant($1,$2) AS token', [code,'001231140004'])).rows[0].token;
  await second.query('BEGIN; SET LOCAL ROLE anon');
  closePending = second.query('SELECT public.check_in_participant($1,$2)', [code,'001231140005'])
    .then(result => ({result}), error => ({error}));
  await waitForLock(secondPid);
  await first.query('COMMIT');
  const full = await closePending;
  assert.equal(full.error?.code, 'P0003');
  await second.query('ROLLBACK');
  const occupied = (await owner.query('SELECT no_meja,count(*)::int AS n FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 GROUP BY no_meja', [firstId])).rows;
  assert.deepEqual(occupied, [{no_meja:1,n:4}]);
  assert.equal((await first.query('SELECT public.check_in_participant($1,$2) AS token', [code,'001231140004'])).rows[0].token, accepted);
  console.log('PASS: competing final-seat check-ins wait, admit exactly one and preserve retry assignment.');

  await beginAdmin(first);
  await first.query('SELECT public.set_event_seating($1,1,5)', [firstId]);
  await first.query('COMMIT');
  await first.query('BEGIN; SET LOCAL ROLE anon');
  await first.query('SELECT public.check_in_participant($1,$2)', [code,'001231140005']);
  await beginAdmin(second);
  closePending = second.query('SELECT public.set_event_seating($1,1,4)', [firstId])
    .then(result => ({result}), error => ({error}));
  await waitForLock(secondPid);
  await first.query('COMMIT');
  const reduced = await closePending;
  assert.equal(reduced.error?.code, '22023');
  await second.query('ROLLBACK');
  assert.equal((await owner.query('SELECT peserta_semeja FROM public.perhimpunan WHERE id=$1', [firstId])).rows[0].peserta_semeja, 5);
  console.log('PASS: capacity reduction waits for check-in and rejects insufficient committed capacity.');
} finally {
  await first.query('ROLLBACK').catch(() => {});
  if (closePending) await closePending;
  await second.query('ROLLBACK').catch(() => {});
  await first.query('RESET ROLE').catch(() => {});
  await owner.query('BEGIN');
  try {
    await owner.query('UPDATE public.perhimpunan SET status_aktif=false WHERE status_aktif');
    await owner.query('DELETE FROM public.perhimpunan WHERE id IN ($1,$2)',[firstId,secondId]);
    await owner.query('DELETE FROM auth.users WHERE id=$1',[adminId]);
    if (originalId) await owner.query('UPDATE public.perhimpunan SET status_aktif=true WHERE id=$1',[originalId]);
    await owner.query('COMMIT');
  } catch (error) { await owner.query('ROLLBACK'); throw error; }
  finally { await Promise.all(clients.map(client => client.end())); }
}
