# Server-only authentication implementation plan

**Goal:** Keep Supabase-managed bcrypt passwords, require verified email for admin sessions, and keep login access/refresh tokens exclusively in HttpOnly cookies.

**Architecture:** Preserve Supabase Auth and database RLS. Replace the authenticated browser SDK with a stateless client whose database requests go through a same-origin server gateway. Carry realtime broadcasts through an authenticated server stream so tokens never reach browser JavaScript. Attendance registration is not account signup; do not add public admin enrollment.

**Constraints:** Preserve the pending route-security work and local configuration. No plaintext password persistence, second hashing layer, service-role key, or endpoint that returns login tokens. All auth cookies use HttpOnly, SameSite=Lax, path=/, and Secure in production. Mutations reject cross-origin requests. Validate identity, email verification and membership server-side. Browser requests cannot override upstream authorization or choose arbitrary upstream URLs.

1. Write failing regressions for cookie flags, unverified login/guard rejection, browser client storage and gateway behavior. Add shared cookie policy and session verification; update login, refresh and logout handlers.
2. Add an allowlisted database gateway with request-scoped cookie refresh, server-only token forwarding, public anonymous operations and verified-admin private operations. Switch browser database client and logout to same-origin endpoints. Remove legacy browser session artifacts without touching attendance cards/draw recovery state.
3. Bridge existing private realtime messages through same-origin SSE and POST, with server authentication, bounded streams, cancellation and reconnection; keep existing database polling recovery.
4. Confirm provider password hashes using aggregate metadata only. Verify/set the hosted email-confirmation setting through supported management capability or the dashboard; if inaccessible, clearly document the remaining provider setting while enforcing verified email in the application. Add deployment instructions and update endpoint inventory.
5. Run focused regressions, full tests, TypeScript, lint and production build as appropriate. Review cookie refresh, legacy cleanup, CSRF, unverified access, token leakage, upstream errors, stream cleanup and existing public registration flows.

This plan uses the existing checkout because previous authorized changes are pending here. Implementation proceeds under the user's explicit security-fix request.

## Completion record

Implemented the cookie policy, verified-email checks, stateless browser data client, allowlisted gateway, logout handler and server realtime bridge. The hosted provider already uses bcrypt and requires email confirmation; read-only checks confirmed both, so no provider changes or second password-hashing layer were needed. The SDK's cookie-lifetime override is clamped by the application writer to seven days. A focused security review found no critical/important issues; a minor logout UI inconsistency was fixed with a regression. Full-suite and production HTTP/build verification are recorded in `docs/authentication-security.md`.
