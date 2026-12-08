import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadTs } from '../helpers/load-ts.mjs';
import { allowSecurity } from '../helpers/security-stubs.mjs';
const {NextRequest}=createRequire(import.meta.url)('next/server');
const event='00000000-0000-4000-8000-000000000001';
function fixture({user={id:'admin',email_confirmed_at:'2026-12-01'},member=true}={}){
  const state={removed:0,received:null,sent:null};
  const channel={on(type,event,callback){state.received=callback;return this;},subscribe(){return this;},httpSend:async(event,message)=>{state.sent=message;return{success:true};}};
  const client={auth:{getUser:async()=>({data:{user},error:null}),getSession:async()=>({data:{session:{user,access_token:'never-return-this-token'}},error:null})},
    from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:member?{user_id:'admin'}:null,error:null})})})}),
    realtime:{setAuth:async()=>{}},channel:()=>channel,removeChannel:async()=>{state.removed++;}};
  const route=loadTs('app/api/admin/draw-sync/route.ts',{
    '@/lib/security/rate-limit':allowSecurity,
    '@supabase/ssr':{createServerClient:()=>client},
    '../supabase/config':{requireSupabaseConfig:()=>({url:'https://project.supabase.co',key:'public-key'})},
  });
  const request=(method='GET',body,origin='https://app.test')=>new NextRequest(`https://app.test/api/admin/draw-sync?event=${event}`,{
    method,headers:{origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),
  });
  return{route,state,request};
}
test('both broadcast methods require verified admin access',async()=>{
  for(const options of [{user:null},{user:{id:'admin'}},{member:false}]){
    const f=fixture(options);
    assert.ok([401,403].includes((await f.route.GET(f.request())).status));
    assert.ok([401,403].includes((await f.route.POST(f.request('POST',{}))).status));
    assert.equal(f.state.received,null);assert.equal(f.state.sent,null);
  }
});
test('broadcast stream forwards validated messages and releases the channel when cancelled',async()=>{
  const f=fixture();const response=await f.route.GET(f.request());
  assert.equal(response.headers.get('content-type'),'text/event-stream');
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  const reader=response.body.getReader();await reader.read();
  const message={phase:'preparing',eventId:event,index:0};f.state.received({payload:message});
  const {value}=await reader.read();const text=new TextDecoder().decode(value);
  assert.ok(text.includes(JSON.stringify(message)));assert.ok(!text.includes('never-return-this-token'));
  await reader.cancel();assert.equal(f.state.removed,1);
});
test('broadcast POST rejects cross-origin or malformed data before sending messages',async()=>{
  const f=fixture();
  assert.equal((await f.route.POST(f.request('POST',{},'https://attacker.test'))).status,403);
  assert.equal((await f.route.POST(f.request('POST',{}))).status,400);
  assert.equal(f.state.sent,null);
  const message={phase:'idle',eventId:event,index:0};
  const response=await f.route.POST(f.request('POST',message));
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});
  assert.deepEqual(f.state.sent,message);assert.equal(f.state.removed,1);
});
