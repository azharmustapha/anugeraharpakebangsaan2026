# Secure administration and reliable assembly sessions

> **Rekod sejarah — sebahagian skop diganti pada 27 Oktober 2026.** Identiti, pendaftaran terbuka/pasport dan kontrak kehadiran terdahulu di bawah dikekalkan sebagai rekod pada tarikhnya. Rujuk [spesifikasi White & Denim / Kelab JPA](2026-10-27-white-denim-kelab-jpa-design.md) untuk aliran prapendaftaran, pengesahan KP, Kad Kehadiran dan roda semasa. Kawalan keselamatan/rekod lama yang masih berkenaan kekal dipelihara.


Date: 2026-10-07 (Asia/Kuala_Lumpur)
Status: Written specification approved by the user on 2026-10-07.

## Intended outcome

Secure the existing JPA/BRSA attendance application while preserving its Malay interface, public QR registration, digital passports, projector screen, and the user's existing Meta Airlines branding edits. The user approved Supabase email/password accounts restricted to approved administrators, private attendance records, controlled public operations, and atomic active-session switching.

Success means a forged legacy cookie cannot grant administration access; an ordinary authenticated Supabase user cannot read attendance or manage events; public visitors can register and retrieve only the passport associated with a supplied bearer token; and creating or activating an event cannot leave multiple active sessions.

## Selected approach and alternatives

Use Supabase Auth and a database-maintained administrator allowlist. This integrates authentication with the existing database's row-level security (RLS), gives each administrator an individual identity, and avoids maintaining custom password and session cryptography.

The alternatives considered were retaining a server-verified shared PIN with signed sessions, which preserves the present login but requires custom authorization and offers no individual identity, and moving every operation into a server API with a privileged database key, which adds a larger API surface. The selected approach uses Supabase's existing client, its SSR cookie integration, and narrowly scoped database functions for public operations.

## Authentication and authorization

- Add Supabase SSR browser and server clients using `@supabase/ssr`; keep the public URL and anonymous key as the only browser configuration.
- Replace the hard-coded PIN form with email/password login in Malay. No public administrator signup page is provided.
- Create `public.admin_users` with `user_id` referencing `auth.users`. Provision accounts using the Supabase dashboard, then add their UUIDs through trusted SQL. Neither anonymous nor ordinary authenticated users can add or modify allowlist entries.
- Permit an authenticated user to read only their own allowlist membership. Implement a stable, security-definer `is_admin()` helper using `auth.uid()` and a fixed search path, so table policies do not recurse.
- Validate Supabase identity on the server and check allowlist membership before rendering the protected admin layout. Invalid or expired sessions redirect to `/admin/login`; a valid account without membership is denied and receives a clear Malay message.
- Replace deprecated `middleware.ts` with `proxy.ts` following the installed Next.js 16 guides. Proxy refreshes auth cookies and provides redirects; it is not the sole authorization boundary. Keep the login page outside the protected layout through an App Router route group while preserving every URL.
- Use Supabase sign-out and clear session state on logout. The old `admin_brsa_auth=sah` cookie is ignored.
- Enforce administration rights again in database policies and privileged functions. Client-side navigation guards never grant permissions.

## Database access and public workflows

Event information and agendas remain publicly readable. Attendance records, including names, divisions, timestamps, and tokens, become admin-only for direct SELECT. Revoke unrestricted public attendance INSERT and remove the existing permissive attendance policies.

Public visitors use narrowly scoped SQL RPC functions:

1. `register_attendance(session_code, officer_name, division)` checks an active event, trims and validates bounded nonempty input, normalizes the officer name consistently with current registrations, generates a full random UUID bearer token in the database, and uses the database timestamp. Return only the new token. Enforce registration uniqueness per event and normalized name. Never recover or reveal someone else's token by supplying their name: duplicates receive an explanatory error and can reopen a passport only from a token already saved on their device.
2. `get_passport(passport_token)` returns the single matching passport and its associated event details, with no ability to enumerate records. Treat the token as a bearer credential. Preserve old passports for compatibility; new tokens have full UUID entropy rather than the current eight hexadecimal characters. No token is placed in analytics or diagnostic logs.
3. `get_attendance_count(event_id)` returns an aggregate count only. Public pages no longer issue direct attendance table queries.

Security-definer functions use a fixed search path, schema-qualified objects, explicit argument validation and restricted EXECUTE grants. Revoke PostgreSQL's default PUBLIC execution on new functions; grant public RPCs to `anon` and `authenticated` only, and grant admin functions to `authenticated` with an internal `is_admin()` check. Keep privileged service-role keys out of application code and browser configuration.

Registration remains self-reported attendance, as in the existing system. This work does not introduce identity verification or claim to prove physical presence. Public registration and bearer passport lookup remain exposed service operations; Supabase infrastructure abuse controls should be configured by the deployment owner.

## Active-session invariant

- Add a partial unique index enforcing at most one `status_aktif = true` event. Zero active events remains a valid closed-registration state.
- In the upgrade migration, preserve all existing events and attendance. If multiple events are active, retain the most recently created active event, breaking ties by ID, and deactivate the others before adding the index. Document this rule clearly.
- Create an admin-only transaction function for event creation: serialize session transitions with a database advisory transaction lock, deactivate the previous event, insert the new active event, and return the created event. If validation or insertion fails, the entire transaction rolls back, retaining the previous active event.
- Create an admin-only activation function with the same lock. Confirm the target exists before deactivating the previous event. Provide activate/close controls on the admin dashboard; closing leaves no active event.
- Prevent direct client writes to active-state fields from bypassing these functions. Prefer function-only event writes for this scope; agenda INSERT is permitted only for allowlisted admins through RLS.
- Registration locks the selected active event row while inserting so concurrent session switching cannot create an attendance record after that event's deactivation has committed.
- `/daftar` opened without a session code discovers the current active event instead of defaulting to `BRSA-OKT26`. An explicit inactive code produces a closed-session message.

## UI and data flow changes

Retain existing page styling, labels, navigation URLs, image assets, PNG export, and sharing. Adapt passport and registration pages to the controlled RPCs. Home and projector screens use aggregate counts; refresh active-session information and counts every ten seconds with cleaned-up intervals and stale-response protection. The saved passport shortcut is keyed by the active event's code and cleared when no matching saved token exists.

Admin attendance, CSV, lucky-draw candidate loading, and QR verification continue querying the database as authenticated allowlisted administrators. QR verification must match the active event, so an old passport is not labeled valid for today's session. Provide loading, unavailable-session, access-denied, and database-error states without falsely showing successful operations. A malformed or unknown passport token produces the existing invalid-passport presentation.

Scope does not include persistent lucky-draw winners, new Wallet integrations, or a redesign of programme progression. Document those limitations accurately. Label Wallet support as unavailable rather than implying a working integration. Escape CSV quotes correctly and prevent spreadsheet formula interpretation of user-supplied values when adapting the attendance dashboard.

## Migration and deployment

Provide both a clean-install schema and a repeatable upgrade migration. The upgrade replaces known permissive policies and grants, installs the administrator table and functions, and adds the active-session invariant without deleting events or attendance. Include a policy audit query so deployment owners can identify additional permissive policies outside this repository; unexpected policies must not be silently ignored in deployment instructions.

The deployment owner must create the initial Supabase Auth administrator account, add its UUID to `admin_users`, and apply SQL using Supabase's SQL editor or a configured CLI connection. Application credentials and administrator passwords are never requested in chat or committed. Disable public signup if it is unnecessary; an ordinary account is still denied even if signup remains enabled.

Update `.env.example`, README, TODO and CHANGELOG with the new setup, permissions, changed duplicate-registration behavior, legacy token compatibility, and unfinished Wallet/draw features. Configure Docker build arguments for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; Next.js embeds them at build time. Exclude all actual environment files from the Docker context, while allowing `.env.example`. Missing configuration must produce an actionable setup error, not a misleading runtime crash.

Apply the application and database migration together during a maintenance window: the old public attendance queries cannot operate after attendance access is restricted. Keep a database backup and do not roll permissions back to public attendee access as a deployment shortcut.

## Verification and acceptance

- Unit tests cover registration validation, CSV escaping, session-code selection and passport token handling where logic is extracted; use behavioral assertions rather than source-text matching.
- Database integration checks cover anonymous attendance enumeration, anonymous and non-admin event/agenda mutations, unauthorized execution of admin functions, allowlist self-enrollment, successful public registration and token lookup, duplicate-name non-disclosure, inactive-session rejection, admin reporting, and invalid token lookup.
- Exercise concurrent activation/creation and registration-versus-switch behavior against PostgreSQL, including failed insertion rollback and missing target activation.
- Auth checks cover incorrect passwords, valid non-admin accounts, forged old cookies, expired sessions, refresh, logout and direct admin URLs.
- Run TypeScript, ESLint, and production build against installed Next.js documentation. Resolve the broken npm launcher using the installed runtime or direct local binaries; avoid global package modifications.
- If live Supabase credentials or a local database are unavailable, deliver the migration, integration test scripts and exact setup steps, explicitly report database/auth integration as unverified, and do not claim production deployment.
- Verify mobile registration/passport and desktop projector/admin rendering when a browser preview is available. Preserve the user's pre-existing staged branding changes throughout.

## Review checklist

- Authorization exists at both server page and database boundaries.
- No public attendance enumeration remains; counts contain no personal data.
- Duplicate-name handling cannot disclose a stored bearer token.
- New passport tokens and attendance timestamps originate in the database.
- Session state changes are serialized and atomic, and migration preserves records.
- No environment secrets are added to Git or Docker layers.
- Existing URLs and branding remain intact.
- Unavailable live integration checks are reported plainly.
