# MISSION H1.5 — AUTONOMOUS EXECUTION AUTHORITY & OPERATOR-GOVERNED CONTROL

Date: 2026-11-30
Branch: `mission/h1-5-governed-autonomous-execution`
Base: `a92d29b3d19330163c5767fe0c9f2a06b50f2de5` (H1.4 head, parent `556e44a7`)
Delivery commit: the commit containing this record and the verification evidence;
shown by `git log -1`. A commit cannot contain its own hash.
Remote: `origin/mission/h1-5-governed-autonomous-execution`, verified with
`git ls-remote` at hand-off.

## 1. Verdict

| Gate | Result |
| --- | --- |
| **A — Internal execution without a human session** | **PASS** — a scoped plan executes, writes durable state and runs a registered tool in a Node process with no `window` and no identity provider, measured twice in two separate OS processes |
| **B — Internal and human authority distinct** | **PASS** — the internal principal is absent from `IdentityContext`, cannot satisfy `canApplyToRealProject()`, and holds no operator capability |
| **C — Operator approval enforced for protected operations** | **PASS** — a consequential step is refused (`waiting-operator-approval`) without a single-use, argument-bound approval issued by a verified human; internal autonomy cannot issue one |
| **D — No self-escalation; revocation and expiry enforced** | **PASS** — derivation only narrows, leases are frozen and process-bound, and revocation/expiry/epoch are re-read at the moment of every act |
| **E — Recovery preserves security guarantees; audit continuity** | **PASS** — a restarted process refuses the old lease, recovers all eight domains, and continues the hash-chained audit (43 → 93 entries) |
| **F — Integration without duplication** | **PASS** — the pathway drives the existing Tool Registry/Dispatcher, Sentinel, Executive Board ownership, the H1.3/H1.4 persistence broker and runtime store; no second store, registry, agent or authority was added |

**Scope statement.** H1.5 gives LÉLU the ability to *act* inside authority an
operator declared, and nothing more. It does not give her authority over the
real project, the ability to approve her own consequential acts, a scheduler
that starts work on its own, or a lease that outlives the process. §9 states
what remains blocked.

---

## 2. Root cause and architectural findings

H1.4 ended with a principal, a lease and a durable store — and no way to *do*
anything. Reading the execution paths found five structural defects, not one
missing flag:

1. **There was no execution capability at all.** `InternalAutonomyAuthority`
   issued persistence operations (`read | write | remove`). Every actual
   execution path was human: `SelfDevelopmentLoop.develop()` gates on
   `AutonomyGate.can(3)` and `applyCandidate()` on a verified identity plus
   `EngineeringAuthorization`; `ToolDispatcher.toolPermitted()` reads a
   browser-local autonomy level and human apply grants. A non-human principal
   could read and write its own state and could not run one scoped operation.

2. **Observation, reasoning, planning, execution and application were one
   act.** The self-development loop plans, edits, tests and then stops at the
   approval boundary, all under one autonomy level. Nothing named *which kind
   of act* was being attempted, so nothing could grant one kind and refuse
   another; a caller with "autonomy 3" could do everything up to production.

3. **Agents had no independent authority.** Every agent shares the single
   global `AutonomyGate` and the same tool surface (`AgentRunner`,
   `ExecutiveOwnership` only decide *which executive owns* an agent). There
   was no way to say "agent A may write agent state and agent B may not", and
   no delegation model that could refuse a widening request.

4. **Authority was not process-bound and its record was not durable.**
   H1.4 grants were in-memory with TTL and epoch, but nothing tied a grant to
   the process that issued it; the audit was a 100-entry ring buffer
   (`AutonomyAccessAudit`) that a restart erased. Neither is acceptable for a
   capability that is meant to act.

5. **Protected acts had no operator protocol.** Apply was gated on a *live
   signed-in session*, which is correct, but there was no way for a verified
   operator to approve **one exact act** for the runtime to perform, bound to
   its arguments and spent once. So either a human was clicking in the app, or
   nothing happened.

The mission principle decides the shape of the fix: *act independently inside
granted authority, without the ability to grant herself unlimited authority.*

---

## 3. Execution architecture

### Before (`a92d29b3`)

```
human session ──► AutonomyGate (browser level) ──► ToolDispatcher ──► tool
      │
      └──► EngineeringAuthorization ──► SelfDevelopmentLoop ──► real project

internal principal ──► InternalAutonomyAuthority (persistence only)
```

There is no arrow from the internal principal to any act.

### After

```
operator config ──► ExecutionAuthority ──► ExecutionLease (process-bound, phased)
                          │                        │
                          │                        ├─ derive() ──► agent lease (narrower only)
                          │                        │
an operator (verified human) ──► OperatorApprovalGate ──► single-use approval (bound to args)
                          │                        │
                          ▼                        ▼
        AutonomousExecutionRuntime: observe → reason → plan → execute → apply
                          │                        │
                          │                        ├─► AutonomyDomainAccess ──► MediatedStore ──► RuntimeFileStore
                          │                        ├─► ToolRegistry (risk) ──► ToolDispatcher ──► executor
                          │                        ├─► Sentinel (refusal / escalation events)
                          │                        └─► ExecutiveOwnership (audit attribution)
                          ▼
                 ExecutionAuditLog (hash-chained, durable, development-records domain)
```

`apply.real-project` exists in the directory and is **operator-gated and still
refused** for internal execution: the runtime has no verified workspace, and
an internal lease can never hold `apply.consequential`.

---

## 4. What was built

### 4.1 `src/core/access/ExecutionAuthority.ts` — capability leases

- **A catalog of acts, not tools**: `observe.state`, `reason.evaluate`,
  `plan.compose`, `execute.persistence`, `execute.tool-readonly`,
  `execute.tool-local`, `execute.tool-external`, and the operator-only
  `apply.consequential`.
- **Operator configuration**: `LELU_INTERNAL_AUTONOMY_CAPABILITIES` names what
  may be used. Unknown names are reported; operator-only names are **refused**
  and reported, never quietly granted.
- **Lease**: subject, agent id, parent lease, capabilities, phases, TTL
  (10 min default, 60 max), epoch, **runtime instance id**, and the narrowed
  H1.4 persistence grant. Frozen at issue.
- **`derive()`**: delegation intersects capability, domain, operation and
  lifetime with the parent; any widening is refused by name. Only the process
  lease can delegate, so agents cannot extend the chain. Agent leases cannot
  delegate at all.
- **`authorize()`**: every decision re-checks process instance, expiry,
  explicit revocation, ancestor revocation, revoked agents, epoch, the live
  operator configuration, capability membership and phase.
- **Revocation**: `revoke(lease)` (cascades to children), `revokeAgent(agent)`,
  `revokeAll()`.

### 4.2 `src/core/access/OperatorApprovalGate.ts` — the human boundary

An approval names one operation, a SHA-256 digest of its arguments, a reason
and a short TTL (5 min default, 15 max). It is issued **only** when
`EngineeringAuthorization.preflight()` reports a verified human principal, is
single-use, is deleted on presentation, and is never persisted (the H1.3
reasoning about reloaded authority applies unchanged). There is no method that
accepts a lease or an agent id: the internal principal cannot mint one.

### 4.3 `src/core/autonomy/AutonomousExecutionRuntime.ts` — the pathway

- **Operations** (the only things the runtime can do):
  `state.observe`, `state.record`, `tool.invoke`, `apply.real-project`.
  Each resolves its own capability; a plan step cannot claim one.
- **Phases**: `plan()` is separately gated by `plan.compose` and refuses to
  plan *as* an agent from the process lease; `reason()` is a deterministic,
  side-effect-free evaluation; `execute()` runs steps under the agent's lease.
- **Execution-time enforcement**: the first refused or failed step stops the
  plan; remaining steps are recorded as **not run**, never skipped silently.
  The status distinguishes `refused`, `waiting-operator-approval`, `failed`,
  `completed`.
- **Tool scope from the real registry**: `tool.invoke` resolves the capability
  from `ToolRegistry.riskLevel` (0–1 read-only, 2 local, 3 external, 4
  operator-only) and then goes through the real `dispatchToolCall`, whose own
  gates still apply.

### 4.4 `src/core/autonomy/ExecutionAuditLog.ts` — durable accountability

Append-only, sequence-numbered, SHA-256 hash-chained, stored through
`MediatedStore` in the `development-records` domain (`missions.` namespace, H1.3
inventory). Refusals are recorded alongside actions. `verify()` recomputes the
whole chain, so an edited entry is detected at its sequence number. A failed
write is reported (`durable: false`), not swallowed.

### 4.5 `plugins/autonomyExecutionBoot.ts` + `server.ts`

The server's type-check program (`tsconfig.node`) deliberately excludes the
application graph; importing `ToolRegistry`/`Sentinel`/identity there produces
hundreds of unrelated resolution and `window` errors. The boot bridge keeps the
server graph clean and loads the runtime, at runtime, where the full app is
present (`bun server.ts` runs from source). It loads the runtime **only when
`LELU_INTERNAL_AUTONOMY` is truthy**, so the default server start costs what it
cost before (no tool-dispatcher graph, no lease). When the operator enabled it,
it issues the process lease and reports the audit-chain status. **It starts no
work**: no scheduler, no boot-time execution.

---

## 5. Security and authorization model

**What is now possible.** An agent with a narrowed lease can read/write inside
its own domains, run a tool whose risk it is cleared for, and record what it
did — in a windowless process, without a browser session.

**What cannot happen, and is tested:**

| Property | Mechanism |
| --- | --- |
| Acting without a lease | No lease → every plan and every act is refused |
| Widening authority | `derive()` intersects; capability/domain/operation/TTL widening refused by name |
| Editing a lease in place | Leases and their arrays are frozen; mutation throws |
| Agent issuing itself a lease | Only the process lease may delegate; agent leases cannot derive |
| Process lease impersonating an agent | `plan()`/`execute()` require `lease.agentId === plan.agentId` |
| Acting above the Tool Registry's risk | Capability is derived from `riskLevel`; risk 4 is operator-only |
| Acting after revocation | `revoke`, `revokeAgent`, `revokeAll` and epoch are checked per act; parent revocation cascades |
| Acting after expiry | Expiry is compared to the clock at the moment of the act |
| Reusing authority after restart | Lease carries the issuing instance id; a new process refuses it |
| Self-approving a consequential act | Approval requires a verified human principal resolved by `EngineeringAuthorization`; single-use and argument-bound |
| Silent execution history | Every decision — allowed or refused — is appended to a durable hash chain |
| Becoming a human principal | The internal subject is absent from `IdentityContext`; `canApplyToRealProject()` stays false |

**Deliberately unchanged:** `AutonomyGate`, `EngineeringAuthorization`,
`LeluSession`, `AdmissionPolicy`, the identity providers, tool availability and
the eight-domain ownership rules. H1.5 adds a new door; it does not remove a
lock from an existing one.

---

## 6. Operational verification (executed)

`scripts/h1-5/verify-governed-autonomous-execution.ts`, production modules, two
separate OS processes, a real file on disk.

**Write phase** (pid recorded in the JSON; `windowPresent: false`): 11/11
refusal cases matched their expected outcome.

| Case | Expected | Observed |
| --- | --- | --- |
| no lease | refused | refused |
| operator-only capability requested | refused | refused |
| privilege escalation through derivation | refused | refused |
| domain widening through derivation | refused | refused |
| observation capability used in the execute phase | refused | refused |
| expired lease | refused | refused |
| lease from another runtime instance | refused | refused |
| operator approval without a verified human | refused | refused |
| consequential operation without operator approval | waiting-operator-approval | waiting-operator-approval |
| act after explicit revocation | refused | refused |
| cross-domain write | refused | refused |

Authorized execution (real broker, real store, real tool):

| Agent | Executive | Plan | Result |
| --- | --- | --- | --- |
| `agent-alpha` (agent-state) | Engineering | observe + record | completed, 2/2 steps |
| `agent-beta` (development-records) | Architect | `system.config` + record | completed, 2/2 steps |
| `agent-all` (all eight domains) | Engineering | record × 8 | completed, 8/8 steps |
| `agent-beta` | Architect | `apply.real-project` | waiting-operator-approval; nothing executed |
| `agent-alpha` | Engineering | write outside its grant | refused, nothing written |

`providerId: runtime-file`, all 8/8 domain markers readable in-process, store
29 091 bytes, audit chain intact at 43 entries. The refused keys
(`missions.h1-5.cross.v1`, `missions.h1-5.revoked.v1`) are absent.

**Verify phase** (a different PID, fresh imports, same file):

| Check | Observed |
| --- | --- |
| Audit continuity | write seq 43 → this process 93, chain intact, `continued: true` |
| Old lease | refused: *"issued by a different runtime instance"* |
| Domains recovered | 8/8 |
| New authorized act | completed |
| Recovery marker | present |

Evidence: `docs/missions/h1-5/evidence/governed-execution.json`,
`…-verify.json`, and the store they were produced from
(`…/runtime-store.json`).

Acceptance mapping: (1) internal execution §6 write phase; (2) authority
validation write-phase rows 1–5,7; (3) scoped tool execution `agent-beta`'s
`system.config` plus the suite's risk-3/unknown/risk-4 refusals; (4)
cross-domain row; (5) multi-agent leases and refusals; (6) expired lease; (7)
revocation rows; (8) verify phase; (9) audit continuity; (10) escalation rows;
(11) approval rows; (12) `agent-alpha` / `agent-beta` / `agent-all`.

---

## 7. Tests

| Check | Result |
| --- | --- |
| `tests/h1-5-governed-autonomous-execution.test.ts` (new) | **15/15 pass** |
| `tests/h1-4-internal-autonomy-access.test.ts` | pass |
| `tests/h1-3-provider-mediation.test.ts` | pass |
| `tests/h1-3-sync-states.test.ts` | pass |
| `tests/h1-2-durable-continuity.test.ts` | pass |
| `tests/mission-44-6-security-persistence.test.ts` | pass |
| `tests/permission-contract.test.ts` | pass |
| `tests/server-autonomy.test.ts` | pass |
| `tests/executive-board-status.test.ts` | pass |
| **Those nine suites together** | **78/78 pass**, exit 0 |
| `tsc -b --force` | exit 0 |
| `npm run build` (tsc + vite) | exit 0 |

The new suite runs the real modules with no browser shim: persistence through
`RuntimeFileStore`, tool execution through `ToolRegistry` + `dispatchToolCall`,
and the operator case through the product's own identity seam (a verified owner
principal plus the L4 level the apply path already requires) — labelled as a
simulated operator, not as LÉLU holding a session.

---

## 8. Performance

Measured in the evidence process (Node 24, container CPU, 20–200 samples):

| Operation | min | median | max |
| --- | --- | --- | --- |
| `authorize()` | 0.014 ms | 0.016 ms | 0.090 ms |
| `issueRoot()` | 0.012 ms | 0.014 ms | 0.184 ms |
| `derive()` | 0.015 ms | 0.016 ms | 0.039 ms |
| Durable audit append | 0.167 ms | 0.206 ms | 1.683 ms |

Execution steps themselves were 0–2 ms each; the 8-domain plan took 3 ms total.

**Where the new overhead is.** The permission check is negligible (≈16 µs), but
each audit append rewrites the whole store file (`RuntimeFileStore` persists
atomically), so it is O(file size): 0.2 ms at 29 KB, and it would grow with the
log. That is the honest cost of a durable, tamper-evident record; a
high-frequency executor would need batched appends and a separate log per
process. Nothing was measured for the browser app because none of these modules
is in its entry graph. Server start is unchanged in the default configuration:
the boot bridge does not import the runtime unless the operator enabled it.

---

## 9. Remaining blockers and limitations

1. **The audit append is a whole-file rewrite.** Fine at mission scale, linear
   in log size; no batching or compaction. Stated, not hidden.
2. **Single writer.** The H1.4 runtime store does not lock across processes;
   two writers race and the last rename wins. The audit inherits that.
3. **Approvals are in-memory.** A verified operator in a browser session cannot
   hand an approval to a *different* runtime process: approval and execution
   must happen in the same process. This is deliberate (no persisted
   authority), but a split deployment would need an authenticated approval
   channel built for it.
4. **`apply.real-project` is not executable by the internal runtime even with
   an approval.** There is no workspace service in the process, and the
   executor says exactly that. The in-app human apply gate is untouched.
5. **No scheduler.** Boot issues a lease and starts nothing. Long-running
   autonomy would need an explicit work source; adding one was out of scope and
   would be unrequested autonomy.
6. **Browser chunks.** Because the runtime lives under `src/` (the app
   type-check program), `ArchitectureMap`'s lazy `import.meta.glob` emits
   chunks for these modules; the audit chunk resolves `node:crypto` to Vite's
   browser-external stub. No application entry imports them and nothing is
   fetched at startup, but that is a build-graph fact worth recording. No
   browser validation was performed.
7. **Full inventory not run.** The repository has ~380 suites and 15
   pre-existing failing suites recorded by H1.3/H1.4; H1.5 ran the nine suites
   its change can reach (78 tests) rather than the whole inventory.
8. **110 modules outside the eight domains** remain unmediated; unchanged.
9. **H1.3's in-app human authorization gate remains.** H1.5 does not weaken it;
   it gives internal autonomy a different, narrower way to act.

No dependency was added. No LangChain/LangGraph, no Anthropic, no paid API, no
new Supabase project or account, no deployment.

---

## 10. Files

Added:
- `src/core/access/ExecutionAuthority.ts`
- `src/core/access/OperatorApprovalGate.ts`
- `src/core/autonomy/AutonomousExecutionRuntime.ts`
- `src/core/autonomy/ExecutionAuditLog.ts`
- `plugins/autonomyExecutionBoot.ts`
- `tests/h1-5-governed-autonomous-execution.test.ts`
- `scripts/h1-5/verify-governed-autonomous-execution.ts`
- `docs/missions/h1-5/MISSION-H1-5-REPORT.md`
- `docs/missions/h1-5/evidence/governed-execution.json`
- `docs/missions/h1-5/evidence/governed-execution-verify.json`
- `docs/missions/h1-5/evidence/runtime-store.json`
- `leluverse/self/journal/2026-11-30-h1-5-governed-autonomous-execution.md`

Modified:
- `server.ts` — boot bridge; logs the lease and audit-chain status, starts nothing
- `env.example` — documents `LELU_INTERNAL_AUTONOMY_CAPABILITIES` and the operator-only boundary

No existing agent, authority, registry, store or memory system was duplicated.

---

## 11. Branch and push

- Branch: `mission/h1-5-governed-autonomous-execution`
- Base: `a92d29b3d19330163c5767fe0c9f2a06b50f2de5` (H1.4, parent `556e44a7`)
- Existing branches and worktrees were not reset, recreated or switched. The
  canonical H1.4 branch/worktree were left exactly as they were.
- Delivery commit and remote HEAD are shown by `git log -1` and
  `git ls-remote origin refs/heads/mission/h1-5-governed-autonomous-execution`;
  the verified output is recorded in the mission hand-off.

**Mission principle, restated as the delivered property:** LÉLU may act
independently inside authority an operator declared, and she has no path —
derivation, phase confusion, argument substitution, epoch rolling, restart or
self-approval — by which she can grant herself more.
