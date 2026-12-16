import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadTs } from '../helpers/load-ts.mjs';
import { allowSecurity } from '../helpers/security-stubs.mjs';
const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server');

function gateway({ user={id:'admin',email_confirmed_at:'2026-12-01T00:00:00Z'}, membership={user_id:'admin'}, error=null, upstream=()=>Response.json([{id:'row'}],{headers:{'content-range':'0-0/1'}}) }={}) {
  const calls=[];
  const client={auth:{
    getUser:async()=>({data:{user},error}),
    getSession:async()=>({data:{session:{user,access_token:'server-only-token'}},error:null}),
  },from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:membership,error:null})})})})};
  const route=loadTs('app/api/data/[...path]/route.ts',{
    '@/lib/security/rate-limit':allowSecurity,
    '@supabase/ssr': {createServerClient:()=>client},
    '../supabase/config':{requireSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
  });
  const invoke=async(path,method='GET',origin='https://app.test')=>{
    const previous=globalThis.fetch;
    globalThis.fetch=async(url,init)=>{calls.push({url:String(url),init});return upstream();};
    try{return await route[method](new NextRequest(`https://app.test/api/data/${path}?select=*`,{
      method,headers:{origin,'content-type':'application/json',authorization:'Bearer attacker','x-custom':'bad'},
      ...(method==='POST'?{body:'{}'}:{}),
    }),{params:Promise.resolve({path:path.split('/')})});}
    finally{globalThis.fetch=previous;}
  };
  return{invoke,calls};
}

test('private database requests validate identity, verified email and membership before forwarding',async()=>{
  for(const [options,status] of [[{user:null},401],[{user:{id:'admin'}},401],[{membership:null},403],[{error:{status:503}},503]]){
    const handler=gateway(options);
    assert.equal((await handler.invoke('kehadiran_peserta')).status,status);
    assert.equal(handler.calls.length,0);
  }
});
test('server forwards only cookie-authenticated token and strips credentials from browser responses',async()=>{
  const handler=gateway();const response=await handler.invoke('kehadiran_peserta');
  assert.equal(response.status,200);
  assert.equal(handler.calls[0].url,'https://project.supabase.co/rest/v1/kehadiran_peserta?select=*');
  assert.equal(handler.calls[0].init.headers.get('authorization'),'Bearer server-only-token');
  assert.equal(handler.calls[0].init.headers.get('x-custom'),null);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  assert.equal(response.headers.get('content-range'),'0-0/1');
  assert.equal(response.headers.get('authorization'),null);
  assert.deepEqual(await response.json(),[{id:'row'}]);
});
test('public registration and reads work without an admin session and never forward it',async()=>{
  for(const [path,method] of [['perhimpunan','GET'],['atur_cara','GET'],['rpc/check_in_participant','POST'],['rpc/get_passport','POST']]){
    const handler=gateway({user:null});assert.equal((await handler.invoke(path,method)).status,200);
    assert.equal(handler.calls[0].init.headers.get('authorization'),null);
  }
});
test('cross-origin mutations, unknown RPCs, schema escapes and arbitrary upstream paths are rejected',async()=>{
  for(const [path,method,origin,status]of [
    ['rpc/set_active_event','POST','https://attacker.test',403],
    ['rpc/unlisted_function','POST','https://app.test',404],
    ['auth/v1/token','POST','https://app.test',404],
    ['rpc/get_passport/extra','POST','https://app.test',404],
    ['perhimpunan','POST','https://app.test',404],
  ]){const handler=gateway();assert.equal((await handler.invoke(path,method,origin)).status,status);assert.equal(handler.calls.length,0);}
});
test('an unknown preregistration (P0002) is reported as 404 with its body intact; other 500s stay 500',async()=>{
  const notFound={code:'P0002',details:null,hint:null,message:'Rekod prapendaftaran tidak ditemui.'};
  let handler=gateway({user:null,upstream:()=>Response.json(notFound,{status:500})});
  let response=await handler.invoke('rpc/check_in_participant','POST');
  assert.equal(response.status,404);assert.deepEqual(await response.json(),notFound);
  handler=gateway({user:null,upstream:()=>Response.json({code:'XX000',message:'boom'},{status:500})});
  assert.equal((await handler.invoke('rpc/check_in_participant','POST')).status,500);
  handler=gateway({user:null,upstream:()=>new Response('not json',{status:500})});
  assert.equal((await handler.invoke('rpc/check_in_participant','POST')).status,500);
});
