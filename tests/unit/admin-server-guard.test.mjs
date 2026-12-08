import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { transpileModule, ModuleKind } from 'typescript';
import { resolveAdminAccess } from '../../lib/auth/access.ts';
import { verifyAdminSession } from '../../lib/auth/session.ts';

const source = await readFile(new URL('../../lib/auth/admin.ts', import.meta.url), 'utf8');
const code = transpileModule(source, { compilerOptions: { module: ModuleKind.CommonJS } }).outputText;
function guard({ user = { id: 'admin', email_confirmed_at:'2026-12-01T00:00:00Z' }, authError = null, membership = { user_id: 'admin' }, error = null } = {}) {
  const exports = {};
  new Function('exports', 'require', code)(exports, name => {
    if (name === 'server-only') return {};
    if (name === 'next/navigation') return { redirect: url => { throw new Error(url); } };
    if (name === './access') return { resolveAdminAccess };
    if (name === './session') return { verifyAdminSession };
    if (name === './timeout') return { withAuthTimeout: operation => operation() };
    assert.equal(name, '@/lib/supabase/server');
    return { createServerSupabase: async () => ({
      auth: { getUser: async () => ({ data: { user }, error: authError }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: membership, error }) }) }) }),
    }) };
  });
  return exports.requireAdmin;
}

test('server guard rejects anonymous, non-admin, revoked and unavailable identities', async () => {
  for (const [options, location] of [
    [{ user: null }, '/admin/login'],
    [{ membership: null }, '/admin/login?error=denied'],
    [{ membership: { user_id: 'someone-else' } }, '/admin/login?error=denied'],
    [{ error: { code: 'NETWORK' } }, '/admin/login?error=unavailable'],
    [{ authError: { status: 401 } }, '/admin/login'],
    [{ authError: { status: 503 } }, '/admin/login?error=unavailable'],
    [{ user:{id:'admin',email_confirmed_at:null} }, '/admin/login?error=email_not_confirmed'],
  ]) await assert.rejects(guard(options)(), error => error.message === location);
});

test('server guard admits a verified admin', async () => {
  assert.deepEqual(await guard()(), { userId: 'admin', displayName: 'Admin' });
  assert.deepEqual(await guard({ user: { id: 'admin', email: 'siti.aminah@example.gov.my', email_confirmed_at: '2026-12-01T00:00:00Z' } })(), { userId: 'admin', displayName: 'siti.aminah' });
  assert.deepEqual(await guard({ user: { id: 'admin', email: 'a@example.gov.my', user_metadata: { full_name: ' Siti Aminah ' }, email_confirmed_at: '2026-12-01T00:00:00Z' } })(), { userId: 'admin', displayName: 'Siti Aminah' });
});

test('every protected page verifies admin access before returning its UI', async () => {
  const root = new URL('../../app/admin/(protected)/', import.meta.url);
  const files = await readdir(root, { recursive: true });
  const pages = files.filter(file => /(^|[/\\])page\.tsx$/.test(file));
  assert.equal(pages.length, 9);
  const require = createRequire(import.meta.url);
  for (const file of pages) {
    const source = await readFile(new URL(file.replaceAll('\\', '/'), root), 'utf8');
    const code = transpileModule(source, { compilerOptions: { module: ModuleKind.CommonJS, jsx: 4 } }).outputText;
    const exports = {};
    const denied = new Error('Admin access denied');
    new Function('exports', 'require', code)(exports, name => {
      if (name === '@/lib/auth/admin') return { requireAdmin: async () => { throw denied; } };
      if (name === 'react/jsx-runtime') return require(name);
      // Child UI/data dependencies must never be reached when access is denied.
      return new Proxy({}, { get: () => () => { throw new Error(`Unauthorized dependency used: ${name}`); } });
    });
    await assert.rejects(async () => exports.default({ searchParams: Promise.resolve({}) }), error => error === denied, file);
  }
});
