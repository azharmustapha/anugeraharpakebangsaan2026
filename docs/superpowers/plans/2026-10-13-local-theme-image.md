# Local theme image implementation plan

> **Rekod sejarah — sebahagian skop diganti pada 27 Oktober 2026.** Identiti, pendaftaran terbuka/pasport dan kontrak kehadiran terdahulu di bawah dikekalkan sebagai rekod pada tarikhnya. Rujuk [spesifikasi White & Denim / Kelab JPA](../specs/2026-10-27-white-denim-kelab-jpa-design.md) untuk aliran prapendaftaran, pengesahan KP, Kad Kehadiran dan roda semasa. Kawalan keselamatan/rekod lama yang masih berkenaan kekal dipelihara.


**Goal:** Let admins choose text or the existing METAMORFOSIS image when registering a session.

**Architecture:** Store `/metamorfosis.png` in the existing `tema` text column for the image choice. Treat all other values as ordinary text. Resolve this one local image in the shared EventTheme component; every participant page already uses it.

**Tech stack:** Next.js 16.3.6, React 19, TypeScript, existing Supabase RPC, node:test.

**Spec:** The user requests image or text themes and explicitly defers uploads and Supabase Storage. Use the existing `public/metamorfosis.png` asset at its native 2172 × 724 aspect ratio. Preserve custom text and all existing session creation arguments.

## Constraints

- No storage bucket, upload controls, migration, dependencies, or live database changes.
- Preserve all earlier uncommitted date and theme improvements.
- Image theme appears on home, registration, agenda, hall display, passport, and downloaded passport.
- Do not crop, stretch, or omit the image in PNG export.

## Tasks

- [x] Add `resolveEventTheme(value)` in `lib/event-theme.ts` with a union result of local image, text, or null. Verify the exact local image path, ordinary METAMORFOSIS text, whitespace, and unrecognized URLs using `tests/unit/event-theme.test.mjs` before implementation.
- [x] Extend the existing session form with a radio choice: `selectedTheme = themeMode === 'image' ? METAMORFOSIS_THEME_IMAGE : tema`. Use it for the existing `event_theme` argument and live preview. Preserve text when switching modes. Render the local image through Next Image at width 2172 and height 724, using CSS width 100% and height auto. Keep blank themes hidden.
- [x] Extend `passportToPng` to decode and draw `[data-passport-theme] img` directly alongside the existing logo, using `getContainedImageRect`, so mobile SVG rasterization cannot omit the theme. Stop export if decoding fails. Verify actual browser previews, image/text modes, mobile widths, and downloaded PNG.
- [x] Run `npm test`, `npm run lint`, `tsc --noEmit --incremental false`, and `git diff --check`. Review the final diff and remove only temporary verification artifacts.

## Review focus

Text METAMORFOSIS must remain text when selected; image mode must persist `/metamorfosis.png`. Image paths are allowlisted rather than accepting arbitrary remote URLs. Choice changes preserve draft text. PNG export must contain both original images and must not silently create an incomplete passport. Existing no-image passports must still export.
