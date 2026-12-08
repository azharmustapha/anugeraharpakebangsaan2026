import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const marker = '-- Manual table seating from the preregistration Excel.';
const schemaUrl = new URL('../../supabase/schema.sql', import.meta.url);
const migrationUrl = new URL('../../supabase/migrations/20261208100000_manual_table_seating.sql', import.meta.url);

async function setup(source) {
  const db = new PGlite();
  const admin = randomUUID();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  const schema = await readFile(schemaUrl, 'utf8');
  assert.ok(schema.includes(marker), 'schema.sql includes the manual seating migration');
  await db.exec(source === 'clean' ? schema : schema.split(marker)[0]);
  await db.query('INSERT INTO auth.users VALUES ($1)', [admin]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
  const as = async (role, work) => {
    await db.exec(`SET ROLE ${role}`);
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [role === 'authenticated' ? admin : '']);
    try { return await work(); } finally { await db.exec('RESET ROLE'); }
  };
  return { db, as };
}

for (const source of ['clean', 'upgrade']) test(`${source} manual seating: Excel table copied at check-in, edits sync, no capacity limit`, async () => {
  const { db, as } = await setup(source);
  try {
    if (source === 'upgrade') await db.exec(await readFile(migrationUrl, 'utf8'));
    const event = await as('authenticated', async () =>
      (await db.query(`SELECT public.create_event('Dinner',null,current_date,'20:00','Hall','SEATS') AS result`)).rows[0].result);
    const people = [
      { nama_pegawai: 'Guest 0', no_kp: '001231140000', no_meja: ' 12 ' },
      { nama_pegawai: 'Guest 1', no_kp: '001231140001', no_meja: 'VIP 1' },
      { nama_pegawai: 'Guest 2', no_kp: '001231140002', no_meja: '' },
      { nama_pegawai: 'Guest 3', no_kp: '001231140003' },
      { nama_pegawai: 'Guest 4', no_kp: '001231140004', no_meja: null },
      { nama_pegawai: 'Guest 5', no_kp: '001231140005', no_meja: '12' },
    ];
    const preregister = rows => as('authenticated', () => db.query('SELECT public.preregister_participants($1,$2::jsonb)', [event.id, JSON.stringify(rows)]));
    for (const invalid of ['X'.repeat(21), 12]) {
      await assert.rejects(preregister([{ nama_pegawai: 'Bad', no_kp: '001231149999', no_meja: invalid }]), { code: '22023' });
    }
    await preregister(people);
    const stored = (await db.query('SELECT no_kp,no_meja FROM public.pendaftaran_peserta ORDER BY no_kp')).rows;
    assert.deepEqual(stored.map(row => row.no_meja), ['12', 'VIP 1', null, null, null, '12']);

    // Every participant is admitted: no table capacity and no random allocation.
    const checkin = i => as('anon', async () => (await db.query("SELECT public.check_in_participant('SEATS',$1) AS token", [people[i].no_kp])).rows[0].token);
    const tokens = [];
    for (let i = 0; i < 5; i++) tokens.push(await checkin(i));
    tokens.push(await as('authenticated', async () => (await db.query('SELECT public.admin_check_in_participant($1,$2) AS token', [event.id, people[5].no_kp])).rows[0].token));
    assert.equal(await checkin(0), tokens[0]);
    const ticket = token => as('anon', async () => (await db.query('SELECT public.get_passport($1) AS ticket', [token])).rows[0].ticket);
    assert.deepEqual(await Promise.all(tokens.map(async token => (await ticket(token)).no_meja)), ['12', 'VIP 1', null, null, null, '12']);

    // Editing after check-in moves the ticket immediately; NULL keeps, '' clears.
    const registration = (await db.query("SELECT id FROM public.pendaftaran_peserta WHERE no_kp='001231140002'")).rows[0].id;
    const edit = table => as('authenticated', () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7,$8)',
      [registration, 'Guest 2', '001231140002', 'Agensi A', null, null, null, table]));
    await edit(' A3 ');
    assert.equal((await ticket(tokens[2])).no_meja, 'A3');
    assert.equal((await db.query('SELECT no_meja FROM public.pendaftaran_peserta WHERE id=$1', [registration])).rows[0].no_meja, 'A3');
    await edit(null);
    assert.equal((await ticket(tokens[2])).no_meja, 'A3');
    await as('authenticated', () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5)', [registration, 'Guest 2', '001231140002', null, null]));
    assert.equal((await ticket(tokens[2])).no_meja, 'A3');
    await assert.rejects(edit('Y'.repeat(21)), { code: '22023' });
    await edit('');
    assert.equal((await ticket(tokens[2])).no_meja, null);
    assert.equal((await db.query('SELECT no_meja FROM public.pendaftaran_peserta WHERE id=$1', [registration])).rows[0].no_meja, null);

    // Old session-level seating RPCs and random allocation are gone.
    const removed = (await db.query(`SELECT proname FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN
      ('set_event_seating','create_event_with_seating','update_event_with_seating','available_event_table','assign_attendance_table')`)).rows;
    assert.deepEqual(removed, []);
    await as('anon', async () => {
      await assert.rejects(db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7,$8)', [registration, 'X', '001231140002', null, null, null, null, '1']), { code: '42501' });
    });
    await db.exec('RESET ROLE');
    await assert.rejects(db.query(`UPDATE public.kehadiran_peserta SET no_meja=' padded ' WHERE token_pasport=$1`, [tokens[0]]), { code: '23514' });
  } finally { await db.close(); }
});

test('upgrade keeps existing integer table numbers as text labels and is idempotent', async () => {
  const { db, as } = await setup('upgrade');
  try {
    const event = await as('authenticated', async () =>
      (await db.query(`SELECT public.create_event_with_seating('Old',null,current_date,'20:00','Hall','OLDSEAT',3,2) AS result`)).rows[0].result);
    await as('authenticated', () => db.query('SELECT public.preregister_participants($1,$2::jsonb)', [event.id, JSON.stringify([
      { nama_pegawai: 'Seated', no_kp: '001231140010' }, { nama_pegawai: 'Waiting', no_kp: '001231140011' }])]));
    const token = await as('anon', async () => (await db.query("SELECT public.check_in_participant('OLDSEAT','001231140010') AS token")).rows[0].token);
    const before = (await db.query('SELECT no_meja FROM public.kehadiran_peserta WHERE token_pasport=$1', [token])).rows[0].no_meja;
    assert.ok(Number.isInteger(before) && before >= 1 && before <= 3);
    const migration = await readFile(migrationUrl, 'utf8');
    await db.exec(migration);
    await db.exec(migration);
    const ticket = await as('anon', async () => (await db.query('SELECT public.get_passport($1) AS ticket', [token])).rows[0].ticket);
    assert.equal(ticket.no_meja, String(before));
    assert.equal((await db.query(`SELECT data_type FROM information_schema.columns WHERE table_name='kehadiran_peserta' AND column_name='no_meja'`)).rows[0].data_type, 'text');
    // Session settings are kept for history but no longer allocate or reject.
    assert.equal((await db.query('SELECT jumlah_meja FROM public.perhimpunan WHERE id=$1', [event.id])).rows[0].jumlah_meja, 3);
    const waiting = await as('anon', async () => (await db.query("SELECT public.check_in_participant('OLDSEAT','001231140011') AS token")).rows[0].token);
    assert.equal((await as('anon', async () => (await db.query('SELECT public.get_passport($1) AS ticket', [waiting])).rows[0].ticket)).no_meja, null);
  } finally { await db.close(); }
});
