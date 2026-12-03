import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

for (const source of ['clean', 'upgrade']) test(`${source} seating: capacity, retry stability, permissions, edits and legacy backfill`, async () => {
  const db = new PGlite();
  const admin = randomUUID();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    const schema = await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8');
    const migration = await readFile(new URL('../../supabase/migrations/20261203090000_ticket_seating.sql', import.meta.url), 'utf8');
    await db.exec(source === 'clean' ? schema : schema.split('-- Persistent random table allocation')[0]);
    if (source === 'upgrade') await db.exec(migration);
    await db.query('INSERT INTO auth.users VALUES ($1)', [admin]);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [admin]);
    const event = (await db.query(`SELECT public.create_event_with_seating('Dinner',null,current_date,'20:00','Hall','SEATS',2,2) AS result`)).rows[0].result;
    assert.equal(event.jumlah_meja, 2);
    const configure = (tables, seats) => db.query('SELECT public.set_event_seating($1,$2,$3)', [event.id,tables,seats]);
    for (const values of [[0,2],[2,0],[null,2],[2,null],[10001,2]]) await assert.rejects(configure(...values), { code: '22023' });
    await assert.rejects(db.query(`SELECT public.create_event_with_seating('Invalid',null,current_date,'20:00','Hall','INVALID',0,2)`), { code: '22023' });
    assert.equal((await db.query('SELECT status_aktif FROM public.perhimpunan WHERE id=$1', [event.id])).rows[0].status_aktif, true);
    const people = Array.from({length:5}, (_, i) => ({nama_pegawai:`Guest ${i}`, no_kp:`00123114000${i}`}));
    await db.query('SELECT public.preregister_participants($1,$2::jsonb)', [event.id,JSON.stringify(people)]);
    const checkin = async i => (await db.query("SELECT public.check_in_participant('SEATS',$1) AS token", [people[i].no_kp])).rows[0].token;
    const tokens = [];
    for (let i=0;i<4;i++) tokens.push(await checkin(i));
    assert.equal(await checkin(0), tokens[0]);
    const before = (await db.query('SELECT token_pasport,no_meja,no_pasport FROM public.kehadiran_peserta ORDER BY no_pasport')).rows;
    assert.deepEqual(before.map(r=>r.no_meja).sort(), [1,1,2,2]);
    await assert.rejects(checkin(4), { code: 'P0003' });
    await assert.rejects(configure(1,4), { code: '22023' });
    await assert.rejects(configure(2,1), { code: '22023' });
    await assert.rejects(db.query(`SELECT public.update_event_with_seating($1,'Changed',null,current_date,'bad','Hall',3,2)`, [event.id]), { code: '22023' });
    assert.equal((await db.query('SELECT jumlah_meja FROM public.perhimpunan WHERE id=$1', [event.id])).rows[0].jumlah_meja, 2);
    await configure(3,2);
    assert.deepEqual((await db.query('SELECT token_pasport,no_meja,no_pasport FROM public.kehadiran_peserta ORDER BY no_pasport')).rows, before);
    const fifth = (await db.query('SELECT public.admin_check_in_participant($1,$2) AS token', [event.id,people[4].no_kp])).rows[0].token;
    const ticket = (await db.query('SELECT public.get_passport($1) AS ticket', [fifth])).rows[0].ticket;
    assert.equal(ticket.no_meja, 3);
    assert.equal(ticket.no_pasport, 5);
    await db.exec('RESET ROLE; SET ROLE anon');
    await assert.rejects(configure(4,2), { code:'42501' });
    assert.equal((await db.query('SELECT public.get_passport($1) AS ticket', [tokens[0]])).rows[0].ticket.no_meja, before[0].no_meja);
    await db.exec('RESET ROLE');
    const legacy = (await db.query(`INSERT INTO public.perhimpunan(tajuk,tarikh,masa_mula,lokasi,kod_sesi,status_aktif)
      VALUES ('Old',current_date,'20:00','Hall','OLD',false) RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
      VALUES ($1,'Existing','Unit','PAS-1234ABCD',1)`, [legacy]);
    await db.exec('SET ROLE authenticated');
    await db.query('SELECT public.set_event_seating($1,1,2)', [legacy]);
    assert.equal((await db.query("SELECT public.get_passport('PAS-1234ABCD') AS ticket")).rows[0].ticket.no_meja, 1);
    await db.exec('RESET ROLE');
    await db.exec(await readFile(new URL('../../supabase/migrations/20261203090000_ticket_seating.sql', import.meta.url), 'utf8'));
    assert.equal((await db.query("SELECT public.get_passport('PAS-1234ABCD') AS ticket")).rows[0].ticket.no_meja, 1);
  } finally { await db.close(); }
});
