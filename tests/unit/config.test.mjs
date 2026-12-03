import test from 'node:test';
import assert from 'node:assert/strict';
import { getSupabaseConfig } from '../../lib/supabase/config.ts';

test('invalid and example configuration is unavailable', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const originalPublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'bad-url';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'public-test-key';
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://your-project.supabase.co';
    assert.equal(getSupabaseConfig(), null);
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    assert.deepEqual(getSupabaseConfig(), { url: 'https://example.supabase.co', key: 'public-test-key' });
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    assert.equal(getSupabaseConfig().url, 'http://127.0.0.1:54321');
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'file:///tmp/db';
    assert.equal(getSupabaseConfig(), null);
  } finally {
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
    if (originalPublishableKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalPublishableKey;
  }
});

test('missing or blank environment uses the existing project with a public publishable key', () => {
  const previous = { ...process.env };
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];
  try {
    for (const value of [undefined, '', '  ']) {
      for (const name of names) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      const config = getSupabaseConfig();
      assert.ok(config, 'default project must be available without environment settings');
      assert.equal(config.url, 'https://fuzmqmndgbbjhbdtrpfv.supabase.co');
      assert.match(config.key, /^sb_publishable_\S+$/);
    }
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('partial overrides never combine another project with default credentials', () => {
  const previous = { ...process.env };
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'];
  try {
    for (const values of [
      { NEXT_PUBLIC_SUPABASE_URL: 'https://another-project.supabase.co' },
      { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_another_project' },
      { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'legacy-other-project' },
    ]) {
      names.forEach(name => { delete process.env[name]; });
      Object.assign(process.env, values);
      assert.equal(getSupabaseConfig(), null);
    }
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test('publishable key configures the client without the legacy anon variable', () => {
  const previous = { ...process.env };
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = ' https://example.supabase.co ';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = ' sb_publishable_public_test_key ';
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    assert.deepEqual(getSupabaseConfig(), {
      url: 'https://example.supabase.co', key: 'sb_publishable_public_test_key',
    });
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'legacy-test-key';
    assert.equal(getSupabaseConfig().key, 'sb_publishable_public_test_key');
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = '  ';
    assert.equal(getSupabaseConfig().key, 'legacy-test-key');
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'your-publishable-key-here';
    assert.equal(getSupabaseConfig(), null);
  } finally {
    for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
