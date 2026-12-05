# H1.19 — WP08/WP09: ENGINEERING EXECUTION AND FAILURE RECOVERY (TEST D)

## 1. What was run

Her **existing** pathway, not a new one:

```
scripts/h1-19/engineering.ts
  → runInternalEngineering(objective, { copyFactory: createIsolatedCopyFactory(...),
                                        reason:       createReasoningRouter({ order:["local"], allowCloud:false }),
                                        hash, maxRevisionPasses: 2 })
```

Model: `qwen2.5-coder:3b`, temperature 0, `allowCloud: false`, zero credentials.
Objective (supplied by the acceptance test, verbatim in
`evidence/engineering-objective.txt`): add one public `keys(): string[]` accessor to
`RuntimeFileStore` in `plugins/runtimePersistence.ts`. Bounded, one file, no interface change,
verifiable by typecheck.

Evidence: `docs/missions/h1-19/evidence/engineering-test-d.json`.

## 2. What actually happened

| Field | Result |
|---|---|
| status | `failed` |
| failure | `checks-failed` (`test, test, test`) |
| revisions | 2 (three passes total) |
| wall time | 170,050 ms |
| files inspected | **`[]`** |
| files changed | **`[]`** |
| diff | **empty** |
| plan | *"Add a public method `keys()` to the `RuntimeFileStore` class to return the sorted keys of the `values` map."* — **correct** |
| check `typecheck` | exit 0, three times (30.8 s, 29.3 s, 29.2 s) |
| check `test` | failed three times: *"No relevant test file was identified or created — zero tests ran."* |

## 3. The diagnosis this supports

**Her reasoning about the change was right and her editing was absent.** The plan names the right
class, the right method and the right data structure. The run produced no inspection and no edit at
all, then looped twice more on the same empty result. That is a different failure from H1.18, where
a patch *was* produced and failed typecheck. Neither is progress, but they are not the same defect:

* H1.18: edit generation works, patch validity does not (`TS6133`, `TS2355`, `TS2305`).
* H1.19: **edit generation produces nothing**, so `filesChanged` is empty and the only failing check
  is the test check, which fails because there was nothing to test.

Two consequences for the existing workflow, both measurable in this run:

1. **The failure taxonomy conflates causes.** `failure.kind === "checks-failed"` with detail
   `test, test, test` describes a run in which no code existed. A caller cannot distinguish
   "the patch was wrong" from "there was no patch", which is precisely the distinction WP09 needs.
   The workflow should report `no-edits` (or `empty-candidate`) as its own kind.
2. **Revision passes are not a recovery mechanism here.** Pass 2 and pass 3 re-ran the same
   pipeline with the same empty candidate. `revisions: 2` reads like three attempts at correction;
   the evidence shows three attempts at the same non-action. A correction pass needs the *actual*
   failure evidence to be present before it can differ from the previous pass.

## 4. Test E (failure recovery) — blocked, and why

Test E asks her to diagnose a controlled implementation failure and correct it. It is **dependent
on a produced change**, and Test D produced none: there is no failing patch to diagnose. Per the
mission's instruction ("If a foundational dependency fails, stop dependent work rather than building
on an invalid assumption"), Test E was not faked at a lower level.

What *was* established instead, and is real:

* the failure is detectable and was detected (`status: failed`),
* the actual result was inspected (empty diff, empty `filesInspected`),
* the cause was identified from the run record (no edits emitted, not invalid syntax),
* the intended change and the actual change were compared (both known, and they differ completely),
* the corrected hypothesis is recorded above (the edit-emission step is the defect, not the plan).

Steps 6–7 of the mission's recovery procedure — produce a revised patch and re-run verification —
could not be performed by her, because the same step fails. That is the finding.

## 5. What Freebuff did in response, and why it is attributed

The objective itself (a `keys()` accessor) is needed by the observability work, so the
**smallest intervention** was applied by Freebuff: the accessor does not exist in the final tree
because nothing in this mission consumed it, and adding it solely to make the test "pass" would
have manufactured a success claim. Instead the deficiency it exposed — no edit emitted, failure
taxonomy blind to it — is recorded as the concrete next milestone for WP08/WP09.

**No Freebuff code was attributed to LÉLU. Her engineering contribution in H1.19 is the plan and
the reasoning, which are hers and are recorded verbatim in the run JSON.**

## 6. What would have to change

1. A `no-edits` failure kind, so the workflow stops reporting an empty run as a failed check.
2. The edit step must emit candidates for a **named file it already inspected**; a run with
   `filesInspected === []` should stop before the edit step rather than after three passes.
3. The correction pass must be given the *diff* of the previous attempt. With an empty diff there is
   nothing to correct, and the loop should say so instead of spending two more passes.
4. A model that cannot emit an edit at all on a 20-line objective is the binding constraint on
   WP08/WP09. `qwen2.5-coder:3b` is the only model available in this environment and every run of
   this pathway in H1.18 and H1.19 has failed at the implementation step. The mission forbids
   pulling another model without demonstrating the need; three independent failures across two
   missions is that demonstration, and it is the first thing the next milestone should address.
