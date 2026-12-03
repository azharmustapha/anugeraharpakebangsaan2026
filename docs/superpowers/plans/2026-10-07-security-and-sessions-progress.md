# Execution ledger — plan: docs/superpowers/plans/2026-10-07-security-and-sessions.md

> **Rekod sejarah — sebahagian skop diganti pada 27 Oktober 2026.** Identiti, pendaftaran terbuka/pasport dan kontrak kehadiran terdahulu di bawah dikekalkan sebagai rekod pada tarikhnya. Rujuk [spesifikasi White & Denim / Kelab JPA](../specs/2026-10-27-white-denim-kelab-jpa-design.md) untuk aliran prapendaftaran, pengesahan KP, Kad Kehadiran dan roda semasa. Kawalan keselamatan/rekod lama yang masih berkenaan kekal dipelihara.


User approved plan and proceeding inline on 2026-10-07.

Ruling: Work in the existing checkout as the approved plan permits, preserving staged branding changes; no commits, pushes, or live database mutations are required for delivery. Avoid moving the user's work into a fresh checkout that omits it.
Ruling: Use this tracked ledger instead of Bash-only skill scratch scripts on Windows, keeping verification and rulings reviewable.
Pre-flight: Task 1 browser/server clients feed Tasks 4/5; use lazy browser getter everywhere and retain public environment variable names.
Pre-flight: Task 2 RPC names feed Tasks 3/5; argument names and PassportData nested shape are consistent.
Pre-flight: Task 3 event transitions feed Task 5 admin forms; null event_id closes registration.
Pre-flight: Task 4 protected route group feeds Task 5 admin edits; move first then modify.
Pre-flight: Task 6 build-time configuration matches Task 1 literal environment reads.

Task 1: complete — input/config unit tests observed fail before helpers existed, then pass; SSR helpers installed. TypeScript passed after route types regenerated.
Task 2: complete — PostgreSQL embedded tests pass for RLS, public functions, membership, private attendance, duplicate non-disclosure, legacy token lookup, repeatable migration and clean install.
Task 3: complete (local) — embedded rollback/invariant checks pass; multi-connection script provided and explicitly skipped without test database.
Task 4: complete (local) — access decision tests pass; server and RLS guards installed; anonymous/forged-cookie HTTP checks passed. Live credentials, expiry and refresh remain unverified.
Task 5: complete — 16 unit checks pass, public RPC clients and polling installed, active-event QR and CSV implemented; mobile camera/native sharing require target-device verification.
Task 6: complete (local) — independent review fixes applied; 24 tests, scoped ESLint, TypeScript, final production build and anonymous/forged-cookie HTTP checks passed. External checks remain explicitly skipped.

Ruling: Add dev-only PGlite to run the actual PostgreSQL migration and RLS locally rather than relying exclusively on skipped external checks; it cannot prove cross-connection locking or Supabase Auth integration.
Ruling: Use paginated attendance loading for reporting and draw snapshots, since the default API cap would otherwise silently omit attendees. Added passing behavioral tests for more than 1,000 records and failed subsequent pages.
Ruling: Remove only stale generated .next/dev/types/validator.ts after moving route files, and regenerate types with next typegen. No source/config files were deleted for this check.
Ruling: User's branding commit occurred during implementation; preserve it and review current files plus untracked additions instead of assuming the original HEAD diff includes the entire change.
Ruling: Avoid process.exit after fetch in auth smoke script; forced termination triggers a Windows Node/libuv handle assertion. Natural completion preserves the actual test result.

Final review: independent reviewer found attendance offset duplication during concurrent registration and Node 20 lacking the WebSocket required by installed Supabase. Fixed with UUID keyset pagination (regression observed fail, then pass) and Node 24 Docker base. Session fetch errors now clear after recovery without clearing mutation errors.
Dependency follow-up: Next.js and eslint-config-next patched to 16.3.6; compatible Sharp patched to 0.35.5. npm audit still reports high-severity transitive advisories (braces/source-map-js and dependency chains), with no available fix for most current ranges. No force/major upgrade performed.
Verification: 24 local unit/PostgreSQL tests passed; scoped ESLint passed; production build with Next 16.3.6 passed. Final Sharp-patched build/HTTP smoke recheck follows. Real database concurrency, live Supabase auth/refresh, Docker execution and mobile device behavior remain unverified.

Final verification: Sharp 0.35.5 production build passed and port 3101 HTTP guard checks passed; live credentials and multi-connection tests reported SKIPPED. No deployment or live database changes performed.
