# Repository credential audit

Audited 3 December 2026. No credential values are included below. Fingerprints are the first 12 hexadecimal characters of SHA-256, not parts of the keys.

## Findings

| Location | Finding | Git exposure | Action |
| --- | --- | --- | --- |
| Original initial commit `cc87fa1`, `lib/supabase/config.ts:5` | Actual Supabase publishable key for the previous aspirasiJPA project (`fuzmqmndgbbjhbdtrpfv`); fingerprint `1eaec8889859` | Removed from current code by the second commit, but remained in history | Replaced with a placeholder in rewritten history |
| `.env.local:3`, `.env.production:4` | Current `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; same key in both files, fingerprint `034a94419a2b`; project URL also configured | Local, ignored; never committed | Preserved for local operation; different from historical key |
| `.env.local.previous-project` | Empty URL/anon-key variables | Local, ignored; never committed | Preserved; no credentials present |
| `.env.production.previous-project` | Empty URL/anon-key variables and `NODE_ENV` | Local, ignored; never committed | Preserved; no credentials present |
| `.env.vercel` | Empty URL/publishable/anon-key variables | Local, ignored; never committed | Preserved; no credentials present |
| `.env.example` | Blank template and commented examples | Intentionally tracked, two historical versions | Retained; no real credentials |
| `tests/unit/admin-login*.test.mjs`, `scripts/test-auth.mjs` | Dummy test passwords and deliberately invalid passwords | Tracked | Test data; no real account passwords found |
| `tests/unit/config.test.mjs`, `tests/unit/build-config.test.mjs`, `docs/new-supabase-project.md`, ignored `.playwright-mcp/admin-ui-server.mjs` | Fake publishable-key fixtures and placeholders | Some tracked; fixture server ignored | Retained; not issued keys |

No real passwords, Supabase secret/service-role keys, JWT credentials, private keys, credential-bearing connection URLs, or matching AWS, GitHub, Google, OpenAI, Stripe or Slack credentials were found by the scans. This is a pattern/assignment-based repository audit, not a provider-side validity check or a guarantee against every possible credential format.

## Scope and cleanup

Fetched all configured remotes and tags. The repository was not shallow; GitHub advertised one branch (`main`) and no tags. Scanned all 7 commits, all 281 original blob objects (including locally unreachable objects), commit metadata, and current project files including ignored environment files. Dependency and generated Next.js build directories were excluded from the working-file scan; every Git blob was included regardless of filename.

Replaced the one historical real key with `your-publishable-key-here`. Rewrote all 7 commits while preserving author/committer metadata, messages, topology, and the current committed tree. Verified that the index and pending changes from the preceding route-security task were unchanged.

Published rewritten `main` with an explicit lease against old tip `5c4262422f640bc9a86a227b5733db01b5ac61d4`. The new GitHub/local tip is `71685630d0d5ae316c211aeaff6f45aa21a2a19f`; local remote-tracking refs follow the new history.

Automatic review rejected a broad reflog expiry/prune because it could destroy unrelated recovery work. A subsequent object-set audit identified four unrelated dangling blobs. The approved narrower cleanup removed only 11 objects belonging exclusively to the rewritten old history (seven commits, three trees, and the key-bearing blob), expired unreachable reflog entries on the audited refs, and verified that all four unrelated recovery blobs remained. The separate `origin/HEAD` reflog contained only one stale entry pointing to the removed root commit and was dropped separately. No broad garbage collection was performed.

`.gitignore` now explicitly includes `.env`, retains `.env*` for variants and nested copies, and allows the blank `.env.example` template. The ignore/documentation changes remain uncommitted alongside the previous route-security work. No real `.env` files needed removal from history because none had been committed.

## Which keys need regeneration?

No privileged credential requiring emergency rotation was found. Supabase publishable keys are designed for browser exposure and do not bypass RLS: [official key documentation](https://supabase.com/docs/guides/getting-started/api-keys).

To retire the historical key completely, review the previous project's API Keys settings. If unused, revoke it. If another application still uses it, create a replacement publishable key, update and deploy those applications, then revoke the old key. Coordinate this with the previous project's owner; it may serve another application.

The current project's publishable key was not committed and does not need replacement based on this audit. No account password reset or JWT signing-secret rotation is indicated by these findings. This task did not rotate or revoke provider credentials.

## Other copies

History rewriting changes commit IDs. Collaborators should use a fresh clone or carefully rebase pending work onto rewritten `main`; merging old history can restore the key. Force-pushing does not erase other people's clones, forks, deployment artifacts, or GitHub's retained/cached commit views. If complete server-side erasure is needed, request removal of retained original commits from GitHub Support; revoking a key prevents continued use of that key.
