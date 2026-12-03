# Secure Administration and Assembly Sessions Implementation Plan

> **Rekod sejarah — sebahagian skop diganti pada 27 Oktober 2026.** Identiti, pendaftaran terbuka/pasport dan kontrak kehadiran terdahulu di bawah dikekalkan sebagai rekod pada tarikhnya. Rujuk [spesifikasi White & Denim / Kelab JPA](../specs/2026-10-27-white-denim-kelab-jpa-design.md) untuk aliran prapendaftaran, pengesahan KP, Kad Kehadiran dan roda semasa. Kawalan keselamatan/rekod lama yang masih berkenaan kekal dipelihara.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace bypassable PIN access with approved Supabase administrator accounts, protect attendance records, and make public registration and session transitions reliable.

**Architecture:** Supabase SSR clients share verified sessions between browser and server. An admin allowlist and RLS enforce database permissions; narrowly scoped RPCs expose registration, bearer-token passport lookup, counts, and serialized admin session transitions. Next.js route groups protect administration without changing URLs.

**Tech Stack:** Installed Next.js 16.3.5, React 19.2.8, TypeScript, Tailwind CSS 4, Supabase JS; add `@supabase/ssr`. Use Node's built-in test runner, and `pg` as a development-only dependency for disposable PostgreSQL integration tests.

**Spec:** `docs/superpowers/specs/2026-10-07-security-and-sessions-design.md` (approved).

## Global Constraints

- Retain existing page styling, labels, navigation URLs, image assets, PNG export, and sharing.
- Keep privileged service-role keys out of application code and browser configuration.
- Preserve old passports for compatibility; new tokens have full UUID entropy rather than the current eight hexadecimal characters.
- Zero active events remains a valid closed-registration state.
- Scope does not include persistent lucky-draw winners, new Wallet integrations, or a redesign of programme progression.
- Preserve the user's pre-existing staged branding changes throughout.
- Application credentials and administrator passwords are never requested in chat or committed.
- If live Supabase credentials or a local database are unavailable, deliver the migration, integration test scripts and exact setup steps, explicitly report database/auth integration as unverified, and do not claim production deployment.

## Review Focus

1. A valid Supabase account outside the allowlist must be denied on direct admin navigation and database calls, including after allowlist removal.
2. An explicit inactive session or a session that closes while a registration form is open must reject registration without disclosing an existing passport token.
3. Existing duplicate normalized names or extra permissive policies must not make migration silently weaken access or discard attendance.
4. Concurrent activation, failed event creation, and registration racing with activation must preserve the active-session invariant and transaction ordering.
5. Missing browser configuration, failed refresh, and stale polling responses must display useful states instead of inventing an event, count, or admin permission.

---

## Execution boundaries and initial checks

This is one coordinated security release: the public workflow changes are required by the attendance policy change. Do not deploy tasks independently. Preparation and local edits are authorized; applying SQL to a live project and provisioning its initial administrator require a configured connection or owner setup. Do not request credentials in chat.

Implement inline if the user chooses native execution. Use an isolated worktree only if it can retain the current branding edits; otherwise preserve the existing working tree and record the starting diff. Stage only task-owned changes if making commits; never commit the user's staged images/pages incidentally. No commit or push is required for delivering a reviewable local result.

Installed npm PowerShell shims currently point at missing roaming npm files. The installed CLI exists at `C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js`. Use this explicit CLI; do not repair global installation. Recheck executable paths at execution time.

```powershell
git status --short
git diff --cached --stat
git diff --stat
node --version
node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' --version
```

Read the installed Next.js guides before code changes: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`, `route-groups.md`, `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/cookies.md`, and `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`.

Supabase references checked during planning:

- [SSR clients and cookie refresh](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs)
- [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Database functions and execute permissions](https://supabase.com/docs/guides/database/functions)

### Task 1: Typed contracts, input validation, and SSR client configuration

**Files:** Create `lib/supabase/config.ts`, `lib/supabase/browser.ts`, `lib/supabase/server.ts`, `lib/attendance.ts`, `tests/unit/attendance.test.mjs`, `tests/unit/config.test.mjs`. Modify `lib/supabaseClient.ts`, `types/database.ts`, `package.json`, `package-lock.json`, `app/layout.tsx`.

**Interfaces:** `getSupabaseConfig(): { url: string; key: string } | null`; `getBrowserSupabase(): SupabaseClient`; `createServerSupabase(): Promise<SupabaseClient>`; `normalizeRegistration(code: string, name: string, division: string): { session_code: string; officer_name: string; division: string }`; `isPassportToken(value: string): boolean`. `PassportData` matches the current nested event shape. SQL RPC argument names in all later tasks match these names exactly.

- [ ] **Step 1: Add behavioral unit tests before the helpers.** Use `.mjs` tests importing pure `.ts` files with explicit extensions; Node 24 strips types without a framework test runner.

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRegistration, isPassportToken } from '../../lib/attendance.ts';

test('normalizes registration without generating a token or timestamp', () => {
  assert.deepEqual(normalizeRegistration(' brsa-okt26 ', ' Ali ', ' Unit A '), {
    session_code: 'BRSA-OKT26', officer_name: 'ALI', division: 'Unit A',
  });
});
test('rejects blank and overlong officer details', () => {
  assert.throws(() => normalizeRegistration('X', ' ', 'Unit A'));
  assert.throws(() => normalizeRegistration('X', 'a'.repeat(201), 'Unit A'));
});
test('accepts both supported token generations and rejects unrelated input', () => {
  assert.equal(isPassportToken('PAS-ABCDEF12'), true);
  assert.equal(isPassportToken('PAS-550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isPassportToken(''), false);
  assert.equal(isPassportToken('https://example.org'), false);
});
```

In `config.test.mjs`, save/restore the two public environment values around serial tests, delete both, and assert `getSupabaseConfig()` returns null. Set URL to `https://example.supabase.co` and key to `public-test-key` and assert the returned object. Set an invalid URL and assert null. Never print the key.

- [ ] **Step 2: Run the failing tests and install only the required dependencies.**

```powershell
node --test tests/unit/attendance.test.mjs tests/unit/config.test.mjs
node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' install @supabase/ssr
node 'C:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js' install --save-dev pg
```

Expected initial test failure: missing helper modules. If installation hits a sandbox/network restriction, request command escalation through the normal tool flow.

- [ ] **Step 3: Implement contracts and validation.** Add nullable configuration using literal `process.env.NEXT_PUBLIC_SUPABASE_URL` and `process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY` reads so Next.js can inline them. Validate URL with `new URL()` and HTTP(S) protocol; allow HTTP for local Supabase. Reject blank values and documented example values. Render a Malay setup message from the root layout if configuration is absent; do not construct a client eagerly during module import.

```ts
export function normalizeRegistration(code: string, name: string, division: string) {
  const payload = {
    session_code: code.trim().toUpperCase(),
    officer_name: name.trim().toUpperCase(),
    division: division.trim(),
  };
  if (!payload.session_code || payload.session_code.length > 80 ||
      !payload.officer_name || payload.officer_name.length > 200 ||
      !payload.division || payload.division.length > 200) {
    throw new Error('Sila lengkapkan maklumat yang sah.');
  }
  return payload;
}
export function isPassportToken(value: string) {
  return /^PAS-(?:[A-F0-9]{8}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value);
}
```

Browser client uses `createBrowserClient` from `@supabase/ssr`, constructed lazily with a cached browser instance. Server client uses `createServerClient` with per-request `await cookies()`, `getAll`, and `setAll`; cookie write errors in read-only server rendering defer refresh to Proxy as prescribed by the SSR guide. Add `import 'server-only'` to server modules and explicitly declare that dependency if resolution requires it. Export the lazy browser getter through the existing `lib/supabaseClient.ts` compatibility module; replace eager `supabase` imports as pages are migrated.

- [ ] **Step 4: Pass unit tests and TypeScript.** Add `test:unit` script `node --test tests/unit/*.test.mjs`; run local TypeScript with `--incremental false`. Temporary TypeScript failures at consumer call sites must be resolved before task completion by adapting the imports, without changing their behavior yet.

```powershell
node --test tests/unit/attendance.test.mjs tests/unit/config.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
```

### Task 2: Private attendance, admin allowlist, and controlled public RPCs

**Files:** Create `supabase/migrations/202610070001_security_and_sessions.sql`, `supabase/tests/access-control.sql`, `scripts/test-database.mjs`, `docs/database-upgrade.md`. Modify `supabase/schema.sql`.

**Interfaces:** `is_admin() returns boolean`; `register_attendance(session_code text, officer_name text, division text) returns text`; `get_passport(passport_token text) returns jsonb`; `get_attendance_count(event_id uuid) returns bigint`. No public function exposes all attendance rows.

- [ ] **Step 1: Create rollback-only access-control checks.** `supabase/tests/access-control.sql` runs in a disposable database transaction and uses seeded auth users for an allowlisted admin and a non-admin. Use fixed test UUIDs `00000000-0000-4000-8000-000000000001` and `00000000-0000-4000-8000-000000000002`, fixture event code `TEST-SECURITY`, and the existing Supabase `anon`/`authenticated` roles. The fixture setup inserts minimal `auth.users` rows through the database owner, then grants membership only to the first UUID. Set request JWT subject using `set_config('request.jwt.claim.sub', uuid, true)` when switching role. All tests roll back their fixtures.

```sql
-- Run inside the fixture transaction, after an owner inserts one attendance row.
SET LOCAL ROLE anon;
DO $test$
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM public.kehadiran_peserta) THEN
      RAISE EXCEPTION 'anonymous attendance enumeration succeeded';
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000002', true);
DO $test$
BEGIN
  IF public.is_admin() THEN RAISE EXCEPTION 'non-admin authorized'; END IF;
  BEGIN
    INSERT INTO public.admin_users(user_id)
    VALUES ('00000000-0000-4000-8000-000000000002');
    RAISE EXCEPTION 'self enrollment succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END
$test$;
RESET ROLE;
```

Add assertions for anonymous INSERT rejection, non-admin SELECT and agenda INSERT rejection, admin reporting and agenda INSERT success, public count, valid/malformed/unknown token lookup, and inactive registration rejection. For a permitted registration, assert returned token matches the full UUID form, timestamp came from the database, duplicate names differing in case/outer whitespace raise `23505`, and duplicate errors/results do not include the first token. Do not print actual bearer tokens.

- [ ] **Step 2: Run the checks against the old schema to demonstrate the access failure.** `scripts/test-database.mjs` reads `TEST_DATABASE_URL`, checks `ALLOW_DATABASE_TESTS === 'true'`, and exits with an explicit skipped/unverified result if absent. It must never fall back to a production variable. Use `pg.Client`, execute the SQL fixture transaction, and `ROLLBACK` in `finally`. A test failure must return nonzero. Record the initial anonymous enumeration failure if a disposable connection is available.

```js
import pg from 'pg';
import { readFile } from 'node:fs/promises';
if (!process.env.TEST_DATABASE_URL || process.env.ALLOW_DATABASE_TESTS !== 'true') {
  console.log('Database checks skipped: configure a disposable TEST_DATABASE_URL.');
  process.exit(0);
}
const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
await client.connect();
try {
  await client.query(await readFile(new URL('../supabase/tests/access-control.sql', import.meta.url), 'utf8'));
} finally {
  await client.query('ROLLBACK');
  await client.end();
}
```

- [ ] **Step 3: Add the allowlist and restrictive grants/policies.** Wrap upgrade in a transaction. Audit `pg_policies` first; allow only the policy names defined by the original schema and this migration, and abort with an actionable message if unknown policies exist on affected tables. Drop/recreate managed policies for repeatability. Revoke table-level DML grants to PUBLIC, anon and authenticated, then explicitly grant public event/agenda SELECT, authenticated attendance SELECT protected by RLS, authenticated own-membership SELECT, and authenticated agenda INSERT protected by RLS.

```sql
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())
); $$;
REVOKE ALL ON public.admin_users FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.admin_users TO authenticated;
CREATE POLICY admin_membership_self ON public.admin_users FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY attendance_admin_read ON public.kehadiran_peserta
FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
CREATE POLICY agenda_admin_insert ON public.atur_cara
FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin()));
```

For normalized duplicates already present, add an audit query and abort before adding an expression unique index; never delete records to resolve it. Keep the existing uniqueness constraint and add `UNIQUE (perhimpunan_id, upper(btrim(nama_pegawai)))` as an expression index. Name normalization and bounded limits are mirrored in SQL.

- [ ] **Step 4: Implement controlled public functions.** Registration validates lengths with `char_length`, selects active event `FOR SHARE` (held until the insert transaction ends), generates `'PAS-' || gen_random_uuid()::text`, supplies database `now()`, and returns only the token. Inactive events raise a defined error `P0001`; duplicates use sanitized `23505` text with no record detail. Use explicit output limits in the passport function and only return the matching row.

```sql
CREATE OR REPLACE FUNCTION public.get_passport(passport_token text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'nama_pegawai', k.nama_pegawai, 'bahagian_unit', k.bahagian_unit,
    'waktu_hadir', k.waktu_hadir, 'token_pasport', k.token_pasport,
    'perhimpunan', jsonb_build_object('tajuk', p.tajuk, 'tema', p.tema,
      'tarikh', p.tarikh, 'lokasi', p.lokasi, 'kod_sesi', p.kod_sesi)
  ) FROM public.kehadiran_peserta k
  JOIN public.perhimpunan p ON p.id = k.perhimpunan_id
  WHERE k.token_pasport = passport_token
    AND char_length(passport_token) BETWEEN 12 AND 40
  LIMIT 1;
$$;
CREATE OR REPLACE FUNCTION public.get_attendance_count(event_id uuid)
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT count(*) FROM public.kehadiran_peserta WHERE perhimpunan_id = event_id; $$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE ALL ON FUNCTION public.register_attendance(text,text,text),
  public.get_passport(text), public.get_attendance_count(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_attendance(text,text,text),
  public.get_passport(text), public.get_attendance_count(uuid)
  TO anon, authenticated;
```

Keep the clean-install schema in sync with the migration's final tables, functions and grants. Seed only a single initial active event and make agenda seeds repeatable with an explicit existence check. Do not seed administrators or passwords.

- [ ] **Step 5: Run access checks twice after migration and verify preservation.** Apply migration twice in the disposable project, compare counts and known passport records before/after, and run `node scripts/test-database.mjs`. Use a policy audit query in the upgrade instructions:

```sql
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public'
AND tablename IN ('admin_users','perhimpunan','kehadiran_peserta','atur_cara')
ORDER BY tablename, policyname;
```

### Task 3: Atomic event creation, activation and closing

**Files:** Extend `supabase/migrations/202610070001_security_and_sessions.sql` and `supabase/schema.sql`; create `supabase/tests/session-transitions.sql`, `scripts/test-session-concurrency.mjs`.

**Interfaces:** `create_event(event_title text, event_theme text, event_date date, start_time text, venue text, session_code text) returns jsonb`; `set_active_event(event_id uuid) returns void` (null closes all sessions). All event writes go through these functions, with `is_admin()` checked internally. `event_id` and `session_code` must be qualified in SQL to avoid column/argument ambiguity.

- [ ] **Step 1: Write invariant and rollback checks.** In a disposable transaction, create two fixture events under an admin JWT. Assert exactly one active after creation, invalid target UUID preserves the previous active event, duplicate code creation preserves it, null activation closes registration, and non-admin calls throw `42501`.

```sql
DO $test$
DECLARE previous_id uuid;
BEGIN
  SELECT id INTO previous_id FROM public.perhimpunan WHERE status_aktif;
  BEGIN
    PERFORM public.set_active_event('ffffffff-ffff-4fff-8fff-ffffffffffff');
    RAISE EXCEPTION 'unknown event unexpectedly activated';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  IF NOT EXISTS (SELECT 1 FROM public.perhimpunan WHERE id = previous_id AND status_aktif) THEN
    RAISE EXCEPTION 'invalid activation closed the previous event';
  END IF;
END
$test$;
```

- [ ] **Step 2: Add the migration invariant.** Lock the events table during migration; rank existing active rows by `dicipta_pada DESC NULLS LAST, id DESC`, deactivate ranks above one, then add the partial unique index. Record which row won in an owner audit query; no attendance rows are altered.

```sql
LOCK TABLE public.perhimpunan IN SHARE ROW EXCLUSIVE MODE;
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY dicipta_pada DESC NULLS LAST, id DESC) AS position
  FROM public.perhimpunan WHERE status_aktif
)
UPDATE public.perhimpunan p SET status_aktif = false
FROM ranked r WHERE p.id = r.id AND r.position > 1;
CREATE UNIQUE INDEX IF NOT EXISTS one_active_event
ON public.perhimpunan ((status_aktif)) WHERE status_aktif;
```

- [ ] **Step 3: Implement serialized transitions.** Both functions check admin status, validate inputs, and acquire `pg_advisory_xact_lock(20261007, 1)` before event updates. Creation deactivates existing event and inserts the new one in the same transaction; do not catch insertion failures in a way that commits deactivation. Activation validates a non-null target before any UPDATE; null closes all events. Revocation/grants must allow EXECUTE to authenticated only, and direct event INSERT/UPDATE/DELETE must remain revoked for browser roles.

```sql
IF NOT public.is_admin() THEN
  RAISE EXCEPTION 'Akses pentadbir diperlukan.' USING ERRCODE = '42501';
END IF;
PERFORM pg_advisory_xact_lock(20261007, 1);
IF event_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM public.perhimpunan p WHERE p.id = set_active_event.event_id
) THEN
  RAISE EXCEPTION 'Sesi tidak ditemui.' USING ERRCODE = 'P0002';
END IF;
UPDATE public.perhimpunan SET status_aktif = false WHERE status_aktif;
IF event_id IS NOT NULL THEN
  UPDATE public.perhimpunan p SET status_aktif = true WHERE p.id = set_active_event.event_id;
END IF;
```

- [ ] **Step 4: Exercise concurrency with separate PostgreSQL connections.** The script uses the same explicitly disposable database environment as Task 2. Fixture creation uses the owner connection; worker connections use `BEGIN`, `SET LOCAL ROLE authenticated`, and fixture admin subject. Run two `set_active_event` calls concurrently and assert neither transaction leaves more than one active row after commit. For deterministic registration-versus-close testing, hold `SELECT ... FOR SHARE` on the active fixture row in connection A, start close in connection B, register in A and commit, then wait for B's close to commit and assert subsequent registration fails. Add the inverse case (close commits before registration) and assert rejection. Use statement timeouts and always close clients in `finally`.

```js
async function activate(client, eventId, adminId) {
  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL ROLE authenticated');
    await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [adminId]);
    await client.query('SELECT public.set_active_event($1)', [eventId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
await Promise.all([
  activate(first, firstEventId, adminId),
  activate(second, secondEventId, adminId),
]);
const { rows } = await owner.query('SELECT count(*)::int AS n FROM public.perhimpunan WHERE status_aktif');
assert.equal(rows[0].n, 1);
```

The implementation must define the fixture IDs, owner/first/second clients, `assert` import, transaction subject setup and cleanup in this script. Use a dedicated test project; never run these committed transition fixtures against production. Do not rely on timers alone to prove ordering: use row-lock inspection through the owner connection to establish that B is waiting before committing A.

### Task 4: Verified administrator sessions and protected routes

**Files:** Create `proxy.ts`, `lib/supabase/proxy.ts`, `lib/auth/access.ts`, `lib/auth/admin.ts`, `app/admin/(protected)/layout.tsx`, `tests/unit/admin-access.test.mjs`, `scripts/test-auth.mjs`. Remove `middleware.ts`. Move existing admin pages into `app/admin/(protected)/`: `page.tsx`, `sesi-baru/page.tsx`, `tentatif/page.tsx`, `imbas/page.tsx`, `cabutan/page.tsx`. Modify `app/admin/login/page.tsx`.

**Interfaces:** `requireAdmin(): Promise<{ userId: string }>` performs verified identity plus membership; `resolveAdminAccess(identityVerified: boolean, membership: boolean, failed: boolean): 'login' | 'denied' | 'unavailable' | 'allowed'` is a pure decision helper. `updateSession(request: NextRequest): Promise<NextResponse>` refreshes SSR cookies. Login URL remains `/admin/login`; protected dashboard remains `/admin`.

- [ ] **Step 1: Pin access decisions in tests.**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAdminAccess } from '../../lib/auth/access.ts';
test('membership without verified identity never grants access', () => {
  assert.equal(resolveAdminAccess(false, true, false), 'login');
});
test('ordinary accounts and lookup failures are not administrators', () => {
  assert.equal(resolveAdminAccess(true, false, false), 'denied');
  assert.equal(resolveAdminAccess(true, false, true), 'unavailable');
});
test('only verified allowlisted users are allowed', () => {
  assert.equal(resolveAdminAccess(true, true, false), 'allowed');
});
```

Create the pure helper in `lib/auth/access.ts`; the server-only `admin.ts` consumes it. Run `node --test tests/unit/admin-access.test.mjs` before and after implementation.

- [ ] **Step 2: Install the server guard and Proxy following the current SSR cookie adapter.** Authenticate with `auth.getUser()` in `requireAdmin` for an up-to-date user lookup; query `admin_users` using the caller's identity. Do not authorize from `getSession()` or the legacy cookie. Proxy uses verified claims for refresh and redirects, passes refreshed cookies into both the request and response, and preserves cookie and no-cache headers on redirect responses. Missing configuration allows the root layout to show its setup state instead of throwing in Proxy.

```tsx
import { requireAdmin } from '@/lib/auth/admin';
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return children;
}
```

`requireAdmin` redirects anonymous/expired sessions to `/admin/login`. Non-members redirect to `/admin/login?error=denied`; auth or membership transport errors show an unavailable/retry state instead of authorizing. Keep all database calls under caller JWT and RLS even when layouts are reused by client navigation.

- [ ] **Step 3: Replace the PIN handler with email/password login.** Add accessible Malay email and password labels, `autoComplete='username'` and `'current-password'`, required fields, and pending/error state. Sign in with `auth.signInWithPassword`, then verify own `admin_users` membership before navigation. Non-members sign out and see an access-denied message. Failed membership lookup signs out and displays a retry message. Never persist a handwritten authorization cookie.

```ts
const client = getBrowserSupabase();
const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
if (error || !data.user) throw new Error('E-mel atau kata laluan tidak sah.');
const { data: membership, error: membershipError } = await client
  .from('admin_users').select('user_id').eq('user_id', data.user.id).maybeSingle();
if (membershipError || !membership) {
  await client.auth.signOut();
  throw new Error(membershipError ? 'Semakan akses gagal. Sila cuba lagi.' : 'Akaun ini tidak mempunyai akses pentadbir.');
}
router.replace('/admin');
router.refresh();
```

- [ ] **Step 4: Add live auth checks using explicit test-only environment.** `scripts/test-auth.mjs` uses `TEST_SUPABASE_URL`, `TEST_SUPABASE_ANON_KEY`, `TEST_ADMIN_EMAIL`, `TEST_ADMIN_PASSWORD`, `TEST_MEMBER_EMAIL`, `TEST_MEMBER_PASSWORD`, and `TEST_APP_URL`; absent values produce clearly skipped checks. Use no persistence in standalone clients. Assert wrong password fails, non-admin `is_admin` is false, admin membership is true, revoked membership makes new RPCs fail, and sign-out clears the client's session. Against an HTTP app, request `/admin` and each protected subroute with `redirect: 'manual'`, first without cookies and then with `Cookie: admin_brsa_auth=sah`, and assert login redirect. Test browser refresh/expired-session/logout using the running app and document manual steps if browser automation or a configured account is unavailable. Never output passwords, sessions, cookies, or tokens.

### Task 5: Adapt public pages, administrator controls and reports

**Files:** Create `lib/assembly.ts`, `hooks/use-active-assembly.ts`, `lib/csv.ts`, `tests/unit/assembly.test.mjs`, `tests/unit/csv.test.mjs`. Modify `app/page.tsx`, `app/tayangan/page.tsx`, `app/daftar/page.tsx`, `app/pasport/[token]/page.tsx`, `app/atur-cara/page.tsx`, all moved protected admin pages, and `types/database.ts`.

**Interfaces:** `loadActiveAssembly(client: SupabaseClient): Promise<{ event: Perhimpunan | null; count: number }>`; `findRegistrationSession(client: SupabaseClient, explicitCode: string | null): Promise<Perhimpunan | null>`; `useActiveAssembly(): { event: Perhimpunan | null; count: number; loading: boolean; error: string | null }`; `escapeCsvCell(value: string): string`.

- [ ] **Step 1: Test selection, counts and CSV edge cases.** For assembly helpers, use a small behavioral fake of Supabase query/RPC results: absent query code selects active event; explicit closed code returns null; multiple rows/errors reject; no active event returns `{event:null,count:0}` without count RPC; an active event calls `get_attendance_count` with its ID. Assert transport errors reject instead of becoming zero. For CSV:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvCell } from '../../lib/csv.ts';
test('escapes quotes, commas and multiline values', () => {
  assert.equal(escapeCsvCell('Unit "A", HQ\nFloor 2'), '"Unit ""A"", HQ\nFloor 2"');
});
test('neutralizes formulas after whitespace and control characters', () => {
  for (const value of ['=1+1', ' +1', '\t@SUM(A1)', '-1', '\r=1']) {
    assert.equal(escapeCsvCell(value).startsWith('"\''), true);
  }
});
```

- [ ] **Step 2: Migrate registration and passport access.** Resolve explicit query code or current active event; clear stale `infoSesi`/error while resolving; redirect from a saved token only after matching the resolved session. Replace the client-generated token/time and direct INSERT with RPC. Duplicate `23505` displays a saved-passport/refer-to-urus-setia message, without any query to recover by name.

```ts
const payload = normalizeRegistration(infoSesi.kod_sesi, namaPegawai, bahagianUnit);
const { data: token, error } = await getBrowserSupabase().rpc('register_attendance', payload);
if (error) {
  if (error.code === '23505') throw new Error('Nama ini telah didaftarkan. Buka pasport yang disimpan atau hubungi urus setia.');
  throw new Error(error.code === 'P0001' ? 'Sesi telah ditutup.' : 'Pendaftaran gagal. Sila cuba lagi.');
}
if (typeof token !== 'string' || !isPassportToken(token)) throw new Error('Pasport tidak dapat dijana.');
localStorage.setItem(`brsa_pasport_${infoSesi.kod_sesi}`, token);
router.push(`/pasport/${encodeURIComponent(token)}`);
```

Passport validates the route token and calls `get_passport` with `{passport_token: token}`. Null/malformed results show the existing invalid passport state. Retain PNG and sharing; replace misleading actionable Wallet buttons with a disabled Malay unavailable label. Remove user-agent detection if no longer needed. Set a `no-referrer` policy on passport navigation/page metadata so bearer URLs are not sent to third-party destinations.

- [ ] **Step 3: Implement cancellable public polling and use it on home/projector.** Every cycle loads the active event and its RPC count; no public direct attendance SELECT remains. Use an effect-local disposed flag and sequential recursive timeouts after each completion to avoid overlapping requests; cleanup clears the timeout and prevents late updates. On a session switch reset count and saved token before showing the replacement; no event produces a closed-registration state. Query failures show an error/retry message and do not silently assert zero attendance.

```ts
useEffect(() => {
  let disposed = false;
  let timer: ReturnType<typeof setTimeout>;
  async function refresh() {
    try {
      const snapshot = await loadActiveAssembly(getBrowserSupabase());
      if (!disposed) setState({ ...snapshot, loading: false, error: null });
    } catch {
      if (!disposed) setState({ event: null, count: 0, loading: false, error: 'Maklumat sesi tidak dapat dimuatkan.' });
    } finally {
      if (!disposed) timer = setTimeout(refresh, 10000);
    }
  }
  void refresh();
  return () => { disposed = true; clearTimeout(timer); };
}, []);
```

Map the hook's state fields consistently (`event`, `count`, `loading`, `error`); `setState` initial state is `{event:null,count:0,loading:true,error:null}`. Extend behavioral tests to pin stale-response suppression/cleanup using an extracted polling controller if required, rather than testing effect source text. Preserve Meta Airlines JSX and images exactly unless changing a data binding requires a small edit. Registration links carry `?sesi=` for the active code; without an event, registration is unavailable. Atur-cara handles no event and fetch errors explicitly but retains its present completion logic.

- [ ] **Step 4: Wire admin session controls and secure reporting.** Creation calls `create_event` with the six named arguments. The dashboard's activate button calls `set_active_event` with selected UUID; close calls it with null. Disable buttons during mutations, refresh sessions after success, and keep the previous view on failure. Show the selected event's active/closed status. Apply Malaysia timezone explicitly for dates and report timestamps; initialize new event date in `Asia/Kuala_Lumpur` rather than UTC.

```ts
const { error } = await getBrowserSupabase().rpc('set_active_event', { event_id: selectedId });
if (error) throw new Error('Sesi tidak dapat diaktifkan.');
await muatDataSesi();
```

Replace attendance `any[]` with `KehadiranPeserta[]`. Clear old attendance when changing selected event and ignore stale responses. RLS query errors show access/unavailable errors. CSV uses `escapeCsvCell` on every value, UTF-8 BOM and CRLF, and revokes the download object URL. CSV helper prefixes an apostrophe for `/^[\s\u0000-\u001f]*[=+@-]/` before doubling quotes and enclosing the entire cell in quotes. Logout awaits Supabase `signOut`, checks error, then replaces login route and refreshes; clear displayed personal data.

- [ ] **Step 5: Scope QR scans to the active event.** Load current active event before participant SELECT, include `.eq('perhimpunan_id', active.id)` and `.eq('token_pasport', token)`, and return a closed-session or retry state when appropriate. Do not label transport failures as successful verification. Await scanner cleanup and avoid duplicate scan requests while validation is pending. Lucky-draw loading and agenda mutations keep existing behavior with authenticated client and visible errors; document that draw history is not persisted.

- [ ] **Step 6: Run unit tests/TypeScript and preview the pages.** Check mobile registration, stored passport reopening, legacy passport, malformed token, closed session, active session switch, projector QR destination, non-admin login, admin creation/activation/closing, scanner rejection of previous-event passports, CSV quote/formula cells, logout, and preserved branding. If camera or live credentials are unavailable, report those checks as unverified rather than marking them passed.

### Task 6: Deployment configuration, documentation and final verification

**Files:** Modify `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`, `README.md`, `TODO.md`, `CHANGELOG.md`, `package.json`; extend `docs/database-upgrade.md`. Review `eslint.config.mjs` only if unrelated generated directories make scoped lint impractical; do not disable correctness rules.

- [ ] **Step 1: Add build-time public configuration and exclude actual environment files.**

```dockerfile
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
RUN test -n "$NEXT_PUBLIC_SUPABASE_URL" && test -n "$NEXT_PUBLIC_SUPABASE_ANON_KEY"
RUN npm run build
```

Compose `build.args` maps both to `${NEXT_PUBLIC_SUPABASE_URL:?Supabase URL diperlukan}` and `${NEXT_PUBLIC_SUPABASE_ANON_KEY:?Supabase public key diperlukan}`. Document `docker compose --env-file .env.production up -d --build` because `env_file` alone does not supply build interpolation. `.dockerignore` includes `.env*` and `!.env.example`. Keep the existing runtime env file and no private service key. Add `test:database` and `test:auth` scripts for the integration scripts; describe skip output precisely.

- [ ] **Step 2: Document owner setup and coordinated rollout.** README gives clean-install versus upgrade paths, backup requirement, duplicate/policy audit, newest-active-event preservation, maintenance window, Supabase email/password account creation, and allowlist insert with a UUID variable chosen in the dashboard. Example provisioning SQL:

```sql
INSERT INTO public.admin_users(user_id)
SELECT id FROM auth.users WHERE email = 'admin@example.gov.my'
ON CONFLICT (user_id) DO NOTHING;
```

The address is an example, not a seeded account. Verify exactly one matching real account before provisioning. Remove documented default PIN and any claim that Wallet integrations, Supabase Realtime subscriptions, persistent winners, or actual physical-presence verification exist. Update TODO and CHANGELOG with completed local changes and separate external setup/unverified checks. Include rollback instructions restoring a backed-up database and matching prior app only in a controlled maintenance window; never reopen public attendance access as a quick fix.

- [ ] **Step 3: Run final local checks once after all changes.**

```powershell
node --test tests/unit/*.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js app lib hooks types proxy.ts scripts tests next.config.ts
node node_modules/next/dist/bin/next build
git diff --check
git status --short
```

Use non-secret placeholder public configuration only for a clearly labeled build-only check if real config is unavailable; do not claim live connectivity. If `next/font/google` blocks build due to network, follow command escalation requirements first, then report any remaining limitation. Fix observed issues using the systematic-debugging skill; rerun only affected checks plus final changed surfaces. Do not make unrelated style changes merely to tidy existing code.

- [ ] **Step 4: Run integration checks when the disposable environment is configured.**

```powershell
node scripts/test-database.mjs
node scripts/test-session-concurrency.mjs
node scripts/test-auth.mjs
```

Verify policy audit, anonymous/non-admin/admin behavior, repeatable migration, legacy record preservation, simultaneous transitions, rollback, and auth expiry/logout. Confirm no public frontend issues direct attendance reads, no PIN/cookie grant code remains, and no secrets appear in the diff. Review the user's original staged branding diff separately to ensure it was preserved.

- [ ] **Step 5: Deliver the reviewable implementation and exact remaining setup.** Summarize code changes and actual checks, link migration/setup files, and state whether database/auth/browser checks passed or were unavailable. Application code being ready does not mean Supabase migration or production deployment has happened. Do not ask for passwords or claim deployment without evidence.

## Self-review and execution handoff

Coverage: Tasks 1 and 4 implement configuration and verified sessions; Tasks 2 and 3 enforce private data and session serialization; Task 5 preserves public registration/passports and admin tools; Task 6 covers packaging, owner setup and verification. Review Focus 1 maps to Task 4 live access checks, 2 to Tasks 2/3 registration checks, 3 to Task 2 preflight audits, 4 to Task 3 separate-connection checks, and 5 to Task 1 configuration and Task 5 polling/error behavior.

The functions and RPC argument names in this plan match across SQL and UI tasks. Unknown policies and normalized duplicate data deliberately stop migration for owner resolution, protecting existing records. Live checks are explicitly separate from unit/build checks. No live credentials were inspected during planning.

Recommended execution: **Native (inline)**. The database RPC contracts and UI adaptations are tightly coupled, and one implementer can keep them consistent without repeated context handoffs. An independent review can follow implementation if the user authorizes delegation.

Status: Written plan awaiting user review and execution-method selection. Application implementation has not started.
