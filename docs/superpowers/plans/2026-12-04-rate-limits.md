# Shared rate limits and login lockout

**Goal:** Rate-limit every application API route, protect native signup/reset endpoints, and temporarily lock an account after ten failed application password checks.

**Architecture:** Database-backed atomic counters in a private RLS-protected schema. A scoped server-only capability header guards the counter RPC and all PostgREST requests, preventing callers from bypassing application limits via the publishable API key. Generate this new scoped secret only in ignored local environment files; store only its SHA-256 digest in the database. Do not introduce a service-role key or process-local limiter.

**Limits:** Shared API IP budget 1200/minute; login IP budget 20/15 minutes; account lock after 10 failed passwords within 15 minutes, lasting 15 minutes, reset after a correct password; one in-flight password check per account with a 25-second lease. Public check-in 600/minute/IP plus 10/15 minutes per normalized session/identity; passport lookup 600/minute/IP. Realtime stream connects 30/minute/IP, broadcasts 120/minute/IP. Logout revocation 30/15 minutes/IP, always clearing local cookies even if limited. Unknown API routes share the global budget. OPTIONS/405 responses perform no protected operation.

**Provider coverage:** Set native signup/signin (also recovery) and verification refill limits to 10/5 minutes/IP in the dashboard; provider token-bucket bursts and existing per-user email cooldowns still apply. There are no application signup/reset routes and none will be invented. Free-plan password-failure hook is unavailable: exact direct-provider failure counting requires Team/Enterprise. Configure a free custom-access-token hook to deny new password tokens once an app lock is active, without revoking existing legitimate sessions.

**Implementation steps:**
1. Write failing database/route regressions for atomic shared windows, rollover, invalid capability, lock threshold, normalization, concurrency leases, reset, expiry and retry headers.
2. Add private counters, canonical limits, guarded RPC, Data API pre-request gate and token hook. Preserve all earlier RLS work. Test locally before applying.
3. Wire global API limits in proxy and stricter limits in login/data/logout/realtime handlers. Validate trusted proxy IP configuration; never trust arbitrary forwarded headers outside a configured deployment boundary. Use shared fallback buckets when an IP is unavailable.
4. Provision the scoped capability in ignored local env files and the live database; apply/reconcile migration; configure available provider token hook through the dashboard. App hosting must receive the same server-only environment variable on deployment.
5. Run focused tests, full suite, TypeScript, lint, production build and real HTTP tests. Review security boundaries and document live vs undeployed settings and the Free-plan limitation precisely.
