# Database queries and row-level security

Audited 4 December 2026. [Complete machine-readable inventory](database-query-inventory.json) records every discovered database-entry call with its source location, argument expression and bindings, plus the SQL file/routine index. The application and maintenance entry points are listed below.

## Query audit

Reviewed 34 application entry/filter calls (33 Supabase table/RPC calls and one validated PostgREST OR filter), 61 maintenance entry calls, 560 test-harness calls, and all 28 SQL files. The SQL index records 352 statement-start lines, including routine bodies; it is a location index, not a SQL-parser-derived count of distinct statements. Dependency code, generated build output and historical prose examples are outside the executable-query inventory.

**No SQL constructed from untrusted values was found, so no unsafe query required conversion.**

- Application `.from()`, `.eq()`, `.insert()`, `.update()` and `.rpc()` operations send structured values through Supabase/PostgREST; they do not concatenate user text into SQL. The server data gateway forwards only allowlisted table/RPC paths and preserves database RLS.
- `scripts/test-session-concurrency.mjs` uses `$1`, `$2`, etc. with separate argument arrays for changing values. Its static transaction/role statements contain no user input.
- `scripts/test-database.mjs` executes reviewed repository SQL files selected from a fixed filename list, not user-supplied SQL. This script is guarded to require an explicitly disposable test database.
- `lib/audit-trail.ts` interpolates a PostgREST filter, not SQL. Both interpolated fields must match the complete timestamp/UUID grammar and the timestamp must parse; arbitrary filter expressions are rejected. Existing regression tests verify this behavior.
- Deployed application SQL functions use typed parameters and static SQL. Catalog inspection found no dynamic `EXECUTE` in their runtime bodies. Migration/verification dynamic identifiers come from fixed lists/catalogs and use PostgreSQL `format('%I', identifier)` quoting. They cannot be replaced by value placeholders because they are SQL identifiers, not user data.
- Interpolated identifiers/types in embedded test fixtures are fixed harness choices, not external inputs. The inventory retains these separately rather than incorrectly classifying them as production injection vulnerabilities.

SQL-shaped strings containing quotes, `OR true` and `DROP TABLE` were tested as bound values: a session title remained literal data, invalid passport lookup returned null, check-in rejected a nonexistent injected session code, and the tables remained intact.

## Policies and grants

Applied [the versioned policy migration](../supabase/migrations/20261204020149_explicit_table_rls.sql) to the configured hosted project `gxseqcypuqmbwgubloee`. Its filename matches the deployed migration version. All eight live application tables already had RLS enabled. The migration re-enables it explicitly, removes stale permissive policies for these known tables, restores the exact least-privilege grants, and gives every table an explicit policy. It changes no application rows or RPC signatures.

| Table | SELECT policy | Direct writes through API roles |
| --- | --- | --- |
| `perhimpunan` | Public event information (`anon`, `authenticated`) | Denied; use validated admin RPCs |
| `atur_cara` | Public agenda (`anon`, `authenticated`) | Admin-only INSERT/UPDATE/DELETE; UPDATE has both USING and WITH CHECK |
| `admin_users` | Authenticated user can read only their own membership | Denied; no self-enrollment |
| `kehadiran_peserta` | Current admin membership required | Denied; use validated check-in/admin RPCs |
| `pendaftaran_peserta` | Current admin membership required | Denied; use validated preregistration RPCs |
| `cabutan_pemenang` | Current admin membership required | Denied; use validated draw RPCs |
| `audit_trail` | Current admin membership required | Denied; audit triggers retain append-only enforcement |
| `cabutan_permohonan` | Explicit restrictive denial for both API roles | Denied; internal owner-run RPCs only |
| Optional `atur_cara_import_backups` | Explicit restrictive denial for both API roles | Denied; owner-only recovery snapshot |

The optional backup table is not present on the live project. Both the migration (when it exists) and the historical agenda-import seed (when creating it) now enforce its RLS and explicit denial. The import's session-local temporary `poster_agenda` table is not an exposed/persistent application table.

The canonical policies are included in `supabase/schema.sql` for fresh installs, and `supabase/verify-setup.sql` now lists every public table with RLS status and policy count, rather than hiding new tables behind a fixed verification list.

No FORCE RLS was added: validated SECURITY DEFINER RPCs intentionally run as the privileged table owner to perform controlled check-in/draw mutations without exposing direct table writes. Ordinary authenticated users do not gain access merely by possessing the `authenticated` role; the policies check current `admin_users` membership. Removing membership takes effect on the next statement. Supabase-owned Auth/Storage/Realtime internals are platform-managed and were not rewritten as application tables; the existing private draw-broadcast policies remain in place.

## Verification and remaining notices

- All 266 tests passed. The new clean-install/upgrade tests exercise disabled-RLS and over-broad-policy drift, repeatability, anonymous/non-admin/admin/removed-admin access, check-in/draw RPCs, and denial even after an accidental future internal-table grant/allow policy.
- [Rollback-only SQL checks](../supabase/tests/row-security.sql) passed against the actual hosted project using anonymous, synthetic non-member and existing admin identities. They perform no application-row mutations and are also part of the disposable-database test runner.
- Post-migration catalog verification shows RLS enabled and explicit policies on all eight live app tables (11 policies total). The optional backup policy is also tested locally.
- A focused security review found no actionable issues. ESLint reported zero errors and one preexisting hook-dependency warning in `hooks/use-simple-draw.ts:112`.
- Supabase's post-change security check completed with no missing-RLS or missing-policy findings. It still reports the deliberately exposed, validated [public SECURITY DEFINER RPCs](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) and [authenticated SECURITY DEFINER RPCs](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). Their roles/input checks and grants were reviewed; switching them wholesale to INVOKER would break the intended table privacy model.
- The provider also reports [leaked-password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), a preexisting Auth setting outside this database-policy change. No provider plan/settings were changed for that notice.

The database policy migration is live. Repository changes, the matching fresh-install schema and these reports remain uncommitted alongside the earlier authorized security work. Unrelated pending feature migrations were not deployed as part of this task.

## Application and maintenance entry points

Each entry is a source call site; repeated execution/page loops do not create new inventory entries. Full expressions, test calls and SQL-file locations are in the JSON inventory.
| Location | Entry | Table / RPC / SQL expression | Input handling |
| --- | --- | --- | --- |
| app/admin/(protected)/imbas/page-client.tsx:59 | rpc | 'admin_check_in_participant' | Supabase structured values / validated filter |
| app/admin/(protected)/imbas/page-client.tsx:62 | rpc | 'get_passport' | Supabase structured values / validated filter |
| app/admin/(protected)/imbas/page-client.tsx:76 | from | 'kehadiran_peserta' | Supabase structured values / validated filter |
| app/admin/(protected)/page-client.tsx:59 | rpc | 'set_active_event' | Supabase structured values / validated filter |
| app/admin/(protected)/peserta/page-client.tsx:71 | rpc | 'update_preregistered_participant' | Supabase structured values / validated filter |
| app/admin/(protected)/peserta/page-client.tsx:75 | rpc | 'preregister_participants' | Supabase structured values / validated filter |
| app/admin/(protected)/peserta/page-client.tsx:105 | rpc | 'preregister_participants' | Supabase structured values / validated filter |
| app/admin/(protected)/sesi-baru/page-client.tsx:36 | rpc | 'create_event_with_seating' | Supabase structured values / validated filter |
| app/admin/(protected)/tentatif/page-client.tsx:55 | from | 'perhimpunan' | Supabase structured values / validated filter |
| app/admin/(protected)/tentatif/page-client.tsx:70 | from | 'atur_cara' | Supabase structured values / validated filter |
| app/admin/(protected)/tentatif/page-client.tsx:90 | from | 'atur_cara' | Supabase structured values / validated filter |
| app/admin/(protected)/tentatif/page-client.tsx:111 | from | 'atur_cara' | Supabase structured values / validated filter |
| app/atur-cara/page.tsx:55 | from | 'perhimpunan' | Supabase structured values / validated filter |
| app/atur-cara/page.tsx:69 | from | 'atur_cara' | Supabase structured values / validated filter |
| app/daftar/page.tsx:43 | rpc | 'get_passport' | Supabase structured values / validated filter |
| app/pasport/[token]/page.tsx:48 | rpc | 'get_passport' | Supabase structured values / validated filter |
| components/participant-draw-exclusions.tsx:24 | rpc | 'set_lucky_draw_exclusion' | Supabase structured values / validated filter |
| components/registration-form.tsx:31 | rpc | 'check_in_participant' | Supabase structured values / validated filter |
| components/session-editor.tsx:25 | rpc | 'update_event_with_seating' | Supabase structured values / validated filter |
| hooks/use-simple-draw.ts:52 | from | 'perhimpunan' | Supabase structured values / validated filter |
| hooks/use-simple-draw.ts:150 | rpc | 'draw_simple_winner' | Supabase structured values / validated filter |
| hooks/use-simple-draw.ts:192 | rpc | 'set_draw_total' | Supabase structured values / validated filter |
| hooks/use-simple-draw.ts:211 | rpc | 'resolve_main_prize' | Supabase structured values / validated filter |
| lib/admin-data.ts:8 | from | 'pendaftaran_peserta' | Supabase structured values / validated filter |
| lib/admin-data.ts:19 | from | 'perhimpunan' | Supabase structured values / validated filter |
| lib/admin-data.ts:29 | from | 'kehadiran_peserta' | Supabase structured values / validated filter |
| lib/admin-data.ts:47 | from | 'cabutan_pemenang' | Supabase structured values / validated filter |
| lib/admin-data.ts:65 | from | 'kehadiran_peserta' | Supabase structured values / validated filter |
| lib/assembly.ts:6 | from | 'perhimpunan' | Supabase structured values / validated filter |
| lib/assembly.ts:16 | rpc | 'get_attendance_count' | Supabase structured values / validated filter |
| lib/audit-trail.ts:19 | from | 'audit_trail' | Supabase structured values / validated filter |
| lib/audit-trail.ts:28 | or | `occurred_at.lt.${time},and(occurred_at.eq.${time},id.lt.${id})` | Supabase structured values / validated filter |
| lib/auth/login.ts:25 | from | 'admin_users' | Supabase structured values / validated filter |
| lib/auth/session.ts:11 | from | 'admin_users' | Supabase structured values / validated filter |
| scripts/test-auth.mjs:32 | rpc | 'is_admin' | Supabase structured values / validated filter |
| scripts/test-auth.mjs:35 | from | 'admin_users' | Supabase structured values / validated filter |
| scripts/test-auth.mjs:39 | rpc | 'is_admin' | Supabase structured values / validated filter |
| scripts/test-database.mjs:12 | query | await readFile(new URL(`../supabase/tests/${file}`, import.meta.url),'utf8') | Repository SQL file or trusted fixture expression |
| scripts/test-database.mjs:16 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:22 | query | 'BEGIN' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:23 | query | 'SET LOCAL ROLE authenticated' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:24 | query | "SELECT set_config('request.jwt.claim.sub',$1,true)" | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:29 | query | 'SELECT public.set_active_event($1)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:30 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:31 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:36 | query | 'SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:44 | query | 'SELECT id FROM public.perhimpunan WHERE status_aktif' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:45 | query | 'INSERT INTO auth.users(id,email) VALUES ($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:46 | query | 'INSERT INTO public.admin_users(user_id) VALUES ($1)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:47 | query | `INSERT INTO public.perhimpunan(id,tajuk,tarikh,masa_mula,lokasi,kod_sesi,status_aktif) VALUES ($1,'Concurrency A',current_date,'08:30','Hall',$3,false),($2,'Concurrency B',current_date,'08:30','Hall',$4,false)` | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:50 | query | 'SELECT count(*)::int AS n FROM public.perhimpunan WHERE status_aktif' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:54 | query | `INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp,bahagian_unit) VALUES ($1,'RACE OFFICER','001231140001','Unit'),($1,'PARALLEL A','001231140002','Unit'),($1,'PARALLEL B','001231140003','Unit')` | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:56 | query | 'BEGIN' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:57 | query | 'SET LOCAL ROLE anon' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:58 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:60 | query | 'SELECT pg_backend_pid() AS pid' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:61 | query | 'SELECT public.set_active_event(null)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:63 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:66 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:67 | query | 'SELECT count(*)::int AS n FROM public.kehadiran_peserta WHERE perhimpunan_id=$1' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:68 | query | 'SET ROLE anon' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:69 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:70 | query | 'RESET ROLE' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:74 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:75 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:77 | query | 'SELECT no_pasport FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 ORDER BY no_pasport' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:82 | query | 'SELECT public.set_event_seating($1,1,4)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:83 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:84 | query | `INSERT INTO public.pendaftaran_peserta(perhimpunan_id,nama_pegawai,no_kp) VALUES ($1,'FINAL SEAT A','001231140004'),($1,'FINAL SEAT B','001231140005')` | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:86 | query | 'BEGIN; SET LOCAL ROLE anon' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:87 | query | 'SELECT public.check_in_participant($1,$2) AS token' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:88 | query | 'BEGIN; SET LOCAL ROLE anon' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:89 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:92 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:95 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:96 | query | 'SELECT no_meja,count(*)::int AS n FROM public.kehadiran_peserta WHERE perhimpunan_id=$1 GROUP BY no_meja' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:98 | query | 'SELECT public.check_in_participant($1,$2) AS token' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:102 | query | 'SELECT public.set_event_seating($1,1,5)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:103 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:104 | query | 'BEGIN; SET LOCAL ROLE anon' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:105 | query | 'SELECT public.check_in_participant($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:107 | query | 'SELECT public.set_event_seating($1,1,4)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:110 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:113 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:114 | query | 'SELECT peserta_semeja FROM public.perhimpunan WHERE id=$1' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:117 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:119 | query | 'ROLLBACK' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:120 | query | 'RESET ROLE' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:121 | query | 'BEGIN' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:123 | query | 'UPDATE public.perhimpunan SET status_aktif=false WHERE status_aktif' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:124 | query | 'DELETE FROM public.perhimpunan WHERE id IN ($1,$2)' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:125 | query | 'DELETE FROM auth.users WHERE id=$1' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:126 | query | 'UPDATE public.perhimpunan SET status_aktif=true WHERE id=$1' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:127 | query | 'COMMIT' | Static SQL / $n bindings |
| scripts/test-session-concurrency.mjs:128 | query | 'ROLLBACK' | Static SQL / $n bindings |

