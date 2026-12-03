# Ticket Seating Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Persist random table assignments and show them on tickets after confirmation.
**Architecture:** Session row locking serializes assignments and seating edits. Atomic RPC wrappers create/update session metadata and capacity. A database insert trigger covers both check-in paths.
**Tech Stack:** Next.js 16, React, Supabase PostgreSQL, PGlite tests.
**Spec:** docs/superpowers/specs/2026-12-03-ticket-seating-design.md

## Global Constraints
- Preserve existing tickets, tokens, participant numbers, and unconfigured legacy sessions.
- Randomly choose a table with available seats; repeat confirmations retain assignments.
- Capacity configuration is admin-only; errors and UI copy use Malay.

## Review Focus
- Full capacity must roll back participant numbering and attendance.
- Capacity reductions must preserve occupied tables and occupancy.
- Configuration backfills existing tickets atomically without changing tokens.
- Both admin and self confirmation use the same assignment mechanism.
- Anonymous users cannot configure seating or read another ticket without its token.

## Task 1: Database allocation and regression tests
- [x] Add PGlite tests for capacity, stable retries, backfill, permissions and invalid reductions; observe failure.
- [x] Add migration and append it to schema: jumlah_meja, peserta_semeja, no_meja; insert trigger; set_event_seating; atomic create/update wrappers; get_passport payload.
- [x] Run targeted database tests and upgrade tests.

## Task 2: Session forms and tickets
- [x] Add required numeric capacity inputs and total capacity preview to create/edit forms using shared SeatingFields component.
- [x] Use atomic RPC wrappers and map seating/full errors in self/admin check-in.
- [x] Add typed no_meja and prominently show table on ticket and admin scan result. Existing DOM-based image/PDF exports include it.

## Task 3: Verification and delivery
- [x] Run full tests, lint and production build; inspect final diff.
- [x] Document migration order and legacy capacity behavior. Report checks and deployment limits accurately.

## Execution decisions
Implement inline in the existing clean checkout, as authorized by the user's approval to proceed. No commits, deployment or live migration assumed.

## Validation ledger
- Initial database test failed on missing RPC, then passed after implementation. Clean and upgrade scenarios cover full capacity, stable retries, unchanged assignments, backfill, permissions and transactional rollback.
- Ticket render checks and mobile browser preview passed with mocked ticket data. No live attendee was created. Production build passed after retry outside the Windows sandbox.
- ESLint: zero errors, one pre-existing missing session dependency warning in hooks/use-simple-draw.ts.
- Independent review found no correctness or security defects; added separate-connection PostgreSQL race checks to scripts/test-session-concurrency.mjs. Live concurrency execution skipped because no disposable TEST_DATABASE_URL was configured.
- Hosted migration and deployment remain unapplied.
- Final full-suite rerun outside sandbox: 242/242 tests passed. Targeted lint on new/updated test and concurrency files passed.
