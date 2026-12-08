import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const admin='00000000-0000-4000-8000-000000000001';
const member='00000000-0000-4000-8000-000000000002';
const migration=new URL('../../supabase/migrations/20261204020149_explicit_table_rls.sql',import.meta.url);
async function database(){
  const db=new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  await db.exec(await readFile(new URL('../../supabase/schema.sql',import.meta.url),'utf8'));
  await db.query('INSERT INTO auth.users VALUES ($1),($2)',[admin,member]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)',[admin]);
  return db;
}
async function asRole(db,role,id,work){
  assert.ok(['anon','authenticated'].includes(role));
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id??'']);
  try{return await work();}finally{await db.exec('RESET ROLE');await db.query("SELECT set_config('request.jwt.claim.sub','',false)");}
}
async function policies(db){
  return(await db.query(`SELECT c.relname,c.relrowsecurity,(SELECT count(*)::int FROM pg_policy p WHERE p.polrelid=c.oid) AS policies
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname`)).rows;
}

for(const mode of ['clean','upgrade'])test(`${mode}: every app table has explicit RLS and least-privilege role behavior`,async()=>{
  const db=await database();
  try{
    const event=await asRole(db,'authenticated',admin,async()=>(await db.query(
      "SELECT public.create_event('Security test',null,current_date,'20:00','Hall','RLS-TEST') AS event")).rows[0].event);
    await db.query("INSERT INTO public.atur_cara(perhimpunan_id,tajuk_agenda,turutan) VALUES ($1,'Opening',1)",[event.id]);
    await asRole(db,'authenticated',admin,async()=>{
      await db.query('SELECT public.preregister_participants($1,$2::jsonb)',[event.id,JSON.stringify([{nama_pegawai:'Participant',no_kp:'001231140001'}])]);
      await db.query('SELECT public.admin_check_in_participant($1,$2)',[event.id,'001231140001']);
    });
    if(mode==='upgrade'){
      await db.exec(`CREATE TABLE public.atur_cara_import_backups(id uuid PRIMARY KEY);
        INSERT INTO public.atur_cara_import_backups VALUES (gen_random_uuid());
        ALTER TABLE public.kehadiran_peserta DISABLE ROW LEVEL SECURITY;
        GRANT ALL ON ALL TABLES IN SCHEMA public TO anon,authenticated;
        CREATE POLICY unsafe_old_policy ON public.kehadiran_peserta FOR SELECT TO PUBLIC USING (true);`);
      await db.exec(await readFile(migration,'utf8'));
    }
    for(const table of await policies(db)){
      assert.equal(table.relrowsecurity,true,table.relname);
      assert.ok(table.policies>0,`${table.relname} lacks an explicit policy`);
    }
    assert.equal((await policies(db)).length,mode==='clean'?8:9);
    await db.exec(await readFile(migration,'utf8'));
    await db.exec(await readFile(migration,'utf8'));
    await db.exec(await readFile(new URL('../../supabase/tests/row-security.sql',import.meta.url),'utf8'));
    await asRole(db,'anon',null,async()=>{
      assert.equal((await db.query('SELECT * FROM public.perhimpunan')).rows.length,1);
      assert.equal((await db.query('SELECT * FROM public.atur_cara')).rows.length,1);
      for(const table of ['admin_users','kehadiran_peserta','pendaftaran_peserta','cabutan_pemenang','audit_trail','cabutan_permohonan']){
        await assert.rejects(db.query(`SELECT * FROM public.${table}`),{code:'42501'});
      }
    });
    await asRole(db,'authenticated',member,async()=>{
      for(const table of ['admin_users','kehadiran_peserta','pendaftaran_peserta','cabutan_pemenang','audit_trail']){
        assert.equal((await db.query(`SELECT * FROM public.${table}`)).rows.length,0,table);
      }
      await assert.rejects(db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)',[member]),{code:'42501'});
      await assert.rejects(db.query("INSERT INTO public.atur_cara(perhimpunan_id,tajuk_agenda) VALUES ($1,'Denied')",[event.id]),{code:'42501'});
      assert.equal((await db.query("UPDATE public.atur_cara SET tajuk_agenda='Denied' RETURNING id")).rows.length,0);
      assert.equal((await db.query('DELETE FROM public.atur_cara RETURNING id')).rows.length,0);
    });
    await asRole(db,'authenticated',admin,async()=>{
      assert.equal((await db.query('SELECT * FROM public.admin_users')).rows.length,1);
      assert.equal((await db.query('SELECT * FROM public.kehadiran_peserta')).rows.length,1);
      assert.equal((await db.query('SELECT * FROM public.pendaftaran_peserta')).rows.length,1);
      assert.ok((await db.query('SELECT * FROM public.audit_trail')).rows.length>0);
      await db.query("UPDATE public.atur_cara SET tajuk_agenda='Admin edit'");
      await assert.rejects(db.query("UPDATE public.perhimpunan SET tajuk='Direct mutation'"),{code:'42501'});
      await assert.rejects(db.query('DELETE FROM public.audit_trail'),{code:'42501'});
    });
    // Restrictive internal-table denial must survive even a future accidental grant/allow policy.
    await asRole(db,'authenticated',admin,async()=>db.query('SELECT public.draw_cabutan_winner($1,$2)',
      ['00000000-0000-4000-8000-000000000003',event.id]));
    assert.equal((await db.query('SELECT * FROM public.cabutan_permohonan')).rows.length,1);
    await db.exec(`GRANT SELECT ON public.cabutan_permohonan TO anon,authenticated;
      CREATE POLICY future_accidental_allow ON public.cabutan_permohonan FOR SELECT TO PUBLIC USING(true);`);
    await asRole(db,'authenticated',admin,async()=>assert.equal((await db.query('SELECT * FROM public.cabutan_permohonan')).rows.length,0));
    if(mode==='upgrade'){
      await db.exec('GRANT SELECT ON public.atur_cara_import_backups TO anon,authenticated');
      await asRole(db,'authenticated',admin,async()=>assert.equal((await db.query('SELECT * FROM public.atur_cara_import_backups')).rows.length,0));
    }
    await db.query('DELETE FROM public.admin_users WHERE user_id=$1',[admin]);
    await asRole(db,'authenticated',admin,async()=>{
      assert.equal((await db.query('SELECT * FROM public.kehadiran_peserta')).rows.length,0);
      await assert.rejects(db.query('SELECT public.set_active_event($1)',[event.id]),{code:'42501'});
    });
  }finally{await db.close();}
});

test('SQL-shaped RPC values are data and cannot alter statements or widen passport lookup',async()=>{
  const db=await database();
  try{
    const title="Award'); DROP TABLE public.perhimpunan; --";
    const event=await asRole(db,'authenticated',admin,async()=>(await db.query(
      'SELECT public.create_event($1,$2,current_date,$3,$4,$5) AS event',[title,null,'20:00',"O'Brien Hall",'SQL-DATA'])).rows[0].event);
    assert.equal(event.tajuk,title);
    await asRole(db,'anon',null,async()=>{
      assert.equal((await db.query('SELECT public.get_passport($1) AS card',["PAS-ABCDEF12' OR true --"])).rows[0].card,null);
      await assert.rejects(db.query('SELECT public.check_in_participant($1,$2)',["SQL-DATA' OR true --",'001231140001']),{code:'P0001'});
    });
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.perhimpunan')).rows[0].n,1);
  }finally{await db.close();}
});
