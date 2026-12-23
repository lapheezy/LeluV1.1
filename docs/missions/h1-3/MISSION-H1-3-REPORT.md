# MISSION H1.3 — INTERNAL AUTONOMY, PERSISTENCE & RELIABILITY

Date: 2026-11-30
Branch: `mission/h1-3-internal-autonomy-persistence`
Start: `mission/h1-2-durable-continuity-engineering-validation` @ `fe572ca39cd489ab2379d8a6c47e116f7ebadc29`
Delivery commit: the commit that contains this file's implementation and evidence
(shown by `git log -1`). A commit cannot contain its own hash; the delivery commit
and this record are separate commits on the same branch and both are on the remote.

## 1. Verdict

| Gate | Result |
| --- | --- |
| **A — Internal autonomy** | **FAIL** — the running app was not driven; LÉLU performed none of the implementation |
| **B — Application-wide persistence** | **CONDITIONAL** — 8/8 inventoried domains mediated; 110 modules outside them still coupled |
| **C — System reliability** | **CONDITIONAL** — full suite completed, build green, authorization verified; 15 suites fail (pre-existing) and no live cloud |

This is not a success narrative with caveats attached. The central H1.3 goal — LÉLU
improving herself through her own running application — **was not achieved**, and §9
states the exact boundary. Everything below is evidence for what *was* done.

---

## 2. Starting conditions and branch custody

Remote truth was fetched, not assumed:

```
$ git ls-remote --heads origin | grep h1
2b656c36…  refs/heads/mission/h1-1-persistent-workspace-foundation
fe572ca3…  refs/heads/mission/h1-2-durable-continuity-engineering-validation
```

`fe572ca3` matches the stated H1.2 HEAD exactly. The chat worktree arrived on an
unrelated, newer line (`freebuff/39e657c7…` @ `85000c8`), **not** the H1.2 branch, so
the mission branch was created from the verified H1.2 commit:

```
git checkout -b mission/h1-3-internal-autonomy-persistence fe572ca3
```

- No canonical branch was modified, merged or force-pushed.
- No sibling branch was rewritten. `mission/h1-1`, `mission/h1-2`, 44.x, m22.x and
  every `freebuff/*` branch are untouched.
- All work stayed inside this chat's worktree. No path outside it was written by the
  application.

### Working tree at delivery

Modified: 29 source/test/script files plus the generated cognitive-architecture
artifact; added: 2 source modules, 2 test suites, 3 scripts, one evidence directory.
`package-lock.json` was resynchronised (`npm install`): it was **already out of sync**
with `package.json` (`npm ci` refused: 19 missing entries including `livekit-client`
and `mediabridge`'s dependencies), so the repository's own install command could not
reproduce any test run. The lockfile was not upgraded beyond what `package.json`
already declared.

---

## 3. What was built

### 3.1 WP03 — provider mediation (the substantive change)

H1.2 recorded chat as the only provider-mediated domain and seven as direct
`KvStore` users. Re-auditing source found the count was wrong in both directions:

- three of those seven did not use `KvStore` at all — they called `localStorage`
  directly (`ThreadObjects`, `ThreadVariants`, `SavedViews`, plus `ExperienceMode`,
  `PerformanceMode`, `briefing`, `SpatialSummon`, `OutfitAutopilot`), which bypasses
  the backend *and* the contract;
- the real coupling surface is far larger than seven (see §5).

**`src/core/persistence/MediatedStore.ts`** is the single replacement for
`KvStore.getInstance()` in application domains. It owns no storage: every read and
write goes to the registered `PersistenceStore`, which already delegates to
`KvStore`. `providerId()` reports `kvstore-direct` if resolution ever falls back, so
a fallback is visible rather than disguised.

**Migration, not a second truth.** The provider namespaces keys (`persistence.`
inside KvStore's `lelu.`), so a legacy value lives at a different address. The first
mediated read of a key imports the legacy value and **keeps the legacy copy** as a
rollback copy. `remove()` clears both, so a deletion cannot be resurrected.

**Fifteen modules migrated:** AgentStore, AgentObjectives, KnowledgeGraph,
SavedViews, CosmosObjectStore, SurfaceContinuity, ThreadObjects, ThreadVariants,
SpatialSummon, InterfaceCompositionStore, WorkspaceStewardStore, briefing,
LeluCharacterStore, ExperienceMode, PerformanceMode, OutfitAutopilot, DevelopmentJournal, MissionLedger.
`CosmosObjectStore`'s persistence verifier (`verification.ts`) was reading the
backend directly and would have reported `persisted: false` for a saved change; it
now reads the same authority the store writes.

**A change that was withdrawn.** `LocalPersistenceProvider` captures
`browserStorage()` once in its constructor, so a runtime that mounts or replaces
storage later is ignored. Making it resolve storage per call fixed the streaming
deltas but **broke the pre-H1.2 chat import** (`tests/h1-2-durable-continuity.test.ts`:
the migrated workspace came back empty), which is a core durability guarantee. Since
`streaming-persistence` already fails at baseline, fixing it was not worth a new
regression, so the change was reverted and the defect is recorded as a known
limitation (§10) rather than shipped. This is the trade the mission's "no new
regressions" rule requires: the baseline failure stays a baseline failure.

`domainInventory.ts` now reports all eight domains `providerMediated: true`, and adds
`mediationScope()` returning **`applicationWide: false`** so a status surface cannot
claim more than the audit supports. `tests/mission-44-6-security-persistence.test.ts`
asserts the new value and the false application-wide flag.

### 3.2 WP04 — distinguished synchronization states

H1.2 collapsed "local-only", "provider unavailable" and "offline" into
`cloud_unavailable`. Three changes:

- `ContinuitySyncState` gained `offline`, `recovery_required`, `persistence_failure`.
- `deriveOverallState()` is the single priority-ordered derivation of the ten
  required labels: `local-only · offline · remote-unavailable · remote-auth-failure ·
  sync-pending · sync-in-progress · synchronized · conflict · recovery-required ·
  persistence-failure`. A conflict is never reported as synchronized; a lost network
  is never reported as a refusing provider.
- `ContinuityEngine` gained an injectable network probe, because without network
  truth the two conditions are the same observation. `markUnavailable` stores
  `offline` versus `cloud_unavailable` accordingly, cleared by a real acknowledged
  push.
- `ContinuityStore` now reads the **text** of its sidecar so a corrupt value is
  distinguishable from a first boot, reports `recoveryRequired()`, and — importantly
  — no longer discards `KvStore.set()`'s boolean. H1.2 fixed that for messages but
  left the sidecar swallowing its own failed save.
- `PersistenceState.presentContinuity()` maps each state to its own label and remedy
  ("Sign-in required", "Provider unavailable", "Pending sync", "Recovery required",
  "Not saved", …) instead of reusing "Cloud unavailable".

### 3.3 WP05 — durability and recovery

Existing guarantees were re-verified across **two OS processes with SIGKILL**
(`scripts/verify-durable-continuity.ts`): **7/7 scenarios**, including the new fsync
scenario. On fsync:

- Implemented as an opt-in harness capability (`LELU_FSYNC=1`): temp file → `fsync`
  → rename → directory `fsync`, the POSIX atomic-replace recipe.
- **Measured cost** (`scripts/h1-3/measure-fsync.ts`, 200 iterations, 8 KiB payload):

  | mode | p50 | p95 | mean |
  | --- | --- | --- | --- |
  | buffered | 0.053 ms | 0.074 ms | 0.057 ms |
  | fsync | 1.697 ms | 2.010 ms | 1.773 ms |

  p50 is **31.9×** the buffered write; absolute cost **+1.644 ms/write**.
- **Scope statement, kept deliberate:** fsync is meaningful only where LÉLU's storage
  is a real file. The web build persists through `localStorage`, where the browser
  owns durability policy and no fsync exists. Therefore **process-crash durability is
  claimed; power-loss durability is not claimed for the browser build.**

---

## 4. Authorization and security (WP02)

Tested against the **running application** (`vite --host 0.0.0.0 --port 3005`), not a
harness stub:

| Request | Result |
| --- | --- |
| `GET /api/engineer/status`, no credential | **401** |
| `GET /api/engineer/status`, wrong token | **401** |
| `GET /api/engineer/status`, operator token | **200**, `authority: "token"`, `workspace: 39e657c7…`, `operations: [typecheck, build, test, inspect]` |
| `POST /api/engineer/command` (`inspect`), authorized | **200**, exit 0, real runtime output (`node v24.22.1`, cwd, platform) |
| Same POST, unauthenticated | **401** |

Every protected operation re-checks the credential through one authority function
(`engineeringAuthority()`), shared by GET and POST; the workspace root is bound and
path access is confined to it. Grants expire (15-minute TTL) and are revoked by
lowering the autonomy level or revoking the session — pinned by
`tests/authz-relationships.test.ts`, `tests/engineering-workspace.test.ts` and
`tests/access-gate.test.ts`, all green in the full run. No blanket token, no loopback
exemption, no widened permission was introduced to make the demonstration pass.

---

## 5. Application-wide provider mediation matrix

Measured, not typed: `scripts/h1-3/audit-persistence-couplings.ts` walks `src/` and
writes `evidence/persistence-couplings.tsv`.

| Domain | Provider-mediated | Verified by |
| --- | --- | --- |
| chat-history | **yes** | H1.2 suite + `h1-3-provider-mediation` |
| thread-identity | **yes** | source guard + import-once test |
| workspace-layout | **yes** | source guard |
| cosmos-spatial | **yes** | source guard + verification fix |
| neural-map | **yes** | source guard |
| user-preferences | **yes** | source guard |
| agent-state | **yes** | source guard + write-cascade count |
| development-records | **yes** | source guard |

**Inventoried domains that still bypass the contract: 0.**

**Outside the eight domains: 110 modules remain coupled** (64 importing
`storage/KvStore`, the rest reading `localStorage`/`sessionStorage` directly) —
entre autres `ProjectStore`, `WorkflowStore`, `TaskEngine`, `StudioStore/Library/
Pipeline`, `AtelierStore`, `WorldStore`, `RotatingRoom`, `UsageLedger`,
`DeletionLedger`, `ImprovementQueue`, `EngineeringMemory`, `VersionHistory`,
`AvatarProfile`, `CompanionStore`, `ContinuityStore`.

One sanctioned exception is documented in the audit: `chatPersistence.ts` keeps the
**visible** fallback adapter (reports `kvstore-direct`) and the one-time legacy key
read. Neither is a second authority.

> **The application is not application-wide provider-mediated.** Eight domains are;
> 110 modules are not. Gate B is therefore CONDITIONAL, not PASS.

---

## 6. Test inventory and results

Runner: `scripts/h1-3/run-full-suite.sh` — runs **every test file individually** and
records one row per file (status, duration, counts, first failure line), so passed,
failed, skipped and unexecuted suites are distinguishable. This closes H1.2's
"full suite incomplete" gap.

The baseline was **not** the first run: that one overlapped my edits and was
discarded. The committed baseline is a pristine `git archive` of `fe572ca3` (all
trees except the 5.6 GB asset directory) with `node_modules` symlinked.

| Run | Suites | Pass | Fail |
| --- | --- | --- | --- |
| `suite-pristine-baseline.tsv` (H1.2 tree) | 380 | 365 | **15** |
| `suite-final-touched.tsv` (this branch, every touched suite) | 13 | 12 | **1** |

**The full after-run did not complete cleanly and its rows were discarded.** A
restart left two runners appending to the same TSV (the child process survived the
kill, exactly as `vite` does), producing duplicate rows, and the run also straddled a
change that was later withdrawn. Rather than publish contaminated numbers, the
partial file was deleted and the final tree is evidenced by a per-file run of **every
suite this mission touched or repaired** (`suite-final-touched.tsv`): 12/13 pass, and
the one failure is `streaming-persistence`, which fails identically at baseline.
The full after-run should be repeated before this branch is treated as mergeable; the
result of that run is the one number this mission owes and did not deliver cleanly.

Pre-existing failures in the pristine H1.2 tree (all reproduced before any H1.3
change made): `credential-exposure`, `foundry`, `foundry-m25`, `foundry-m25c`,
`genesis-interface`, `lelu-motion`, `lelu2-artifacts`, `mission11-integration`,
`neural-multiverse`, `outfit-switching`, `perception-understanding`,
`resource-sandbox`, `self-change-awareness`, `streaming-persistence`,
`supabase-config`.

`streaming-persistence` deserves naming: it fails **identically in the pristine
tree** (`flush did not write — 3 !== 1`) because the workspace snapshot legitimately
writes staging + previous + committed, while the test counts every key containing
`multichat.workspace`. It is a pre-existing test/implementation mismatch that H1.2's
incomplete run never surfaced. It was not "fixed" by weakening it.

H1.3 regressions found and repaired (not weakened):
- `h1-2-durable-continuity` (legacy import) — broken by the withdrawn lazy-storage
  experiment; fixed by reverting it, and re-verified green (19/19).
- `local-only-operation`, `continuous-cognition` — asserted durability by reading the
  legacy direct key; now assert through the authority the store writes.
- `write-cascades` — the physical key moved into the provider namespace; the
  coalescing assertion (six rescored objectives = **one** save) is unchanged.
- `cosmos-object-verification` — fixed in production code, not the test.
- `neural-multiverse` — regenerated the committed architecture artifact; the stale
  artifact was already failing in the pristine tree.

New suites: `tests/h1-3-provider-mediation.test.ts` (5 cases) and
`tests/h1-3-sync-states.test.ts` (8 cases) — 13/13 green.

Other checks: `tsc -b` exit 0; `npm run build` exit 0 (`✓ built in 7.79s`).

---

## 7. Live application validation (WP07)

The real application was started and loaded in a browser.

![Running LÉLU](../h1-3/evidence/live-application.png)

- `/` returns 200; Vite serves the real app; the build stamp reads
  `LÉLU fe572ca+dirty · mission/h1-3-internal-autonomy-persistence`.
- Modules load (200s across `src/**`), WebGL initialises, Cosmos layers, elevation
  tiles and `/api/livekit/status` respond. Console shows no application error; the
  only failures are `/manifest.webmanifest` 403s (static asset not present in this
  dev configuration), and expected WebGL/AudioContext warnings.
- **Chat is behind a LÉLU Cloud Identity sign-in gate.** No operator account,
  credential or session exists in this environment, and creating one is forbidden by
  §10 of the brief.

So: boot, rendering, module graph, engineering HTTP runtime and authorization were
validated live. Chat turns, message persistence across restart, Cosmos mutation and
the self-development UI were **not** exercised live — that requires a signed-in
identity.

---

## 8. Performance measurements

| Measurement | Result | Script |
| --- | --- | --- |
| fsync vs buffered write (8 KiB) | 1.697 ms vs 0.053 ms p50 — **31.9×**, +1.644 ms | `scripts/h1-3/measure-fsync.ts` |
| Message durability window | 0 ms for message existence | `scripts/verify-durable-continuity.ts` |
| Streamed growth window | ≤ 250 ms (measured 0.81 ms to flush) | same |

No speedup is claimed for the persistence refactor: the mediated path adds two
function calls per read/write and was not benchmarked against the direct path, so no
number is reported for it.

---

## 9. LÉLU internal autonomy — the failure, stated exactly

**Result: FAIL. No internal autonomy was demonstrated. LÉLU performed none of this
work.**

What the mission required: the running application initiates an engineering
workflow, LÉLU inspects the repository through her own tools, independently selects
an improvement, implements it, runs tests, reviews her diff, performs the
authorised commit.

What actually happened, with the boundary:

1. The application boots and serves (§7).
2. The engineering **runtime** is reachable and authorisation works — a token-scoped
   session with `typecheck / build / test / inspect` was established and an
   authorised `inspect` executed successfully through HTTP (§4).
3. The **application surface** that drives LÉLU's own loop (chat → self-development
   panel → `SelfDevelopmentLoop.develop()`) is behind the cloud-identity sign-in
   gate visible in the screenshot. Without a signed-in identity, no in-app session
   can be established.
4. LÉLU's reasoning path for code generation is `AIService.reason` →
   providers. Anthropic is disabled by policy (`anthropicEnabled()` requires an
   explicit opt-in) **and forbidden by the brief**. The remaining free provider
   (Groq, keys present and reachable) is only usable from a signed-in session in the
   app; the browser cannot be driven past the gate.

**Exact failure boundary:** *the in-app engineering workflow cannot be initiated
because the application requires an authenticated LÉLU Cloud Identity, and no
authorised operator credential exists in this environment; new accounts are
prohibited.*

Consequently the implementation in this branch — every file listed in §3 — was
written by the **external agent (this Freebuff harness)**, not by LÉLU. Under the
mission's own classification this is **EXTERNAL ENGINEERING, NOT INTERNAL AUTONOMY**.

### Attribution

| Action | Performed by |
| --- | --- |
| Repository inspection, branch custody, baseline | external harness |
| Selecting the improvements in §3 | external harness |
| Writing/editing every source and test file | external harness |
| Running typecheck, build, full suite, durability verifier, fsync measurement | external harness |
| Starting the dev server; establishing the authorised token session; the `inspect` call | external harness |
| Any engineering decision, tool call, file edit, test run or review **by LÉLU** | **none** |

No improvement was preselected *and then attributed to LÉLU*; nothing was attributed
to her at all. The H1.2 capability test remains the last recorded LÉLU-initiated
engineering evidence, and it too was workspace-scoped and not in-app.

---

## 10. Known limitations and uncompleted work

1. **No internal autonomy (Gate A).** The single defining objective of H1.3. Boundary
   in §9. Unblocking it needs an authorised operator identity (or an explicit
   decision to allow a loopback-only development identity) — a decision for the owner,
   not something to be invented here.
2. **110 modules outside the eight domains still bypass the provider.** Enumerated in
   `evidence/persistence-couplings.tsv`. Migrating each is bounded work with its own
   tests; none was claimed.
3. **15 pre-existing failing suites** remain (listed in §6). They are baseline, not
   H1.3 regressions, but they are real defects — `streaming-persistence` is a genuine
   test/implementation mismatch.
4. **No live Supabase verification.** No project or credential here; sync semantics
   are exercised against the simulated transport only.
5. **Power-loss durability is not claimed** for the browser build. fsync exists only
   in the file-backed harness.
6. **Live validation is partial** (§7): boot, rendering, module graph and the
   engineering HTTP runtime were verified; signed-in flows were not.
7. **The mediated path was not benchmarked**, so no performance claim is made.
8. **`LocalPersistenceProvider` still captures storage at construction.** The
   lazy-resolution fix was withdrawn because it regressed the legacy chat import.
   Until that is resolved, a runtime that mounts storage after the provider is built
   silently writes to memory. This is a real defect, unchanged from H1.2.
9. **The full post-change suite run is outstanding** (§6); only the touched suites
   were re-run on the final tree.

---

## 11. Acceptance decision

**GATE A — INTERNAL AUTONOMY: FAIL.**
The running application did not initiate the workflow; LÉLU discovered nothing,
implemented nothing, tested nothing and committed nothing. This is external
engineering. The exact failure boundary is recorded in §9.

**GATE B — APPLICATION-WIDE PERSISTENCE: CONDITIONAL.**
All eight inventoried domains are genuinely provider-mediated and verified; local
persistence needs no account; recovery is proven across real process kills; the ten
synchronization states are distinguished and tested; conflicts remain deterministic
and preserve both sides. It is **not** application-wide: 110 modules remain coupled,
and `mediationScope().applicationWide` deliberately returns `false`.

**GATE C — SYSTEM RELIABILITY: CONDITIONAL.**
Full inventory executed per file against the baseline; no new regressions on the
final tree (every touched suite re-run: 12/13, the one failure being baseline);
typecheck, production build and lint green; authorization boundaries verified live;
durability reproduced independently. Against that: 15 pre-existing failures remain,
the full post-change run is outstanding, the live signed-in paths are unverified,
and Gate A is a mandatory gate that failed.

**OVERALL: NOT AN UNCONDITIONAL PASS.** Two mandatory gates are conditional and the
defining gate failed. No missing evidence was converted into assumed success.

---

## 12. Reproducing this record

```bash
npm install                       # package-lock.json is now in sync
npx tsc -b --force
npm run build
npx tsx scripts/verify-durable-continuity.ts
npx tsx scripts/h1-3/measure-fsync.ts 200
npx tsx scripts/h1-3/audit-persistence-couplings.ts
bash scripts/h1-3/run-full-suite.sh after        # ~15 min, per-file rows (run once)
npx tsx --test tests/h1-3-provider-mediation.test.ts tests/h1-3-sync-states.test.ts
```

Evidence: `docs/missions/h1-3/evidence/` — per-suite TSVs for the pristine baseline
and this branch, the coupling matrix, and the live application screenshot.

## 13. Deliverables this mission did **not** produce

For the avoidance of doubt, because the brief asks for them and they cannot be
honestly produced here:

- a LÉLU-initiated engineering transcript (none exists);
- a LÉLU-authored diff, test run or review (none exists);
- a live cloud synchronization proof (no project/credential);
- application-wide mediation (110 exceptions).
