import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
const secret='test-only-capability-not-a-real-secret';
const hash=value=>createHash('sha256').update(value).digest('hex');
const key=hash('admin@example.test');
async function database(){
  const db=new PGlite();
  await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE ROLE authenticator;
    CREATE ROLE supabase_auth_admin;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid,email text);`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261204021421_shared_rate_limits.sql',import.meta.url),'utf8'));
  await db.query('INSERT INTO security_private.server_keys(name,key_hash) VALUES ($1,$2)',['app',hash(secret)]);
  await db.query("SELECT set_config('request.headers',$1,false)",[JSON.stringify({'x-app-security-key':secret})]);
  return db;
}
const gate=(db,action,subject=key,policy=null,attempt=null,outcome=null)=>db.query(
  'SELECT public.security_gate($1,$2,$3,$4::uuid,$5) AS result',[action,subject,policy,attempt,outcome]).then(r=>r.rows[0].result);
test('shared windows enforce exact limits, rollover and reject arbitrary policy configuration',async()=>{
  const db=await database();try{
    for(let i=0;i<20;i++)assert.equal((await gate(db,'consume',key,'login_ip')).allowed,true);
    const limited=await gate(db,'consume',key,'login_ip');assert.equal(limited.allowed,false);assert.equal(limited.retryAfter,900);
    await db.exec("UPDATE security_private.rate_windows SET started_at=clock_timestamp()-interval '16 minutes'");
    assert.equal((await gate(db,'consume',key,'login_ip')).allowed,true);
    await assert.rejects(gate(db,'consume',key,'unlimited'),{code:'22023'});
  }finally{await db.close();}
});
test('ten failures lock account across callers, without extending lock, and expiry restores access',async()=>{
  const db=await database();try{
    for(let i=0;i<10;i++){
      const start=await gate(db,'login_begin');assert.equal(start.allowed,true);
      const finish=await gate(db,'login_finish',key,null,start.attempt,'failure');
      assert.equal(finish.locked,i===9);
    }
    const locked=(await db.query('SELECT locked_until FROM security_private.login_accounts')).rows[0].locked_until;
    assert.equal((await gate(db,'login_begin')).allowed,false);
    assert.deepEqual((await db.query('SELECT locked_until FROM security_private.login_accounts')).rows[0].locked_until,locked);
    await db.exec("UPDATE security_private.login_accounts SET locked_until=clock_timestamp()-interval '1 second'");
    assert.equal((await gate(db,'login_begin')).allowed,true);
  }finally{await db.close();}
});
test('one password attempt per account is leased; successful passwords reset failures; stale completion is rejected',async()=>{
  const db=await database();try{
    const first=await gate(db,'login_begin');assert.equal((await gate(db,'login_begin')).reason,'busy');
    await gate(db,'login_finish',key,null,first.attempt,'failure');
    const second=await gate(db,'login_begin');await gate(db,'login_finish',key,null,second.attempt,'success');
    assert.equal((await db.query('SELECT failures FROM security_private.login_accounts')).rows[0].failures,0);
    const stale=await gate(db,'login_finish',key,null,first.attempt,'failure');assert.equal(stale.allowed,false);
    const stalled=await gate(db,'login_begin');
    await db.exec("UPDATE security_private.login_accounts SET attempt_until=clock_timestamp()-interval '1 second'");
    const resumed=await gate(db,'login_begin');assert.notEqual(resumed.attempt,stalled.attempt);
  }finally{await db.close();}
});
test('private counters and gateway capability cannot be read or bypassed by API users',async()=>{
  const db=await database();try{
    for(const role of ['anon','authenticated']){
      await db.exec(`SET ROLE ${role}`);
      await db.query("SELECT set_config('request.headers','{}',false)");
      await assert.rejects(gate(db,'login_begin'),{code:'42501'});
      await assert.rejects(db.query('SELECT * FROM security_private.login_accounts'),{code:'42501'});
      await db.exec('RESET ROLE');
    }
  }finally{await db.close();}
});
test('token hook blocks password tokens for locked accounts, preserves existing refresh sessions, and cannot be called by anon',async()=>{
  const db=await database();try{
    const id='00000000-0000-4000-8000-000000000001';
    await db.query('INSERT INTO auth.users VALUES($1,$2)',[id,'admin@example.test']);
    await gate(db,'login_begin');
    await db.exec("UPDATE security_private.login_accounts SET locked_until=clock_timestamp()+interval '15 minutes'");
    const event={user_id:id,authentication_method:'password',claims:{email:'admin@example.test'}};
    const call=e=>db.query('SELECT security_private.access_token_hook($1::jsonb) AS r',[JSON.stringify(e)]).then(r=>r.rows[0].r);
    assert.equal((await call(event)).error.http_code,429);
    assert.deepEqual(await call({...event,authentication_method:'token_refresh'}),{claims:event.claims});
    await db.exec('SET ROLE anon');await assert.rejects(call(event),{code:'42501'});
  }finally{await db.close();}
});
test('event-night migration raises only the per-IP budgets',async()=>{
  const db=await database();try{
    await db.exec(await readFile(new URL('../../supabase/migrations/20261216120000_event_rate_limits.sql',import.meta.url),'utf8'));
    const limits={};
    for(const [policy,i] of [['api',1],['check_in_ip',2],['passport_ip',3],['check_in_identity',4],['login_ip',5]])
      limits[policy]=(await gate(db,'consume',hash(`subject-${i}`),policy)).limit;
    assert.deepEqual(limits,{api:6000,check_in_ip:3000,passport_ip:3000,check_in_identity:10,login_ip:20});
  }finally{await db.close();}
});
