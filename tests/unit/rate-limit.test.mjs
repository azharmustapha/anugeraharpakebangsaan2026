import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadTs } from '../helpers/load-ts.mjs';
import { allowSecurity } from '../helpers/security-stubs.mjs';
const {NextRequest}=createRequire(import.meta.url)('next/server');
const req=(path='/api/example',headers={})=>new NextRequest(`https://app.test${path}`,{headers});
test('IP budgets trust only the configured edge and group IPv6 privacy addresses',()=>{
  const before={VERCEL:process.env.VERCEL,TRUSTED_CLIENT_IP_HEADER:process.env.TRUSTED_CLIENT_IP_HEADER};
  const limiter=loadTs('lib/security/rate-limit.ts');
  try{
    delete process.env.VERCEL;delete process.env.TRUSTED_CLIENT_IP_HEADER;
    assert.equal(limiter.clientAddress(req('/api/x',{'x-forwarded-for':'1.2.3.4'})),'local');
    process.env.VERCEL='1';
    assert.equal(limiter.clientAddress(req('/api/x',{'x-vercel-forwarded-for':'192.0.2.1','x-forwarded-for':'attacker'})),'192.0.2.1');
    assert.equal(limiter.clientAddress(req('/api/x',{'x-vercel-forwarded-for':'2001:db8:1234:abcd::1'})),
      limiter.clientAddress(req('/api/x',{'x-vercel-forwarded-for':'2001:0db8:1234:abcd:ffff::2'})));
    assert.equal(limiter.emailSubject(' ADMIN@EXAMPLE.TEST '),limiter.emailSubject('admin@example.test'));
  }finally{for(const [name,value]of Object.entries(before)){if(value===undefined)delete process.env[name];else process.env[name]=value;}}
});
test('database limiter denies with retry headers, hides raw identifiers, and fails closed on outage',async()=>{
  let params;let outage=false;
  const limiter=loadTs('lib/security/rate-limit.ts',{
    '../supabase/config':{requireSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
    '@supabase/supabase-js':{createClient:()=>({rpc:async(name,args)=>{params=args;return outage?{error:{message:'offline'}}:{data:{allowed:false,retryAfter:123,limit:20},error:null};}})},
  });
  const response=await limiter.limitRequest(req(),'login_ip','sensitive-identifier');
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'123');
  assert.equal(response.headers.get('ratelimit-limit'),'20');assert.match(params.subject,/^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(params).includes('sensitive-identifier'));
  outage=true;assert.equal((await limiter.limitRequest(req(),'api')).status,503);
});
test('global API limiter covers unknown routes and exempts only preflight and locally safe logout',async()=>{
  const calls=[];const proxy=loadTs('proxy.ts',{
    '@/lib/security/rate-limit':{limitRequest:async(request,policy)=>{calls.push(policy);return new Response('limited',{status:429});}},
    '@/lib/supabase/proxy':{updateSession:async()=>new Response('admin')},
  });
  assert.equal((await proxy.proxy(req('/api/nonexistent'))).status,429);
  assert.equal((await proxy.proxy(req('/api/admin/login'))).status,429);
  assert.equal((await proxy.proxy(req('/api/admin/logout'))).status,200);
  assert.deepEqual(calls,['api','api']);
});
test('login account lock stops password verification and never publishes cookies',async()=>{
  let created=false;
  const rate={...allowSecurity,beginLogin:async()=>{throw new allowSecurity.RateLimitError(429,'account_locked',899);}};
  const route=loadTs('app/api/admin/login/route.ts',{
    '@/lib/security/rate-limit':rate,
    '@/lib/supabase/config':{getSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
    '@supabase/ssr':{createServerClient:()=>{created=true;throw new Error('Must not authenticate');}},
  });
  const response=await route.POST(new NextRequest('https://app.test/api/admin/login',{method:'POST',
    headers:{origin:'https://app.test','content-type':'application/json'},body:JSON.stringify({email:'ADMIN@example.test',password:'wrong-password'})}));
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'899');
  assert.equal((await response.json()).reason,'account_locked');assert.equal(created,false);assert.equal(response.headers.get('set-cookie'),null);
});
test('public data and realtime endpoints stop before upstream work when their budgets are exhausted',async()=>{
  const stubs={'@/lib/security/rate-limit':{...allowSecurity,limitRequest:async()=>new Response('limited',{status:429})}};
  const data=loadTs('app/api/data/[...path]/route.ts',stubs);
  const response=await data.POST(new NextRequest('https://app.test/api/data/rpc/get_passport',{
    method:'POST',headers:{origin:'https://app.test','content-type':'application/json'},body:'{}'}),{params:Promise.resolve({path:['rpc','get_passport']})});
  assert.equal(response.status,429);
  const stream=loadTs('app/api/admin/draw-sync/route.ts',stubs);
  assert.equal((await stream.GET(req('/api/admin/draw-sync'))).status,429);
});
test('guest check-in fails open only on counter outage, never on a real over-limit answer',async()=>{
  let outage=true;
  const limiter=loadTs('lib/security/rate-limit.ts',{
    '../supabase/config':{requireSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
    '@supabase/supabase-js':{createClient:()=>({rpc:async()=>outage?{error:{message:'offline'}}:{data:{allowed:false,retryAfter:30,limit:3000},error:null}})},
  });
  assert.equal(await limiter.limitRequest(req(),'check_in_ip',undefined,{failOpen:true}),null);
  assert.equal((await limiter.limitRequest(req(),'check_in_ip')).status,503);
  outage=false;
  assert.equal((await limiter.limitRequest(req(),'check_in_ip',undefined,{failOpen:true})).status,429);
});
test('global API limiter fails open only for the guest check-in RPC',async()=>{
  const seen=[];const proxy=loadTs('proxy.ts',{
    '@/lib/security/rate-limit':{limitRequest:async(request,policy,value,options)=>{seen.push(Boolean(options?.failOpen));return null;}},
    '@/lib/supabase/proxy':{updateSession:async()=>new Response('admin')},
  });
  await proxy.proxy(new NextRequest('https://app.test/api/data/rpc/check_in_participant',{method:'POST'}));
  await proxy.proxy(new NextRequest('https://app.test/api/data/rpc/get_passport',{method:'POST'}));
  await proxy.proxy(new NextRequest('https://app.test/api/data/rpc/check_in_participant',{method:'GET'}));
  assert.deepEqual(seen,[true,false,false]);
});
