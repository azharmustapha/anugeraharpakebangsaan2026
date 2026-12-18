import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const marker = '-- Counter delete (18 Dis 2026)';
const schemaUrl = new URL('../../supabase/schema.sql', import.meta.url);
const migrationUrl = new URL('../../supabase/migrations/20261218120000_counter_delete.sql', import.meta.url);

async function setup(source) {
  const db = new PGlite();
  const admin = randomUUID();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  const schema = await readFile(schemaUrl, 'utf8');
  assert.ok(schema.includes(marker), 'schema.sql includes the counter delete migration');
  await db.exec(source === 'clean' ? schema : schema.split(marker)[0]);
  if (source === 'upgrade') await db.exec(await readFile(migrationUrl, 'utf8'));
  await db.query("INSERT INTO auth.users VALUES ($1,'kaunter@test.invalid')", [admin]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
  const as = async (role, work) => {
    await db.exec(`SET ROLE ${role}`);
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [role === 'authenticated' ? admin : '']);
    try { return await work(); } finally { await db.exec('RESET ROLE'); }
  };
  return { db, as };
}

for (const source of ['clean', 'upgrade']) test(`${source} counter delete: removes registration and ticket, audited, winners kept`, async () => {
  const { db, as } = await setup(source);
  try {
    const event = await as('authenticated', async () =>
      (await db.query(`SELECT public.create_event('Majlis',null,current_date,'20:00','Dewan','PADAM') AS result`)).rows[0].result);
    await as('authenticated', () => db.query('SELECT public.preregister_participants($1,$2::jsonb)', [event.id, JSON.stringify([
      { nama_pegawai: 'Hadir Satu', no_kp: '800101-14-1111', no_meja: '12' },
      { nama_pegawai: 'Belum Dua', no_kp: '800101-14-2222' },
      { nama_pegawai: 'Pemenang Tiga', no_kp: '800101-14-3333' },
    ])]));
    const regId = async ic => (await db.query('SELECT id FROM public.pendaftaran_peserta WHERE no_kp=$1', [ic])).rows[0]?.id;
    const checkin = ic => as('anon', async () => (await db.query("SELECT public.check_in_participant('PADAM',$1) AS token", [ic])).rows[0].token);
    const remove = id => as('authenticated', async () => (await db.query('SELECT public.delete_preregistered_participant($1) AS r', [id])).rows[0].r);

    const token = await checkin('800101141111');
    const first = await regId('800101141111');
    // Editing an attended guest updates the ticket's name, agency and table.
    await as('authenticated', () => db.query('SELECT public.update_preregistered_participant($1,$2,$3,$4,$5,$6,$7,$8)',
      [first, 'Hadir Satu Betul', '800101141111', 'Agensi Baharu', '', null, null, '7']));
    const ticket = (await as('anon', () => db.query('SELECT public.get_passport($1) AS t', [token]))).rows[0].t;
    assert.deepEqual([ticket.nama_pegawai, ticket.bahagian_unit, ticket.no_meja], ['HADIR SATU BETUL', 'Agensi Baharu', '7']);
    await assert.rejects(as('anon', () => db.query('SELECT public.delete_preregistered_participant($1)', [first])), { code: '42501' });

    const result = await remove(first);
    assert.deepEqual(result, { nama_pegawai: 'HADIR SATU BETUL', kehadiran_dibatalkan: true });
    assert.equal(await regId('800101141111'), undefined);
    assert.equal((await as('anon', () => db.query('SELECT public.get_passport($1) AS t', [token]))).rows[0].t, null);
    await assert.rejects(remove(first), { code: 'P0002' });

    assert.equal((await remove(await regId('800101142222'))).kehadiran_dibatalkan, false);

    const audit = (await db.query(`SELECT table_name,operation,actor_email FROM public.audit_trail WHERE record_label='HADIR SATU BETUL' AND operation='DELETE'`)).rows;
    for (const table of ['kehadiran_peserta', 'pendaftaran_peserta']) assert.ok(audit.some(row => row.table_name === table && row.actor_email === 'kaunter@test.invalid'), table);

    await checkin('800101143333');
    const winner = (await db.query("SELECT id,no_pasport FROM public.kehadiran_peserta WHERE nama_pegawai='PEMENANG TIGA'")).rows[0];
    await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
      VALUES (gen_random_uuid(),$1,$2,'PEMENANG TIGA','-',$3)`, [event.id, winner.id, winner.no_pasport]);
    await assert.rejects(remove(await regId('800101143333')), { code: '22023' });
    assert.ok(await regId('800101143333'));
  } finally { await db.close(); }
});
