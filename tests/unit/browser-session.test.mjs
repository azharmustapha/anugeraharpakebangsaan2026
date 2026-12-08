import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { loadTs } from '../helpers/load-ts.mjs';

test('browser database calls use the cookie gateway without storing or receiving sessions', async () => {
  let options;
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({url:String(url),headers:new Headers(init?.headers),credentials:init?.credentials});
    return Response.json([]);
  };
  try {
    const browser = loadTs('lib/supabase/browser.ts', {
      '@supabase/ssr': {createBrowserClient: (...args) => createClient(...args)},
      '@supabase/supabase-js': {createClient: (url,key,opts) => {options=opts;return createClient(url,key,opts);}},
      './config': {requireSupabaseConfig: () => ({url:'https://project.supabase.co',key:'public-test-key'})},
    });
    const client = browser.getBrowserSupabase();
    await client.from('perhimpunan').select('*');
    assert.equal(calls[0].url,'/api/data/perhimpunan?select=*');
    assert.equal(calls[0].credentials,'same-origin');
    assert.equal(calls[0].headers.get('authorization'),null);
    assert.equal(options.auth.persistSession,false);
    assert.equal(options.auth.autoRefreshToken,false);
    assert.equal(options.auth.detectSessionInUrl,false);
    assert.equal((await client.auth.getSession()).data.session,null);
  } finally { globalThis.fetch = originalFetch; }
});
