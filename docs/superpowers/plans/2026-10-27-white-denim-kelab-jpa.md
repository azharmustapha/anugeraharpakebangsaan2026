# White & Denim Kelab JPA Implementation Plan

> **For agentic workers:** Use the parallel-agent workflow for disjoint SQL, visual identity and wheel files; root implements registration/admin integration, documentation and verifies the integrated result.

**Goal:** Replace the airline identity throughout every existing route, introduce preregistration and IC check-in, and persist server-selected wheel winners.

**Architecture:** Preserve the Next.js/Supabase platform, legacy attendance and tokens. A private preregistration table feeds atomic attendance RPCs; public check-in returns a token only. Server-side draw selection is visualized by a deterministic wheel animation.

**Tech Stack:** Next.js 16.3.6, React 19, TypeScript, Tailwind 4, Supabase SSR, PostgreSQL/PGlite, existing PNG/PDF/QR libraries.

**Spec:** `docs/superpowers/specs/2026-10-27-white-denim-kelab-jpa-design.md`, approved in chat on 27 October 2026, including all existing pages.

## Global constraints

- Malay UI, White & Denim palette, organizer Kelab JPA, all existing URLs retained; `/kad/[token]` added.
- Private IC numbers are 12-digit strings, unique per event; never in public card/URL/storage/standard CSV.
- Pre-registered does not mean attended. Attendance count, numbers and wheel candidates are attendance only.
- Preserve legacy rows, tokens, numbers and winners. No live mutations, secrets, deployment or commits required.
- Keep single-active-session invariant, admin allowlist and RLS. Public registration RPC disabled.
- No new runtime libraries required; render wheel with SVG/CSS, reuse PNG/PDF libraries.
- Work in the current checkout on `codex/white-denim-kelab-jpa`; preserve the approved draft. User explicitly authorized development; no second design gate.

## Review focus

1. Repeated/concurrent self/admin check-in must return the same token without renumbering.
2. Names may match; ICs with leading zeros and formatted hyphens must normalize correctly.
3. Public callers must not enumerate preregistrants or retrieve full IC/email from cards.
4. Wheel retries and two admin browsers must not choose another winner for one request.
5. Migration reruns and legacy schema tests must preserve prior attendance while new clean installs disable open registration.

## Task 1: Database boundary (SQL agent)

Files: new `supabase/migrations/202610270001_white_denim_preregistration.sql`, append to `supabase/schema.sql`, new `tests/database/preregistration.test.mjs`; adjust clean-install assertions only where changed contracts require it.

Contracts:
- `pendaftaran_peserta`: id, perhimpunan_id, nama_pegawai, no_kp, bahagian_unit, emel, didaftar_oleh, dicipta_pada. Admin SELECT only; writes through RPC.
- `kehadiran_peserta`: nullable pendaftaran_id UNIQUE FK, kaedah_pengesahan, disahkan_oleh. Existing rows remain attended.
- `preregister_participants(event_id uuid, participants jsonb) returns integer`, rows `{nama_pegawai,no_kp,bahagian_unit,emel}`; validate whole batch, reject duplicates atomically; authenticated admin only.
- `update_preregistered_participant(registration_id uuid, officer_name text, identity_number text, division text, email_address text) returns void`; admin, forbid identity change after attendance.
- `check_in_participant(session_code text, identity_number text) returns text`; anon/authenticated, normalize IC, verify active event, idempotent token, no direct participant data.
- `admin_check_in_participant(event_id uuid, identity_number text) returns text`; admin only, active event, audit admin identity.
- `draw_cabutan_winner(draw_id uuid, event_id uuid) returns jsonb` shaped `{winner:CabutanPemenang,candidates:[{id,no_pasport}]}`; lock event, idempotent saved request snapshot, attendance numbers >5 and not won. Disable old client-selected save RPC.
- `update_event_details(event_id uuid,event_title text,event_theme text,event_date date,start_time text,venue text) returns void`; admin, metadata only. `penganjur` defaults Kelab JPA for new rows; legacy rows marked as historical organizer. New `create_event` sets Kelab JPA and default theme White & Denim.

- [x] Write behavioral PGlite tests, observe failures, implement migration and repeatable schema append.
- [x] Verify new/legacy attendance, IC validation, permission boundaries, atomic batches, same-name registrations, retries, exclusion and stored wheel snapshot.

## Task 2: Shared identity and existing public surfaces (visual agent)

Files owned: app/globals.css, app/layout.tsx, app/page.tsx, app/atur-cara/page.tsx, app/tayangan/page.tsx, components/site-navbar.tsx, site-footer.tsx, brand-logo.tsx, event-theme.tsx, assembly-display.tsx, assembly-display.module.css, passport-card.tsx, admin-passport-dialog.tsx, lib/passport-image.ts, lib/passport-pdf.ts, lib/event-theme.ts and corresponding image/PDF/theme tests.

- [x] Apply approved mockup palette/typography/denim stitching, text wordmark, all public presentation states and full-screen display.
- [x] Replace boarding pass with Kad Kehadiran/No. Peserta, QR canonical `/kad/TOKEN`, legacy route compatibility, no old folder link.
- [x] Retain real PNG/PDF downloads and clickable PDF QR. Update meaningful export tests before changing behavior.

## Task 3: Wheel (wheel agent)

Files owned: app/admin/(protected)/cabutan/page.tsx and cabutan.css; new lib/wheel.ts and tests/unit/wheel.test.mjs.

- [x] Write failing tests for equal sector geometry and winner landing angle including large candidate counts.
- [x] Call Task 1 draw RPC; animate exact returned snapshot to stored winner; no client random winner.
- [x] Persist pending draw ID per event before RPC, retry same ID after timeout/refresh, disable another spin until resolved. No unrelated sensitive fields in storage.
- [x] Handle fullscreen/history/reduced motion/empty/error states and every sector for actual candidates with readable selective labels.

## Task 4: Registration/admin integration (root)

Files: types/database.ts, new lib/preregistration.ts + tests/unit/preregistration.test.mjs, components/registration-form.tsx, app/daftar/page.tsx, app/kad/[token]/page.tsx, existing passport page, new admin/peserta page, admin/imbas, admin dashboard, admin/sesi-baru and login/tentatif theme adjustments. Extend lib/admin-data.ts with paginated `loadPreregistrations`.

- [x] Test IC normalization, CSV quotes/duplicates and QR token extraction, then implement helpers.
- [x] Public form only accepts IC and calls check-in RPC; saved-card storage compatible, card uses canonical URL.
- [x] Admin preregistration single/edit/CSV preview/import, counts and separate statuses, masked IC display; CSV preserves leading zeros and never exports full IC by default.
- [x] Admin IC preview/confirmation and QR scanner; metadata editor, new session defaults and dashboard navigation/counts.

## Task 5: Documentation and complete verification (root)

- [x] Rewrite current README/TODO, append changelog; update migration/card/email/load-testing docs and scripts for current contracts. Mark old plans/specs historical with forward links.
- [x] Run all unit/PGlite tests, TypeScript, ESLint and production build; inspect public/admin route guards and browser layouts with synthetic data only.
- [x] Fresh whole-change review, fix material findings, rerun affected checks. Deliver migration/setup instructions; distinguish local readiness from live database rollout.

## Progress / rulings

- Approved design; root coordinates disjoint parallel domains using `dispatching-parallel-agents`, not the inline executor's implementer-per-task restrictions.
- Baseline unit/PGlite, TypeScript and ESLint passed during preceding study; initial worktree contained only the approved untracked spec.
- No worktree created: current checkout and dependencies reused on a feature branch. No changes to master or remote are being committed.

## Rekod pelaksanaan akhir — 27 Oktober 2026

- Task 1 complete: migrasi baharu, skema setara, 44 kes PGlite database. Sesi demo baharu KJPA-DEMO/Kelab JPA/White & Denim; rekod sejarah upgrade tidak ditulis semula.
- Task 2 complete: permukaan awam, shared shell, ikon SVG, Kad Kehadiran, PNG/PDF dan QR kanonik. Ikon Meta yang sebelumnya aktif diganti.
- Task 3 complete: sektor roda sama besar, snapshot server, penunjuk tepat, sejarah, fullscreen, reduced motion dan pemulihan ID pending.
- Task 4 complete: borang KP sahaja, prapendaftaran/import/edit, status jemputan, laporan tanpa KP, kaunter urus setia dan editor metadata. Carian KP admin memadankan senarai persendirian dalam memori supaya KP tidak dimasukkan ke query URL.
- Task 5 complete (tempatan): README/TODO/CHANGELOG, semua panduan berkaitan, panduan operasi baharu, notis sejarah, skrip integrasi dan kontrak dikemas kini.
- Semakan bebas: tiada isu P1/P2 pada aliran/akses/data. Seed lama dibetulkan dan diuji RED→GREEN.
- Ujian penuh: `node --test --test-reporter=spec tests/unit/*.test.mjs tests/database/*.test.mjs` — 141 lulus, 0 gagal, 0 skipped.
- TypeScript, ESLint penuh dan production build lulus. Next.js/SWC memerlukan execution luar sandbox pada hos Windows ini kerana canonicalization path ditolak dalam sandbox; konfigurasi projek tidak dilonggarkan.
- Browser aplikasi sebenar dengan fixture HTTP tempatan sahaja: login admin, semua 6 laluan admin menolak anonymous, input/edit/import CSV, laporan tanpa KP, pengesahan kendiri/kaunter berulang, kad/QR, muat turun PNG/PDF, editor sesi, mobile semua laluan serta fullscreen tayangan diperiksa.
- Roda browser: fixture menyimpan pemenang kemudian mensimulasikan respons hilang; refresh memulihkan pending ID dan retry menghantar ID sama, mengumumkan pemenang asal serta membuang pending ID selepas selesai.
- Had: Supabase Auth sebenar/refresh, migrasi live, concurrency beberapa sambungan PostgreSQL sebenar, kamera/perkongsian native telefon, Docker dan kapasiti 100–400 belum disahkan. Tiada deployment, commit atau push.
- Ruling: nama teknikal `token_pasport`, `no_pasport`, helper/file passport dan laluan `/pasport/` kekal untuk keserasian; label semasa Kad Kehadiran/No. Peserta.
- Ruling: edit nama/unit selepas hadir membetulkan prapendaftaran; snapshot hadir asal tidak ditulis semula. Panduan operasi menerangkan proses pembetulan rekod oleh pemilik data.
- Ruling: cabutan yang ditolak ketika sesi tertutup mengekalkan pending ID secara konservatif. Aktifkan semula sesi yang betul dan sambung ID sama; jangan padam storan untuk memaksa keputusan baharu.

## Penambahbaikan halaman utama — susulan pengguna

- [x] Rombak `app/page.tsx` dengan CSS module: tajuk sesi, kad majlis/aksen label kain, butiran majlis, panel putih pengesahan, kad tersimpan, pautan atur cara dan tiga langkah. Tambah pautan pantas pengesahan/kad untuk telefon.
- [x] Varian visual `appearance="home"` pada borang dikongsi; logik pengesahan dan kontrak data tidak berubah. README, CHANGELOG dan spesifikasi reka bentuk dikemas kini.
- [x] TypeScript, ESLint bagi dua fail TSX yang diubah dan production build lulus. Perubahan visual ini tidak menambah ujian yang meniru JSX/CSS.
- [x] Browser dengan data sintetik: KP tidak sah memaparkan ralat, KP sah membuka kad sedia ada, kembali ke utama memaparkan pintasan kad. Lebar 320/390/768/1024/1440 diperiksa tanpa limpahan mendatar; tangkapan desktop, telefon, tablet dan kad tersimpan disemak.
