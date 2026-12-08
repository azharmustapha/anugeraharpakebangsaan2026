import test from 'node:test';
import assert from 'node:assert/strict';
import { clearLegacyAuth } from '../../lib/auth/browser-session.ts';

test('legacy auth storage is removed without touching attendance cards or draw recovery state',()=>{
  const previousWindow=globalThis.window;const previousDocument=globalThis.document;
  const values=new Map([
    ['sb-current-auth-token','old-session'],['sb-previous-auth-token.0','old-session-chunk'],
    ['supabase.auth.token','old-session'],['kelab_jpa_kad_EVENT','card-token'],['draw-pending','draw-id'],
  ]);
  const storage={get length(){return values.size;},key:index=>[...values.keys()][index],removeItem:key=>values.delete(key)};
  const expired=[];
  globalThis.window={localStorage:storage,sessionStorage:storage};
  globalThis.document={get cookie(){return 'sb-current-auth-token.0=session; sb-previous-auth-token=session; preference=yes';},set cookie(value){expired.push(value);}};
  try{
    clearLegacyAuth('https://current.supabase.co');
    assert.deepEqual([...values.keys()],['kelab_jpa_kad_EVENT','draw-pending']);
    assert.equal(expired.length,2);assert.ok(expired.every(value=>value.includes('Max-Age=0')));
  }finally{globalThis.window=previousWindow;globalThis.document=previousDocument;}
});
