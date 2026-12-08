# Server authentication audit

Audited 3 December 2026. This inventory covers repository routes and the Supabase API defined by `supabase/schema.sql`. It does not attest to migrations deployed on a hosted database.

## Admin routes

| Route | Server check | Result |
| --- | --- | --- |
| `/admin` | Page calls `requireAdmin()` | Added page guard |
| `/admin/peserta` | Page calls `requireAdmin()` | Added page guard |
| `/admin/sesi-baru` | Page calls `requireAdmin()` | Added page guard |
| `/admin/tentatif` | Page calls `requireAdmin()` | Added page guard |
| `/admin/imbas` | Page calls `requireAdmin()` | Added page guard |
| `/admin/cabutan` | Page calls `requireAdmin()` | Added page guard |
| `/admin/cabutan/paparan` | Page calls `requireAdmin()` | Added page guard |
| `/admin/audit` | Page calls `requireAdmin()` before loading audit records | Already guarded |
| `/admin/login` | Public login form; submits to server login API | Intentionally public |

`requireAdmin()` calls Supabase Auth `getUser()` and queries `admin_users` for that verified user. Missing identity, Auth errors, missing membership, query errors and timeouts deny access. It now rejects Auth errors even if a user object accompanies the error. The protected layout also retains its guard. Proxy verifies claims and refreshes cookies; it is not the sole authorization boundary. No browser flag or legacy cookie grants admin access.

Five client page implementations were moved into adjacent `page-client.tsx` files so their page entry points can authenticate on the server. Two existing server pages gained the same check. Layout-only authorization was insufficient for checking membership on each page navigation because layouts can be reused.

## Next.js API endpoints

There are four explicit route-handler files and no Pages Router APIs or Server Actions. The cookie-only authentication update added the data gateway, server logout and server realtime bridge; see [authentication security](authentication-security.md).

| Method and endpoint | Server check | Result |
| --- | --- | --- |
| `POST /api/admin/login` | `signInWithPassword()`, matching user/session identity, then `admin_users` membership | Already verified on server |
| `POST /api/admin/logout` | Same-origin request; server-side session revocation and HttpOnly cookie clearing | Added for cookie-only sessions |
| `/api/data/[...path]` | Allowlisted methods/tables/RPCs; private operations require `getUser()`, confirmed email and admin membership; mutations require same origin | Added; public operations remain anonymous |
| `GET`, `POST /api/admin/draw-sync` | Verified identity, confirmed email and admin membership; POST also checks origin and validates message | Added; browser never receives Realtime auth tokens |

The login endpoint must accept unauthenticated requests to establish a session. It publishes cookies only after password, confirmed-email and membership checks succeed; denied, failed and timed-out checks publish no session cookies. It also validates input and checks submitted Origin. Login/logout support POST; the data gateway supports GET/HEAD/POST/PATCH/DELETE and the realtime bridge supports GET/POST.

## Supabase RPC endpoints

These are API endpoints too, even when invoked directly from browser code. All paths below start with `/rest/v1/rpc/`. Database functions enforce authorization independently of the admin UI.

| Endpoint | Server authorization |
| --- | --- |
| `admin_check_in_participant` | `is_admin()` |
| `create_event` | `is_admin()` |
| `create_event_with_seating` | Delegates to guarded `create_event` and `set_event_seating` |
| `draw_cabutan_winner` | Delegates to guarded `perform_cabutan_draw` |
| `draw_main_prize` | `is_admin()` |
| `draw_simple_winner` | `is_admin()` |
| `preregister_participants` | `is_admin()` |
| `resolve_main_prize` | `is_admin()` |
| `set_active_event` | `is_admin()` |
| `set_draw_total` | `is_admin()` |
| `set_event_seating` | `is_admin()` |
| `set_lucky_draw_exclusion` | `is_admin()` |
| `set_participant_draw_exclusion` | `is_admin()` |
| `update_event_details` | `is_admin()` |
| `update_event_with_seating` | Delegates to guarded `set_event_seating` and `update_event_details` |
| `update_preregistered_participant` | `is_admin()` |
| `is_admin` | Authenticated callers can test their own `auth.uid()` membership; non-admins receive false |
| `check_in_participant` | Intentionally public; session code and preregistered identity checked in database |
| `get_passport` | Intentionally public; requires matching passport bearer token |
| `get_attendance_count` | Intentionally public aggregate count |

The 16 private RPCs are granted to `authenticated` and check actual admin membership, rather than trusting the authenticated role alone. A catalog-driven regression test invokes every exposed private RPC as both anonymous and non-admin and requires permission denied (`42501`). It also rejects any newly anonymous-callable function outside the public allowlist. Internal helpers, triggers and obsolete `register_attendance` overloads lack API-role execute grants.

## Supabase table endpoints

| `/rest/v1/` endpoint | Access defined in schema |
| --- | --- |
| `perhimpunan` | Public SELECT; direct API writes revoked |
| `atur_cara` | Public SELECT; admin membership required by RLS for INSERT, UPDATE and DELETE |
| `admin_users` | Authenticated users can SELECT their own membership; direct API writes revoked |
| `kehadiran_peserta` | Admin SELECT through RLS; direct API writes revoked |
| `pendaftaran_peserta` | Admin SELECT through RLS; direct API writes revoked |
| `cabutan_pemenang` | Admin SELECT through RLS; direct API writes revoked |
| `cabutan_permohonan` | API roles have no direct table access |
| `audit_trail` | Admin SELECT through RLS; direct API writes revoked; mutation rejected |

Realtime cabutan broadcast send/receive policies also require `is_admin()`. Supabase-managed Auth endpoints are SDK infrastructure, not additional project route handlers.

## Verification

Regression tests cover all eight page entry points rejecting access before returning UI, shared guard failures and admin success, login cookie publication and failure handling, and all exposed private RPCs rejecting anonymous and non-admin callers. Existing database tests cover RLS, revoked membership and public token workflows. `scripts/test-auth.mjs` includes all eight protected routes for optional live checks with `TEST_APP_URL`; hosted tests additionally require disposable test account settings.

The initial route audit passed all 248 tests. The subsequent cookie-only auth update passed the expanded 261-test suite and two additional cookie-policy regressions, with production build/TypeScript validation and 24 production HTTP checks against a temporary local server. ESLint reported zero errors and one existing missing-effect-dependency warning in `hooks/use-simple-draw.ts:112`. Windows tests/builds ran outside the sandbox because of the confirmed SWC path-access restriction. Hosted checks were limited to read-only Auth settings and aggregate password metadata; no live test-account login/signup was performed.
