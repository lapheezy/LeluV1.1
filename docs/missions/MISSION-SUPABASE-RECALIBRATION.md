# Mission — Supabase recalibration and identity independence

Date: 2026-11-29
Repository: `lapheezy/LeluV1.1`
Mission branch: `mission/supabase-recalibration`
Base: `origin/mission/44-3-operational-reliability` @ `e2b581e9`

---

## 1. Repository recovery and the authoritative branch

GitHub was queried directly (`git fetch --prune origin '+refs/heads/*:refs/remotes/origin/*'`),
then branches were ordered by committer date.

| branch | HEAD | committer date | relation |
|---|---|---|---|
| `mission/44-3-operational-reliability` | `e2b581e9` | 2026-11-29 00:46:11 +0000 | **selected** |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | 2026-11-27 17:04:23 +0000 | ancestor of 44-3 (0 behind, 568 ahead) |
| `main` | `f354012a` | 2026-11-27 02:29:26 +0000 | ancestor of 44-3 (0 behind, 106 ahead) |
| `mission/44-8-memory-governance-continuity` | `a141c81e` | 2026-11-28 03:16:42 +0000 | **not** an ancestor of 44-3 |

`44-3` is the newest legitimate integration line and already contains the
integration branch and `main` (`git merge-base --is-ancestor` returned true for
both). It was therefore the authoritative HEAD to branch from.

### The unintegrated mission line, kept intact

`mission/44-8-memory-governance-continuity` is 13 commits ahead of the shared
merge base (`adaa97a3`) and 566 behind `44-3`. A trial merge (`--no-commit
--no-ff`) produced **6 content conflicts**:

```
plugins/modelApi.ts
src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx
src/core/MemoryBridge.ts
src/core/observability/UsageBudgetGate.ts
src/core/router/ProviderResolver.ts
src/core/tools/ClaimGrounding.ts
```

44-8 carries work 44-3 does not: memory provenance/observability, work
continuity, standing instructions, interrupted-turn handling, turn metrics,
and the 44.4–44.8 mission reports and evidence. Merging it into a Supabase
mission would have conflated 74,000 lines of unrelated change and forced
hand-resolution of six memory/chat files without the acceptance runs those
missions depend on.

**Decision:** the merge was aborted (`git merge --abort`), 44-8 was left
untouched on its own branch, and this is recorded here rather than silently
inherited or discarded. Integrating 44-8 is a separate mission with its own
acceptance evidence.

### Repository state at start

- Working tree clean, no stash, `origin` → `https://github.com/lapheezy/LeluV1.1.git`.
- Branch created: `git checkout -B mission/supabase-recalibration e2b581e9`.
- No collision: no `mission/supabase-recalibration` existed locally or remotely.

---

## 2. Supabase dependency audit (before)

| concern | before: coupled to Supabase | file |
|---|---|---|
| Who may authorize a real-project write | `EngineeringAuthorization.identity()` read `SupabasePersistence.isConnected()` + session; no Supabase ⇒ no identity ⇒ no apply | `src/core/engineering/EngineeringAuthorization.ts` |
| Server identity for engineering/apply | Supabase `GET /auth/v1/user` was the only verifier; unconfigured ⇒ 503 on every identity-gated route | `plugins/engineerIdentity.ts` |
| Admission | passphrase **or** Supabase email/password; the session cookie carried no identity | `plugins/accessGate.ts` |
| Persistence status | `PersistenceState` imported `SupabasePersistence` and read its enum directly | `src/core/persistence/PersistenceState.ts` |
| Local operation | real, but `disabled` was the only representation of "no provider" | `src/core/persistence/` |
| Tests | `verify:hydration` needed a live project and `e2e-session.json` | `scripts/verify-authenticated-hydration.mjs` |

Environment surface found: `VITE_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`,
`SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_ANON_KEY`, `SUPABASE_USE_PUBLIC_DEFAULT` (+ VITE form). One
hard-coded **public** project identity exists in
`src/core/config/supabasePublic.ts` and is opt-in, never a fallback. A
development guard (`tests/support/block-supabase.mjs`) already refuses every
`*.supabase.co` request in validation runs. No service-role key is read
anywhere in application code.

---

## 3. Architecture after

```
             ┌───────────────────────────────────────────────┐
 requests →  │ access gate (LÉLU session)  /  Supabase token  │
             └───────────────┬───────────────────────────────┘
                             ▼
             ┌───────────────────────────────────────────────┐
             │ identity context (core/identity)              │
             │   providers: lelu-session | supabase | ambient │
             │   roles → LÉLU capability table               │
             └───────┬──────────────────────┬────────────────┘
                     ▼                      ▼
        engineering authorization     persistence registry
        (autonomy + explicit grant)   local provider | Supabase adapter
```

### A. Identity and governance — `src/core/identity/`

- `LeluRoles.ts` — the only role → capability table. `owner`/`admin`
  (legacy server claim) hold everything; `member` holds chat, memory, sandbox,
  engineering and eligibility to apply, but **never** administration;
  `engineer` and `service` cannot apply; `guest` is chat/memory only.
- `IdentityContext.ts` — provider registry + ambient principal. Expired
  principals are dropped; a provider that throws is treated as absent; an
  unverified principal has no capability. No branch returns more authority
  because a provider is missing.
- `SupabaseIdentityProvider.ts` — an *adapter*: maps an existing Supabase
  session to a LÉLU identity. Only `app_metadata.lelu_role` is read
  (server-written); `user_metadata` is ignored; no claim ⇒ `member`.
- `defaults.ts` — idempotent registration. Removing Supabase leaves the
  identity model intact with one fewer source.

### B. Authentication and admission — `src/core/access/`

- `AdmissionPolicy.ts` — owner-controlled: `LELU_ACCESS_PASSWORD`
  (single operator = owner), `LELU_ACCESS_EMAILS` (allowlist),
  `LELU_OWNER_EMAIL` (owner, admitted implicitly, never absent from their own
  allowlist). There is no endpoint that adds an address; admission changes
  only on the deployment.
- `LeluSession.ts` — LÉLU's own HMAC session (`v1.<exp>.<claims>.<mac>`):
  subject, email, role, epoch. Verified with no network. Revocation is
  enforced **at verification**, so removing an address or renaming the owner
  invalidates sessions already issued. `LELU_SESSION_EPOCH` revokes all
  sessions at once (account recovery / incident control). The legacy
  passphrase token still verifies in passphrase mode and is refused once
  named users are required.
- `plugins/accessGate.ts` — same login surface as before; it now issues v1
  sessions in email mode with the role from the admission policy, and refuses
  a legacy token there (one re-login, then the allowlist binds every session).

### C. Persistence — `src/core/persistence/`

- `PersistenceProvider.ts` — the contract: id, kind, and an honest health
  report (`state`, `local`, `remote`, `authenticated`, `detail`).
- `LocalPersistenceProvider.ts` — a real provider over `localStorage` with an
  in-memory fallback; reports `durable: false` when that is all there is.
- `SupabasePersistenceProvider.ts` — adapter over the unchanged
  `SupabasePersistence`; connectivity never claims reconciliation.
- `defaultProviders.ts` — local is always registered; Supabase is one cloud
  provider. `PersistenceState` now reads status through the registry instead
  of importing the client for it (auth *transitions* still arrive through the
  existing subscription).
- **`SupabasePersistence.ts` itself was not edited.** Tables, migrations, RLS,
  hydration, realtime and continuity are untouched.

### D. Engineering authorization

`EngineeringAuthorization` now reads `IdentityContext` and requires a
verified principal with the `project.apply` capability. Service credentials
are explicitly ineligible. The three original conditions are unchanged:
verified identity → autonomy level → explicit, expiring, workspace-scoped
human grant, re-checked on every lookup. `identity()` no longer imports a
persistence client, which a test asserts at source level.

`plugins/engineerIdentity.ts` verifies LÉLU session first (offline) then
Supabase (token verified BY Supabase, as before). `identityConfigured()` is
true when **either** is configured; refusals are provider-neutral and never
echo a token or key.

---

## 4. Test-account dependency removed

- Four deterministic suites replace any need for a live account:
  `tests/identity-independence.test.ts`, `tests/lelu-session.test.ts`,
  `tests/persistence-provider.test.ts`, `tests/supabase-unavailable.test.ts`.
- `scripts/verify-authenticated-hydration.mjs` is unchanged as a **live**
  integration check, but without its fixture it now prints NOT RUN and exits
  **2** instead of failing with ENOENT. Exit 2 is documented as "not verified
  here", never a pass.
- No new Supabase project, account, paid service or card was created. No CI
  secret was added.

---

## 5. Verification (actual commands and results)

Run on this checkout, 2026-11-29, Node v24.22.1. Dependencies installed with
`npm install --no-package-lock` because `package-lock.json` is out of sync
with `package.json` (pre-existing; CI installs with `bun install
--frozen-lockfile`). The lockfile was not modified.

| command | result |
|---|---|
| `npx tsc -b --force` | **exit 0** |
| `npm run build` (`tsc -b && vite build`) | **exit 0**, `✓ built in 3.36s` |
| `npm test` (full deterministic suite) | **3689 tests, 3647 pass, 9 fail, 33 skipped** |
| 4 new suites only | **35/35 pass** |
| focused identity/admission/engineering/access-gate suites | **58/58 pass** |
| security/auth regression suites (`security-containment`, `permission-contract`, `local-only-operation`, `supabase-env`, `email-auth`, `api-ecosystem`) | **94/94 pass** |
| `npm run verify:hydration` with no fixture | **exit 2**, prints NOT RUN |
| `npx tsx scripts/verify-identity-independence.ts` | **5/5 properties held**, exit 0 |
| `npx oxlint` | 617 warnings, 3 errors — **identical to the unmodified tree**; the changed files alone: 0/0 |

### The 9 failures are pre-existing (evidence)

The same nine tests were run with this mission's tracked changes stashed
(`git stash push` → run → `git stash pop`), producing the identical list:

```
✖ no workflow hands a provider credential to a build        (credential-exposure.test.ts)
✖ the coat and catsuit handbags are their own nodes          (foundry-m25c.test.ts)
✖ the three sources are ordered per component, not per source(foundry.test.ts)
✖ GenesisInterface does not render the placeholder overlay UI(genesis-interface.test.tsx)
✖ GenesisInterface renders interactive controls …            (genesis-interface.test.tsx)
✖ the Universe composer passes documents to GenesisChat …    (mission11-integration.test.ts)
✖ each chat window owns one expandable control tab           (mission11-integration.test.ts)
✖ V2's committed evidence matches the source as it is now    (neural-multiverse.test.ts)
✖ skipping is a remembered, first-class answer               (supabase-config.test.ts)
```

None of these files or their subjects were touched by this mission. They were
not converted to skips and not edited to go green.

### The 33 skips and why

Existing conditional skips, unchanged: no Python interpreter
(`deploy-pull-agent`, `ui-fix-deploy`), no PostgreSQL server binaries
(`supabase-security-closure`), missing CC0 reference library
(`lelu-reference-pipeline`), `LIVEKIT_LIVE_ENV` not set (`livekit-token`),
missing foundry GLB/reference atlas assets, and an IndexedDB-dependent
correction test that this runtime cannot exercise.

### Configuration A — Supabase connected

No live project credentials or test account were available in this
environment, so live PostgREST hydration was **not run**. What was run and
passed against the existing client: `tests/supabase-config.test.ts`,
`tests/supabase-env.test.ts`, `tests/local-only-operation.test.ts`,
`tests/email-auth.test.ts`, `tests/access-gate.test.ts`,
`tests/engineering-workspace.test.ts`, plus the full suite above. The client,
schema, RLS and sync paths are byte-for-byte unchanged. This is a real
limitation, stated as one.

### Configuration B — Supabase unavailable

Covered by `tests/supabase-unavailable.test.ts` and the verify script:
boot returns `disabled` with **0** network requests; no provider ⇒ identity
refused with 503; owner session verifies with 0 requests; forged/expired
sessions 401; allowlist removal 401; persistence reports local-only and never
"synchronized"; engineering still requires autonomy + explicit grant and a
service principal cannot apply.

---

## 6. Security findings

1. **Engineering eligibility for the passphrase holder.** When
   `LELU_ENGINEER_TOKEN` is unset and a LÉLU owner session exists, the owner
   can now reach the engineering runtime without Supabase — the intended
   independence. On a public host **keep `LELU_ENGINEER_TOKEN` set**; when it
   is set, it remains the required authority on every engineering route.
2. **Legacy cookies in email mode are refused** (one re-login). They could
   not name a user, so accepting them would have bypassed the new allowlist.
3. **Revocation now exists**: allowlist removal, owner change and
   `LELU_SESSION_EPOCH` invalidate live sessions. Previously a cookie was
   valid until expiry regardless of admission changes.
4. **No privilege is derived from user-editable metadata**; only
   `app_metadata.lelu_role` (server-written) or LÉLU's own admission policy.
5. **No new secret handling**: tokens are HMAC-SHA256 with `timingSafeEqual`;
   refusals and status lines contain names and booleans only.
6. **A missing provider never grants anything**: every absence path ends at
   `null` identity or `remote: false`.

---

## 7. Deployment steps

No migration, no schema change, no data operation. All new environment
variables are optional:

```sh
LELU_OWNER_EMAIL=            # owner address (owner authority, admitted implicitly)
LELU_ACCESS_EMAILS=          # allowlist; email sign-in still uses Supabase Auth
LELU_SESSION_SECRET=         # set so sessions survive a restart
LELU_SESSION_DAYS=30
LELU_SESSION_EPOCH=0         # bump to revoke every session
```

Supabase configuration, database, RLS and sync continue exactly as before.
To verify the live integration where a project exists: start a dev server with
`SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`, place the dedicated E2E session at
`e2e-session.json`, then `npm run verify:hydration` (0 = passed, 1 = failed,
2 = not run).
