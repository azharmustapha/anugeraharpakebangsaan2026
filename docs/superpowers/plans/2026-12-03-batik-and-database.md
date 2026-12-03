# Batik and Database Implementation Plan

Goal: deliver the approved ceremonial batik identity and make a separate Supabase project ready to connect.

Architecture: retain existing routes, registration and admin logic. Rebuild homepage presentation using CSS Modules and shared local artwork. Require explicit database environment configuration, retain public event pages without a database and safely gate data fetching. Use the existing canonical SQL schema with updated metadata and opt-in demo fixtures.

Spec: ../specs/2026-12-03-batik-and-database-design.md

- [x] Add failing configuration tests for no fallback and fresh-install tests for no seeded event.
- [x] Remove old fallback, reset copied local connection settings and prepare database setup/verification instructions. Test canonical schema locally.
- [x] Create a batik artwork asset, rebuild homepage, and carry the identity across shared presentation, cards and displays. State Batik dress code.
- [x] Verify regressions, build, mobile/desktop layout, no-configuration states and card exports using browser fixtures only.
- [x] Review and prepare tested changes for the requested repository push.

Review focus: missing/partial configuration makes no old-project requests; blank new database has no fictional active event; long title and event data wrap on mobile; export artwork stays self-contained; no changes to attendance or draw rules.

Verification: 228 regression tests pass; the new-project/configuration checks also pass after adding the read-only verifier. Final production build including TypeScript and lint pass. Browser checks at 320, 390, 768, 1024 and 1440 pixels show no horizontal overflow. No-configuration public pages make no old-database requests; admin redirects to login. Invitation artwork decodes and exports through canvas. Independent source review found no actionable issues. No hosted database was created or modified.
