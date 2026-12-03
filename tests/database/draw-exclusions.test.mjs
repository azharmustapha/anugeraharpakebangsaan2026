import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const admin = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const migrations = new URL('../../supabase/migrations/', import.meta.url);
async function asRole(db, name, subject, work) {
  await db.exec(`SET ROLE ${name}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [subject || '']);
  try { return await work(); }
  finally { await db.exec('RESET ROLE'); await db.query("SELECT set_config('request.jwt.claim.sub','',false)"); }
}
async function setup(clean, throughMigration) {
  const db = new PGlite();
  await db.exec("SET app.seed_demo = 'true'");
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  await db.exec(`CREATE SCHEMA realtime;
    CREATE TABLE realtime.messages(id uuid DEFAULT gen_random_uuid(), extension text);
    ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA realtime TO anon,authenticated;
    GRANT SELECT,INSERT ON realtime.messages TO anon,authenticated;
    CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS
      $$ SELECT current_setting('realtime.topic',true) $$;`);
  if (clean) await db.exec(await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
  else {
    await db.exec(await readFile(new URL('../fixtures/legacy-schema.sql', import.meta.url), 'utf8'));
    for (const file of (await readdir(migrations)).filter(n => n.endsWith('.sql') && (!throughMigration || n <= throughMigration)).sort()) {
      await db.exec(await readFile(new URL(file, migrations), 'utf8'));
    }
  }
  await db.query('INSERT INTO auth.users(id) VALUES ($1),($2)', [admin, member]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
  const event = (await db.query('SELECT id,kod_sesi FROM public.perhimpunan WHERE status_aktif')).rows[0];
  return { db, event };
}
const exclude = (db, event, registration, attendance, kind, value) => asRole(db, 'authenticated', admin, () =>
  db.query('SELECT public.set_participant_draw_exclusion($1,$2,$3,$4,$5)', [event, registration, attendance, kind, value]));
const draw = (db, event, id = randomUUID()) => asRole(db, 'authenticated', admin, async () =>
  (await db.query('SELECT public.draw_cabutan_winner($1,$2) AS result', [id, event])).rows[0].result);
const mainDraw = (db, event, prize, id = randomUUID()) => asRole(db, 'authenticated', admin, async () =>
  (await db.query('SELECT public.draw_main_prize($1,$2,$3) AS result', [id, event, prize])).rows[0].result);
const resolve = (db, event, id, attended) => asRole(db, 'authenticated', admin, async () =>
  (await db.query('SELECT public.resolve_main_prize($1,$2,$3) AS result', [id, event, attended])).rows[0].result);

for (const clean of [true, false]) {
  const source = clean ? 'clean install' : 'upgrade';
  test(`${source}: main prize selection, confirmation and absent redraw preserve prize identity and history`, async () => {
    const { db, event } = await setup(clean);
    try {
      await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
        SELECT $1,'PERSON '||n,'Unit','prize-token-'||n,n FROM generate_series(1,181) n`, [event.id]);
      await assert.rejects(mainDraw(db, event.id, 3), { code: 'P0001' });
      await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
        SELECT gen_random_uuid(),perhimpunan_id,id,nama_pegawai,bahagian_unit,no_pasport
        FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport LIMIT 164`, [event.id]);
      for (const prize of [0,11,null]) await assert.rejects(mainDraw(db, event.id, prize), { code: '22023' });
      const first = await mainDraw(db, event.id, 3);
      assert.equal(first.winner.nombor_hadiah, 3);
      assert.equal(first.winner.status_pemenang, 'menunggu');
      assert.equal(first.drawIndex, 171);
      assert.deepEqual(await mainDraw(db, event.id, 3, first.winner.id), first);
      await assert.rejects(mainDraw(db, event.id, 10), { code: 'P0001' });
      for (const [role, subject] of [['anon', null], ['authenticated', member]]) {
        await asRole(db, role, subject, () => assert.rejects(db.query('SELECT public.resolve_main_prize($1,$2,false)', [first.winner.id,event.id]), {code:'42501'}));
        await asRole(db, role, subject, () => assert.rejects(db.query('SELECT public.draw_main_prize($1,$2,10)', [randomUUID(),event.id]), {code:'42501'}));
      }
      const absent = await resolve(db, event.id, first.winner.id, false);
      assert.equal(absent.status_pemenang, 'tidak_hadir');
      assert.deepEqual(await resolve(db, event.id, first.winner.id, false), absent);
      await assert.rejects(resolve(db, event.id, first.winner.id, true), {code:'P0001'});
      const replacement = await mainDraw(db, event.id, 3);
      assert.equal(replacement.winner.nombor_hadiah, 3);
      assert.equal(replacement.candidates.some(p => p.id === first.winner.peserta_id), false);
      const confirmed = await resolve(db, event.id, replacement.winner.id, true);
      assert.equal(confirmed.status_pemenang, 'disahkan');
      assert.deepEqual(await resolve(db, event.id, replacement.winner.id, true), confirmed);
      await assert.rejects(mainDraw(db, event.id, 3), {code:'P0001'});
      await assert.rejects(resolve(db, event.id, replacement.winner.id, false), {code:'P0001'});
      assert.equal((await mainDraw(db, event.id, 10)).winner.nombor_hadiah, 10);
      assert.equal((await db.query("SELECT count(*)::int AS n FROM public.cabutan_pemenang WHERE perhimpunan_id=$1 AND status_pemenang='tidak_hadir'",[event.id])).rows[0].n,1);
    } finally { await db.close(); }
  });
  test(`${source}: only admins can send and receive cabutan broadcasts`, async () => {
    const { db, event } = await setup(clean);
    try {
      await db.query("SELECT set_config('realtime.topic',$1,false)", [`cabutan:${event.id}`]);
      await asRole(db, 'authenticated', admin, () => db.exec("INSERT INTO realtime.messages(extension) VALUES ('broadcast')"));
      const visible = () => db.query('SELECT * FROM realtime.messages');
      assert.equal((await asRole(db, 'authenticated', admin, visible)).rows.length, 1);
      for (const [role, subject] of [['anon', null], ['authenticated', member]]) {
        assert.equal((await asRole(db, role, subject, visible)).rows.length, 0);
        await asRole(db, role, subject, () => assert.rejects(db.exec("INSERT INTO realtime.messages(extension) VALUES ('broadcast')"), { code: '42501' }));
      }
      await db.query("SELECT set_config('realtime.topic','other-room',false)");
      assert.equal((await asRole(db, 'authenticated', admin, visible)).rows.length, 0);
    } finally { await db.close(); }
  });

  test(`${source}: prize 1 completes the programme and a retry still returns its saved result`, async () => {
    const { db, event } = await setup(clean);
    try {
      await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
        SELECT $1,'PERSON '||n,'Unit','cap-token-'||n,n FROM generate_series(1,175) n`, [event.id]);
      await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
        SELECT gen_random_uuid(),perhimpunan_id,id,nama_pegawai,bahagian_unit,no_pasport
        FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport LIMIT 173`, [event.id]);
      const final = await draw(db, event.id);
      assert.equal(final.drawIndex, 173);
      assert.deepEqual(await draw(db, event.id, final.winner.id), final);
      await resolve(db, event.id, final.winner.id, true);
      await assert.rejects(draw(db, event.id), { code: 'P0001', message: 'Semua 174 hadiah telah dicabut.' });
      assert.equal((await db.query('SELECT count(*)::int AS total FROM public.cabutan_pemenang WHERE perhimpunan_id=$1', [event.id])).rows[0].total, 174);
    } finally { await db.close(); }
  });
  test(`${source}: exclusions default off, persist through check-in, update independently and require admin access`, async () => {
    const { db, event } = await setup(clean);
    try {
      const registration = (await db.query(`INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit)
        VALUES ($1,'PARTICIPANT','001122334455','Unit') RETURNING *`, [event.id])).rows[0];
      assert.equal(registration.kecuali_cabutan_slot, false);
      assert.equal(registration.kecuali_cabutan_utama, false);
      await exclude(db, event.id, registration.id, null, 'slot', true);
      await asRole(db, 'anon', null, () => db.query('SELECT public.check_in_participant($1,$2)', [event.kod_sesi, registration.no_kp]));
      const flags = async () => (await db.query('SELECT * FROM public.kehadiran_peserta WHERE pendaftaran_id=$1', [registration.id])).rows[0];
      assert.equal((await flags()).kecuali_cabutan_slot, true);
      assert.equal((await flags()).kecuali_cabutan_utama, false);
      await exclude(db, event.id, registration.id, null, 'utama', true);
      await exclude(db, event.id, registration.id, null, 'slot', false);
      assert.equal((await flags()).kecuali_cabutan_slot, false);
      assert.equal((await flags()).kecuali_cabutan_utama, true);
      const legacy = (await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
        VALUES ($1,'LEGACY','Unit','legacy-token',999) RETURNING *`, [event.id])).rows[0];
      assert.equal(legacy.kecuali_cabutan_slot, false);
      await exclude(db, event.id, null, legacy.id, 'slot', true);
      assert.equal((await db.query('SELECT kecuali_cabutan_slot FROM public.kehadiran_peserta WHERE id=$1', [legacy.id])).rows[0].kecuali_cabutan_slot, true);
      for (const [role, subject] of [['anon', null], ['authenticated', member]]) {
        await asRole(db, role, subject, () => assert.rejects(db.query('SELECT public.set_participant_draw_exclusion($1,$2,null,$3,false)', [event.id, registration.id, 'utama']), { code: '42501' }));
      }
      await assert.rejects(exclude(db, randomUUID(), registration.id, null, 'slot', true));
      await assert.rejects(exclude(db, event.id, registration.id, null, 'invalid', true), { code: '22023' });
      await assert.rejects(exclude(db, event.id, registration.id, null, 'slot', null), { code: '22023' });
      await assert.rejects(exclude(db, event.id, registration.id, legacy.id, 'slot', true), { code: '22023' });
      // Linked attendees must be edited through their registration, avoiding divergent flags.
      await assert.rejects(exclude(db, event.id, null, (await flags()).id, 'slot', true));
      const audit = (await db.query("SELECT after_data FROM public.audit_trail WHERE record_id=$1 AND operation='UPDATE' ORDER BY occurred_at", [registration.id])).rows;
      assert.equal(audit.at(-1).after_data.kecuali_cabutan_utama, true);
    } finally { await db.close(); }
  });

  test(`${source}: the server switches exclusions after 164 ordinary winners and preserves retry snapshots`, async () => {
    const { db, event } = await setup(clean);
    try {
      await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
        SELECT $1,'PERSON '||n,'Unit','token-'||n,n FROM generate_series(1,168) n`, [event.id]);
      const people = (await db.query('SELECT id,no_pasport FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport', [event.id])).rows;
      await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
        SELECT gen_random_uuid(),perhimpunan_id,id,nama_pegawai,bahagian_unit,no_pasport
        FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport LIMIT 163`, [event.id]);
      await exclude(db, event.id, null, people[164].id, 'slot', true);
      await exclude(db, event.id, null, people[165].id, 'utama', true);
      await exclude(db, event.id, null, people[166].id, 'slot', true);
      await exclude(db, event.id, null, people[166].id, 'utama', true);
      const ordinary = await draw(db, event.id);
      assert.equal(ordinary.drawIndex, 163);
      assert.equal(ordinary.winner.nombor_hadiah, 174);
      assert.deepEqual(ordinary.candidates, [people[163], people[165], people[167]]);
      const main = await draw(db, event.id);
      assert.equal(main.drawIndex, 164);
      assert.equal(main.winner.nombor_hadiah, 10);
      assert.deepEqual(main.candidates, [people[163], people[164], people[167]].filter(p => p.id !== ordinary.winner.peserta_id));
      await exclude(db, event.id, null, main.winner.peserta_id, 'utama', true);
      assert.deepEqual(await draw(db, event.id, main.winner.id), main);
      await resolve(db, event.id, main.winner.id, true);
      for (const person of people.slice(163)) await exclude(db, event.id, null, person.id, 'utama', true);
      await assert.rejects(draw(db, event.id), { code: 'P0002' });
    } finally { await db.close(); }
  });
}

test('populated old programme upgrade preserves winners, main-prize status and retry candidates', async () => {
  const { db, event } = await setup(false, '20261103051742_main_prize_confirmation_and_redraw.sql');
  try {
    await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
      SELECT $1,'PERSON '||n,'Unit','upgrade-token-'||n,n FROM generate_series(1,180) n`, [event.id]);
    const first = await draw(db, event.id);
    assert.equal(first.winner.nombor_hadiah, 164);
    await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,nombor_hadiah,dicipta_pada)
      SELECT gen_random_uuid(),$1,id,nama_pegawai,bahagian_unit,no_pasport,164-position,$3::timestamptz + position * interval '1 second'
      FROM (SELECT *,row_number() OVER (ORDER BY no_pasport)::int AS position FROM public.kehadiran_peserta
        WHERE perhimpunan_id=$1 AND id<>$2 ORDER BY no_pasport LIMIT 153) p`, [event.id, first.winner.peserta_id, first.winner.dicipta_pada]);
    const absent = await mainDraw(db, event.id, 3);
    await resolve(db, event.id, absent.winner.id, false);
    const main = await mainDraw(db, event.id, 3);
    await resolve(db, event.id, main.winner.id, true);
    const pending = await mainDraw(db, event.id, 10);
    const migration = (await readdir(migrations)).find(name => name.includes('_cabutan_174'));
    assert.ok(migration, 'forward migration exists');
    await db.exec(await readFile(new URL(migration, migrations), 'utf8'));
    const retry = await draw(db, event.id, first.winner.id);
    assert.equal(retry.winner.nombor_hadiah, 11);
    assert.equal(retry.winner.peserta_id, first.winner.peserta_id);
    assert.equal(retry.drawIndex, 0);
    assert.deepEqual(retry.candidates, first.candidates);
    const mainRetry = await mainDraw(db, event.id, 3, main.winner.id);
    assert.equal(mainRetry.winner.nombor_hadiah, 3);
    assert.equal(mainRetry.winner.status_pemenang, 'disahkan');
    assert.equal(mainRetry.drawIndex, 171);
    assert.deepEqual(mainRetry.candidates, main.candidates);
    assert.equal((await mainDraw(db, event.id, 3, absent.winner.id)).winner.status_pemenang, 'tidak_hadir');
    assert.equal((await mainDraw(db, event.id, 10, pending.winner.id)).winner.status_pemenang, 'menunggu');
    await resolve(db, event.id, pending.winner.id, false);
    const replacement = await mainDraw(db, event.id, 10);
    assert.equal(replacement.winner.nombor_hadiah, 10);
    assert.equal(replacement.drawIndex, 164);
    await resolve(db, event.id, replacement.winner.id, true);
    const next = await draw(db, event.id);
    assert.equal(next.winner.nombor_hadiah, 165);
    assert.equal(next.drawIndex, 154);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.cabutan_pemenang WHERE perhimpunan_id=$1', [event.id])).rows[0].n, 159);
  } finally { await db.close(); }
});

for (const existingCount of [0, 160]) {
  test(`174 migration upgrades directly without prize columns or main-prize RPCs (${existingCount} existing winners)`, async () => {
    const { db, event } = await setup(false, '20261103050504_cabutan_countdown_and_live_sync.sql');
    try {
      const columns = (await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='cabutan_pemenang'")).rows;
      assert.equal(columns.some(row => row.column_name === 'nombor_hadiah'), false);
      await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
        SELECT $1,'PERSON '||n,'Unit','direct-token-'||n,n FROM generate_series(1,180) n`, [event.id]);
      const first = existingCount ? await draw(db, event.id) : null;
      if (first) {
        await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,dicipta_pada)
          SELECT gen_random_uuid(),$1,id,nama_pegawai,bahagian_unit,no_pasport,$3::timestamptz + position * interval '1 second'
          FROM (SELECT *,row_number() OVER (ORDER BY no_pasport)::int AS position FROM public.kehadiran_peserta
            WHERE perhimpunan_id=$1 AND id<>$2 ORDER BY no_pasport LIMIT 159) p`, [event.id, first.winner.peserta_id, first.winner.dicipta_pada]);
        // These are historical draws; keep them earlier than subsequent live draws.
        await db.query("UPDATE public.cabutan_pemenang SET dicipta_pada=dicipta_pada-interval '1 day' WHERE perhimpunan_id=$1", [event.id]);
      }
      const migration = await readFile(new URL('20261103073646_cabutan_174.sql', migrations), 'utf8');
      await db.exec(migration);
      if (first) {
        const retry = await draw(db, event.id, first.winner.id);
        assert.equal(retry.winner.peserta_id, first.winner.peserta_id);
        assert.equal(retry.winner.nombor_hadiah, 11);
        assert.equal(retry.drawIndex, 0);
        assert.deepEqual(retry.candidates, first.candidates);
        const mainHistory = (await db.query('SELECT nombor_hadiah,status_pemenang FROM public.cabutan_pemenang WHERE perhimpunan_id=$1 AND nombor_hadiah<=10 ORDER BY nombor_hadiah DESC', [event.id])).rows;
        assert.deepEqual(mainHistory.map(row => row.nombor_hadiah), [10, 9, 8, 7, 6, 5]);
        assert.ok(mainHistory.every(row => row.status_pemenang === 'disahkan'));
      }
      const next = await draw(db, event.id);
      assert.equal(next.winner.nombor_hadiah, existingCount ? 165 : 11);
      await assert.rejects(mainDraw(db, event.id, 3), { code: 'P0001' });
      // Re-running the repaired script keeps the same prizes and retry snapshot.
      await db.exec(migration);
      assert.deepEqual(await draw(db, event.id, next.winner.id), next);
      if (existingCount) {
        for (let prize = 166; prize <= 174; prize++) assert.equal((await draw(db, event.id)).winner.nombor_hadiah, prize);
        const main = await mainDraw(db, event.id, 3);
        assert.equal((await resolve(db, event.id, main.winner.id, false)).status_pemenang, 'tidak_hadir');
        const replacement = await mainDraw(db, event.id, 3);
        assert.equal((await resolve(db, event.id, replacement.winner.id, true)).status_pemenang, 'disahkan');
      }
    } finally { await db.close(); }
  });
}
