# Cabutan Aspirasi JPA 2026 Implementation Plan

**Goal:** Apply the supplied cabutan concept to the tablet wheel and a separate main display.

**Reference:** KONSEP CABUTAN BERTUAH MAJLIS ASPIRASI JPA 2026.docx supplied by the user. Its sample is a five-column, fifteen-row board of numbered winner capsules.

**Architecture:** Keep the existing authenticated, server-selected, idempotent draw. Derive display positions and presenter guidance from chronological saved winners. A separate authenticated projector route polls saved results; the operator keeps the wheel. No database migration or additional dependency is needed.

**Implementation choices:** Follow presenters in document order; the first seven account for slot 1 and the next seven for slot 2. Each click draws one number. Presenter quotas are operational guidance derived from history, not server-enforced allocations. Existing winners count towards the programme. Main-display slot changes and intermissions are controlled on the main display, so the programme can pause for performances.

**Visual direction:** Keep White & Denim: ink #142d45, denim #234d77, blue #587ea3, pale blue #d8e4ed, white #ffffff. Use the existing sans-serif for legible participant numbers, with the established serif for ceremony titles. The main display prioritizes the 75 numbered capsules, matching the attachment's structure rather than its unrelated event branding.

- [x] Test and implement chronological grouping, 75/75/10 boundaries, all presenter quotas, empty boards, padded numbers and retries at programme completion in `lib/cabutan-program.ts` and `tests/unit/cabutan-program.test.mjs`.
- [x] Add tablet programme guidance, idle history refresh, main-display link and completed-programme guard to `app/admin/(protected)/cabutan/page.tsx` and its CSS. Preserve pending-draw recovery and existing eligibility.
- [x] Add `app/admin/(protected)/cabutan/paparan/page.tsx`, a focused projector component and route-scoped styles. Provide two 75-number grids, individual grand-prize display, manual intermission, fullscreen, polling cleanup and visible stale-data errors.
- [x] Verify unit/database suite, lint, production build and browser layouts at desktop/tablet/mobile sizes. Review the complete diff and document operation in README.

**Review focus:** Do not reverse historical draw order, mix slot boundaries, treat a pending retry as a new draw, announce invented placeholder winners, or clear a valid board on transient refresh failure. No public access to winner records is added.


## Verification results

- `npm test`: 146 passed, 0 failed, including five new programme tests and existing database draw authorization/idempotency tests.
- `npm run lint`: passed.
- `npm run build`: passed with the authenticated `/admin/cabutan/paparan` route; Windows sandbox canonicalization required running the build with approved process access.
- Browser fixture checks: 1920x1080, 1366x768, 1280x720, 768x1024 and 390x844; ordinary and grand-prize screens fit without horizontal overflow or clipped footer.
- Browser behavior: slot boundaries, individual grand prize with presenter, intermission/resume, retained board during offline refresh, and unauthenticated projector redirect passed.
- Final-draw recovery: simulated saving draw 160 then losing the response; refresh and retry reused the same request and winner, with new draws disabled after completion.
- Review fix: reproduced a delayed idle-history response replacing 156 saved winners with 155 after a spin. Added a refresh generation invalidated at draw start; repeating the same delayed-response scenario retained all 156 winners.
- Temporary fixture-only preview routes and extracted reference media were removed. No production database writes were made for browser checks.
## Follow-up request replacing the wheel with rolling numbers

The user requested a tablet VIP button that triggers attendee number/name rolling for exactly 2000 ms on the main screen, then reveals the saved winner. This supersedes the original wheel presentation above. Use a shared rolling machine and scheduler, preserve server-selected winners and pending IDs, and default the projector to live presentation. Poll persisted winners every 500 ms; queue unseen results chronologically, freeze each rolling candidate list, and append winners to the displayed boards only after their two-second presentation. Keep existing slot boards and grand-prize review. Only fetch attendee ID, participant number, name and unit for the projector. Existing history is a baseline and does not replay on page load. New draws automatically leave grid/intermission mode. No database migration is needed.

### Rolling verification

- Four scheduler/candidate/queue tests pass. The fake-clock test keeps the result hidden at 1999 ms, completes once at 2000 ms, and verifies cancellation stops both animation frames and reveal.
- Two-page browser simulation: tablet button triggers projector rolling; measured 2053 ms including browser scheduling, 25 valid number/name frames, correct saved winner, one server draw, and disabled tablet button during rolling.
- Review fix: queued draws now hold each revealed winner for 1500 ms before advancing. Browser catch-up test showed rolling -> winner 0101 -> rolling -> winner 0102, with the first winner visible for 1523 ms.
- Refresh during rolling and retry reused the saved draw ID; only one new winner was created.
- Main screen and tablet checked at 1920x1080, 1366x768, 1280x720, 768x1024 and 390x844. Main screen fits these viewports; no horizontal overflow on either surface.
- Projector participant reads request only ID, number, name and unit, with pagination tested past 500 rows.
- Final production build passed after temporary preview routes were removed. No production database writes were used for browser checks.
