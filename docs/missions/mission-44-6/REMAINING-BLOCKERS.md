# Mission 44.6 — Remaining Blockers

Ordered by what would block a canonical merge, not by effort.

## B-1 — Nine inherited test failures are not repaired on this branch

`npm test` on `83bf4f59` fails nine tests in seven files:

- `tests/credential-exposure.test.ts` — "no workflow hands a provider credential to a build"
- `tests/foundry-m25c.test.ts` — bag nodes
- `tests/foundry.test.ts` — source precedence
- `tests/genesis-interface.test.tsx` (×2) — `document is not defined` in a static render
- `tests/mission11-integration.test.ts` (×2) — attachment pipeline drift
- `tests/neural-multiverse.test.ts` — evidence drift
- `tests/supabase-config.test.ts` — the removed skip dialog

**None is caused by this mission**, and none was edited or skipped here.
`mission/44-4-post-reconciliation-validation` (`cd9da722`) contains repairs for
all of them, inspected and judged legitimate (they fix the defect and adapt the
assertion to measured reality). They are **not merged** to avoid conflating that
mission's acceptance with this one.

**Unblock:** integrate 44-4 after its own review, or cherry-pick its seven test
repairs and the two portal guards.

## B-2 — Live Supabase verification was not run

No project credentials, test account or `e2e-session.json` exist in this
workspace. `npm run verify:hydration` exits **2 / NOT RUN**. Nothing here proves
live PostgREST hydration, RLS behaviour or a real reconnect.

**Unblock:** on a machine with a dedicated project and fixture, run
`npm run verify:hydration` and a signed-in reconnect against a non-production
table.

## B-3 — `GET /api/engineer/status` still requires a token

In identity-only mode (token unset, LÉLU session configured) the status route
calls the token verdict unconditionally and answers 503, while the POST routes
accept a verified identity. The runtime is safe, but the client is told it is
disabled and the engineering UI will not engage.

**Unblock:** give the status route the same two-authority gate as the POST
routes, and add a test for identity-mode status. Left open here because it is an
availability change, not a security fix, and should be reviewed with the client's
`tokenRequired` handling.

## B-4 — Application stores are not provider-mediated

Local recovery is real and proven, but the eight domains still call `KvStore`
directly. `PersistenceStore` exists and the local provider implements it; no
store uses it. Cross-domain reconciliation, export and migration are therefore
not available through the provider API.

**Unblock:** migrate one domain at a time (development records first — they are
append-mostly), keeping `domainInventory.providerMediated` truthful until each is
done.

## B-5 — `mission/44-8` remains unintegrated

13 unique commits, six semantic conflicts (see `BRANCH-RECONCILIATION.md`). Not
merged by decision, with its branch intact at `a141c81e`.

**Unblock:** rebase 44.8 onto the current foundation in a dedicated branch, run
`tests/mission-44-8-acceptance.test.ts` against the combined tree, then integrate.

## B-6 — No runtime validation of workspace stage values

`WorkspaceStewardStore.setStage` accepts any string; `load()` filters unknown
values, so an untyped caller's write disappears on restart. TypeScript prevents
it in the app, but not at a boundary.

**Unblock:** validate against `STAGE_MODES` at write time and refuse/log rather
than accept-and-drop.

## B-7 — Chat's 250 ms coalescing window

A hard kill inside `COALESCE_MS` can lose the last write. Clean unloads flush via
`beforeunload` / `pagehide` / `visibilitychange`. This is a deliberate throughput
trade, not a bug to remove blindly.

**Unblock (if required):** persist synchronously on `visibilitychange` to hidden
(already done) and add a periodic flush for long sessions; measure before and
after, because per-token writes are the reason it exists.

## B-8 — `package-lock.json` is out of sync with `package.json`

Pre-existing: `npm ci` fails (missing `livekit-client@2.24.0`, `mediabunny` and
others). This mission installed with `npm install --no-package-lock` and left
both lockfiles untouched. CI uses `bun.lock`.

**Unblock:** regenerate the npm lockfile in a dedicated dependency commit; do not
mix it with a mission.

## B-9 — Policy decisions that are not defects

These are stated so they are not mistaken for omissions:

- A `member` can drive whitelisted engineering commands and workspace copies.
  Membership is an owner-controlled allowlist entry; narrowing it belongs in
  `ROLE_CAPABILITIES`.
- Studio, acquisition and integration routes treat an unset
  `LELU_ENGINEER_TOKEN` as "no second factor" and rely on the access gate. With
  no access gate configured, the whole deployment is open — pre-existing and
  loudly logged.
- `PersistenceState` still subscribes to `SupabasePersistence` for auth
  transitions (status itself is provider-neutral).
- Grants are not persisted. A long autonomous task spanning a reload asks again.
