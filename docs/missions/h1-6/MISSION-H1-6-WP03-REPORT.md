# MISSION H1.6 — WP03: AUTONOMOUS SOURCE-CODE MODIFICATION

Date: 2026-11-30
Branch: `mission/h1-6-autonomous-self-development`
Base: `5aa0c7d1390fd3bd1830555d043dbc2ba681c56f` (WP02), parent `9fe83cee…` (H1.5.1)
Delivery commit: the commit containing this record (`git log -1`).
Work package: WP03 only. **WP04 is not started.**

---

## 1. Verdict

| Acceptance criterion | Result | Evidence |
| --- | --- | --- |
| Six direct storage calls reduced to zero | **PASS** — 6 → 0 in `GenesisCore.tsx`; the detector produces no finding for the file | `wp03-implementation.json` → `criteria`, `after.targetSites: 0` |
| Obsolete `window.name` writes eliminated or justified | **PASS** — the write is gone; one conditional clear remains, for migration only (1 assignment, no value write) | `behavior.adapterWindowNameAssignments: 1`, `adapterPersistsToWindowName: false` |
| Legacy workspace data remains readable | **PASS** — old `lelu.workspace` bytes, session fallback, and the component's old `window.name` shape all read; the old shape is imported once | 19-test suite, cases 1–3, 10–13 |
| Backend precedence preserved or intentionally migrated with evidence | **PASS** — localStorage → sessionStorage → legacy name, including a stale first backend that must not hide the second; the one intentional change is documented | test "a stale first backend cannot hide…", §12 |
| Migration tests pass | **PASS** — 19/19 | `tests/h1-6-workspace-preference.test.ts` |
| TypeScript and build pass | **PASS** — `tsc -b --force` exit 0; `npm run build` exit 0 (`✓ built in 4.09s`) | `wp03-build.log` |
| No new package dependencies | **PASS** — `package.json` untouched | no diff |
| No duplicate persistence system | **PASS** — the adapter owns no storage; every call goes to `KvStore` | `src/core/storage/workspacePreference.ts` |
| Runtime adoption demonstrated | **PASS** — production server returns the new chunk as `text/javascript`, marker inside, served bytes hash = built file | `wp03-runtime-adoption.json` |
| Changes survive restart | **PASS** — simulated reload in the suite; the same chunk is served after a server restart | suite "+ restart", adoption `identicalAfterRestart: true` |
| No unrelated regression or weakened test | **PASS** — every pre-existing failure reproduces on the untouched WP02 tree; no assertion was relaxed | `wp03-baseline-*.log`, §11 |
| WP02 proposal updated with actual results | **PASS** — same proposal id, status `Integrated`, implementation record and a journal entry | `wp03-runtime-store.json` |
| If the hypothesis were wrong, stop and revise | **Not needed** — the hypothesis held; the plan was corrected before editing (authority choice), see §3 | |

---

## 2. What she did

1. Read WP02's archived evidence and re-derived the target: `persistence-bypass@src/app/scene/genesis/GenesisCore.tsx`, 6 sites at lines 887, 893, 910, 912, 919, 921, its hypothesis, four criteria, plan and proposal id `68a7fd49-498c-4cca-86d9-da3f72f626ed`. The record script refuses to run if the finding, its six sites or the selection disagree with that evidence.
2. Read the actual code: the component's three-backend block (localStorage, sessionStorage, `window.name`), `KvStore` (the owner), `MediatedStore` and its local provider.
3. Measured both candidate authorities before writing anything (§3) and chose `KvStore`.
4. Implemented the adapter and replaced the block; kept the key and the stored bytes.
5. Wrote 19 tests for the contract the old code actually had, including the legacy shapes and failure modes.
6. Ran typecheck, the migration suite, the persistence regression suites, and the production build; served the build and proved the new chunk is what runs.
7. Recorded before/after detector results, source hashes, checks and the updated proposal; verified from a second process.


---

## 3. The plan was verified, and corrected

WP02's plan named `KvStore` **with** `MediatedStore`. Reading both was enough to change that:

- `MediatedStore` routes through the registered local provider, and `LocalPersistenceProvider` writes to the first storage it finds (`localStorage`) and never mirrors to `sessionStorage`. This preference exists for environments where `localStorage` is blocked (sandboxed preview iframes, mobile tab restore), so mediation would remove the fallback.
- Mediation also relocates the key to `lelu.persistence.workspace`; key identity is what keeps existing values readable.
- `KvStore` is the single local authority anyway: the provider delegates to it, and it writes both backends, reads localStorage → sessionStorage, migrates its own legacy `window.name` shape, and returns whether a write was accepted.

So the hypothesis ("route through the persistence owner") held; the plan's second owner did not. That decision, with its evidence, is in `decisions` of `wp03-implementation.json`.

The code also showed something WP02 could not: the component's `window.name` format (`lelu:lelu.workspace:genesisv2`) is **not** the format `KvStore` migrates (`lelu.workspace=<value>`). Dropping the old branch without an import would silently lose the last workspace on devices where both storages are blocked. The adapter imports it explicitly.

---

## 4. Implementation

| File | Change |
| --- | --- |
| `src/core/storage/workspacePreference.ts` | **New, 154 lines.** Adapter only: `readWorkspacePreference()` / `persistWorkspacePreference()` delegating to `KvStore`; one-time import + clear of the component's old `window.name` value. |
| `src/app/scene/genesis/GenesisCore.tsx` | 77 lines changed (−56 net): the private three-backend block and `WORKSPACE_KEY` removed; the two functions imported; four call sites renamed. No other behaviour touched. |
| `src/core/storage/KvStore.ts` | +27 lines: `rawValues(key)` — read-only, per-backend text, in precedence order. Needed because the old contract was "the first backend holding *this value*", not "the first backend that answers". |
| `src/core/selfdev/ImprovementQueue.ts` | +63 lines: `ImplementationRecord` and `recordImplementation()`, so a proposal can carry its own measured results instead of pointing at a report. |
| `tests/h1-6-workspace-preference.test.ts` | **New, 19 tests.** |

The adapter's whole read path:

```ts
const kv = KvStore.getInstance();
if (kv.getRaw("workspace") === "genesisv2") { clearLegacyName(); return "genesisv2"; }
if (kv.rawValues("workspace").includes("genesisv2")) { clearLegacyName(); return "genesisv2"; }
return adoptLegacyName();  // copies the old window.name value in, then clears it
```

`KvStore` prefixes `lelu.`, so `"workspace"` is stored at `lelu.workspace` — the same address, same raw string (`genesisv2`, not JSON), so old builds and new builds read each other's writes.

### 4.1 Behaviour matrix (old → new)

| Situation | Old component | New adapter | Test |
| --- | --- | --- | --- |
| `lelu.workspace = genesisv2` in localStorage | read | read | "an existing localStorage value…" |
| only sessionStorage has it | read | read | "an existing sessionStorage value…" |
| stale/foreign first backend, real value second | read second | read second (`rawValues`) | "a stale first backend cannot hide…" |
| stale value, nothing behind it | no preference | no preference | "a foreign first value…" |
| write, then reload | both backends written | both backends written, raw bytes | "+ reload", "raw text, not JSON" |
| clear | both backends removed | both backends removed | "clearing removes both…" |
| only old `window.name` shape | read, never migrated | read, migrated, old copy cleared | "imported, not dropped" |
| old shape + both storages blocked | read, still written on every save | read; migration fails; copy kept | "legacy value is kept…" |
| `remove()` with a stale `window.name` copy | cleared | cleared (so it cannot resurrect) | "clearing removes the old name copy…" |
| unrelated `window.name` owner | **clobbered** (`= ""`) | preserved | "never clobbered" |
| localStorage blocked | session written | session written, refused backend cleared | "blocked localStorage…", "refused backend…" |
| both storages blocked, saving | `window.name` write persisted it | **no write; returns false** | "reported as failed, not as saved" |

The last row is the one intentional behaviour change (§12).

---

## 5. Decisions made in code

1. **`KvStore`, not `MediatedStore`** — evidence in §3.
2. **Same key, same bytes** — `"workspace"` + `setRaw`, so `lelu.workspace` and raw `genesisv2` are unchanged; no data migration, no rollback copy needed.
3. **`rawValues` added to the owner** — preserving a precedence the component really had, without letting the migrated code read storage itself.
4. **No `window.name` write** — `KvStore` measured it at 7.9 ms for 422 KB (vs 4.6/3.4), cross-origin readable, one key at a time, and stopped writing it. The adapter keeps a read-only import because the component invented that format before the owner did.
5. **Separate adapter module** — the behaviour is testable without mounting React; it owns no map, cache or serialisation.
6. **`ImplementationRecord` on the proposal** — "Integrated" without its measurement is an unverifiable claim; the record travels with the proposal.

---

## 6. Tests

19 cases, all passing, in `tests/h1-6-workspace-preference.test.ts`:

| Group | Cases |
| --- | --- |
| Existing values | localStorage; sessionStorage; none; raw-bytes shape preserved |
| Precedence | both backends; stale first backend + real second; foreign only |
| Write / reload / clear | write survives re-read; clear removes both copies |
| Legacy `window.name` | import + clear; kept when no backend accepts; KvStore's own older shape; cannot resurrect; foreign name preserved |
| Failure | blocked localStorage; refused backend cannot leave a stale value; no backend accepts → `false`; blocked reads → absent |
| SSR | no `window` → `null`, no write |

**Failures encountered and corrected while testing**

1. The "refused backend" case initially exercised `remove()`, which does not go through the write path. Rewritten to write while `localStorage` refuses, then assert the owner cleared the stale copy and the new value survives in sessionStorage — the actual regression risk.
2. The first adoption probe fetched the chunk by bare filename and got HTTP 200 — the SPA fallback, not JavaScript. Corrected to `/assets/<chunk>`, with content-type and byte-hash equality as the real check.
3. The behaviour recorder counted `window.name === …` as an assignment. Comment-stripped source plus `=(?!=)` now reports 1 assignment (the clear) and no value write.

No test was weakened, skipped or deleted. The pre-existing failures in §11 were left failing rather than edited.

---

## 7. Before / after detector

| Metric | WP02 (before) | WP03 (after) |
| --- | --- | --- |
| Findings | 57 | 56 |
| Persistence-bypass findings | 15 | 14 |
| Direct storage calls outside the owner | 41 | **35** |
| Sites in `GenesisCore.tsx` | **6** | **0** |
| Finding `persistence-bypass@…GenesisCore.tsx` | present, 71/100, rank 1 | **absent** |
| Comment-documented silent catches | 387 | 382 |
| Tree digest | `44211dc25a1b7040` | `9875b677f107577d` |

The silent-catch census dropped by exactly 5 because the removed block carried five comment-documented catch blocks of its own. That is a count of code, not a change in the rule; undocumented silent catches remain 0.

The detector run after the fix selects `persistence-bypass@src/og/components/universe/ChatPanel.tsx` (65/100) as the next candidate. That is expected — the engine re-ranks the remaining tree — and WP03 did not act on it.

---

## 8. Checks

| Check | Command | Exit | Result |
| --- | --- | --- | --- |
| Typecheck | `npx tsc -b --force` | 0 | no diagnostics |
| Migration suite | `tsx --test tests/h1-6-workspace-preference.test.ts` | 0 | 19/19 |
| Cognition suite | `tsx --test tests/h1-6-autonomous-engineering-cognition.test.ts` | 0 | 14/14 |
| Journal/playbook | `tsx --test tests/self-change-awareness.test.ts` | 0 | 6/6 |
| Persistence provider | `tsx --test tests/persistence-provider.test.ts` | 0 | 6/6 |
| Durable continuity | `tsx --test tests/h1-2-durable-continuity.test.ts` | 0 | 19/19 |
| Production build | `npm run build` | 0 | `✓ built in 4.09s` |
| Runtime adoption | `bash scripts/h1-6/prove-runtime-adoption.sh` | 0 | 200, `text/javascript`, marker present, hash match, restart identical |
| Detector re-measure | `analyzeRepository` over the live tree | 0 | target absent, 35 remaining sites |
| Implementation record | `npx tsx scripts/h1-6/record-implementation.ts` | 0 | all criteria met |
| Record verifier | `npx tsx scripts/h1-6/record-implementation.ts --verify` | 0 | 7/7 |

---

## 9. Runtime adoption

`vite preview` on `dist/` (the production build), port 4177:

- `/` → 200, references `index-B15eirKN.js`;
- `/assets/workspacePreference-DjrZuyI7.js` → 200, `text/javascript`, contains the legacy marker and the `rawValues` call;
- served chunk SHA-256 `804cbbff…52202` = built file SHA-256; the main chunk contains the same marker;
- after killing and restarting the server, the chunk is still 200 with the same hash.

The served bytes are what the built application loads, not the SPA fallback (recorded because the first probe made exactly that mistake).

---

## 10. Source hashes

| File | WP02 (`5aa0c7d1`) | WP03 |
| --- | --- | --- |
| `GenesisCore.tsx` | `885d8584…aee87c` | `f661ac3e…65a4755` |
| `KvStore.ts` | `d77ec634…5637390f` | `da2e8d5e…d42ead9` |
| `ImprovementQueue.ts` | `b4e6c572…c706c68f` | `93514b69…6ac18cd0` |
| `workspacePreference.ts` | — (new) | `42105835…05de282` |
| `tests/h1-6-workspace-preference.test.ts` | — (new) | `bfab92f6…e80f098` |

`git diff --stat 5aa0c7d1 -- src tests` → 3 files changed, +99/−68, plus the two new files.

---

## 11. Regression analysis

Two suites fail on this branch. Both fail identically on the untouched WP02 tree, extracted from git and run with the same command:

| Suite | WP02 tree | WP03 tree | Failing names |
| --- | --- | --- | --- |
| `tests/streaming-persistence.test.ts` | 12 pass / 3 fail | 12 pass / 3 fail | "the deltas do land…", "a finished turn is durable immediately…", "streaming writes are coalesced…" |
| `tests/mission11-integration.test.ts` | 4 pass / 2 fail | 4 pass / 2 fail | "the Universe composer passes documents…", "each chat window owns one expandable control tab" |

They are stale or timing-dependent assertions in files WP03 does not touch (`ChatUniverse.tsx` no longer contains the code the test greps for; the three streaming cases are timing-based). Baseline logs: `wp03-baseline-streaming.log`, `wp03-baseline-mission11.log`. They are recorded, not fixed — fixing them is unrelated work and would have been a second, silent scope.

---

## 12. The one intentional behaviour change

If **both** `localStorage` and `sessionStorage` are blocked, the old component still persisted the preference in `window.name`. The new adapter does not write `window.name`; it returns `false`, which the test asserts.

Why this is the right trade:

- the owner measured `window.name` as the slowest write (7.9 ms / 422 KB), readable across origins and single-key — it holds one string for the whole window, so this preference and any other user of it evict each other;
- `KvStore` had already decided to stop writing it and only reads it for migration; duplicating that write in a component is exactly the bypass WP02 found;
- in that environment the preference is a convenience (which workspace to reopen), and a visible failure is better than a hidden duplicate store.

Legacy values in `window.name` are still read and migrated whenever a real backend accepts them, so no existing device loses its last workspace.

---

## 13. Hypothesis verdict

**Satisfied.** All four criteria met, with one caveat stated above:

| Criterion | Before | After | Met |
| --- | --- | --- | --- |
| direct storage calls in `GenesisCore.tsx` | 6 | 0 | yes |
| call sites exercised by a migration test | 0 | 6 (19 cases) | yes |
| typecheck exit code | 0 | 0 | yes |
| detector sites for this finding | 6 | 0 | yes |

The hypothesis predicted that routing the calls through the owner would remove the bypass and make failures reportable. Both are measured: the detector no longer finds the module, and a blocked write now returns `false` instead of disappearing into a `catch`.

---

## 14. Her records

- **Proposal** `68a7fd49-498c-4cca-86d9-da3f72f626ed` — status `Integrated`, `implementation` record attached (files, hashes, criteria, checks, tests, behaviour), history event appended. WP02 ran headlessly, so its queue write was a no-op; the proposal was rebuilt from WP02's evidence (checked field by field against it) and merged into the real queue before the update. That reconstruction is recorded, not hidden.
- **Journal (runtime)** `d4250cd1-251f-4f10-bcbf-21c60c326f8f` in `wp03-runtime-store.json`, `verified: true`.
- **Journal (repository)** `leluverse/self/journal/2026-11-30-h1-6-wp03-workspace-persistence.md`.
- **Playbook** `h1-6-implement-selected-improvement`.

---

## 15. Limitations

1. **No browser session.** The suite uses a storage shim; the production build was served and fetched, not driven through React in a real browser. The UI behaviour (scene restore on mount) is covered by the same functions but not by a rendered run.
2. **Headless queue storage.** The updated proposal lives in the runtime-file store, not in a browser's localStorage. The queue code path, `KvStore` and the shim are real; the storage medium is the runtime provider.
3. **`rawValues` is a small owner addition.** It is read-only and tested through the precedence case; it is still a change to the persistence owner's surface, made because the old contract needed it.
4. **Pre-existing failures remain.** Two suites fail exactly as they did before; they are reported, not repaired.
5. **Build artefacts are not committed** (`dist/` is ignored); the build log and adoption record are.

---

## 16. Reproduce

```bash
npm run build
bash scripts/h1-6/prove-runtime-adoption.sh
npx tsx scripts/h1-6/record-implementation.ts
npx tsx scripts/h1-6/record-implementation.ts --verify
./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test tests/h1-6-workspace-preference.test.ts
npx tsc -b --force
```

Evidence: `docs/missions/h1-6/evidence/wp03-{implementation,implementation-verify,runtime-adoption,runtime-store}.json`, `wp03-build.log`, `wp03-hashes-{before,after}.txt`, `wp03-baseline-*.log`, and the archived WP02 record `engineering-cognition-wp02.json`.

WP04 not started.
