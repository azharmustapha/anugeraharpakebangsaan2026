# Main prize selection and redraw implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task. Steps use checkbox syntax for tracking.

**Goal:** Let the operator select any main prize from 10 to 1 and redraw an absent winner for that same prize.

**Architecture:** Preserve every draw attempt. Store a prize number and winner status on each result, with server transactions enforcing one current winner per prize. Existing ordinary draws retain Slot 1 164–86 and Slot 2 85–11. Continue the private live channel and polling recovery for both screens.

**Tech stack:** Existing Next.js 16.3.6, React 19, TypeScript, Supabase/Postgres; no new dependency.

**Spec:** User requests in this chat: separate prize buttons 10–1, redraw when a main-prize winner is absent, White & Denim theme retained.

## Operator flow and visual design

Show ten large buttons numbered 10 through 1 on the tablet. Each displays available, awaiting confirmation, or completed. The selected prize has a strong denim outline; completed prizes show a check. The central action names its prize, for example “Cabut hadiah 10”. Keep the rolling number and participant name prominent, with quiet supporting statistics and history. Use the existing denim #234d77, ink #142d45, blue #587ea3, pale blue #d8e4ed, and white #ffffff; retain the existing fonts.

After rolling, offer “Sahkan pemenang” and “Tiada / Cabut semula”. Confirming marks the prize completed. Redrawing records the original winner as absent and draws another eligible participant for the selected prize. The absent participant remains excluded from later draws. Confirmation is required before selecting another main prize; completed prizes cannot be overwritten. Ordinary draws keep their existing single-button flow. On the projector, show the selected prize and result with confirmation/absence status, while keeping operator controls on the tablet.

Implementation choice: allow any uncompleted main prize to be selected once the ordinary slots are complete. Historical saved winners remain valid and receive their existing sequential prize assignments; nothing is deleted.

## Global constraints

- Server selects winners, keeps idempotent request IDs, and checks admin access.
- Maintain audit history, exclusions, saved candidate snapshots, and recovery after timeout/refresh.
- No hosted database changes or deployment as part of local implementation.

## Review focus

- Two operators must not create two active winners for one prize.
- A timeout after marking absent must recover without consuming another prize or repeating the same participant.
- Confirmed or absent results must remain resolved after reload and reconnect.
- Pending snapshots from earlier versions must remain readable.
- Projector must update status without replaying a resolved draw or shifting its prize number.

### Task 1: Persist prize identity and resolution

**Files:** `supabase/schema.sql`, `supabase/migrations/20261103051742_main_prize_confirmation_and_redraw.sql`, `types/database.ts`, `lib/cabutan-program.ts`, `lib/draw-state.ts`, `tests/database/draw-exclusions.test.mjs`, `tests/unit/cabutan-program.test.mjs`.

**Interfaces:** winner fields `nombor_hadiah` (1–164), `status_pemenang` (`menunggu`, `disahkan`, `tidak_hadir`). Preserve `draw_cabutan_winner(draw_id,event_id)` and add `draw_main_prize(draw_id,event_id,prize_number)` plus `resolve_main_prize(draw_id,event_id,attended)`.

- [x] Write failing database tests for selecting prize 3 before 10, duplicate-prize rejection, pending confirmation, absent replacement, retries, eligibility, admin access and conflicting resolutions.
- [x] Implement event-locked RPCs, backfill existing prize assignments, and retain absent attempts in history. Ordinary draws resolve automatically; main draws await confirmation. New main-prize requests block until the prior pending result is resolved.
- [x] Add grouping tests proving that absent attempts do not shift slots or consume a main prize and explicit prize numbers override chronological inference.
- [x] Run targeted unit and database tests; require zero failures for clean install and migration upgrade.

### Task 2: Tablet controls and projector state

**Files:** `app/admin/(protected)/cabutan/page.tsx`, its `cabutan.css`, `components/cabutan-projector.tsx`, `components/cabutan-projector.css`, `lib/draw-sync.ts`, and sync tests.

- [x] Add ten responsive prize buttons with selected, pending and completed states, the named draw action, confirmation and redraw actions, and readable history status.
- [x] Preserve pending requests and the selected prize on recovery. Refresh server state before drawing/resolving and keep actions disabled during requests.
- [x] Extend live synchronization to status updates; reconcile resolution changes through polling if a message is lost. Keep the shared rolling timeline and never roll merely because a status changed.
- [x] Verify with two fixture browser tabs: arbitrary prize selection, absent/redraw for the same prize, confirmation, refresh recovery, blocked completed buttons, and phone/tablet layouts.

### Task 3: Final verification and documentation

**Files:** `README.md` and the plan checklist.

- [x] Document selecting, confirming and redrawing main prizes plus both migrations required on existing databases.
- [x] Run `npm test`, lint, and the production build. Review the diff and remove temporary fixture routes/artifacts.
- [x] Request an independent review of concurrency, retries and live synchronization; address important findings.

## Execution ledger

- User approved inline execution in the current checkout. Existing uncommitted cabutan fixes are retained. No commit or hosted deployment requested.
- Task 1: complete. Mapping, explicit prize identity, pending-prize persistence and resolution synchronization tests observed RED then GREEN. Clean-install and upgrade database flows pass (10 tests). Absent participants remain excluded; confirmed prizes cannot be changed.
- Task 2: browser fixture verification passed for selecting prize 3 before 10, reload during confirmation, absent redraw staying on 3 with a different participant, synchronized labels/status, confirmed-button lock, retained absence history, and no horizontal overflow at 390px. Tablet/mobile screenshots visually inspected.
- Plan detail: main-prize wrappers share an internal RPC helper, preserving the existing two-argument draw API. Legacy winners without explicit fields retain their chronological assignment.

- Final review: two important recovery findings fixed. Awaiting prizes are pinned on load/poll and before resolution; confirmed main-prize recoveries restore status without rolling again. Browser fault injection verified lost draw response (same ID/prize, no extra row), lost absence response (same prize after polling and refresh), and confirmed recovery (no new draw).
- Final verification: `npm test` 199/199 passed, production build passed, lint has zero errors and one existing unused-variable warning in `tests/unit/passport-card.test.mjs`. `git diff --check` passed. Temporary fixture routes, images and CLI artifacts removed.
- Changes remain local and uncommitted. Both migrations are documented in README; no hosted database write or deployment was performed.
