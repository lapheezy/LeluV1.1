# MISSION H1.6 — OPERATIONAL SELF-MODIFICATION AND AUTHORIZED APPLY

**Branch:** `mission/h1-5-authorized-execution` (the mission branch named in the brief)
**Starting commit (requested):** `9f50c7d7`
**Starting commit (actual HEAD at start):** `28b3021e`, fast-forwarded from `9f50c7d7` — see §1
**Implementation commit:** `c038dfbf`
**Record commit:** the commit containing this file (`git log -1` reports it; a commit cannot contain its own hash)

**Verdict:** **ACCEPTED WITH ONE BLOCKED ITEM.** `project.edit` is operational through
LÉLU's runtime, the workspace-to-apply handoff exists with digest-bound authorization,
unauthorized application is refused with recorded evidence, and restart recovery holds.
The final owner-authorized application of LÉLU's change to the real project is
**BLOCKED**: no verified owner principal exists in this environment and none was
fabricated (§6). It is not reported as PASS.

---

## 1. Starting state — the one discrepancy, reported not hidden

The brief named `9f50c7d7`. `git rev-parse HEAD` **was** `9f50c7d7` and the tree was
clean, but `git ls-remote origin` reported `28b3021e` on the same branch.

Investigated before touching anything:

```
9f50c7d7  (local HEAD, clean tree)
   └── a95ab355  "Measure what LÉLU's engineering loop actually does…"   (docs + evidence only)
        └── 28b3021e  "Confirm the continuation's starting point…"        (docs only)
git merge-base --is-ancestor 9f50c7d7 origin/…  → YES (local was behind, not diverged)
git diff 9f50c7d7 28b3021e -- src plugins tests   → empty
```

Two evaluation commits from the continuation sat on top of the requested commit. Local
was a strict ancestor, and the difference touched no source. The branch was
**fast-forwarded** to `28b3021e` (`git merge --ff-only`, no rewrite, no lost commit) and
the mission proceeded from there. Nothing was reset, substituted or silently switched.

Ancestry verified before any edit:

| Claim | Check | Result |
| --- | --- | --- |
| H1.6 tip is in this branch | `merge-base --is-ancestor 9a73876d HEAD` | yes |
| H1.4 tip is in this branch | `merge-base --is-ancestor b29bd2d0 HEAD` | yes |
| The tree was clean | `git status --porcelain` | 0 lines |

---

## 2. WP01 — `project.edit` is operational

`src/core/engineering/ProjectEdit.ts` (new, pure), `plugins/projectEditFs.ts` (new, Node
port), wired into the existing governed tool path (`ToolDispatcher` → `/api/engineer/workspace`
`action:"edit"` → `EngineeringWorkspace.edit`) — not a parallel tool.

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| Deterministic targeting | typed operations, pure planner, no model in the write path | `planProjectEdits` |
| Repository-relative validation | absolute / drive-letter / `..` / `.` / empty segment / backslash / NUL refused by name | tests: 9 refused paths |
| Create, replace, patch semantics | `create` (+ `ifExists`), `replace`, `patch` (ordered hunks), `insert` (start/end/afterLine), `remove` | `tests/h1-6-project-edit.test.ts` |
| Unique-match enforcement | 0 → `missing-search`, >1 → `ambiguous-search` with the real count | test + live refusal: *"occurs 3 times"* |
| Ambiguous / stale rejection | `expectedSha256` mismatch → `stale-target`, nothing written | test |
| Traversal prevention | validation **and** post-resolution confinement in the port | test: `../escape.ts` refused |
| Structured results | `{ok, code, files[], before/after SHA-256, added/removed lines, patch, digest, audit[]}` | `evidence/workspace-edit-route.json` |
| Content verification | every file **read back** after writing; mismatch → whole set rolled back | test: lying port → `verification-failed`, original restored |
| Diff generation | unified patch per file with real lines | test + live patch |
| Workspace isolation | writes only inside the named workspace copy | live: diff contains only the intended file |
| Audit records | `project.edit.staged` / `.refused` / `.applied` with hashes, appended **outside** the copy | live response + `.lelu-edit-audit.jsonl` |
| Never silently writes the real project | result carries `realProjectTouched: false`; applying is a separate act | live result |

**A defect found and fixed during the mission:** the first audit implementation wrote
`.lelu-edit-audit.jsonl` *inside* the workspace copy, where it appeared in the diff and
could have been applied to the real project. Moved beside the copies; re-verified that
the diff now lists only `src/core/engineering/EngineeringAccess.ts`.

---

## 3. WP02 — the workspace-to-apply handoff exists

Investigated first: `apply.consequential` (operator-only capability), `apply.real-project`
(stub), `OperatorApprovalGate` (verified-human, args-digest bound, single-use, in-memory),
`EngineeringAuthorization` (owner + L4, workspace grants), and the L5 path
(`/api/engineer/workspace` `request-apply` → `apply`, single-use nonce bound to user).

Nothing was replaced or widened. The existing pieces were connected:

```
verified run (awaiting-approval, isolated copy)
   │  adoptRun: materialise the run's files into an engineering workspace
   ▼
immutable change set  ── digest = SHA-256(runId, workspaceId, every path's
   │                              status + before/after hash, patch SHA-256)
   │  owner calls request-apply → grant issued (user + digest, single use)
   ▼
verifyChangeSet(workspace as it is NOW)  →  altered / foreign / stale refused
   │
   ▼
adapter.applyWorkspace(paths) → read the real files back → compare hashes
   │                                        │
   │                                   mismatch → roll back + record failure
   ▼
real-project typecheck → failure → roll back + record failure
   │
   ▼
application record + audit line
```

| Requirement | Where | Evidence |
| --- | --- | --- |
| Immutable, identifiable change set | `src/core/engineering/ChangeSet.ts` | 2 tests: deterministic digest, order-independent |
| Bound to run and workspace | digest covers `runId` + `workspaceId` | `evidence/adopted-internal-mx8e5luq-pdgjlo.json` |
| Preflight validates exact changes | `createEngineeringApply.verify` | live: verification `{ok:true}` |
| Approval bound to exact change set | grant carries `changeSetDigest`; consumption compares it | `tests/h1-6-change-set-and-apply.test.ts` |
| Change after approval invalidates it | recomputed digest ≠ approved → `altered`, nothing written | test: tampered workspace → real project untouched |
| Only a verified owner | route refuses token, development identity, non-owner | live 403s (§6) |
| Reject unauthorized / stale / altered / foreign | four distinct codes | tests + live refusals |
| Verifiable success | read-back hashes + post-apply typecheck recorded | test: `{ok:true, exitCode:0}` |
| Failure preserves evidence, never false success | rollback + `apply.failed` record | test: post-apply failure → `rolledBack: 1` |

`apply.real-project` is no longer a stub: it delegates to an installed apply port behind
the operator approval the executor already consumes (bound to the change-set id), and
refuses precisely when no port is wired (`realProjectApplyPort` installed by
`server.ts` at boot).

---

## 4. WP03 — LÉLU ran her own loop and produced a real change

Through `node-server`, her own Groq path, her own copy, her own checks:

**Run `internal-mx8e5luq-pdgjlo`** — `status: awaiting-approval`

| Stage | Observed |
| --- | --- |
| Objective | fix `rankCandidatePaths`' fallback shortlist (depth-2 files only) + prove it with a test |
| Inspected | `src/core/engineering/InternalEngineeringWorkflow.ts` |
| Implemented | broadened the fallback pattern to any depth, deterministic sort, plus a new test |
| syntax | **exit 0** (1.0 s) |
| test | **exit 0** (0.55 s) |
| typecheck | **exit 0** (30.8 s) |
| revisions | 0 |
| diff | `modified …Workflow.ts +7/−1`, `added tests/rankCandidatePathsFallback.test.ts +15/−0` |
| change set | `cs-a0674786497cc2f2b9d8`, digest `a0674786…d97b5` |
| applied | **no** — stopped for owner approval |

Evidence: `evidence/run-internal-mx8e5luq-pdgjlo.json`, `.patch`,
`evidence/adopted-internal-mx8e5luq-pdgjlo.json`.

**How the loop got there matters.** Three earlier attempts failed, and each failure was
a real defect that was then fixed — the raw replies are kept as evidence:

| Attempt | Failure, from the record | Fix |
| --- | --- | --- |
| `attempts/run-truncated.json` | `unparseable change`; raw reply `finishReason: "length"` (1 851 chars at a 2 200-token cap) | keep the reply + finish reason; 5 000-token budget; one explicit retry at 7 000; the error now says *truncated* |
| `attempts/run-unmatched-search.json` | `search` text not in the file | the prompt window was the file's first 4 600 chars while the target began at char 9 030 → window is now centred on the objective's own words; tolerant-indentation matching (still unique) |
| `attempts/run-uninspected-target.json` | revision edited a file it had not inspected; test path could not be found | copies are made from **tracked** files, so the mission's new modules had to be committed first (done in `c038dfbf`) |

The workflow also now accepts a not-yet-existing `src/**`/`tests/**` deliverable as a
create target (defect 3.1 from H1.5's evaluation) and states the `node:test` import
contract in the prompt (defect 3.3).

---

## 5. WP04 — authorization and security, measured

Runtime, on `node-server`, with the development identity enabled (loopback only):

| Attempt | Endpoint | Result |
| --- | --- | --- |
| No identity at all (server without the dev flag) | `POST /run` | **401** "No access token was presented…" |
| Development identity | `POST /approve` | **403** `selfApprovalRefused: true` |
| Development identity | `POST /request-apply` | **403** "may request a change but never authorize one" |
| Development identity + forged grant | `POST /apply` | **403**, and the grant was not consumed by the caller's claim |
| Forwarded request (`X-Forwarded-For`) | `GET /status` | **401** |
| Foreign `Host` | `GET /status` | **401** |
| Cross-origin POST | any | **403** (route guard) |
| Altered change set after approval | unit: tampered workspace | **refused** (`altered`), real project untouched |
| Grant issued for digest A, presented with digest B | unit | **refused**, grant spent |
| Grant reused | unit | **refused** (single use) |
| Post-apply failure | unit | files **rolled back**, failure recorded |

Refusals are also written down: `.lelu-runtime/self-engineering/refusals/*.json`,
copied to `evidence/refusals/`.

**BLOCKED, not PASS:** the verified-owner path (§6) could not be exercised end to end.

---

## 6. The exact missing prerequisite

No verified human principal exists here:

- `.env.local` has `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` and **no**
  `LELU_ACCESS_PASSWORD`, `LELU_SESSION_SECRET` or `LELU_ENGINEER_TOKEN`;
- no LÉLU session cookie and no Supabase owner access token exists;
- `OperatorApprovalGate.issue()` accepts only a principal that
  `EngineeringAuthorization.preflight()` reports as verified human;
- `request-apply`/`apply` refuse the local development identity **by design**.

What the owner must provide is **one** of:

1. `LELU_ACCESS_PASSWORD` (+ `LELU_SESSION_SECRET`) and a session from `POST /auth/login`; or
2. a Supabase access token for an account whose role is `owner`.

With that, the blocked steps are exactly: `request-apply` (returns the change set,
digest and grant) → `apply` (writes, reads back, typechecks). Until then the change set
`cs-a0674786497cc2f2b9d8` remains verified and unapplied, which is the correct state.

---

## 7. WP05 — persistence and restart

Server restarted (listener killed, started again with the same environment, **no repair,
no reconstructed state**):

| Artifact | Before | After restart |
| --- | --- | --- |
| Run records | 15 | **15** |
| Change sets | 1 | **1** (`cs-a0674786497cc2f2b9d8`) |
| Workspace copies | present | present (`h16-mx8e5luq-pdgjlo`) |
| Refusal records | 3 | **3** |
| Engineering identity / reasoning | identity, Groq configured | unchanged |
| Approval boundary | dev identity refused | **still refused** (`403 selfApprovalRefused`) |

Audit lines and application records live under `.lelu-runtime/` (gitignored runtime
state) and were read after the restart, not rebuilt.

---

## 8. WP06 — regression, against the recorded baseline

| Check | Result |
| --- | --- |
| `npx tsc -b --force` | **exit 0** |
| `npm run build` | **exit 0** (`✓ built in 6.81s`) |
| Targeted engineering tests (12 suites) | **132 pass / 1 fail**, then **1/1 fixed**: the one failure was `permission-contract` asserting the literal `consumeGrant(` in the apply handler, which the refactor had renamed; the shared grant function is imported under its original name, so the guard passes unchanged |
| `tests/h1-6-project-edit.test.ts` | **16/16 pass** |
| `tests/h1-6-change-set-and-apply.test.ts` | **11/11 pass** |
| Full authoritative suite (`scripts/h1-3/run-full-suite.sh h1-6b`) | see below |
| `npx oxlint` | 3 errors / 278 warnings — **pre-existing** React-hooks findings, unchanged by this mission |

**Full authoritative suite on the final tree: 391 files — 384 PASS, 7 FAIL**
(`evidence/regression.tsv`, `evidence/regression.txt`).

The first full run on this branch (`h1-6b`) reported 9 failures. Two were mine, and both
were fixed and re-run before this final run:

| Failure | Class | Cause | Resolution |
| --- | --- | --- | --- |
| `self-view` — project_edit replaces one snippet | **mission-introduced** | the test's fake transport served the old read/write routes; `project.edit` now uses the deterministic edit route | the fake serves the edit route with the **real engine**, and asserts the same properties (one replacement, ambiguous refusal writes nothing) |
| `self-change-awareness` — journal names playbooks that exist | **pre-existing at the starting commit**, surfaced by the continuation's journal | `readJournal` split the literal `playbooks: []` into a playbook named `"[]"` | parser treats an empty array literal as an empty list |
| the other seven | **pre-existing** | on the documented H1.3/H1.4 baseline, failing identically here | not touched |

The two new suites run in that full pass (`h1-6-project-edit`, `h1-6-change-set-and-apply`)
and pass. No test was skipped, weakened, deleted or rewritten to go green: the two edits
above keep every original assertion and change only what the code now legitimately does.

---

## 9. WP07 — files and repository state

Added:

- `src/core/engineering/ProjectEdit.ts` — the deterministic editor
- `src/core/engineering/ChangeSet.ts` — immutable change set + digest verification
- `plugins/projectEditFs.ts` — confined, atomic Node port + audit
- `plugins/applyGrants.ts` — digest-bound single-use grants (one store)
- `plugins/engineeringApply.ts` — adopt → change set → verify → apply → read back → rollback
- `scripts/h1-6/adopt-run.ts` — the handoff proof
- `tests/h1-6-project-edit.test.ts`, `tests/h1-6-change-set-and-apply.test.ts`
- `docs/missions/h1-6/STATUS.md`, `evidence/`

Modified:

- `src/core/engineering/InternalEngineeringWorkflow.ts` — planner staging, create targets,
  node:test contract, raw replies + finish reason, truncated-reply retry, objective-centred
  prompt window, change-set summary
- `src/core/engineering/InternalEngineeringReasoner.ts` — returns `finishReason` + usage
- `src/core/engineering/EngineeringWorkspace.ts` — `edit()` over the deterministic route
- `src/core/tools/ToolDispatcher.ts` — `project.edit` accepts a typed edit set; legacy
  find/replace becomes one operation of the same engine
- `src/core/autonomy/AutonomousExecutionRuntime.ts` — real `apply.real-project` via an
  installed port, operator approval bound to the change-set id
- `plugins/autonomyExecutionBoot.ts`, `server.ts` — install the apply service
- `plugins/engineerApi.ts` — `action:"edit"`; grant store delegated (no behaviour change)
- `plugins/selfEngineeringApi.ts` — `request-apply` and `apply` routes, refusal records

No dependency was added; no LangChain/LangGraph, no Anthropic, no paid API, no new
service, no force-push, no history rewrite. Existing branches and reports are untouched.

---

## 10. Acceptance

| # | Criterion | Verdict |
| --- | --- | --- |
| 1 | `project.edit` works through LÉLU's actual runtime | **PASS** — §2, live route + workflow |
| 2 | Autonomous staged modifications independently verified | **PASS** — §4, hashes + syntax/test/typecheck in the copy |
| 3 | Workspace-to-apply handoff implemented | **PASS** — §3, adopted + verified change set |
| 4 | Authorization remains enforceable | **PASS** — §5 |
| 5 | Unauthorized application demonstrably refused | **PASS** — §5 |
| 6 | Restart recovery succeeds | **PASS** — §7 |
| 7 | Regression results documented | **PASS** — §8: 391 / 384 / 7, all seven pre-existing |
| 8 | Repository history and working tree clean | **PASS at hand-off** — commit + push recorded below |
| 9 | Every claimed capability has executable evidence | **PASS** — tests + runtime records |
| — | Owner-authorized application of the verified change | **BLOCKED** — §6, no principal |

**Mission verdict: ACCEPTED WITH ONE BLOCKED ITEM.** Nothing in the blocked item is
claimed as done, and nothing about the gates was weakened to make it reachable.
