import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadTs } from '../helpers/load-ts.mjs';
import { allowSecurity } from '../helpers/security-stubs.mjs';
const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server');
const url='https://project.supabase.co';
const config={getSupabaseConfig:()=>({url,key:'public-test-key'}),requireSupabaseConfig:()=>({url,key:'public-test-key'})};
const stubs={'@/lib/supabase/config':config,'../supabase/config':config,'@/lib/security/rate-limit':allowSecurity};
function request(path,method='POST',cookie=''){
  return new NextRequest(`https://app.test${path}`,{method,headers:{origin:'https://app.test',cookie,'content-type':'application/json'},
    ...(method==='POST'?{body:JSON.stringify({email:'admin@example.test',password:'test-password'})}:{})});
}
function cookieHeader(response){return response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');}
function secureCookies(response){
  const cookies=response.headers.getSetCookie();assert.ok(cookies.length>0);
  for(const cookie of cookies){assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=lax/i);assert.match(cookie,/Path=\//);assert.match(cookie,/Max-Age=(604800|0)(?:;|$)/);}
  return cookies;
}

test('real SSR client keeps login, chunked refresh and logout cookies HttpOnly and never returns tokens',async()=>{
  const previousFetch=globalThis.fetch;const previousEnv=process.env.NODE_ENV;
  process.env.NODE_ENV='production';
  const clock=Math.floor(Date.now()/1000);let refreshed=0;
  const user={id:'00000000-0000-4000-8000-000000000001',email:'admin@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',
    app_metadata:{provider:'email'},user_metadata:{padding:'x'.repeat(5000)},aud:'authenticated',created_at:'2026-12-01T00:00:00Z'};
  const token=()=>`${Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')}.${Buffer.from(JSON.stringify({sub:user.id,exp:clock+3600,iat:clock-3600,role:'authenticated'})).toString('base64url')}.fake-signature`;
  globalThis.fetch=async(input,init)=>{
    const target=new URL(String(input));
    if(target.pathname==='/auth/v1/token'){
      if(target.searchParams.get('grant_type')==='refresh_token')refreshed++;
      return Response.json({access_token:token(),refresh_token:'test-refresh-token',expires_in:3600,
        expires_at:clock+3600,token_type:'bearer',user});
    }
    if(target.pathname==='/auth/v1/user')return Response.json(user);
    if(target.pathname==='/auth/v1/logout')return new Response(null,{status:204});
    if(target.pathname==='/rest/v1/admin_users')return Response.json({user_id:user.id});
    if(target.pathname==='/rest/v1/kehadiran_peserta'){
      assert.match(new Headers(init.headers).get('authorization'),/^Bearer /);
      return Response.json([{id:'attendance'}]);
    }
    throw new Error(`Unexpected request: ${target.pathname}`);
  };
  try{
    const login=loadTs('app/api/admin/login/route.ts',stubs);
    const signedIn=await login.POST(request('/api/admin/login'));
    assert.equal(signedIn.status,200);assert.deepEqual(await signedIn.json(),{ok:true});
    assert.ok(secureCookies(signedIn).length>=2,'Expected a chunked session');
    assert.match(cookieHeader(signedIn),/arpa-admin-auth\.0=/);
    // An expired cookie fixture forces a refresh on the next server request.
    const encoded=signedIn.headers.getSetCookie().map(value=>value.split(';')[0].split('=')[1]).join('');
    const stored=JSON.parse(Buffer.from(encoded.replace(/^base64-/,''),'base64url'));
    stored.expires_at=clock-60;
    const expired=`base64-${Buffer.from(JSON.stringify(stored)).toString('base64url')}`;
    const cookie=expired.match(/.{1,3000}/g).map((value,index)=>`arpa-admin-auth.${index}=${value}`).join('; ');
    const gateway=loadTs('app/api/data/[...path]/route.ts',stubs);
    const read=await gateway.GET(request('/api/data/kehadiran_peserta','GET',cookie),{params:Promise.resolve({path:['kehadiran_peserta']})});
    assert.equal(read.status,200);assert.equal(refreshed,1);
    secureCookies(read);assert.deepEqual(await read.json(),[{id:'attendance'}]);
    const logout=loadTs('app/api/admin/logout/route.ts',stubs);
    const response=await logout.POST(request('/api/admin/logout','POST',cookieHeader(read)));
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
    for(const cookie of secureCookies(response))assert.match(cookie,/Max-Age=0/);
  }finally{globalThis.fetch=previousFetch;if(previousEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previousEnv;}
});
