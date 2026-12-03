# Gala Diraja fullscreen display implementation plan

**Goal:** Give `/tayangan` fullscreen the approved midnight blue and champagne gala identity.

**Approved design:** Integrated dark stage, subtle existing batik artwork, elegant serif event title, oversized attendance left and a white QR surface right. Quiet clock and exit controls. Preserve session, QR, loading, error, attendance and fullscreen behavior.

**Architecture:** Keep the existing `AssemblyDisplay` prop interface and data flow. Scope styling to its CSS module; update the fullscreen wrapper background to match. No dependencies or remote fonts.

**Tech stack:** Next.js 16.3.6, React, CSS Modules, existing lucide icons and QRCodeSVG.

## Task 1: Restyle the fullscreen stage
- [x] Update `components/assembly-display.tsx`: event identity, welcome copy and refined registration hierarchy.
- [x] Replace `components/assembly-display.module.css`: midnight #091727, navy #132d45, champagne #d8bf88, ivory #f8f5ed, muted #b8c5d0; Georgia headings and system sans for data. Use existing batik with a dark overlay, restrained gold rules and a large high-contrast white QR area.
- [x] Update `app/tayangan/page.tsx` fullscreen background only.
- [x] Verify landscape 1920×1080 and 1366×768, portrait/mobile, long titles, five-digit counts, loading/error/inactive states, keyboard exit and reduced motion. Use browser fixtures without changing production data.
- [x] Run existing unit suite, lint and TypeScript. No new logic or implementation-mirroring tests for this visual change.

## Review focus
QR quiet zone and aspect ratio; vertical overflow on projectors; long event/location/session text; error versus zero attendance; visible keyboard focus and exit behavior.

## Verification results
162/162 unit tests passed. TypeScript, ESLint and production build passed. Next.js checks required execution outside the Windows sandbox because SWC could not canonicalize the workspace path inside it.

Playwright fixtures confirmed 1080p, 1366×768 and 1280×720 fit without vertical scrolling; mobile has no horizontal overflow. A long title/location and 12,345 count fit at 1366×768. Loading, inactive and error states, reduced motion and focus restoration after fullscreen exit passed. Fixtures changed browser responses only.

Independent code review: no actionable findings; reviewer inspected diff and plan without rerunning browser checks.
