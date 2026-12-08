# Passwords, sessions and email verification

Reviewed 3 December 2026.

## Password storage

The app delegates password authentication to Supabase Auth. Passwords are submitted to the server login endpoint and then to Supabase over HTTPS; the application does not persist or log them. Supabase stores salted bcrypt hashes in `auth.users.encrypted_password`. Adding another application-side hash would change the password supplied to Supabase and break compatibility with existing accounts.

An aggregate query against the configured project verified one password account, one bcrypt hash and zero unverified password accounts. No passwords, password hashes or account identifiers were retrieved. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security).

## Session cookies

Access and refresh tokens now live in `arpa-admin-auth` cookies, split into numbered chunks by the SSR SDK when needed. Every writer (login, server client, proxy refresh, API refresh and logout) enforces:

- `HttpOnly`: JavaScript cannot read login tokens.
- `Secure` in production: HTTPS is required. Local development permits HTTP.
- `SameSite=Lax` and `Path=/`.
- Seven-day cookie persistence, renewed during session refresh. Supabase still controls actual access-token expiry and refresh-session validity.

Token contents are never returned by an application API. The browser Supabase client has session persistence, automatic refresh and URL session detection disabled. Database calls use a same-origin gateway; only the server reads the cookie session and forwards the verified user's access token to Supabase. No service-role key is used, so database grants and RLS still apply.

The new cookie namespace deliberately does not accept old JavaScript-readable sessions. Existing administrators must log in again after deployment. Visiting login or initializing the browser data client removes legacy Supabase auth entries from localStorage/sessionStorage and readable auth cookies for both the current and previous project on this origin. Attendance-card links and draw-recovery IDs remain intact; those are separate from administrator login sessions.

## Server endpoints

| Endpoint | Protection |
| --- | --- |
| `POST /api/admin/login` | Password verification, verified-email check, admin membership, origin/input validation; publishes session cookies only after all checks succeed |
| `POST /api/admin/logout` | Same-origin check; revokes the current Supabase refresh session and expires all current auth-cookie chunks; local cookies are also cleared on provider failure |
| `/api/data/[...path]` (`GET`, `HEAD`, `POST`, `PATCH`, `DELETE`) | Explicit table/RPC/method allowlist. Private operations require verified identity, confirmed email and current admin membership. Public event/agenda reads, attendance counts, passport lookup and participant check-in remain anonymous. All mutations require same origin. Browser authorization/profile headers cannot select the upstream identity or schema |
| `GET /api/admin/draw-sync?event=UUID` | Verified admin; relays validated private Realtime broadcasts through SSE, reconnecting and rechecking authorization at least every 45 seconds |
| `POST /api/admin/draw-sync?event=UUID` | Same-origin verified admin; validates the event/message and sends the private Realtime broadcast server-side |

All authenticated data and stream responses are private/no-store. Request-scoped refresh cookies are attached to API responses. Realtime tokens stay on the server; the existing database-polling recovery remains available when a stream is interrupted. Streaming deployments need a Node runtime and support for requests lasting up to 60 seconds; the stream itself closes after 45 seconds for reauthentication.

## Signup and verified email

There is no account-signup screen or account-creation endpoint in this app. `/daftar` registers attendance using preregistered participant identity; it does not create a password account. Administrators still need explicit `admin_users` membership.

The configured hosted project's `/auth/v1/settings` reported `mailer_autoconfirm=false`, email authentication enabled, and anonymous sign-ins disabled. Thus email signup already requires confirmation; no provider setting needed changing. Login, protected pages, private data requests and realtime access now independently reject users without `email_confirmed_at`, even if a provider response otherwise supplies a session. See [Supabase email/password signup](https://supabase.com/docs/guides/auth/passwords).

For a new project, keep Confirm email enabled in the Email provider settings; for local Supabase, set `auth.email.enable_confirmations = true`. Use a real verification/invitation email flow rather than marking newly created accounts confirmed manually. Do not add a public signup flow that grants admin membership.

## Verification

Regression tests exercise the real SSR SDK through login, chunked cookie refresh, private database access and logout, including production cookie flags and responses containing no session tokens. Other tests cover legacy storage cleanup, anonymous/unverified/non-admin denial, same-origin enforcement, endpoint allowlisting, server-only token forwarding, browser data routing, stream validation and channel cleanup on cancellation. Provider checks used read-only settings and aggregate metadata; no signup email was sent and no live account was changed.

Validation passed: the expanded 261-test full suite, two additional cookie-policy regressions, and 24 HTTP smoke checks against a local production server. The production build includes TypeScript checking. ESLint has zero errors and one preexisting effect-dependency warning in `hooks/use-simple-draw.ts:112`. A focused security review found no critical or important issues; its minor logout UI finding was fixed and covered by a provider-failure regression. The application changes are local and have not been deployed.
