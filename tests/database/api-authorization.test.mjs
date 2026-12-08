import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('every exposed private RPC rejects anonymous and ordinary users in the database', async t => {
  const db = new PGlite();
  const publicFunctions = new Set(['register_attendance', 'get_passport', 'get_attendance_count', 'check_in_participant']);
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
    await db.exec(await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
    const { rows } = await db.query(`SELECT p.oid, p.proname,
      pg_get_function_identity_arguments(p.oid) AS signature,
      (SELECT string_agg('NULL::' || t::regtype::text, ',') FROM unnest(p.proargtypes::oid[]) t) AS arguments,
      has_function_privilege('anon',p.oid,'EXECUTE') AS anonymous,
      has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prokind='f' ORDER BY p.proname`);
    const privateFunctions = rows.filter(row => row.authenticated && !publicFunctions.has(row.proname) && row.proname !== 'is_admin');
    t.diagnostic(`Admin RPCs: ${privateFunctions.map(row => `${row.proname}(${row.signature})`).join('; ')}`);
    t.diagnostic(`Public RPCs: ${rows.filter(row => row.anonymous).map(row => `${row.proname}(${row.signature})`).join('; ')}`);
    assert.ok(privateFunctions.length >= 14, 'Expected admin RPC inventory');
    for (const row of rows.filter(row => row.anonymous)) {
      assert.ok(publicFunctions.has(row.proname) || row.proname==='security_gate', `Unexpected anonymous RPC: ${row.proname}(${row.signature})`);
    }
    await db.query("INSERT INTO auth.users VALUES ('00000000-0000-4000-8000-000000000002')");
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`SET ROLE ${role}`);
      await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [role === 'anon' ? '' : '00000000-0000-4000-8000-000000000002']);
      for (const row of privateFunctions) {
        await assert.rejects(db.query(`SELECT public.${row.proname}(${row.arguments ?? ''})`),
          error => error.code === '42501', `${role}: ${row.proname}(${row.signature})`);
      }
      await db.exec('RESET ROLE');
    }
  } finally { await db.close(); }
});
