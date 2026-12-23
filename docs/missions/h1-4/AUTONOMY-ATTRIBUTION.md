# H1.4 WP05 — Autonomy attribution report

Which component performed each operation, how that is recorded, and how work done by
someone else is kept out of the record.

**Trail writer:** `plugins/selfEngineeringApi.ts`
**Entry type:** `AttributionEntry` in `src/core/engineering/InternalEngineeringWorkflow.ts`
**Persisted to:** `.lelu-runtime/self-engineering/runs/<runId>.json` and
`.lelu-runtime/self-engineering/attribution.jsonl`

---

## 1. The five actors

| Actor | Meaning | What creates an entry |
| --- | --- | --- |
| `lelu-reasoning` | the model answering about the objective | selection, implementation and revision calls |
| `lelu-tool-execution` | LÉLU's runtime acting on files | copy creation, listing, reads, writes, diff |
| `automated-validation` | a real command whose exit code decided the outcome | syntax, test, typecheck |
| `human-approval` | an owner decision | approval requested / approved / rejected |
| `external-harness` | whoever *built* this pathway | recorded **only** when the workflow refuses because no reasoner is wired — never for work LÉLU did |

`external-harness` is in the type so that the harness has a name, and so that its
absence from a run is checkable. It is never written by any success path.

---

## 2. The trail from the demonstrated run

Ten entries, in order, from `internal-mx5k4ah4-3rguwl`:

```
lelu-tool-execution :: objective.received   :: <the objective>
lelu-tool-execution :: workspace.copy       :: Creating an isolated working copy of the tracked source.
lelu-tool-execution :: repository.inspected :: 1286 source files and 383 test files listed in …internal-mx5k4ah4-3rguwl.
lelu-reasoning      :: objective.analysed   :: Chose the files and explained the issue.
lelu-tool-execution :: source.read          :: Read src/core/engineering/EngineeringAccess.ts from the isolated copy.
lelu-reasoning      :: change.proposed      :: Produced a structured plan and edit set.
lelu-tool-execution :: change.staged        :: Wrote src/core/engineering/EngineeringAccess.ts, tests/h1-4-engineering-access-policy.test.ts into …
automated-validation:: check.syntax         :: passed
automated-validation:: check.test           :: passed: tests/h1-4-engineering-access-policy.test.ts
automated-validation:: check.typecheck      :: passed
lelu-tool-execution :: diff.produced        :: 2 file(s), 20 added / 0 removed line(s).
human-approval      :: approval.requested   :: Stopped at the approval boundary; nothing was applied to the real project.
```

Each entry carries `at` (timestamp), `actor`, `action`, `detail`, and — on reasoning
entries — `provider`, `model` and `durationMs`. On validation entries the duration is
the command's real runtime.

The check results are also stored as structured rows with `command`, `exitCode` and
`durationMs`, so a reader can distinguish "passed" from "no test ran" (the latter is a
failure, not a green run).

---

## 3. Why the demonstration driver is not the actor

`scripts/h1-4/demonstrate-autonomy.ts` is an observer:

- it sends three HTTP requests (`status`, `run`, `approve`) and negative controls;
- it cannot read the repository, run a command, write a file or call a model;
- every operation above is performed by the runtime process it points at;
- the script is in the repository only so the run is reproducible.

The trail is written by the server, inside the server, about the server's work. The
script's own actions are visible as *requests* in the run, not as attributions of work.

This is the H1.3 failure specifically corrected: in H1.3 the external harness did the
engineering and the record could not honestly claim otherwise. Here the record names
LÉLU for reasoning and tool execution, the commands for validation, and the owner for
the pending decision. `external-harness` is absent, and the demonstration asserts that
absence.

---

## 4. Approval attribution

`POST /api/self/engineering/approve` writes
`.lelu-runtime/self-engineering/approvals/<runId>.json` containing:

- `decision` (`approve` / `reject`) and an optional note (≤ 1,000 chars);
- `by` (the owner's email or subject) and `provider` (the identity provider that
  authenticated them);
- `patchSha256` — a hash of the exact diff the internal run produced, so the decision
  is bound to what was reviewed, not to "a change";
- `applied: false` and a plain reason: applying is a separate operation on the owner's
  authenticated path.

A `human-approval` entry is appended to `attribution.jsonl` with the same decision.

In this environment no owner session exists, so the only approval outcome recorded by
the demonstration is the refusal: `403 selfApprovalRefused` for the local identity.
That refusal is itself attribution evidence — it proves the deciding actor is required
to be someone other than the one who proposed the change.

---

## 5. What attribution does not prove

- It does not prove the *quality* of a change; that is what the checks and the owner's
  review are for.
- It does not prove the model is Groq beyond the provider's own response and the
  configuration named in status; it records both.
- It is not tamper-evident: the JSON and JSONL files are append-only by convention, not
  cryptographically chained. The `patchSha256` binds an approval to a diff; it does not
  protect the run file itself. A later mission could hash-chain the trail if that
  property is wanted.
