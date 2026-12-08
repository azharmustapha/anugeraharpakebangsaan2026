import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from '../helpers/load-ts.mjs';

test('draw sync uses same-origin events and posts rather than exposing a session to Realtime',async()=>{
  const streams=[];const posts=[];let received;
  const previous={fetch:globalThis.fetch,EventSource:globalThis.EventSource};
  globalThis.EventSource=class {
    constructor(url){this.url=url;this.closed=false;streams.push(this);}
    close(){this.closed=true;}
  };
  globalThis.fetch=async(url,options)=>{posts.push({url,options});return Response.json({ok:true});};
  try{
    const {connectDrawSync}=loadTs('lib/draw-sync.ts');
    const client={channel(){throw new Error('Browser must not open authenticated realtime channels');}};
    const connection=connectDrawSync(client,'event-a',message=>{received=message;});
    const stream=streams[0];
    assert.equal(stream.url,'/api/admin/draw-sync?event=event-a');
    const message={phase:'preparing',eventId:'event-a',index:0};
    stream.onmessage({data:JSON.stringify(message)});assert.deepEqual(received,message);
    connection.send(message);await new Promise(resolve=>setImmediate(resolve));
    assert.equal(posts[0].url,stream.url);assert.equal(posts[0].options.credentials,'same-origin');
    assert.deepEqual(JSON.parse(posts[0].options.body),message);
    connection.close();assert.equal(stream.closed,true);
    stream.onmessage({data:JSON.stringify({...message,index:1})});assert.deepEqual(received,message);
  }finally{globalThis.fetch=previous.fetch;globalThis.EventSource=previous.EventSource;}
});
