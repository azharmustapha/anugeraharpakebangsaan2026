import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('configurable draw: admin quota, snapshots, exclusions and legacy protection', async () => {
  const db = new PGlite();
  const admin = randomUUID(), member = randomUUID();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    await db.exec(await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
    await db.query('INSERT INTO auth.users VALUES ($1),($2)', [admin,member]);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
    const event = (await db.query(`INSERT INTO public.perhimpunan(tajuk,tarikh,masa_mula,lokasi,kod_sesi,status_aktif)
      VALUES ('Draw',current_date,'20:00','Hall','DRAW',true) RETURNING id`)).rows[0].id;
    for (let n=1;n<=4;n++) await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,kecuali_cabutan_utama,no_pasport)
      VALUES ($1,$2,'Unit',$3,$4,$5)`, [event,`Person ${n}`,randomUUID(),n===4,n]);
    const call = async (sql,params=[]) => (await db.query(sql,params)).rows[0]?.result;
    const total = n => call('SELECT public.set_draw_total($1,$2) AS result',[event,n]);
    const draw = (id=randomUUID()) => call('SELECT public.draw_simple_winner($1,$2) AS result',[id,event]);
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[member]);
    await assert.rejects(total(2),{code:'42501'});
    await assert.rejects(draw(),{code:'42501'});
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[admin]);
    await assert.rejects(draw(),{code:'P0001'});
    for (const n of [0,-1,10001,null]) await assert.rejects(total(n),{code:'22023'});
    assert.equal((await total(2)).jumlah_cabutan,2);
    const first = await draw();
    assert.equal(first.candidates.length,3);
    assert.equal(first.drawIndex,0);
    assert.equal(first.winner.status_pemenang,'disahkan');
    assert.deepEqual(await draw(first.winner.id),first);
    // Old tabs use the same quota once this event is configured.
    const second = await call('SELECT public.draw_cabutan_winner($1,$2) AS result',[randomUUID(),event]);
    assert.notEqual(second.winner.peserta_id,first.winner.peserta_id);
    await assert.rejects(draw(),{code:'P0001'});
    await assert.rejects(total(1),{code:'22023'});
    await assert.rejects(call('SELECT public.draw_main_prize($1,$2,1)',[randomUUID(),event]),{code:'P0001'});
    await total(3);
    await draw();
    await total(4);
    await assert.rejects(draw(),{code:'P0002'});
    await db.exec('RESET ROLE');
    await db.query('UPDATE public.perhimpunan SET status_aktif=false WHERE id=$1',[event]);
    await db.exec('SET ROLE authenticated');
    assert.deepEqual(await draw(first.winner.id),first);
    await assert.rejects(draw(),{code:'P0001'});
    await db.exec('RESET ROLE; SET ROLE anon');
    await assert.rejects(total(4),{code:'42501'});
  } finally { await db.close(); }
});

test('upgrade keeps historical winners, pending main prizes and immutable retry snapshots', async () => {
  const db = new PGlite();
  const admin=randomUUID();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    const schema=await readFile(new URL('../../supabase/schema.sql',import.meta.url),'utf8');
    await db.exec(schema.split('-- Configurable ordinary draws.')[0]);
    await db.query('INSERT INTO auth.users VALUES ($1)',[admin]);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)',[admin]);
    const event=(await db.query(`INSERT INTO public.perhimpunan(tajuk,tarikh,masa_mula,lokasi,kod_sesi,status_aktif)
      VALUES ('Upgrade',current_date,'20:00','Hall','UPGRADE',true) RETURNING id`)).rows[0].id;
    for(let n=1;n<=3;n++) await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
      VALUES ($1,$2,'Unit',$3,$4)`,[event,`Person ${n}`,randomUUID(),n]);
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[admin]);
    const oldId=randomUUID();
    const original=(await db.query('SELECT public.draw_cabutan_winner($1,$2) AS result',[oldId,event])).rows[0].result;
    await db.exec('RESET ROLE');
    const pendingId=randomUUID();
    const pending=(await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport,nombor_hadiah,status_pemenang)
      SELECT $1,perhimpunan_id,id,nama_pegawai,bahagian_unit,no_pasport,3,'menunggu'
      FROM public.kehadiran_peserta WHERE perhimpunan_id=$2 AND id<>$3 ORDER BY no_pasport LIMIT 1 RETURNING *`,[pendingId,event,original.winner.peserta_id])).rows[0];
    const snapshot={winner:pending,candidates:[{id:pending.peserta_id,no_pasport:pending.no_pasport}],drawIndex:171};
    await db.query('INSERT INTO public.cabutan_permohonan(id,perhimpunan_id,keputusan) VALUES ($1,$2,$3)',[pendingId,event,JSON.stringify(snapshot)]);
    const migration=await readFile(new URL('../../supabase/migrations/20261203073500_configurable_simple_draw.sql',import.meta.url),'utf8');
    await db.exec(migration);
    await db.exec(migration);
    await db.exec('SET ROLE authenticated');
    await db.query('SELECT public.set_draw_total($1,3)',[event]);
    assert.deepEqual((await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[oldId,event])).rows[0].result,original);
    const recovered=(await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[pendingId,event])).rows[0].result;
    assert.equal(recovered.winner.status_pemenang,'menunggu');
    assert.equal(recovered.winner.nombor_hadiah,3);
    await assert.rejects(db.query('SELECT public.draw_simple_winner($1,$2)',[randomUUID(),event]),{code:'P0001'});
    await db.query('SELECT public.resolve_main_prize($1,$2,false)',[pendingId,event]);
    const next=(await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[randomUUID(),event])).rows[0].result;
    assert.equal(next.drawIndex,1);
    assert.equal(next.candidates.length,1);
    assert.equal(next.winner.nombor_hadiah,null);
  } finally {await db.close();}
});
