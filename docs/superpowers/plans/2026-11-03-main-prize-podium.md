# Hadiah Utama podium plan

**Goal:** Redesign the Hadiah Utama view at `/admin/cabutan/paparan` to show all ten winners on one stepped podium.

**Confirmed direction:** User chose all 10 prizes on one stepped podium, rather than a separate top-three podium and lower tier.

**Design:** One continuous stage, ordered visually 10, 8, 6, 4, 2, 1, 3, 5, 7, 9. Hadiah 1 is the tallest and uses a white face and crown; the remaining prizes descend outward in denim. Each position shows prize, participant number, full name, division and clear pending/confirmed status. Empty positions show four dashes. The ten positions remain one horizontal stage on small screens with local horizontal scrolling.

**Tokens:** stage navy `#142d45`, denim `#234d77`, mid denim `#587ea3`, pale denim `#bfd1e0`, paper white `#f5f9ff`. Preserve the existing serif display heading and Inter/Segoe UI body stack. Centred winner details; ranks encode actual prizes, not decorative numbering. Quiet controls and progress let the stepped stage carry the design.

**Architecture:** Add a focused presentational `MainPrizePodium` component and scoped stylesheet, using `getMainPrizeChoices` to preserve explicit prize identity and exclude absent attempts. Replace only the current single-result Hadiah Utama panel. Keep Cabutan langsung as default, manual selection, queue timing, confirmation/redraw controls, pause, and all 174 prize assignments.

**Constraints:** No new dependency, database migration, hosted database operation or deployment. Reuse current checkout; leave changes uncommitted.

## Tasks

- [x] Reproduce the missing ten-winner presentation in a browser fixture.
- [x] Build the single-stage ten-position podium and wire it into Hadiah Utama.
- [x] Inspect empty, partial, complete and pending/absent/redraw states at projector and mobile sizes; verify live updates and retained live-screen behavior.
- [x] Update README; run lint, production build, full serial tests and independent review.

## Review focus

- A winner belongs to its explicit prize even when prizes are drawn out of order.
- Pending winners remain distinct from confirmed winners; absent attempts release their position.
- Empty placeholders and long names retain ten readable positions.
- Full stage fits standard projector sizes; smaller screens scroll within the podium.
- A new draw appears only after its rolling completes and never changes the manually selected view.

## Execution ledger

- User approved the all-ten stepped-podium direction in chat; implementation proceeds within the requested redesign.

- Browser baseline failed the ten-position requirement (zero positions). The completed design passes empty (ten placeholders), partial, full, pending/confirmed, absence and same-prize replacement scenarios. Explicitly drawn prizes stay on their assigned step; new results appear after rolling without changing the manual view.
- Visual QA: 1280×720, 1440×900, 1920×1080 and 390px mobile checked. Increased the lowest step height to retain its rank label, removed duplicate heading copy, and compacted short-screen spacing; long names remain fully visible. Mobile opens around the centre with local horizontal scrolling. Sample-data preview saved to the Codex visualization folder.
- Production build passed. Full lint has zero errors and the existing unused-variable warning in passport-card.test.mjs. Independent review found no actionable issues. Complete serial suite passed 209/209. Whitespace check passed. Temporary fixture route and workspace screenshots removed.
