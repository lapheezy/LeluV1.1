# LELU-AUTONOMOUS-VALIDATION

> **PROVENANCE.** Written by **Freebuff**. Every check below was run by Freebuff; no LÉLU execution
> exists for this mission. The mission asks LÉLU to validate her own work — that requirement cannot be
> met without her own attempt, and this document does not pretend otherwise. It records what was
> actually executed, with the log path for each claim.

**Branch:** `mission/h1-18-autonomous-engineering-ownership`
**Base:** `95a5f4a76d4c2969ec50ecc68d252fea230f25d6`
**Implementation commit:** `866f7bc8`
**Logs:** `.mission/logs/` (git-excluded; quoted below so the evidence survives the log directory)

## 1. Checks actually run

| # | Check | Command | Result | Log |
|---|---|---|---|---|
| V1 | Dependency install from the lockfile | `npm ci` | **exit 0** | `h1-18-install.log` |
| V2 | Typecheck (final tree) | `npm run typecheck` | **exit 0** | `h1-18-typecheck-post-memory.log` |
| V3 | Production build (final tree) | `npm run build` | **exit 0**, `✓ built in 6.33s` | `h1-18-build-post-memory.log` |
| V4 | Selection suites | `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/sketch-selection.test.ts tests/sketch-selection-integrity.test.ts` | **28 tests, 28 pass, 0 fail** (338 ms) | `h1-18-focused-final.log` |
| V5 | Full suite (final tree) | `npm test` | **3,927 tests — 3,882 pass, 12 fail, 33 skipped**, 573.4 s | `h1-18-full-final.log` |
| V6 | Playbook/journal schema | `tests/self-change-awareness.test.ts` in a fresh process | journal **valid** and names an existing playbook; playbook-step test fails for a **pre-existing** file (§4) | quoted below |

Earlier confirmations that the final tree inherits: `tsc -b` exit 0 and `vite build` exit 0 on the
base commit before any edit (`h1-18-typecheck.log`, `h1-18-build.log`), and the same two checks after
the implementation (`h1-18-typecheck-after.log`, `h1-18-build-after.log`). The final tree's V2/V3 are
the ones that count.

## 2. Baseline and comparison

| Run | Commit | Tests | Pass | Fail | Skipped | Duration |
|---|---|---|---|---|---|---|
| H1.17 record, before its change | `ff2e858a` | 3,899 | 3,855 | 11 | 33 | 569 s |
| H1.17 record, after its change | `95a5f4a7` | **not run** — the record says the suite did not complete after the change | — | — | — | — |
| This mission, final tree | `866f7bc8` | **3,927** | **3,882** | **12** | **33** | 573 s |

**Why the delta is +28 and not +15.** The recorded 3,899 was measured at `ff2e858a`, before the 13
`tests/sketch-selection.test.ts` tests landed in `623e24b7`. 3,899 + 13 = 3,912 at the starting commit;
3,912 + 15 new integrity tests = **3,927**. The count is internally consistent with the two records and
with the diff.

**Why the failure count is 12 and not 11.** The 11 in the previous record are all present and
unchanged. The twelfth — `every playbook step is runnable or an explicit instruction, and its script
exists` — comes from a file the previous mission committed at `623e24b7`:
`leluverse/self/playbooks/cosmos-creative-runtime-integration.json` uses `playbook`/`version` keys and
has no `id`, `title`, `why` or `steps`, so `readPlaybooks()` yields an object with no `id`. That
failure was **invisible to the previous record because its post-change full suite never completed**.

Evidence that it is pre-existing and not caused by this mission:

```
git cat-file -e 95a5f4a7:leluverse/self/playbooks/cosmos-creative-runtime-integration.json   → present at base
git log --oneline -- …/cosmos-creative-runtime-integration.json                              → 623e24b7 (base)
git status --porcelain leluverse/                                                             → only this mission's new files
```

and, decisively, running the suite with this mission's playbook **moved aside** leaves the same
assertion failing (while the journal test then fails too, because the journal names the playbook that
was moved): the malformed file is the cause, on both trees.

### Failure identities (all 12)

1. `GenesisInterface does not render the placeholder overlay UI`
2. `GenesisInterface renders interactive controls for the living scene`
3. `a finished turn is durable immediately, not in 250ms`
4. `each chat window owns one expandable control tab`
5. `no workflow hands a provider credential to a build`
6. `skipping is a remembered, first-class answer`
7. `streaming writes are coalesced, and a finished turn is durable`
8. `the Universe composer passes documents to GenesisChat's real send path`
9. `the coat and catsuit handbags are their own nodes`
10. `the deltas do land, on their own, without anyone flushing`
11. `the three sources are ordered per component, not per source`
12. `every playbook step is runnable or an explicit instruction, and its script exists` ← §4

**Identity diff against the recorded baseline: empty for the 11; one addition, pre-existing, not
caused by this change.** No failure mentions `SketchDocument`, `GenesisSketchPanel` or either selection
suite. **No regression is attributable to `866f7bc8`.**

## 3. What each check establishes, and what it does not

| Check | Establishes | Does **not** establish |
|---|---|---|
| V4 unit tests | the model policy: locked/hidden/missing selections are refused by identity, the key map is complete, Delete after a lock is a no-op | that the panel calls it correctly |
| V2 typecheck | the panel's rewiring is type-correct (dead imports removed, `editable` narrowing) | that any handler is reachable |
| V3 build | the app bundles and ships with the change | that it renders the overlay correctly |
| V5 full suite | nothing else in the repository regressed | anything about pixels or input |
| V6 schema test | the journal/playbook records parse and validate in a fresh process | that the runtime `DevelopmentJournal` loaded them |

## 4. Failure-path testing (the point of the change)

Covered by `tests/sketch-selection-integrity.test.ts` (15 tests, all pass):

- a locked layer refuses nudge, delete and duplicate, and returns **the same document object**
  (`applied: false`);
- a hidden layer does the same;
- a stale id is refused rather than treated as an empty document;
- the regression that motivated the change: lock the layer *after* selecting, then `Delete` → the
  document is `JSON.stringify`-identical to before;
- the whole keyboard contract, including `Shift` = 10 px and uppercase `D`.

Not covered anywhere: the panel's mid-gesture refusal (a React handler). The correction that restores
the element when a layer is locked during a drag is verified by typecheck and build only.

## 5. Persistence verification

- The document model's round-trip is covered by an existing test in the selection suite
  (`an edited document round-trips through JSON with its transform intact`) — model-level, not a
  browser reload.
- The change adds **no** storage key, no wire-format field and no new persistence path; selection
  remains transient by design. This is verified by reading `SketchStore` (key `sketches.v1`,
  unchanged) and by the diff: no storage file was touched.
- The new **engineering memory** records were verified to survive a process restart in the only sense
  this architecture supports: a fresh `tsx --test` process read them from disk, validated the front
  matter, and resolved the playbook the journal names (V6, journal test green).
- The runtime `DevelopmentJournal` (`lelu.selfdev.journal.v1` in persisted KV) was **not** exercised;
  it is not what the file-based records use, and no code was changed in it.

## 6. Interaction, browser and export claims — explicitly not made

| Claim | Status | Why |
|---|---|---|
| The overlay disappears when the tool changes | **NOT OBSERVED** | no browser session was driven this mission |
| A real `Delete` keypress does nothing on a locked layer | **NOT OBSERVED** | same; only the pure key map and the model are tested |
| The handles are absent for a locked selection | **NOT OBSERVED** | same |
| Mobile / touch behaviour | **NOT VERIFIED** | no mobile run in any mission record for this surface |
| A refused command does not change the saved document | **VERIFIED BY CONSTRUCTION** | refusal returns the input object; `store.save` is only called with a new object in `runSelectionCommand` and only on release in `finishSelection` |
| Export excludes the selection overlay | **VERIFIED BY READING** | `exportDocument(doc, format)` takes only the document; the overlay is DOM |

The previous mission's screenshots (`docs/missions/cosmos-creative-runtime/evidence/visual/15-…`,
`16-…`) are **not** evidence for this change: they predate it, and their own index discloses that
pointer input was synthetic.

## 7. Reproduction recipe

```bash
npm ci
npm run typecheck
npm run build
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test tests/sketch-selection.test.ts tests/sketch-selection-integrity.test.ts
npm test            # ~10 min; run it in a persistent terminal, not a detached one
```

`npm test` here exceeds a five-minute command cap: a detached run is reaped, and the earlier attempts
this mission were lost that way (`h1-18-baseline-full.log` has no exit marker). The authoritative run
was executed in the persistent terminal with its output redirected to `h1-18-full-final.log` and
`EXIT:1` appended.

## 8. Honest summary

- **Code:** typecheck, build and 28/28 selection tests pass; the full suite shows no regression and
  one newly visible pre-existing failure that belongs to the previous mission's record file.
- **Behaviour:** the refusal paths are proven at the model boundary; the panel's wiring is proven to
  compile, not to behave.
- **Autonomy:** nothing in this document is LÉLU's work. It is the validation of a Freebuff change,
  performed by Freebuff, and labelled that way.
