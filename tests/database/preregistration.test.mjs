import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const admin = '00000000-0000-4000-8000-000000000001';
const member = '00000000-0000-4000-8000-000000000002';
const migrationName = '202610270001_white_denim_preregistration.sql';
const allAttendeesMigration = '202610310001_all_attendees_cabutan.sql';
const migrationDirectory = new URL('../../supabase/migrations/', import.meta.url);
const schemaUrl = new URL('../../supabase/schema.sql', import.meta.url);
const sessionCodes = new WeakMap();

async function role(db, name, subject, work) {
  await db.exec(`SET ROLE ${name}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [subject || '']);
  try { return await work(); }
  finally { await db.exec('RESET ROLE'); await db.query("SELECT set_config('request.jwt.claim.sub','',false)"); }
}

async function setup(clean) {
  const db = new PGlite();
  await db.exec("SET app.seed_demo = 'true'");
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  if (clean) await db.exec(await readFile(schemaUrl, 'utf8'));
  else {
    await db.exec(await readFile(new URL('../fixtures/legacy-schema.sql', import.meta.url), 'utf8'));
    for (const name of (await readdir(migrationDirectory)).filter(n => n.endsWith('.sql')).sort()) {
      if (name === migrationName) {
        // Existing historical data must survive the new migration.
        await db.query(`SELECT public.register_attendance('BRSA-OKT26','LEGACY','History','legacy@example.com',true)`);
      }
      await db.exec(await readFile(new URL(name, migrationDirectory), 'utf8'));
    }
  }
  await db.query('INSERT INTO auth.users(id) VALUES ($1),($2)', [admin, member]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
  const active = (await db.query('SELECT id,kod_sesi FROM public.perhimpunan WHERE status_aktif')).rows[0];
  const event = active.id;
  sessionCodes.set(db, active.kod_sesi);
  return { db, event };
}
const participant = (no_kp = '001122334455', name = 'Same Name') => ({ nama_pegawai: name, no_kp, bahagian_unit: 'Unit A', emel: ' Person@Example.com ' });
const preregister = (db, event, rows) => role(db, 'authenticated', admin, async () =>
  (await db.query('SELECT public.preregister_participants($1,$2::jsonb) AS count', [event, JSON.stringify(rows)])).rows[0].count);
const checkin = (db, ic = '001122334455') => role(db, 'anon', null, async () =>
  (await db.query('SELECT public.check_in_participant($1,$2) AS token', [` ${sessionCodes.get(db).toLowerCase()} `, ic])).rows[0].token);
const draw = (db, event, id) => role(db, 'authenticated', admin, async () =>
  (await db.query('SELECT public.draw_cabutan_winner($1,$2) AS result', [id, event])).rows[0].result);

test('opt-in demo seeds an explicitly labeled ARPA example without historical branding', async () => {
  const { db, event } = await setup(true);
  try {
    const seeded = (await db.query('SELECT * FROM public.perhimpunan WHERE id=$1', [event])).rows[0];
    assert.equal(seeded.kod_sesi, 'ARPA-DEMO');
    assert.equal(seeded.penganjur, 'Urus Setia Majlis Pengiktirafan ARPA');
    assert.equal(seeded.tema, 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026');
    assert.match(seeded.tajuk, /contoh/i);
    const agenda = (await db.query('SELECT * FROM public.atur_cara WHERE perhimpunan_id=$1', [event])).rows;
    assert.equal(agenda.length, 6);
    assert.doesNotMatch(JSON.stringify([seeded, agenda]), /BRSA|Meta Airlines|pasport|boarding|flight|penerbangan/i);
    await db.exec(await readFile(schemaUrl, 'utf8'));
    assert.deepEqual((await db.query('SELECT * FROM public.perhimpunan WHERE id=$1', [event])).rows[0], seeded);
  } finally { await db.close(); }
});

for (const clean of [false, true]) {
  const source = clean ? 'clean schema' : 'upgrade';
  test(`${source}: optional fields persist as null and name/IC-only participants can check in and be edited`, async () => {
    const { db, event } = await setup(clean);
    try {
      const input = { nama_pegawai: 'Ali', no_kp: '001231140001' };
      const payloads = [input, { ...input, no_kp: '001231140002', bahagian_unit: null, jawatan: null, no_telefon_bimbit: null, emel: null }, { ...input, no_kp: '001231140003', bahagian_unit: ' ', jawatan: '', no_telefon_bimbit: ' ' }];
      assert.equal(await preregister(db, event, payloads), 3);
      const rows = (await db.query('SELECT * FROM public.pendaftaran_peserta ORDER BY no_kp')).rows;
      for (const row of rows) for (const key of ['bahagian_unit', 'jawatan', 'no_telefon_bimbit', 'emel']) assert.equal(row[key], null, key);
      assert.equal(await preregister(db, event, [{ ...input, no_kp: '001231140004', jawatan: 'Pegawai' }, { ...input, no_kp: '001231140005', no_telefon_bimbit: '0123456789' }]), 2);
      const optionalRows = (await db.query("SELECT jawatan,no_telefon_bimbit FROM public.pendaftaran_peserta WHERE no_kp IN ('001231140004','001231140005') ORDER BY no_kp")).rows;
      assert.deepEqual(optionalRows, [{ jawatan: 'Pegawai', no_telefon_bimbit: null }, { jawatan: null, no_telefon_bimbit: '0123456789' }]);
      assert.ok(await checkin(db, input.no_kp));
      await role(db, 'authenticated', admin, () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7)', [rows[0].id, 'Ali', input.no_kp, null, null, 'Pegawai', null]));
      assert.deepEqual((await db.query('SELECT bahagian_unit,jawatan,no_telefon_bimbit,emel FROM public.pendaftaran_peserta WHERE id=$1', [rows[0].id])).rows[0], { bahagian_unit: null, jawatan: 'Pegawai', no_telefon_bimbit: null, emel: null });
      await role(db, 'authenticated', admin, () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7)', [rows[0].id, 'Ali', input.no_kp, null, null, null, null]));
      assert.equal((await db.query('SELECT jawatan FROM public.pendaftaran_peserta WHERE id=$1', [rows[0].id])).rows[0].jawatan, null);
      for (const bad of [{ nama_pegawai: null }, { nama_pegawai: '' }, { no_kp: null }, { no_kp: '' }]) await assert.rejects(preregister(db, event, [{ ...input, ...bad }]), { code: '22023' });
      const beforeRerun = (await db.query('SELECT * FROM public.pendaftaran_peserta ORDER BY no_kp')).rows;
      await db.exec(await readFile(clean ? schemaUrl : new URL('20261103103328_optional_preregistration_fields.sql', migrationDirectory), 'utf8'));
      assert.deepEqual((await db.query('SELECT * FROM public.pendaftaran_peserta ORDER BY no_kp')).rows, beforeRerun);
    } finally { await db.close(); }
  });
  test(`${source}: Excel job title and mobile persist without inventing a division or email`, async () => {
    const { db, event } = await setup(clean);
    try {
      const input = { nama_pegawai: ' Ali ', no_kp: '001231140001', jawatan: ' Pegawai Tadbir ', no_telefon_bimbit: ' 012-345 6789 ', bahagian_unit: '', emel: null };
      assert.equal(await preregister(db, event, [input]), 1);
      const row = (await db.query('SELECT * FROM public.pendaftaran_peserta WHERE no_kp=$1', [input.no_kp])).rows[0];
      assert.equal(row.jawatan, 'Pegawai Tadbir');
      assert.equal(row.no_telefon_bimbit, '012-345 6789');
      assert.equal(row.bahagian_unit, null);
      assert.equal(row.emel, null);
      const token = await checkin(db, input.no_kp);
      assert.ok(token);
      const card = await role(db, 'anon', null, async () => (await db.query('SELECT public.get_passport($1) AS card', [token])).rows[0].card);
      assert.equal(JSON.stringify(card).includes('012-345 6789'), false);
      assert.equal('no_telefon_bimbit' in card, false);
      await role(db, 'authenticated', admin, () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7)', [row.id, 'Ali', input.no_kp, '', null, 'Ketua', '0198765432']));
      const updated = (await db.query('SELECT jawatan,no_telefon_bimbit FROM public.pendaftaran_peserta WHERE id=$1', [row.id])).rows[0];
      assert.deepEqual(updated, { jawatan: 'Ketua', no_telefon_bimbit: '0198765432' });
      await role(db, 'authenticated', admin, () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7)', [row.id, 'Ali', input.no_kp, null, null, updated.jawatan, updated.no_telefon_bimbit]));
      assert.deepEqual((await db.query('SELECT jawatan,no_telefon_bimbit FROM public.pendaftaran_peserta WHERE id=$1', [row.id])).rows[0], updated);
      for (const invalid of [{ no_telefon_bimbit: 'hello' }, { no_telefon_bimbit: 123456789 }]) {
        await assert.rejects(preregister(db, event, [{ ...input, no_kp: '001231140002', ...invalid }]), { code: '22023' });
      }
    } finally { await db.close(); }
  });
  test(`${source}: preregistration normalizes leading-zero IC, permits matching names, stays private and does not count as attendance`, async () => {
    const { db, event } = await setup(clean);
    try {
      const before = (await db.query('SELECT public.get_attendance_count($1) AS n', [event])).rows[0].n;
      assert.equal(await preregister(db, event, [participant('001122-33-4455'), participant('001122334456')]), 2);
      const rows = (await db.query('SELECT * FROM public.pendaftaran_peserta ORDER BY no_kp')).rows;
      assert.deepEqual(rows.map(r => r.no_kp), ['001122334455', '001122334456']);
      assert.equal(rows[0].emel, 'person@example.com');
      assert.equal(rows[0].didaftar_oleh, admin);
      assert.equal((await db.query('SELECT public.get_attendance_count($1) AS n', [event])).rows[0].n, before);
      await role(db, 'anon', null, async () => {
        await assert.rejects(db.query('SELECT * FROM public.pendaftaran_peserta'), { code: '42501' });
        await assert.rejects(db.query('SELECT public.preregister_participants($1,$2)', [event, '[]']), { code: '42501' });
        await assert.rejects(db.query("SELECT public.register_attendance('BRSA-OKT26','Bypass','Unit','x@example.com',true)"));
      });
      await role(db, 'authenticated', member, async () => {
        assert.equal((await db.query('SELECT * FROM public.pendaftaran_peserta')).rows.length, 0);
        await assert.rejects(db.query('SELECT public.preregister_participants($1,$2)', [event, '[]']), { code: '42501' });
      });
      await role(db, 'authenticated', admin, async () => {
        assert.equal((await db.query('SELECT * FROM public.pendaftaran_peserta')).rows.length, 2);
        await assert.rejects(db.query("UPDATE public.pendaftaran_peserta SET no_kp='999999999999'"), { code: '42501' });
      });
    } finally { await db.close(); }
  });

  test(`${source}: invalid or duplicate batches roll back entirely`, async () => {
    const { db, event } = await setup(clean);
    try {
      for (const bad of ['00112233445a', '00112233445', '', null, '001122_334455']) {
        await assert.rejects(preregister(db, event, [participant('001122334400'), participant(bad)]), { code: '22023' });
      }
      await assert.rejects(preregister(db, event, [participant(), participant('001122-33-4455')]), { code: '23505' });
      await assert.rejects(preregister(db, event, [{ ...participant(), emel: 'bad email' }]), { code: '22023' });
      await assert.rejects(preregister(db, event, [{ ...participant(), nama_pegawai: ' ' }]), { code: '22023' });
      assert.equal((await db.query('SELECT count(*) AS n FROM public.pendaftaran_peserta')).rows[0].n, 0);
      await preregister(db, event, [participant()]);
      await assert.rejects(preregister(db, event, [participant('001122334499'), participant()]), { code: '23505' });
      assert.equal((await db.query('SELECT count(*) AS n FROM public.pendaftaran_peserta')).rows[0].n, 1);
    } finally { await db.close(); }
  });

  test(`${source}: only preregistered IC checks in, retries keep token/time/number and admin identity is audited`, async () => {
    const { db, event } = await setup(clean);
    try {
      await preregister(db, event, [participant(), participant('001122334456')]);
      const before = Number((await db.query('SELECT next_passport_number AS n FROM public.perhimpunan WHERE id=$1', [event])).rows[0].n);
      await assert.rejects(checkin(db, '999999999999'), { code: 'P0002' });
      const token = await checkin(db, '001122-33-4455');
      const record = (await db.query('SELECT * FROM public.kehadiran_peserta WHERE token_pasport=$1', [token])).rows[0];
      assert.equal(Number(record.no_pasport), before);
      assert.equal(record.kaedah_pengesahan, 'kendiri');
      assert.equal(record.disahkan_oleh, null);
      assert.equal(record.akur_janji_pada, null);
      assert.equal(await checkin(db), token);
      const adminToken = await role(db, 'authenticated', admin, async () => (await db.query('SELECT public.admin_check_in_participant($1,$2) AS token', [event, '001122334456'])).rows[0].token);
      assert.equal(await role(db, 'authenticated', admin, async () => (await db.query('SELECT public.admin_check_in_participant($1,$2) AS token', [event, '001122334455'])).rows[0].token), token);
      const audited = (await db.query('SELECT * FROM public.kehadiran_peserta WHERE token_pasport=$1', [adminToken])).rows[0];
      assert.equal(audited.kaedah_pengesahan, 'admin');
      assert.equal(audited.disahkan_oleh, admin);
      assert.deepEqual((await db.query('SELECT * FROM public.kehadiran_peserta WHERE token_pasport=$1', [token])).rows[0], record);
      assert.equal(Number((await db.query('SELECT next_passport_number AS n FROM public.perhimpunan WHERE id=$1', [event])).rows[0].n), before + 2);
      await role(db, 'authenticated', member, async () => await assert.rejects(db.query('SELECT public.admin_check_in_participant($1,$2)', [event, '001122334455']), { code: '42501' }));
      await db.exec('UPDATE public.perhimpunan SET status_aktif=false');
      await assert.rejects(checkin(db), { code: 'P0001' });
      const card = await role(db, 'anon', null, async () => (await db.query('SELECT public.get_passport($1) AS card', [token])).rows[0].card);
      assert.equal(card.token_pasport, token);
      assert.equal(JSON.stringify(card).includes('001122334455'), false);
      assert.equal(JSON.stringify(card).includes('person@example.com'), false);
      const rerun = clean ? await readFile(schemaUrl, 'utf8') : await readFile(new URL(migrationName, migrationDirectory), 'utf8');
      await db.exec(rerun);
      assert.deepEqual((await db.query('SELECT * FROM public.kehadiran_peserta WHERE token_pasport=$1', [token])).rows[0], record);
      if (!clean) assert.equal((await db.query("SELECT count(*) AS n FROM public.kehadiran_peserta WHERE nama_pegawai='LEGACY' AND pendaftaran_id IS NULL")).rows[0].n, 1);
    } finally { await db.close(); }
  });

  test(`${source}: admin edits preregistration, locks attended identity, and updates event metadata without changing its state`, async () => {
    const { db, event } = await setup(clean);
    try {
      await preregister(db, event, [participant()]);
      const id = (await db.query('SELECT id FROM public.pendaftaran_peserta')).rows[0].id;
      const update = ic => role(db, 'authenticated', admin, () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5)', [id, 'Corrected', ic, 'Unit B', null]));
      await update('001122334499');
      await checkin(db, '001122334499');
      await assert.rejects(update('001122334488'), { code: '22023' });
      await update('001122-33-4499');
      const before = (await db.query('SELECT * FROM public.perhimpunan WHERE id=$1', [event])).rows[0];
      await role(db, 'authenticated', admin, () => db.query("SELECT public.update_event_details($1,'Updated','White & Denim','2026-11-01','09:30','New Hall')", [event]));
      const after = (await db.query('SELECT * FROM public.perhimpunan WHERE id=$1', [event])).rows[0];
      assert.equal(after.kod_sesi, before.kod_sesi);
      assert.equal(after.status_aktif, before.status_aktif);
      assert.equal(after.tajuk, 'Updated');
      assert.equal(after.penganjur, 'Urus Setia Majlis Pengiktirafan ARPA');
      await role(db, 'authenticated', member, () => assert.rejects(db.query("SELECT public.update_event_details($1,'Forged',null,current_date,'08:00','Hall')", [event]), { code: '42501' }));
      const created = await role(db, 'authenticated', admin, async () => (await db.query("SELECT public.create_event('New',null,current_date,'08:00','Hall','NEW') AS event")).rows[0].event);
      assert.equal(created.penganjur, 'Urus Setia Majlis Pengiktirafan ARPA');
      assert.equal(created.tema, 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026');
    } finally { await db.close(); }
  });

  test(`${source}: server draws all attendees including the earliest five, persists complete request snapshot and excludes prior winners`, async () => {
    const { db, event } = await setup(clean);
    try {
      const rows = Array.from({ length: 9 }, (_, i) => participant(`0011223344${String(i).padStart(2, '0')}`, `Person ${i}`));
      await preregister(db, event, rows);
      for (const row of rows.slice(0, 8)) await checkin(db, row.no_kp);
      const expected = (await db.query('SELECT id,no_pasport FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport', [event])).rows;
      assert.deepEqual(expected.slice(0, 5).map(p => p.no_pasport), [1, 2, 3, 4, 5]);
      const drawId = '00000000-0000-4000-8000-000000000010';
      const first = await draw(db, event, drawId);
      assert.deepEqual(first.candidates, expected);
      assert.ok(expected.some(p => p.id === first.winner.peserta_id));
      assert.equal(first.winner.id, drawId);
      await checkin(db, rows[8].no_kp);
      await db.exec(clean ? await readFile(schemaUrl, 'utf8') : await readFile(new URL(migrationName, migrationDirectory), 'utf8'));
      if (!clean) await db.exec(await readFile(new URL(allAttendeesMigration, migrationDirectory), 'utf8'));
      assert.deepEqual(await draw(db, event, drawId), first);
      const second = await draw(db, event, '00000000-0000-4000-8000-000000000011');
      assert.notEqual(second.winner.peserta_id, first.winner.peserta_id);
      assert.equal(second.candidates.some(p => p.id === first.winner.peserta_id), false);
      assert.equal(second.candidates.length, expected.length);
      await role(db, 'authenticated', admin, () => assert.rejects(db.query('SELECT public.save_cabutan_winner($1,$2,$3)', [drawId, event, first.winner.peserta_id])));
      await role(db, 'authenticated', member, () => assert.rejects(db.query('SELECT public.draw_cabutan_winner($1,$2)', [drawId, event]), { code: '42501' }));
      await db.exec('UPDATE public.perhimpunan SET status_aktif=false');
      assert.deepEqual(await draw(db, event, drawId), first);
      await assert.rejects(draw(db, event, '00000000-0000-4000-8000-000000000012'), { code: 'P0001' });
    } finally { await db.close(); }
  });

  test(`${source}: early attendees can all win once, then the draw pool is empty`, async () => {
    const { db, event } = await setup(clean);
    try {
      const rows = Array.from({ length: clean ? 5 : 4 }, (_, i) => participant(`0011223344${String(i).padStart(2, '0')}`, `Person ${i}`));
      await preregister(db, event, rows);
      for (const row of rows) await checkin(db, row.no_kp);
      const winners = [];
      for (let index = 0; index < 5; index++) {
        const result = await draw(db, event, `00000000-0000-4000-8000-00000000003${index}`);
        assert.equal(result.candidates.length, 5 - index);
        winners.push(result.winner.no_pasport);
      }
      assert.deepEqual(winners.sort((a, b) => a - b), [1, 2, 3, 4, 5]);
      await assert.rejects(draw(db, event, '00000000-0000-4000-8000-000000000035'), { code: 'P0002' });
    } finally { await db.close(); }
  });

  test(`${source}: malformed structured fields and empty requests cannot create records`, async () => {
    const { db, event } = await setup(clean);
    try {
      for (const rows of [[], null, {}, [{ ...participant(), no_kp: 112233445566 }], [{ ...participant(), nama_pegawai: 42 }], [{ ...participant(), bahagian_unit: true }], [{ ...participant(), emel: ['person@example.com'] }]]) {
        await assert.rejects(preregister(db, event, rows), { code: '22023' });
      }
      await role(db, 'anon', null, async () => {
        await assert.rejects(db.query('SELECT public.record_participant_check_in($1,$2,$3)', [event, '001122334455', admin]), { code: '42501' });
        await assert.rejects(db.query('SELECT public.draw_cabutan_winner($1,$2)', ['00000000-0000-4000-8000-000000000020', event]), { code: '42501' });
      });
      // The upgraded fixture already has a legacy attendee, who is now eligible.
      const emptyEvent = await role(db, 'authenticated', admin, async () =>
        (await db.query("SELECT public.create_event('Empty',null,current_date,'08:00','Hall','EMPTY') AS event")).rows[0].event);
      await assert.rejects(draw(db, emptyEvent.id, '00000000-0000-4000-8000-000000000021'), { code: 'P0002' });
      assert.equal((await db.query('SELECT count(*) AS n FROM public.cabutan_pemenang')).rows[0].n, 0);
    } finally { await db.close(); }
  });

  test(`${source}: import limit rejects more than 1000 records atomically`, async () => {
    const { db, event } = await setup(clean);
    try {
      const oversized = Array.from({ length: 1001 }, (_, i) => participant(String(100000000000 + i)));
      await assert.rejects(preregister(db, event, oversized), { code: '22023' });
      assert.equal((await db.query('SELECT count(*) AS n FROM public.pendaftaran_peserta')).rows[0].n, 0);
    } finally { await db.close(); }
  });
}
