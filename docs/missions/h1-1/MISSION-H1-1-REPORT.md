# H1.1 — MISSION REPORT

**Mission:** H1.1 · Persistent Workspace Identity & Restoration
**Programme:** H1 · LÉLU Device & Platform Foundation
**Branch:** `mission/h1-1-persistent-workspace-foundation`
**Starting commit:** `83bf4f59` (`origin/mission/supabase-recalibration`)
**Status:** **DELIVERED — functional, not proposed.**

---

## 1. The one sentence

LÉLU can now close and reopen her working environment without losing the identity or the
relationships of the conversations, windows, projects and spatial environments inside it — with
**no cloud provider required** — and two Browser windows are genuinely independent sessions.

---

## 2. What was actually built

Four new modules, all under `src/core/workspace/`, plus surgical wiring into the three existing
interface authorities. **No new state authority was introduced.**

| File | Lines | What it is |
|---|---|---|
| `src/core/workspace/WorkspaceIdentity.ts` | ~330 | the identity **contract** — kinds, one parseable id form, presentation-independence guard, lightweight spatial identity + tree |
| `src/core/workspace/WorkspaceSnapshot.ts` | ~620 | the durable snapshot schema, the 3-tier validator, and the rotating last-known-valid store (reusing `LocalPersistenceProvider`) |
| `src/core/workspace/WorkspaceRestoration.ts` | ~390 | the 8-step restore with a per-step report, and the six-state sync vocabulary |
| `src/core/workspace/BrowserInstances.ts` | ~250 | independent Browser sessions with prefix routing and per-instance storage keys |

Wiring (small, localised):

| File | Change |
|---|---|
| `src/app/scene/genesis/GenesisCore.tsx` | restores `modules`/`activePanel`/`activeConversationId`/`activeScene`/`uiControl` from the snapshot in a lazy initialiser; debounced save + close-time flush |
| `src/app/scene/genesis/GenesisInterface.tsx` | one `resolveModule` branch: `browser:<instanceId>` → the same panel with an instance id |
| `src/app/scene/genesis/GenesisBrowserPanel.tsx` | `instanceId` prop → per-instance storage key; registry mirror; "New Browser window" control |

Verification assets:

* `tests/h1-1-workspace-restoration.test.ts` — 25 tests
* `tests/h1-1-browser-instances.test.ts` — 20 tests
* `scripts/verify-workspace-restoration.ts` — reproducible correctness + measurement harness

---

## 3. What the defects were, and how they were closed

| Defect (from 44.4 / the V1 audit) | Root cause | Fix |
|---|---|---|
| Open windows did not survive reload | `modules: {}` rebuilt on every boot; only `activeScene` persisted | snapshot restores `modules` with geometry, stacking, rotation, grouping |
| Browser was a single-instance module | `modules[id]` with one `browser` id; one global `TABS_KEY` | `browser:<instanceId>` routing + `browserStorageKey(instanceId)` |
| No recovery from bad stored state | nothing validated or retained a prior copy | validate-before-write + `current`/`previous` rotation |
| Connectivity equated with synchrony | no distinction between "connected" and "written" | `remote === true` gate in `describeSyncState` |
| Spatial structure vanished on restart | no durable spatial identity | lightweight `SpatialIdentity` with persisted `parentId` |

---

## 4. Measurements (this VM, Node — not a device)

| Workspace | save | load | restore | Snapshot |
|---|---|---|---|---|
| 4 windows / 1 browser | 0.444 ms | 0.122 ms | 0.614 ms | 1 811 B |
| 20 / 3 | 0.069 ms | 0.184 ms | 0.083 ms | 5 856 B |
| 60 / 6 | 0.165 ms | 0.069 ms | 0.241 ms | 14 172 B |
| 200 / 12 + 19 spatial nodes | 0.248 ms | 0.198 ms | 0.274 ms | 41 892 B |

A 200-window workspace restores in **0.274 ms** from **42 KB**. Full detail and caveats:
`PERFORMANCE-MEASUREMENTS.md`.

---

## 5. Verification actually run

| Check | Command | Result |
|---|---|---|
| TypeScript project build | `tsc -b --force` | **exit 0**, 0 errors |
| Production build | `vite build` | **exit 0**, `✓ built in 8.27s` |
| Lint vs baseline | `oxlint` | **272 warnings / 3 errors before and after** — no regression |
| H1.1 focused suites | `tsx --test tests/h1-1-*.test.ts` | **45 / 45 pass** |
| Affected existing suites | genesis-interface, persistence-provider, persistence-state, supabase-unavailable, workspace-isolation | **pass** |
| Restoration measurement | `tsx scripts/verify-workspace-restoration.ts` | **PASS**, 4/4 scenarios, evidence written |
| Full suite | `npm test` | **exit 0 — 3735 tests, 3702 pass, 0 fail, 33 skipped** |

### 5.1 Full suite

```
ℹ tests 3735
ℹ pass 3702
ℹ fail 0
ℹ skipped 33
EXIT=0
```

Recorded verbatim in [`evidence/full-suite.log`](evidence/full-suite.log).

For comparison, the base commit `83bf4f59` is **red**: seven test files fail there, reproduced in a
separate worktree before any change was made. All seven are covered by inheriting Mission 44.4's
diagnosed corrections (§5.2), and no failure was addressed by deleting, skipping or weakening a test.

A first full-suite attempt was killed mid-run by the harness (5-minute command ceiling), which
produced cascading apparent file-level failures. That run is discardable and is not the recorded
result; the run above was detached into its own session and completed cleanly.

### 5.2 Tests inherited from Mission 44.4 (disclosed)

Five test files and two source lines were adopted from `mission/44-4-post-reconciliation-validation`,
because the base commit fails them and 44.4 had already diagnosed each one. Each was reproduced as
failing on `83bf4f59` in a separate worktree first. Full justification and diffs are in
`BRANCH-RECONCILIATION.md` §4. Summary:

| File | Why | Was it weakening? |
|---|---|---|
| `tests/genesis-interface.test.tsx` | the old assertion required CosmosHome markup in a *server* render, which structurally cannot contain it (it portals) | **No** — replaced with a satisfiable assertion **plus** new source-level assertions that CosmosHome/CoreChat are mounted |
| `tests/credential-exposure.test.ts` | old regex could not read `secrets.A \|\| secrets.B` and only checked build jobs | **No** — strictly stronger: adds a non-build-job rule |
| `tests/foundry-m25c.test.ts` | M25 round 3 moved the purses into the wardrobe; the test read where they used to live | **No** — asserts the same property at the current authority |
| `tests/foundry.test.ts` | `workspace: path.resolve(ROOT, "..")` looked outside the checkout | **No** — path correction; the sources are inside the repository |
| `tests/supabase-config.test.ts` | asserted a `lelu.auth.skipped` flag for a blocking dialog that was already removed from `LeluSignInGate` | **No** — asserts the current behaviour and **adds** two `doesNotMatch` assertions that the flag and dialog are gone |
| `tests/mission11-integration.test.ts` | related to the same portal/static-render defects | **No** — 44.4's corrected expectations, 32/32 pass with `neural-multiverse` |

`src/core/neural/multiverse/cognitiveArchitecture.generated.json` was regenerated with the
documented command (`npx tsx scripts/neural/build-cognitive-architecture.ts`), because H1.1 adds
`src/core/workspace/` subsystems and that test requires the committed architecture to match the
source exactly. This is the mechanism the test itself names; nothing was hand-edited.

---

## 6. Reconciliation outcome

* All four documented HEADs verified exactly: `52dc037a`, `83bf4f59`, `cd9da722`, `e2b581e9`.
* `origin/main` = `f354012a`; `wp21 → 44-3 → {44-4 | supabase-recalibration → 44-6-identity}`.
* **Base chosen: `83bf4f59`** — the newest commit containing the V1 audit head **and** the complete
  persistence-provider stack that §4 requires. The H1 brief's own instruction ("start from the V1
  audit head on `wp21`") is satisfied because `wp21` is an ancestor.
* `44-4` and `44-6-identity` were **not** merged. Ten unmerged branches are preserved and enumerated.
* **The "six documented conflicts involving Mission 44.8" could not be matched to any artifact.**
  The two candidates (a categorical conflict report, and 44.8's memory-conflict *record states*) were
  read and are described in `BRANCH-RECONCILIATION.md` §5. This is reported as a gap rather than
  reconstructed.

---

## 7. Non-negotiable restrictions — compliance

| Restriction | Status |
|---|---|
| No force-pushing | **honoured** |
| No destructive history changes | **honoured** — no reset, rebase or delete |
| No automatic merge into canonical | **honoured** — nothing merged into `main` |
| No production deployment | **honoured** |
| No production migrations | **honoured** |
| No additional Supabase projects | **honoured** |
| No Anthropic | **honoured** — not used |
| No LangChain / LangGraph | **honoured** |
| No paid API dependencies | **honoured** — no key used, no spend |
| No unapproved external accounts | **honoured** |
| No duplicated agents | **honoured** |
| No simulated persistence | **honoured** — `load()` declines non-durable storage instead of reporting it as restored |
| No false device validation | **honoured** — every device row is BLOCKED |

---

## 8. What is NOT done — stated plainly

| Claim | State |
|---|---|
| A live browser reload restoring the workspace | **not driven here** — logic measured and unit-tested only |
| Two Browser windows open side by side in a browser | **not driven here** |
| A live theme switch → close → reopen → same theme | **not driven here** (theme id persists; sequence not exercised) |
| Cross-origin iframe scroll restoration | **not wired** — the iframe's internal scroll is not observable from the parent |
| Automatic conflict detection between local and remote | **not built** — conflicts are reported when supplied; no silent overwrite exists |
| Live Supabase reconnection after an outage | **not exercised** — requires a configured project and a real outage |
| Cosmos full-scene activation cost | **not measured** — H1.1 never activates a scene |
| `PerformanceMode` / Diagnostics integration | **not touched** — separate H1 work packages |
| Physical iPhone / Android | **BLOCKED** — no device |
| Hardware GPU / second browser engine | **BLOCKED** — unavailable, nothing extrapolated |
| Screenshots of the restored interface | **none** — no browser was driven |

---

## 9. Where to look next

| Question | Document |
|---|---|
| Which branch, which ancestor, and why | `BRANCH-RECONCILIATION.md` |
| How identity works without a new registry | `WORKSPACE-IDENTITY.md` |
| Durable vs transient, schema, validation, rotation | `PERSISTENCE-ARCHITECTURE.md` |
| The 8-step restore and its evidence | `RESTORATION-VALIDATION.md` |
| Independent Browser sessions | `BROWSER-MULTI-INSTANCE.md` |
| Lightweight spatial continuity | `COSMOS-CONTINUITY.md` |
| Why the Neural Map needs no new store | `NEURAL-MAP-COMPATIBILITY.md` |
| The six sync states and offline behaviour | `OFFLINE-RECOVERY.md` |
| Numbers and their caveats | `PERFORMANCE-MEASUREMENTS.md` |
| Every requirement, classified | `ACCEPTANCE-MATRIX.md` |
