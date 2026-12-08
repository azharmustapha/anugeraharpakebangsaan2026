import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadTs } from '../helpers/load-ts.mjs';
import { allowSecurity } from '../helpers/security-stubs.mjs';
const { NextRequest } = createRequire(import.meta.url)('next/server');

test('provider failure still ends the local session and clears refreshed cookie chunks', async () => {
  const route=loadTs('app/api/admin/logout/route.ts',{
    '@/lib/security/rate-limit':allowSecurity,
    '../supabase/config':{requireSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
    '@supabase/ssr':{createServerClient:(url,key,options)=>({auth:{signOut:async()=>{
      options.cookies.setAll([{name:'arpa-admin-auth.2',value:'refreshed-chunk',options:{path:'/'}}]);
      return{error:new Error('Provider unavailable')};
    }}})},
  });
  const response=await route.POST(new NextRequest('https://app.test/api/admin/logout',{
    method:'POST',headers:{origin:'https://app.test',cookie:'arpa-admin-auth.0=first; arpa-admin-auth.1=second; preference=yes'},
  }));
  assert.equal(response.status,503);
  assert.equal(response.headers.get('x-local-logout'),'complete');
  const cookies=response.headers.getSetCookie();assert.equal(cookies.length,4);
  for(const cookie of cookies){assert.match(cookie,/Max-Age=0/);assert.match(cookie,/HttpOnly/i);assert.doesNotMatch(cookie,/preference=/);}
});
