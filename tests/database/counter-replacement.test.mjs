import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const marker = '-- Counter replacement (16 Dis 2026)';
const schemaUrl = new URL('../../supabase/schema.sql', import.meta.url);
const migrationUrl = new URL('../../supabase/migrations/20261216150000_counter_replacement.sql', import.meta.url);

async function setup(source) {
  const db = new PGlite();
  const admin = randomUUID();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;`);
  const schema = await readFile(schemaUrl, 'utf8');
  assert.ok(schema.includes(marker), 'schema.sql includes the counter replacement migration');
  await db.exec(source === 'clean' ? schema : schema.split(marker)[0]);
  if (source === 'upgrade') await db.exec(await readFile(migrationUrl, 'utf8'));
  await db.query("INSERT INTO auth.users VALUES ($1,'kaunter@test.invalid')", [admin]);
  await db.query('INSERT INTO public.admin_users(user_id) VALUES ($1)', [admin]);
  const as = async (role, work) => {
    await db.exec(`SET ROLE ${role}`);
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [role === 'authenticated' ? admin : '']);
    try { return await work(); } finally { await db.exec('RESET ROLE'); }
  };
  return { db, as, admin };
}

for (const source of ['clean', 'upgrade']) test(`${source} counter replacement: cancels old attendance, keeps table, audited`, async () => {
  const { db, as, admin } = await setup(source);
  try {
    const event = await as('authenticated', async () =>
      (await db.query(`SELECT public.create_event('Majlis',null,current_date,'20:00','Dewan','GANTI') AS result`)).rows[0].result);
    await as('authenticated', () => db.query('SELECT public.preregister_participants($1,$2::jsonb)', [event.id, JSON.stringify([
      { nama_pegawai: 'Asal Satu', no_kp: '800101-14-1111', bahagian_unit: 'JPA', no_meja: '12' },
      { nama_pegawai: 'Asal Dua', no_kp: '800101-14-2222', no_meja: 'VIP' },
      { nama_pegawai: 'Sedia Ada', no_kp: '800101-14-3333' },
    ])]));
    const regId = async ic => (await db.query('SELECT id FROM public.pendaftaran_peserta WHERE no_kp=$1', [ic])).rows[0]?.id;
    const checkin = ic => as('anon', async () => (await db.query("SELECT public.check_in_participant('GANTI',$1) AS token", [ic])).rows[0].token);
    const oldToken = await checkin('800101141111');
    const replace = (id, name, ic, extra = []) => as('authenticated', async () =>
      (await db.query('SELECT public.replace_preregistered_participant($1,$2,$3,$4,$5,$6,$7) AS r', [id, name, ic, ...[null, null, null, null].map((v, i) => extra[i] ?? v)])).rows[0].r);

    // Members of the public cannot replace anyone.
    const first = await regId('800101141111');
    await assert.rejects(as('anon', () => db.query('SELECT public.replace_preregistered_participant($1,$2,$3)', [first, 'X', '900101141234'])), { code: '42501' });
    // Same IC, an IC already registered, and bad input are refused without changes.
    await assert.rejects(replace(first, 'Sama', '800101141111'), { code: '22023' });
    await assert.rejects(replace(first, 'Ulang', '800101143333'), { code: '23505' });
    await assert.rejects(replace(first, '', '900101141234'), { code: '22023' });
    assert.ok(await regId('800101141111'));

    const result = await replace(first, ' pengganti satu ', '900101-14-1234');
    assert.equal(result.nama_pegawai, 'PENGGANTI SATU');
    assert.equal(result.no_meja, '12');
    assert.equal(result.menggantikan_nama, 'ASAL SATU');
    assert.equal(result.kehadiran_dibatalkan, true);
    const replacement = (await db.query('SELECT * FROM public.pendaftaran_peserta WHERE id=$1', [result.id])).rows[0];
    assert.equal(replacement.bahagian_unit, 'JPA');
    assert.equal(replacement.didaftar_oleh, admin);
    // Old IC and ticket are cancelled; the replacement checks in themselves on the same table.
    assert.equal(await regId('800101141111'), undefined);
    assert.equal((await as('anon', () => db.query('SELECT public.get_passport($1) AS t', [oldToken]))).rows[0].t, null);
    await assert.rejects(checkin('800101141111'), { code: 'P0002' });
    const newTicket = (await as('anon', async () => (await db.query('SELECT public.get_passport($1) AS t', [await checkin('900101141234')])).rows[0].t));
    assert.equal(newTicket.no_meja, '12');
    assert.equal(newTicket.nama_pegawai, 'PENGGANTI SATU');

    // A registration that has not checked in is replaced too; counter check-in records the admin.
    const second = await replace(await regId('800101142222'), 'Pengganti Dua', '900101145678', ['Agensi B']);
    assert.equal(second.kehadiran_dibatalkan, false);
    assert.equal(second.no_meja, 'VIP');
    await as('authenticated', () => db.query('SELECT public.admin_check_in_participant($1,$2)', [event.id, '900101145678']));
    const attendance = (await db.query("SELECT kaedah_pengesahan,disahkan_oleh FROM public.kehadiran_peserta WHERE nama_pegawai='PENGGANTI DUA'")).rows[0];
    assert.deepEqual(attendance, { kaedah_pengesahan: 'admin', disahkan_oleh: admin });

    // Audit: cancelled attendance and both registration changes attributed to the admin.
    const audit = (await db.query(`SELECT table_name,operation,record_label,actor_email FROM public.audit_trail
      WHERE record_label IN ('ASAL SATU','PENGGANTI SATU') ORDER BY occurred_at,table_name`)).rows;
    for (const [table, op, label] of [['kehadiran_peserta', 'DELETE', 'ASAL SATU'], ['pendaftaran_peserta', 'DELETE', 'ASAL SATU'], ['pendaftaran_peserta', 'INSERT', 'PENGGANTI SATU']]) {
      assert.ok(audit.some(row => row.table_name === table && row.operation === op && row.record_label === label && row.actor_email === 'kaunter@test.invalid'), `${op} ${table} ${label}`);
    }

    // A lucky-draw winner cannot be replaced.
    await db.query('UPDATE public.perhimpunan SET status_aktif=true WHERE id=$1', [event.id]);
    const winnerAttendance = (await db.query("SELECT id,no_pasport FROM public.kehadiran_peserta WHERE nama_pegawai='PENGGANTI DUA'")).rows[0];
    await db.query(`INSERT INTO public.cabutan_pemenang(id,perhimpunan_id,peserta_id,nama_pegawai,bahagian_unit,no_pasport)
      VALUES (gen_random_uuid(),$1,$2,'PENGGANTI DUA','Agensi B',$3)`, [event.id, winnerAttendance.id, winnerAttendance.no_pasport]);
    await assert.rejects(replace(second.id, 'Ketiga', '900101149999'), { code: '22023' });
  } finally { await db.close(); }
});
