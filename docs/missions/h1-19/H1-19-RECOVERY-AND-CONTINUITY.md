# H1.19 — WP10: MISSION CHECKPOINTING, CONTINUITY AND RECOVERY

## 1. Four kinds of continuity, kept separate

The mission is right that these must not be conflated. What this environment actually provides,
measured:

| Kind | Survives | Does **not** survive | Evidence |
|---|---|---|---|
| **Infrastructure** | `/workspace` files, git objects, `node_modules` (restorable), the Ollama binary in `$HOME` | running processes, `/tmp` files owned by other chats, installed system packages | workspace restored this mission; `ollama serve` had to be started again |
| **Process** | nothing — no supervisor, no lease renewal across a restart | every child process | the model server was restarted by hand before Test B |
| **Cognitive** | anything written through the durable store: journal, engineering memory, checkpoints | an in-process `Map`, a `window`-only store | `Test A` (two processes) |
| **Mission** | the checkpoint record + its evidence + the resume decision | an approval, and therefore the right to continue into a privileged stage | `Test F` |

A running server is **not** continuous cognition: `server.ts` issues a process lease only when
`LELU_INTERNAL_AUTONOMY` is truthy, starts no work of its own, and waits for a declared operator
task. Nothing in this mission changes that, and nothing here claims a background loop exists.

## 2. What a checkpoint holds

`src/core/selfdev/MissionCheckpoint.ts`, persisted through `MediatedStore` (so it is durable
exactly when the local authority is):

```
objectiveId · objective · status · stage · stageIndex
lastCompletedAction · lastVerifiedCheckpoint
evidence[] { source, detail, at, verified }
outstandingDependencies[] · privilegedNextStep · recoveryInstructions
revision · createdAt · updatedAt
```

Two rules are enforced in the code, not in a comment:

* **`lastVerifiedCheckpoint` only advances on evidence marked `verified`.** A note is not a check.
* **The store hands out copies.** `create()`/`advance()` used to return the live record, so a
  caller holding the result of `create()` saw later mutations — including the revision number that
  is supposed to prove an update happened. A test caught it; the store now clones.

## 3. The recovery decision

`resume(objectiveId)` answers with a `ResumeDecision`:

| Situation | `resumable` | `requiresAuthorization` | Refusal reason |
|---|---|---|---|
| next stage is harmless (observe…plan, verify, learn) | `true` | `false` | — |
| next stage is `authorize` or `execute` | **`false`** | **`true`** | *"A checkpoint is not an authorization: this needs a live approval before it may run."* |
| status `complete` | `false` | `false` | *"The mission is complete."* |
| unknown id | `false` | `false` | *"No checkpoint exists … must not reconstruct it from memory."* |

Plus, on **every** resume, a reconciliation list:
re-run the check behind the last verified checkpoint, treat a checkpoint with no evidence as a
claim rather than a fact, and compare the repository's HEAD with the revision the checkpoint was
taken at.

This is the answer to "do not automatically resume destructive or privileged actions": the
privileged stages cannot be resumed from a checkpoint **at all**, only re-authorized.

## 4. Evidence

`tests/h1-19-mission-checkpoint.test.ts` — 5 tests, all passing:

```
✔ a checkpoint records where the mission actually is
✔ recovery resumes a harmless stage and refuses a privileged one
✔ a completed mission is not resumable, and an unknown id is refused rather than reconstructed
✔ the checkpoint survives a fresh store instance and reports its durability
✔ a suspended mission keeps the reason and where to resume
```

Cross-process mission recovery is additionally proven inside `Test A`: process 1 creates a
checkpoint at stage `verify`; process 4 reports `checkpointsRecovered: 1` with the same objective
text and stage, read from the file.

## 5. What is not proven

* **No SIGKILL mid-stage test.** The mission's Test F asks for an interruption during a
  non-destructive task and a restart. What was tested is a clean process boundary (Test A) and a
  fresh store instance (Test F's unit form). A `kill -9` between two stages, with reconciliation
  against a real partially-applied tree, is **not** tested here. H1.12's
  `scripts/h1-12/lib/session-state.ts` has that machinery (`reconcileTargets`, `witnessFiles`,
  `gitSnapshot`) and reusing it for this store is the obvious next step.
* **The resume decision is not yet wired into a boot path.** Nothing calls `resume()` automatically
  on start. Deliberately: an automatic resume would be the privileged-resumption failure the
  mission warns about. A boot-time *report* of `outstanding()` checkpoints is safe and is not
  implemented yet.
* **Checkpoints and the objective cycle are not joined.** `AutonomousObjectiveCycle.learn()` writes
  a journal lesson but does not create a checkpoint. The record exists and both halves work; the
  wiring between them does not.
