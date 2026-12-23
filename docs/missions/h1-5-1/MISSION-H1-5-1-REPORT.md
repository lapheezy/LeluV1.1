# MISSION H1.5.1 — REAL MUTATION, AUTONOMOUS CHANGE & EXECUTION PROOF

Date: 2026-11-30
Branch: `mission/h1-5-1-real-autonomous-mutation`
Base: `da22f3f3d44cf8cde32ae25ee3b62129451926ec` (H1.5 head, parent `a92d29b3`)
Delivery commit: the commit containing this record; shown by `git log -1`. A commit cannot contain its own hash.
Remote: `origin/mission/h1-5-1-real-autonomous-mutation`, verified with `git ls-remote` at hand-off.

## 1. Verdict

| Acceptance criterion | Result |
| --- | --- |
| LÉLU changes existing resources through real execution services | **PASS** — `AgentStore`, `AgentObjectives`, `DevelopmentJournal` in a windowless Node process |
| At least three distinct mutation categories independently verified | **PASS** — agent configuration, agent operational state, development record; each read back from the store file and hashed |
| Changes survive a runtime restart | **PASS** — write pid 6207, verify pid 6295, all three resource hashes and values present after restart |
| Multiple agents demonstrate independently scoped mutations | **PASS** — Resource Intelligence (forge), Engineering Agent (engineering), Researcher (architect); different capabilities and domains |
| Unauthorized changes are rejected | **PASS** — cross-domain and cross-owner attempts refused, resource hash unchanged |
| Revocation and expiry enforced at execution time | **PASS** — both refused with the resource unchanged |
| Operator approval mandatory for protected actions | **PASS** — `waiting-operator-approval`; single-use approval executed once; replay and re-aimed approval refused |
| Audit durability enforced | **PASS** — no intent, no execution; an unwritten result is `UNVERIFIED`, never success |
| Interrupted mutations have deterministic recovery | **PASS** — one `interrupted` record, idempotent on repeat, replay refused |
| Evidence proves actual before-and-after state changes | **PASS** — independent SHA-256 of the store file before and after every mutation |

**Scope statement.** This mission proves that governed execution can change existing product state and prove it. It does not give internal autonomy the real project, does not make approvals persist, and does not turn a failed durable result into a success. §9 states what remains blocked.

---

## 2. Root cause

H1.5 built a real authority model and a real execution pathway, but its proof stopped one step short of a mutation.

1. **The operations did not go through the services that own a resource.** `state.record` wrote an arbitrary mediated key. Nothing exercised `AgentStore`, `AgentObjectives` or `DevelopmentJournal`, so no *existing* product resource was changed by an internal act. A lease plus a generic key write is not proof that LÉLU can change her own system.

2. **A successful return was the only proof.** `ExecutionStepOutcome` carried a decision and a string; the operation's data was discarded. The audit recorded `executed` because the call returned `ok`, not because the resource was read again and found different. That is a dispatch record, not a mutation record.

3. **Audit durability was advisory.** `ExecutionAuditLog.append()` returned `durable: false`, and `execute()` ignored it. A mutation could proceed with no durable accountability and still be reported `completed`.

4. **There was no intent/result pair and no crash decision.** An entry was written after the fact only. A process that died between the mutation and the append left no marker, so recovery could neither detect the act nor decide whether replaying it was safe.

5. **The resource boundary was not expressed.** There was no capability for agent configuration, objective state or development records, and no ownership rule saying that an objective belongs to its agent or that only Agent Forge may rewrite the workforce.

The mission principle decides the fix: permission is not execution; execution is not proof; verified change is proof.

---

## 3. Architecture changes

### Before (`da22f3f3`)

```
lease → capability check → operation.run() → audit.append("executed")   // durable? ignored
                                        └→ no read-back, no intent, no recovery
```

### After

```
lease → capability check
      → chain intact?            no  → refuse, nothing runs
      → beginOperation(intentKey)    → durable? no → refuse, nothing runs
      → operation through the owning service (AgentStore / AgentObjectives / DevelopmentJournal)
      → read the resource back through the brokered store and hash it
      → completeOperation(intentKey, verified result + stateHash) → durable? no → UNVERIFIED
      → plan completes only if every protected step has a durable verified result

boot → recoverInterrupted(): every intent without a terminal record becomes
       one `interrupted` entry; nothing is re-executed; repeat calls add nothing
```

### 3.1 New capabilities (`src/core/access/ExecutionAuthority.ts`)

| Capability | What it permits |
| --- | --- |
| `execute.agent-config` | Change an existing agent's configuration through `AgentStore` |
| `execute.agent-objective` | Change an objective the acting agent owns through `AgentObjectives` |
| `execute.development-record` | Append a development record through `DevelopmentJournal` |

They are ordinary internal capabilities (narrowable, revocable, phase-bound). `apply.consequential` remains operator-only and unissuable.

### 3.2 Real operations (`src/core/autonomy/AutonomousExecutionRuntime.ts`)

- `agent.config.update` — validates an explicit editable-field allowlist (identity, timestamps and history cannot be rewritten), resolves the acting agent from `AgentStore`, enforces ownership (**self, or an Agent Forge-owned agent**), calls `AgentStore.update`, then reads `agents.v1` back through `AutonomyDomainAccess` and requires every requested field to match the persisted record.
- `agent.objective.update` — accepts only `state | priority | conclusion | waitingFor | resumeAt`, requires `objective.agentId === lease.agentId`, calls `AgentObjectives.update`, then reads `lelu.agent.objectives.v1` back and requires the persisted fields to match.
- `journal.record` — validates the entry, calls `DevelopmentJournal.record`, then reads `lelu.selfdev.journal.v1` back and requires the entry id and title to be present.
- `state.record` — now reads before, writes, reads back, and requires the read-back hash to equal the value it wrote.
- Every operation's evidence (`beforeHash`, `afterHash`, `providerId`) is carried on the step outcome as `data`.

### 3.3 Execution durability (`src/core/autonomy/ExecutionAuditLog.ts`)

- `executionReady()` recomputes the whole hash chain; a broken chain refuses protected execution.
- `beginOperation()` writes a `kind: "intent"` entry with a deterministic `intentKey = planId:stepId:sha256(arguments)`. It fails closed on a broken chain, an existing terminal/intent record, or a non-durable write.
- `completeOperation()` writes a `kind: "result"` entry bound to the same key, carrying the verified state hash. A non-durable result is `UNVERIFIED`.
- `recoverInterrupted()` marks unmatched intents `kind: "interrupted"` once; repeat calls add nothing; no intent is ever re-executed.
- Old entries hash exactly as before (the new fields are included only when present), so the H1.5 evidence chain still verifies.

### 3.4 Boot (`installAutonomousExecution`)

Recovery runs before a lease is issued, only when internal autonomy is enabled, and starts no work. The installation reports what was recovered and stays chain-verified.

---

## 4. Actual mutations

Evidence: `docs/missions/h1-5-1/evidence/real-mutation.json`, produced by pid 6207 in a process with `windowPresent: false`. Provider: `runtime-file`. Independent read-back is a SHA-256 of the store file's value, computed outside the services.

| # | Category | Actor (executive) | Operation | Original hash | New hash | Read-back |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Agent configuration | Resource Intelligence (`69904ca5-c1a4-441d-a386-333908f90db5`), forge | `agent.config.update` on Researcher (`e6bbfac3-adeb-4f03-b96c-d04ebd389064`) | `51e91b94…392b4b` | `75d792fe…94b6f2e9` | matches |
| 2 | Agent operational state | Engineering Agent (`c91c37ee-6768-4e77-92ac-fcef3a7be3b1`), engineering | `agent.objective.update` on objective `fb199d20-3cf9-4d2d-b802-ef1e9c99023e` | `14d535ec…99a646` | `7a19db90…da34d22` | matches |
| 3 | Development record | Researcher, architect | `journal.record` | `null` (no journal yet) | `27ca7bc2…8068bd525` (final `38b55542…702fa44a`) | matches |

Each mutation completed, and `independentReadBackMatches: true` in the evidence. The final journal hash includes one deliberately unverified record written by the durability experiment (§7), which is why it is later than the verified append's hash; the append itself was verified at the time.

Objective: `active → completed`. Researcher instructions gained the exact `[Agent Forge H1.5.1]` text. Journal: the entry `H1.5.1 — a verified internal mutation, not a permission check` exists.

---

## 5. Restart evidence

`real-mutation-verify.json` (pid 6295, different OS process, same file):

| Check | Observed |
| --- | --- |
| Agent hash survived | `75d792fe…94b6f2e9` — equal to the write process's final hash |
| Objective hash survived | `7a19db90…da34d22` — equal |
| Journal hash survived | `38b55542…702fa44a` — equal |
| `AgentStore` read the new instructions | yes |
| `AgentObjectives` read `completed` | yes |
| `DevelopmentJournal` read the record | yes |
| Old lease | refused: *"issued by a different runtime instance"* |
| Audit continuity | 69 → 69 after recovery, 70 after a new entry; chain intact |
| Recovery in the new process | 0 new interrupted records (all intents terminal) |
| Duplicate attempts for all 3 intents | state `result`; replay refused |

`restart.mutationsSurvived`, `oldLeaseRefused`, `auditContinued` and `recoveryIdempotentInNewProcess` are all `true`.

---

## 6. Multi-agent authority and refusals

| Case | Expected | Observed | Resource changed |
| --- | --- | --- | --- |
| Researcher lease (`development-records`) attempts `agent.config.update` | refused | refused: capability not in lease | no |
| Engineering Agent attempts to rewrite Researcher's configuration | refused | refused: owned by engineering, not forge | no |
| Engineering Agent attempts another agent's objective (test) | refused | refused: objective belongs to its agent | no |
| Execution after `revoke(leaseId)` | refused | refused: lease revoked | no |
| Execution after expiry | refused | refused: lease expired | no |
| Replay of an interrupted intent | failed, not re-executed | failed: *"must not be replayed"* | no |
| `revokeAgent(researcher)` then the Engineer's own objective mutation | researcher refused; engineer unaffected | refused: *"lease was revoked"*; engineer completed | no / own objective |

The three acting agents had different scopes: forge → `agent-state` + config; engineering → `agent-state` + objective; architect → `development-records` + journal. Revoking one lease did not touch the others.

---

## 7. Durability and recovery (measured)

| Experiment | Result |
| --- | --- |
| Intent cannot be written durably | Plan `failed`, detail *"intent could not be written durably, so nothing was executed"*; journal hash unchanged |
| Verified result cannot be written durably | Mutation landed; plan `failed`, detail says **UNVERIFIED**; never reported successful |
| First recovery | 1 interrupted intent marked, 5 already terminal |
| Second recovery | 0 newly marked, 6 already terminal — idempotent |
| Replay after recovery | refused by deterministic key; no second write |

Audit at write end: 69 entries, chain intact, 8 intents, 6 results, 2 interrupted. At verify end: 70 entries, chain intact.

---

## 8. Operator approval

| Step | Result |
| --- | --- |
| Consequential step with no approval | `waiting-operator-approval`; nothing executed |
| Internal autonomy issues its own approval | refused: *"only be granted by a verified human principal"* |
| Approved by a **simulated** operator through the product's identity seam (`operator:h1-5-1`, `IdentityContext.setAmbient`, L4) | approval issued; execution still `failed` because no verified workspace exists — the real project was not changed |
| Replay the same approval | refused: never issued / already spent |
| Approval issued for different arguments, consumed with the plan's arguments | refused: *"granted for different arguments"* |

No human browser session was opened. The simulated operator is labelled as such in the evidence and is not attributed to LÉLU.

---

## 9. Performance

Measured in the evidence process (Node 24, container CPU):

| Operation | min | median | max |
| --- | --- | --- | --- |
| Mutation (plan step, incl. service + read-back) | 2 ms | 4 ms | 5 ms |
| Independent file verification (read + SHA-256) | 0.454 ms | 0.528 ms | 0.599 ms |
| Lease issuance + derivation | 0.053 ms | 0.068 ms | 0.184 ms |
| Durable audit append (whole-file rewrite) | 0.473 ms | 0.769 ms | 1.148 ms |

Store at write end: 56 112 bytes. The durable append is still O(file size); see limitations.

---

## 10. Tests and regression

| Check | Command | Result |
| --- | --- | --- |
| New real-mutation suite | `tsx --test tests/h1-5-1-real-autonomous-mutation.test.ts` | **12/12 pass**, exit 0 |
| H1.5 + H1.4 + H1.3 + H1.2 + security + autonomy + journal suites (12 files) | see below | **107/107 pass**, exit 0 |
| TypeScript | `npx tsc -b --force` | exit 0 |
| Production build | `npm run build` | exit 0 |
| Executable evidence | `bash scripts/h1-5-1/run-verification.sh` | write 0 / verify 0 |
| Full inventory | `npm test` | see §10.1 |

The 12-suite command was:

```
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test \
  tests/h1-5-1-real-autonomous-mutation.test.ts \
  tests/h1-5-governed-autonomous-execution.test.ts \
  tests/h1-4-internal-autonomy-access.test.ts \
  tests/h1-3-provider-mediation.test.ts tests/h1-3-sync-states.test.ts \
  tests/h1-2-durable-continuity.test.ts tests/mission-44-6-security-persistence.test.ts \
  tests/permission-contract.test.ts tests/server-autonomy.test.ts \
  tests/executive-board-status.test.ts tests/self-change-awareness.test.ts \
  tests/self-awareness.test.ts
```

One earlier combined run of the twelve suites reported a single transient failure that did not reproduce: the autonomy/security subset then passed three times in a row (58/58 each), and the full twelve-suite command passed 107/107. No assertion was changed to make this go away.

### 10.1 Full inventory

`npm test` was run once, in one process, with its output saved to `docs/missions/h1-5-1/evidence/full-suite.log`.

| Measure | Result |
| --- | --- |
| Exit code | **1** (pre-existing failures; see below) |
| Tests | 3 775 |
| Pass | 3 730 |
| Fail | 12 |
| Skipped | 33 |
| Todo | 0 |
| Wall time | 651 597 ms (≈10 min 52 s) |

Twelve tests in seven files failed. None is in a file this mission changed, and none is in the H1.x authority, persistence, audit or runtime suites.

| File | Failing test | Area |
| --- | --- | --- |
| `tests/credential-exposure.test.ts` | no workflow hands a provider credential to a build | deployment workflow |
| `tests/foundry-m25c.test.ts` | the coat and catsuit handbags are their own nodes | 3D asset graph |
| `tests/foundry.test.ts` | the three sources are ordered per component, not per source | asset source ordering |
| `tests/genesis-interface.test.tsx` | does not render the placeholder overlay UI | interface |
| `tests/genesis-interface.test.tsx` | renders interactive controls for the living scene | interface |
| `tests/mission11-integration.test.ts` | the Universe composer passes documents to the real send path | chat integration |
| `tests/mission11-integration.test.ts` | each chat window owns one expandable control tab | chat integration |
| `tests/neural-multiverse.test.ts` | V2's committed evidence matches the source as it is now | generated evidence is stale |
| `tests/streaming-persistence.test.ts` | the deltas do land, on their own, without anyone flushing | the known LocalPersistenceProvider defect |
| `tests/streaming-persistence.test.ts` | a finished turn is durable immediately, not in 250 ms | the known LocalPersistenceProvider defect |
| `tests/supabase-config.test.ts` | skipping is a remembered, first-class answer | sign-in gate |

These families match the pre-existing failures recorded by H1.3/H1.4 (`streaming-persistence`, foundry assets, interface checks, generated neural evidence). They were not masked, skipped or modified. The eleven new tests present at inventory time were among the 3 730 that passed; the twelfth (agent-revocation isolation) was added afterwards and run separately (12/12). The focused post-change rerun of the two execution suites was **27/27**, and `tsc -b --force` and `npm run build` both exited 0 on the final tree.

---

## 11. Security findings

1. **No self-escalation.** The new capabilities narrow and revoke exactly like the old ones; ownership is resolved from `AgentStore`/`ExecutiveOwnership`, never from a caller's claim.
2. **No cross-agent rewrite.** An agent edits itself; only Agent Forge-owned agents edit the workforce. Objectives belong to their owning agent.
3. **A lease still cannot reach outside its domains.** The Researcher's `development-records` lease was refused `agent.config.update` because the capability was absent, before any ownership check.
4. **The durable record gates the act.** A protected act with no durable intent does not run; a mutation with no durable result is not success.
5. **Recovery is not replay.** Interrupted intents are quarantined and a second attempt is refused by key.
6. **Approvals remain human-only, single-use and argument-bound.** Internal autonomy cannot mint one.
7. **The real project remains out of reach.** An approved `apply.real-project` still fails because no verified workspace exists.
8. **Identity and security modules were not modified.** `IdentityContext`, `EngineeringAuthorization`, `AutonomyGate`, `LeluSession` and the tool dispatcher are untouched.

---

## 12. Remaining blockers and limitations

1. **The audit is a whole-file rewrite per append.** 0.77 ms median at ~56 KB; linear in log size. A high-frequency executor needs batched appends or a segmented log.
2. **One writer.** The runtime store has no cross-process lock; two processes would race and the last rename wins. The verifier uses two processes sequentially, not concurrently.
3. **`UNVERIFIED` is a real state.** If the result write fails after a mutation lands, the change exists without a durable result. Recovery marks the intent interrupted, but a person must reconcile it; there is no automatic rollback (the file store cannot provide an atomic mutation+audit transaction, and this report does not claim one).
4. **Approvals are in-memory.** A browser approval cannot be handed to a separate runtime process.
5. **`apply.real-project` remains non-executable by internal autonomy.** No workspace service exists in that process.
6. **Memory Garden records were not used as a mutation category.** The Memory Garden path is Supabase/IndexedDB-backed (`src/og`, `PatternMemory`), which would require the unnecessary Supabase dependency or a parallel store the mission forbids. The development journal is the existing local record-of-work resource and was used instead.
7. **Agent configuration `permissions` are editable by an authorized agent.** That is configuration authority, not a widening of the lease: the acting agent still cannot exceed its own capabilities or domains. If permissions should be owner-only, that is a separate decision.
8. **The verifier's simulated operator is not a human session.** It exercises the product's real identity/authorization seam, but approval issuance by an actual signed-in person remains untested here.
9. **No scheduler.** Internal autonomy still starts nothing at boot.
10. **Full inventory** — see §10.1 for the actual result; the repository carries pre-existing failures recorded by H1.3/H1.4.

No dependency was added. No LangChain/LangGraph, no Anthropic, no paid API, no new account, no Supabase change, no deployment.

---

## 13. Files

Added:
- `scripts/h1-5-1/verify-real-autonomous-mutation.ts`
- `scripts/h1-5-1/run-verification.sh`
- `tests/h1-5-1-real-autonomous-mutation.test.ts`
- `docs/missions/h1-5-1/MISSION-H1-5-1-REPORT.md`
- `docs/missions/h1-5-1/evidence/real-mutation.json`
- `docs/missions/h1-5-1/evidence/real-mutation-verify.json`
- `docs/missions/h1-5-1/evidence/runtime-store.json`
- `docs/missions/h1-5-1/evidence/last-lease.json`
- `docs/missions/h1-5-1/evidence/verification-runs.tsv`
- `docs/missions/h1-5-1/evidence/verification-run.log`
- `docs/missions/h1-5-1/evidence/full-suite.log` (full inventory)
- `leluverse/self/journal/2026-11-30-h1-5-1-real-autonomous-mutation.md`
- `leluverse/self/playbooks/h1-5-1-real-mutation.json`

Modified:
- `src/core/access/ExecutionAuthority.ts` — three internal mutation capabilities
- `src/core/autonomy/AutonomousExecutionRuntime.ts` — real service operations, read-back verification, intent/result pair, recovery, step evidence
- `src/core/autonomy/ExecutionAuditLog.ts` — required durability, intent/result/interrupted records, recovery, store seam
- `env.example` — the new capabilities and durability rule

No existing agent, authority, registry, store or memory system was duplicated.

---

## 14. Git

- Branch: `mission/h1-5-1-real-autonomous-mutation`
- Base: `da22f3f3d44cf8cde32ae25ee3b62129451926ec`
- Existing branches and worktrees were not reset, recreated or modified.
- Delivery commit and remote HEAD are shown by `git log -1` and
  `git ls-remote origin refs/heads/mission/h1-5-1-real-autonomous-mutation`; the verified output is recorded in the mission hand-off.

**Mission principle, restated as the delivered property:** LÉLU changes existing resources through the services that own them, records the intent before the act and the verified state hash after it, survives a restart with the change intact, and remains unable to widen her own authority or approve her own consequential acts.
