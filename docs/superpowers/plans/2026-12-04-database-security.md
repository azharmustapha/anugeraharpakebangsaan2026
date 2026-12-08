# Database query and RLS audit plan

**Goal:** Inventory database calls, eliminate SQL built from untrusted values, and provide explicit least-privilege RLS policies for every application table.

**Scope:** Application/server code, maintenance/test scripts, SQL schema, all migrations, seeds, SQL test scripts and the configured hosted project's application tables. Preserve the earlier pending security changes. Supabase-owned Auth/Storage/Realtime internals are inspected separately and are not rewritten as application tables. Session-local temporary test/import tables are not exposed application tables.

1. Inventory TypeScript/JavaScript query-builder/RPC/raw-SQL calls and SQL statement locations. Trace dynamic SQL and raw PostgREST filters to their inputs; retain safe bound/validated calls rather than inventing SQL replacements for Supabase builders.
2. Verify live tables, policies, privileges and routine definitions. All eight live application tables already enable RLS; the internal draw-request table uses implicit default-denial. The optional agenda-import backup table also uses default-denial.
3. Add a canonical, idempotent policy migration and matching fresh-schema definitions: public event/agenda SELECT; self-only membership SELECT; administrator-only attendance/preregistration/winner/audit SELECT; administrator-only agenda writes with both UPDATE predicates; explicit restrictive API-denial for draw-request/optional backup tables. Do not grant direct mutations that are intentionally restricted to validated RPCs.
4. Test clean installs, upgrades with unsafe policy/grant drift, migration repeatability, anonymous/non-admin/admin/removed-admin access, RPC workflows, and injection-shaped strings. Only after local tests pass, apply the reviewed policy migration to the configured hosted project and verify catalog/role behavior in rollback-only checks.
5. Run the complete suite and relevant static checks, regenerate the query inventory, review the policy change, and report all tables/queries with any remaining provider warnings.

Completed: all queries reviewed with no untrusted SQL concatenation found; canonical policies applied to the configured hosted project as migration `20261204020149_explicit_table_rls`. All 266 tests passed; the new role SQL also passed against live in a rollback-only transaction. The security review found no actionable issues. Full inventory and policy/advisor details are in `docs/database-security-audit.md` and `docs/database-query-inventory.json`.
