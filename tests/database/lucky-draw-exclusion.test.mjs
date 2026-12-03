import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

for (const source of ['clean','upgrade']) test(`${source}: one lucky draw exclusion persists before/after attendance and governs server draws`, async () => {
  const db=new PGlite();
  const admin=randomUUID(), member=randomUUID();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    const schema=await readFile(new URL('../../supabase/schema.sql',import.meta.url),'utf8');
    await db.exec(source==='clean' ? schema : schema.split('-- Unified lucky draw exclusion.')[0]);
    if(source==='upgrade') {
      const migration=await readFile(new URL('../../supabase/migrations/20261203081200_unified_lucky_draw_exclusion.sql',import.meta.url),'utf8');
      await db.exec(migration); await db.exec(migration);
    }
    await db.query('INSERT INTO auth.users VALUES ($1),($2)',[admin,member]);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)',[admin]);
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[admin]);
    const event=(await db.query(`SELECT public.create_event_with_seating('Draw',null,current_date,'20:00','Hall','UNIFIED',2,10) AS result`)).rows[0].result;
    await db.query('SELECT public.preregister_participants($1,$2::jsonb)',[event.id,JSON.stringify([
      {nama_pegawai:'Excluded',no_kp:'001122334455',bahagian_unit:'Unit'},
      {nama_pegawai:'Eligible',no_kp:'001122334456',bahagian_unit:'Unit'},
    ])]);
    const registration=(await db.query("SELECT id FROM public.pendaftaran_peserta WHERE no_kp='001122334455'")).rows[0].id;
    const exclude=value=>db.query('SELECT public.set_lucky_draw_exclusion($1,$2,null,$3)',[event.id,registration,value]);
    await exclude(true);
    await db.query("SELECT public.check_in_participant('UNIFIED','001122334455')");
    await db.query("SELECT public.check_in_participant('UNIFIED','001122334456')");
    const flags=async table=>(await db.query(`SELECT kecuali_cabutan_slot,kecuali_cabutan_utama FROM public.${table} WHERE upper(nama_pegawai)='EXCLUDED'`)).rows[0];
    assert.deepEqual(await flags('kehadiran_peserta'),{kecuali_cabutan_slot:true,kecuali_cabutan_utama:true});
    await db.query('SELECT public.set_draw_total($1,2)',[event.id]);
    const firstId=randomUUID();
    const first=(await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[firstId,event.id])).rows[0].result;
    assert.equal(first.winner.nama_pegawai.toLowerCase(),'eligible');
    assert.equal(first.candidates.length,1);
    await exclude(false);
    for(const table of ['pendaftaran_peserta','kehadiran_peserta']) assert.deepEqual(await flags(table),{kecuali_cabutan_slot:false,kecuali_cabutan_utama:false});
    const next=(await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[randomUUID(),event.id])).rows[0].result;
    assert.equal(next.winner.nama_pegawai.toLowerCase(),'excluded');
    await exclude(true);
    assert.deepEqual((await db.query('SELECT public.draw_simple_winner($1,$2) AS result',[firstId,event.id])).rows[0].result,first);
    await assert.rejects(exclude(null),{code:'22023'});
    await db.exec('RESET ROLE');
    const legacy=(await db.query(`INSERT INTO public.kehadiran_peserta(perhimpunan_id,nama_pegawai,bahagian_unit,token_pasport,no_pasport)
      VALUES ($1,'Legacy','Unit',$2,99) RETURNING id`,[event.id,randomUUID()])).rows[0].id;
    await db.exec('SET ROLE authenticated');
    for(const value of [true,false]) {
      await db.query('SELECT public.set_lucky_draw_exclusion($1,null,$2,$3)',[event.id,legacy,value]);
      const stored=(await db.query('SELECT kecuali_cabutan_slot,kecuali_cabutan_utama FROM public.kehadiran_peserta WHERE id=$1',[legacy])).rows[0];
      assert.deepEqual(stored,{kecuali_cabutan_slot:value,kecuali_cabutan_utama:value});
    }
    for(const [role,subject] of [['authenticated',member],['anon','']]) {
      await db.exec(`RESET ROLE; SET ROLE ${role}`);
      await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[subject]);
      await assert.rejects(exclude(false),{code:'42501'});
    }
  } finally {await db.close();}
});

