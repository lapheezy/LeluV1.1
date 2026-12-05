# H1.19 — WP05–WP07: AUTONOMOUS OBJECTIVE GENERATION

## 1. The gap, as H1.18 left it

`POST /api/self/engineering/run` → `plugins/selfEngineeringApi.ts:321` → the reasoner at :160 →
`runInternalEngineering`. Everything downstream of "here is an objective" existed. **Nothing decided
that an objective was needed**, so every mission began with a person naming the work.

## 2. What was built, and what it deliberately did not build

`src/core/selfdev/AutonomousObjectiveCycle.ts` — one coordinator, ten stages, no new agent, no new
queue, no orchestration framework:

```
OBSERVE → IDENTIFY → INVESTIGATE → HYPOTHESIZE → PRIORITIZE → PLAN → AUTHORIZE   (run())
                                                                    → EXECUTE → VERIFY → LEARN   (execute())
```

It **reuses**, rather than duplicating:

| Stage | Reused component |
|---|---|
| OBSERVE | `persistenceProviderHealth()` (with the new `durable` field), `DevelopmentJournal.entries()`, `MissionCheckpointStore.outstanding()` |
| INVESTIGATE | an injected port; in this repository that is `RepositoryAnalyzers` (`persistenceBypassSites`, `silentCatchSites`, `structuralHotspots`) |
| PRIORITIZE | **`ImprovementPrioritizer.prioritize()`** — the same scorer the improvement queue uses, so an objective discovered here is ranked the same way as one that arrives any other way |
| AUTHORIZE | an injected port whose real implementation is `EngineeringAuthorization` |
| EXECUTE | an injected port whose real implementation is `runInternalEngineering` |
| LEARN | `DevelopmentJournal.record()` (unless a port is supplied) |

The cycle owns no storage, no execution and no grant.

## 3. Generation is not permission — structurally

Three properties, each tested:

1. **A proposal is data.** `ObjectiveProposal` carries no functions and `authorized: false` as a
   literal type. Test H walks every value in the object and asserts there is no function anywhere.
2. **A decision can only come from the authorize port.** The cycle records every `grantId` it
   issued in a private set. `execute()` refuses any decision whose `grantId` is not in that set —
   so a caller that writes `{ allowed: true, grantId: "forged" }` gets
   *"Refused: this authorization was not issued by this cycle."* and the executor is never called
   (asserted with a call counter).
3. **No port, no action.** With no execution port, `execute()` refuses regardless of the decision.

This matters because the obvious implementation — let the module that discovers work also call the
workflow — would make "LÉLU can generate objectives" indistinguishable from "LÉLU can act
whenever it likes". The mission's requirement that authorization stay separate is enforced by the
shape of the code, not by a prompt.

## 4. Expected-versus-actual, not "detectors that invent work"

`identifyDeficiencies()` has three explicit rules, and each one must be able to state **expected**
and **actual**:

| Rule | Expected | Actual |
|---|---|---|
| durability | a local provider that holds values across process boundaries | a provider whose health says memory-only |
| verification | engineering claims backed by a named check | journal entries recorded without one |
| unfinished work | objectives complete or record why not | objectives blocked/failed without recovery |

A rule that cannot name both sides does not produce a deficiency. `Test C negative control` feeds
the cycle a healthy observation set and asserts the result is **no proposal and an explanation**,
because a system that can only find work is a system that will invent it.

## 5. Evidence

`tests/h1-19-objective-cycle.test.ts` — 7 tests, all passing. The load-bearing ones:

* **Test C (real, not simulated)**: in the test process there is no window and no runtime file
  store, so the registry genuinely reports a memory-only local provider. The cycle observed it,
  identified the gap, formed a testable hypothesis, scored it with `ImprovementPrioritizer`
  (a real `/100` score with a factor breakdown) and wrote a 3-step plan with acceptance criteria.
  Stage order asserted: `observe, identify, investigate, hypothesize, prioritize, plan, authorize`.
* **Test C negative control**: healthy observations → `proposal === null`,
  `deficiencies.length === 0`, escalation *"Nothing observed differs from what is expected."*
* **Test H**: forged grant refused, executor called zero times; the gateway's own `allowed:false`
  decision also cannot execute; an authorized decision executes exactly once and records a lesson.

## 6. Honest limits

* The default OBSERVE sources are **three** (provider health, journal, checkpoints). The repository
  detectors are wired as the *investigation* port by the caller, not called by default: doing so
  requires a file tree, and silently walking the repo from a constructor would be exactly the kind
  of hidden I/O this repository avoids.
* The cycle runs **once** per call. There is no scheduler and no background loop — the mission
  warns against confusing a running server with continuous cognition, and this is not one.
* The default `authorize` port is *required*; there is no fallback that says yes.
* `confidence` is derived from evidence count and the gap's own uncertainty. It is a heuristic, not
  a calibrated probability, and it is documented that way in the code.
* **Test C measures recognition of an existing real deficiency.** It does not measure a deficiency
  injected at runtime into a live system; that is Test C's stronger form and it was not run.
