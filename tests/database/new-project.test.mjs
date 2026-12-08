import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('new ARPA database starts without a fictional active event and retains protected workflows', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    await db.exec(await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
    await db.exec(await readFile(new URL('../../supabase/verify-setup.sql', import.meta.url), 'utf8'));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.perhimpunan')).rows[0].n, 0);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.atur_cara')).rows[0].n, 0);
    const admin = '00000000-0000-4000-8000-000000000001';
    await db.query('INSERT INTO auth.users VALUES ($1)', [admin]);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [admin]);
    const row = (await db.query("SELECT public.create_event('Majlis Pengiktirafan ARPA 2026','','2026-12-03','20:00','Dewan Ujian','ARPA-TEST') AS event")).rows[0].event;
    assert.equal(row.tema, 'Majlis Pengiktirafan Agenda Reformasi Perkhidmatan Awam (ARPA) Tahun 2026');
    assert.equal(row.penganjur, 'Urus Setia Majlis Pengiktirafan ARPA');
    await db.exec('RESET ROLE; SET ROLE anon');
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
    await assert.rejects(db.query('SELECT * FROM public.admin_users'), { code: '42501' });
  } finally { await db.close(); }
});
