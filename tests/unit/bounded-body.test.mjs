import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTs } from '../helpers/load-ts.mjs';
const {readBoundedBody,BodyTooLarge}=loadTs('lib/security/body.ts');
test('body limits count streamed bytes and cancel oversized input without needing Content-Length',async()=>{
  let cancelled=false;
  const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(8));c.enqueue(new Uint8Array(8));},cancel(){cancelled=true;}});
  const request=new Request('https://app.test',{method:'POST',body,duplex:'half'});
  await assert.rejects(readBoundedBody(request,10),BodyTooLarge);assert.equal(cancelled,true);
});
test('body reader preserves JSON and aborts stalled uploads',async()=>{
  assert.equal(await readBoundedBody(new Request('https://app.test',{method:'POST',body:'{"name":"é"}'}),30),'{"name":"é"}');
  const controller=new AbortController();
  const pending=readBoundedBody(new Request('https://app.test',{method:'POST',body:new ReadableStream({}),duplex:'half'}),30,controller.signal);
  controller.abort();await assert.rejects(pending,error=>error.name==='AbortError');
});
