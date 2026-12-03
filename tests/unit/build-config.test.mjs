import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

function loadNextConfiguration(phase, values = {}) {
  return spawnSync(process.execPath, ['--input-type=module', '-e', `
    import serverConfig from 'next/dist/server/config.js';
    await serverConfig.default(${JSON.stringify(phase)}, process.cwd());
  `], {
    cwd: root,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: '',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
      ...values,
    },
    encoding: 'utf8', timeout: 30000,
  });
}

test('production configuration permits missing Supabase settings so the setup screen can render', () => {
  for (const values of [
    {},
    { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_public_test_key' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'your-anon-key-here' },
  ]) {
    const result = loadNextConfiguration('phase-production-build', values);
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
  }
});

test('production configuration accepts either public key variable', () => {
  for (const name of ['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']) {
    const result = loadNextConfiguration('phase-production-build', {
      NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
      [name]: 'sb_publishable_public_test_key',
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
  }
});

test('development remains available for the setup screen without Supabase configuration', () => {
  const result = loadNextConfiguration('phase-development-server');
  assert.equal(result.error, undefined);
  assert.equal(result.status, 0, result.stderr);
});
