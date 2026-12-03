import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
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

for (const clean of [true, false]) test(`audit trail protects history on ${clean ? 'clean install' : 'upgrade'}`, async () => {
  const db = new PGlite();
  await db.exec("SET app.seed_demo = 'true'");
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
      CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;`);
    if (clean) await db.exec(await readFile(new URL('../../supabase/schema.sql', import.meta.url), 'utf8'));
    else {
      await db.exec(await readFile(new URL('../fixtures/legacy-schema.sql', import.meta.url), 'utf8'));
      for (const file of (await readdir(migrations)).filter(n => n.endsWith('.sql')).sort()) {
        await db.exec(await readFile(new URL(file, migrations), 'utf8'));
      }
    }
    assert.equal((await db.query("SELECT to_regclass('public.audit_trail') IS NOT NULL AS ready")).rows[0].ready, true);
    await db.query('INSERT INTO auth.users(id,email) VALUES ($1,$2),($3,$4)', [admin, 'admin@example.com', member, 'member@example.com']);
    await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
    let event, agenda;
    await asRole(db, 'authenticated', admin, async () => {
      event = (await db.query("SELECT public.create_event('Audit event',null,current_date,'08:00','Hall','AUDIT-TEST') AS event")).rows[0].event.id;
      agenda = (await db.query("INSERT INTO public.atur_cara(perhimpunan_id,tajuk_agenda) VALUES ($1,'Original') RETURNING id", [event])).rows[0].id;
      await db.query("UPDATE public.atur_cara SET tajuk_agenda='Changed' WHERE id=$1", [agenda]);
      const beforeNoop = (await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n;
      await db.query('UPDATE public.atur_cara SET tajuk_agenda=tajuk_agenda WHERE id=$1', [agenda]);
      assert.equal((await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n, beforeNoop);
      await db.query('DELETE FROM public.atur_cara WHERE id=$1', [agenda]);
      const rows = (await db.query('SELECT * FROM public.audit_trail WHERE record_id=$1 ORDER BY occurred_at,id', [agenda])).rows;
      assert.deepEqual(rows.map(r => r.operation), ['INSERT', 'UPDATE', 'DELETE']);
      assert.equal(rows[0].before_data, null);
      assert.equal(rows[0].after_data.tajuk_agenda, 'Original');
      assert.equal(rows[1].before_data.tajuk_agenda, 'Original');
      assert.equal(rows[1].after_data.tajuk_agenda, 'Changed');
      assert.equal(rows[2].after_data, null);
      for (const row of rows) {
        assert.equal(row.actor_id, admin);
        assert.equal(row.actor_email, 'admin@example.com');
        assert.equal(row.actor_role, 'authenticated');
        assert.equal(row.event_id, event);
      }
    });
    // Public RPCs must also be logged, with identity secrets removed from snapshots.
    const registration = (await db.query(`INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit)
      VALUES ($1,'PARTICIPANT','001122334455','Unit A') RETURNING id`, [event])).rows[0].id;
    await asRole(db, 'anon', null, async () => {
      await db.query("SELECT public.check_in_participant('AUDIT-TEST','001122334455')");
    });
    const attendance = (await db.query("SELECT * FROM public.audit_trail WHERE table_name='kehadiran_peserta' AND event_id=$1", [event])).rows[0];
    assert.equal(attendance.actor_id, null);
    assert.equal(attendance.actor_role, 'anon');
    assert.equal('token_pasport' in attendance.after_data, false);
    const registered = (await db.query('SELECT * FROM public.audit_trail WHERE record_id=$1', [registration])).rows[0];
    assert.equal('no_kp' in registered.after_data, false);
    await asRole(db, 'authenticated', admin, async () => {
      await db.query('SELECT public.draw_cabutan_winner($1,$2)', ['00000000-0000-4000-8000-000000000003', event]);
    });
    assert.equal((await db.query("SELECT count(*)::int AS n FROM public.audit_trail WHERE table_name='cabutan_pemenang' AND event_id=$1", [event])).rows[0].n, 1);
    const count = (await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n;
    await db.exec('BEGIN');
    await db.query("UPDATE public.perhimpunan SET tajuk='Rolled back' WHERE id=$1", [event]);
    await db.exec('ROLLBACK');
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n, count);
    for (const [name, subject] of [['anon', null], ['authenticated', member]]) {
      await asRole(db, name, subject, async () => {
        if (name === 'anon') await assert.rejects(db.query('SELECT * FROM public.audit_trail'), { code: '42501' });
        else assert.equal((await db.query('SELECT * FROM public.audit_trail')).rows.length, 0);
      });
    }
    for (const [name, subject] of [['anon', null], ['authenticated', admin], ['authenticated', member], ['service_role', null]]) {
      await asRole(db, name, subject, async () => {
        for (const sql of ["INSERT INTO public.audit_trail(table_name,operation,record_id) VALUES ('atur_cara','INSERT',gen_random_uuid())",
          "UPDATE public.audit_trail SET operation='DELETE'", 'DELETE FROM public.audit_trail', 'TRUNCATE public.audit_trail']) {
          await assert.rejects(db.query(sql), { code: '42501' });
        }
      });
    }
    // Triggers also guard privileged SQL and bulk deletion; history has no cascading FKs.
    for (const sql of ["UPDATE public.audit_trail SET operation='DELETE'", 'DELETE FROM public.audit_trail', 'TRUNCATE public.audit_trail', 'TRUNCATE public.atur_cara']) {
      await assert.rejects(db.query(sql), { code: '42501' });
    }
    await db.query('DELETE FROM public.perhimpunan WHERE id=$1', [event]);
    await db.query('DELETE FROM auth.users WHERE id=$1', [admin]);
    const saved = (await db.query('SELECT * FROM public.audit_trail WHERE record_id=$1 ORDER BY occurred_at,id', [agenda])).rows;
    assert.equal(saved.length, 3);
    assert.equal(saved[0].actor_email, 'admin@example.com');
    assert.equal(saved[0].event_id, event);
    assert.ok((await db.query("SELECT * FROM public.audit_trail WHERE table_name='admin_users' AND operation='DELETE'")).rows.length);
    // Reapplying just the new migration must preserve existing history.
    const auditMigration = (await readdir(migrations)).find(n => n.endsWith('_audit_trail.sql'));
    assert.ok(auditMigration);
    const beforeRepeat = (await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n;
    await db.exec(await readFile(new URL(auditMigration, migrations), 'utf8'));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM public.audit_trail')).rows[0].n, beforeRepeat);
  } finally { await db.close(); }
});
