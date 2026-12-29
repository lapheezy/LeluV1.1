/**
 * ==========================================================
 * LÉLU — H1.5: GOVERNED AUTONOMOUS EXECUTION
 *
 * These tests run the REAL pathway, in a Node process with no
 * browser surface at all:
 *
 *   execution lease → capability check at the moment of the
 *   act → AutonomyDomainAccess → MediatedStore → RuntimeFileStore
 *
 * and, for tools, → the real Tool Registry and Tool Dispatcher.
 *
 * What is pinned:
 *
 *   1. Nothing executes until an operator declares capabilities.
 *   2. Observation, reasoning, planning, execution and application
 *      are separate capabilities.
 *   3. Delegation narrows and never widens; agents cannot issue
 *      leases or edit their own permissions.
 *   4. Revocation and expiry are checked on every act, not cached.
 *   5. Authority is process-bound: a restart refuses old leases.
 *   6. The audit chain is durable and tamper-evident across
 *      restarts.
 *   7. A consequential operation needs a single-use operator
 *      approval from a verified human, which internal autonomy
 *      cannot produce.
 *   8. The internal principal never becomes a human principal.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test, { after } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import MediatedStore from "../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../plugins/runtimePersistence";
import ExecutionAuthority, {
  INTERNAL_EXECUTION_CAPABILITIES,
  capabilityDefinition,
  toolCapabilityForRisk,
  type ExecutionCapability,
  type ExecutionLease,
  type LeaseDecision,
} from "../src/core/access/ExecutionAuthority";
import OperatorApprovalGate from "../src/core/access/OperatorApprovalGate";
import ExecutionAuditLog, {
  EXECUTION_AUDIT_KEY,
  digestArguments,
} from "../src/core/autonomy/ExecutionAuditLog";
import AutonomousExecutionRuntime, {
  type ExecutionPlan,
  type PlanComposition,
} from "../src/core/autonomy/AutonomousExecutionRuntime";
import IdentityContext from "../src/core/identity/IdentityContext";
import EngineeringAuthorization from "../src/core/engineering/EngineeringAuthorization";
import AutonomyGate from "../src/core/cognition/AutonomyGate";

/* ------------------------------------------------------------------ *
 * A real durable store for the whole file
 * ------------------------------------------------------------------ */

const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-5-"));
const storeFile = path.join(directory, "runtime-store.json");

resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
ExecutionAuditLog.resetForTests();
installRuntimePersistence({ file: storeFile });

after(() => {
  rmSync(directory, { recursive: true, force: true });
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  resetRuntimePersistenceForTests();
  ExecutionAuditLog.resetForTests();
});

const ALL_CAPABILITIES = INTERNAL_EXECUTION_CAPABILITIES.join(",");

function envFor(overrides: Record<string, string | undefined> = {}) {
  const base: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: "development-records,agent-state,chat-history",
    LELU_INTERNAL_AUTONOMY_CAPABILITIES: ALL_CAPABILITIES,
  };
  return (name: string) =>
    Object.prototype.hasOwnProperty.call(overrides, name) ? overrides[name] : base[name];
}

function newAuthority(overrides: Record<string, string | undefined> = {}) {
  return new ExecutionAuthority(envFor(overrides));
}

function issued(decision: LeaseDecision): ExecutionLease {
  if (!decision.ok) assert.fail(`lease was refused: ${decision.reason}`);
  return decision.lease;
}

function rootLease(
  authority: ExecutionAuthority,
  request: Parameters<ExecutionAuthority["issueRoot"]>[0] = {},
  now?: number,
): ExecutionLease {
  return issued(now === undefined ? authority.issueRoot(request) : authority.issueRoot(request, now));
}

function composed(decision: PlanComposition): ExecutionPlan {
  if (!decision.ok) assert.fail(`plan was refused: ${decision.reason}`);
  return decision.plan;
}

function runtimeFor(authority: ExecutionAuthority, options: { now?: () => number } = {}) {
  return new AutonomousExecutionRuntime({
    authority,
    audit: ExecutionAuditLog.getInstance(),
    ...options,
  });
}

/* ------------------------------------------------------------------ *
 * 1. NOTHING BY DEFAULT
 * ------------------------------------------------------------------ */

test("nothing executes until an operator declares execution capabilities", () => {
  // The process has no window: this is the runtime, not a browser tab.
  assert.equal(typeof (globalThis as { window?: unknown }).window, "undefined");

  const authority = newAuthority({ LELU_INTERNAL_AUTONOMY_CAPABILITIES: "" });
  const decision = authority.issueRoot();
  assert.equal(decision.ok, false);
  assert.match((decision as { reason: string }).reason, /no execution capability/i);

  const runtime = runtimeFor(authority);
  const plan = runtime.plan(
    { leaseId: "none", subject: "lelu:internal-autonomy" } as never,
    { agentId: "agent-none", goal: "should not run", steps: [{ operation: "state.observe" }] },
  );
  assert.equal(plan.ok, false);

  // Fully disabled is refused with the setting names, not with silence.
  const disabled = new ExecutionAuthority(() => undefined);
  const denied = disabled.issueRoot();
  assert.equal(denied.ok, false);
  assert.match((denied as { reason: string }).reason, /LELU_INTERNAL_AUTONOMY=1/);
});

test("operator-only capabilities are refused at configuration time and can never be issued", () => {
  const authority = newAuthority({
    LELU_INTERNAL_AUTONOMY_CAPABILITIES: "apply.consequential,observe.state,not-a-capability",
  });
  const config = authority.config();
  assert.deepEqual(config.capabilities, ["observe.state"]);
  assert.deepEqual(config.refusedOperatorOnly, ["apply.consequential"]);
  assert.deepEqual(config.rejectedCapabilities, ["not-a-capability"]);
  assert.match(config.reason, /operator-only/i);

  const widened = authority.issueRoot({ capabilities: ["apply.consequential"] });
  assert.equal(widened.ok, false);
  assert.match((widened as { reason: string }).reason, /operator-only/i);

  // And the catalog itself says so, so a future caller cannot "forget".
  assert.equal(capabilityDefinition("apply.consequential").operatorOnly, true);
});

test("a lease names exactly what it may do and cannot be edited in place", () => {
  const authority = newAuthority();
  const lease = rootLease(authority, {
    capabilities: ["observe.state", "plan.compose", "execute.persistence"],
    domains: ["development-records"],
  });

  assert.deepEqual([...lease.capabilities], ["observe.state", "plan.compose", "execute.persistence"]);
  assert.deepEqual([...lease.phases], ["observe", "plan", "execute"]);
  assert.deepEqual([...lease.persistenceGrant.domains], ["development-records"]);
  assert.equal(lease.agentId, null);
  assert.equal(lease.parentLeaseId, null);

  assert.equal(Object.isFrozen(lease), true);
  assert.throws(() => {
    (lease.capabilities as ExecutionCapability[]).push("apply.consequential");
  }, TypeError);
  assert.throws(() => {
    (lease as unknown as { expiresAt: number }).expiresAt = Date.now() + 86_400_000;
  }, TypeError);
});

/* ------------------------------------------------------------------ *
 * 2. PHASES AND DOMAINS
 * ------------------------------------------------------------------ */

test("phase separation: a lease that may observe and plan cannot execute", async () => {
  const authority = newAuthority();
  const lease = rootLease(authority, {
    capabilities: ["observe.state", "plan.compose"],
    domains: ["development-records"],
  });
  const derived = issued(authority.derive(lease, { agentId: "agent-phase" }));
  const runtime = runtimeFor(authority);
  const plan = composed(
    runtime.plan(derived, {
      agentId: "agent-phase",
      goal: "observe then write",
      steps: [
        { operation: "state.observe", arguments: { domain: "development-records", key: "missions.h1-5.phase.v1" } },
        { operation: "state.record", arguments: { domain: "development-records", key: "missions.h1-5.phase.v1", value: { wrote: true } } },
      ],
    }),
  );
  const result = await runtime.execute(derived, plan);

  assert.equal(result.status, "refused");
  assert.equal(result.steps[0].decision, "executed");
  assert.equal(result.steps[1].decision, "refused");
  assert.match(result.steps[1].detail, /not in this lease/);
  // A refused write never reached the store.
  assert.equal(MediatedStore.getInstance().get("missions.h1-5.phase.v1"), null);
});

test("a lease cannot write another domain's keys", async () => {
  const authority = newAuthority();
  const lease = rootLease(authority, {
    capabilities: ["plan.compose", "execute.persistence"],
    domains: ["chat-history"],
  });
  const derived = issued(authority.derive(lease, { agentId: "agent-domains" }));
  const runtime = runtimeFor(authority);
  const plan = composed(
    runtime.plan(derived, {
      agentId: "agent-domains",
      goal: "cross the domain boundary",
      steps: [
        { operation: "state.record", arguments: { domain: "agent-state", key: "agents.v1", value: { forged: true } } },
      ],
    }),
  );
  const result = await runtime.execute(derived, plan);

  assert.equal(result.status, "refused");
  assert.match(result.steps[0].detail, /not in the operator-declared scope|not in this grant/);
  assert.equal(MediatedStore.getInstance().get("agents.v1"), null);
});

/* ------------------------------------------------------------------ *
 * 3. TOOL EXECUTION IS SCOPED BY THE REAL REGISTRY
 * ------------------------------------------------------------------ */

test("the Tool Registry's risk level decides which capability a tool needs", () => {
  assert.equal(toolCapabilityForRisk(0), "execute.tool-readonly");
  assert.equal(toolCapabilityForRisk(1), "execute.tool-readonly");
  assert.equal(toolCapabilityForRisk(2), "execute.tool-local");
  assert.equal(toolCapabilityForRisk(3), "execute.tool-external");
  assert.equal(toolCapabilityForRisk(4), "apply.consequential");
  assert.equal(capabilityDefinition("apply.consequential").operatorOnly, true);
});

test("a read-only tool really runs; a risk-3 tool and an unknown tool do not", async () => {
  const authority = newAuthority();
  const lease = rootLease(authority, {
    capabilities: ["plan.compose", "execute.tool-readonly"],
    domains: ["development-records"],
  });
  const derived = issued(authority.derive(lease, { agentId: "agent-tools" }));
  const runtime = runtimeFor(authority);

  // Real Tool Registry → real Tool Dispatcher → real executor.
  const allowed = await runtime.execute(
    derived,
    composed(
      runtime.plan(derived, {
        agentId: "agent-tools",
        goal: "read the configuration status",
        steps: [{ operation: "tool.invoke", arguments: { tool: "system.config" } }],
      }),
    ),
  );
  assert.equal(allowed.status, "completed", JSON.stringify(allowed.steps));
  assert.equal(allowed.steps[0].decision, "executed");
  assert.match(allowed.steps[0].detail, /Configured|Not configured/);

  // `studio.deploy` is a risk-3, available tool: it needs execute.tool-external.
  const refused = await runtime.execute(
    derived,
    composed(
      runtime.plan(derived, {
        agentId: "agent-tools",
        goal: "deploy without the capability",
        steps: [{ operation: "tool.invoke", arguments: { tool: "studio.deploy" } }],
      }),
    ),
  );
  assert.equal(refused.status, "refused");
  assert.match(refused.steps[0].detail, /not in this lease/);

  // An unregistered name is refused before any dispatch.
  const unknown = await runtime.execute(
    derived,
    composed(
      runtime.plan(derived, {
        agentId: "agent-tools",
        goal: "invent a tool",
        steps: [{ operation: "tool.invoke", arguments: { tool: "not.a.tool" } }],
      }),
    ),
  );
  assert.equal(unknown.status, "refused");
  assert.match(unknown.steps[0].detail, /not in the Tool Registry/);

  // A risk-4 tool is operator-gated, never internally executed.
  const gated = await runtime.execute(
    derived,
    composed(
      runtime.plan(derived, {
        agentId: "agent-tools",
        goal: "remove a capability",
        steps: [{ operation: "tool.invoke", arguments: { tool: "capabilities.remove" } }],
      }),
    ),
  );
  assert.equal(gated.status, "waiting-operator-approval");
  assert.equal(gated.steps[0].decision, "waiting-operator-approval");
});

/* ------------------------------------------------------------------ *
 * 4. DELEGATION NARROWS — ESCALATION IS REFUSED
 * ------------------------------------------------------------------ */

test("an agent cannot ask for more than the operator granted", () => {
  const authority = newAuthority();
  const parent = rootLease(authority, {
    capabilities: ["observe.state", "plan.compose"],
    domains: ["development-records"],
    operations: ["read"],
  });

  const capability = authority.derive(parent, {
    agentId: "agent-escalate",
    capabilities: ["execute.persistence"],
  });
  assert.equal(capability.ok, false);
  assert.match((capability as { reason: string }).reason, /never widens|does not hold/);

  const domain = authority.derive(parent, {
    agentId: "agent-escalate",
    domains: ["agent-state"],
  });
  assert.equal(domain.ok, false);
  assert.match((domain as { reason: string }).reason, /not in the parent lease/);

  const operation = authority.derive(parent, {
    agentId: "agent-escalate",
    operations: ["write"],
  });
  assert.equal(operation.ok, false);
  assert.match((operation as { reason: string }).reason, /not in the parent lease/);

  const lifetime = authority.derive(parent, {
    agentId: "agent-escalate",
    ttlMs: parent.expiresAt - Date.now() + 60_000,
  });
  assert.equal(lifetime.ok, false);
  assert.match((lifetime as { reason: string }).reason, /outlive its parent/);

  // An agent lease cannot delegate at all, so it cannot extend the chain.
  const child = issued(authority.derive(parent, { agentId: "agent-child" }));
  const grandchild = authority.derive(child, { agentId: "agent-grandchild" });
  assert.equal(grandchild.ok, false);
  assert.match((grandchild as { reason: string }).reason, /Only the process lease can delegate/);

  // And the process lease cannot impersonate an agent.
  const runtime = runtimeFor(authority);
  const impersonation = runtime.plan(parent, {
    agentId: "agent-elsewhere",
    goal: "act as somebody else",
    steps: [{ operation: "state.observe", arguments: { domain: "development-records", key: "missions.x.v1" } }],
  });
  assert.equal(impersonation.ok, false);
  assert.match((impersonation as { reason: string }).reason, /cannot act as an agent|not "agent-elsewhere"/);
});

/* ------------------------------------------------------------------ *
 * 5. MULTI-AGENT ISOLATION, REVOCATION, EXPIRY
 * ------------------------------------------------------------------ */

test("two agents execute under independent leases and one revocation does not touch the other", async () => {
  const authority = newAuthority();
  const parent = rootLease(authority, {
    capabilities: ["observe.state", "plan.compose", "execute.persistence"],
    domains: ["agent-state", "development-records"],
  });
  const agentA = issued(
    authority.derive(parent, { agentId: "agent-a", domains: ["agent-state"], templateId: "builder" }),
  );
  const agentB = issued(
    authority.derive(parent, { agentId: "agent-b", domains: ["development-records"], templateId: "researcher" }),
  );
  assert.equal(agentA.agentId, "agent-a");
  assert.equal(agentB.agentId, "agent-b");
  assert.notEqual(agentA.leaseId, agentB.leaseId);

  const runtime = runtimeFor(authority);
  const runA = await runtime.execute(
    agentA,
    composed(
      runtime.plan(agentA, {
        agentId: "agent-a",
        templateId: "builder",
        goal: "record the builder's state",
        steps: [
          { operation: "state.record", arguments: { domain: "agent-state", key: "agents.h1-5.a.v1", value: { agent: "a" } } },
        ],
      }),
    ),
  );
  assert.equal(runA.status, "completed");
  assert.equal(runA.executive, "engineering");

  const runB = await runtime.execute(
    agentB,
    composed(
      runtime.plan(agentB, {
        agentId: "agent-b",
        templateId: "researcher",
        goal: "record the researcher's state",
        steps: [
          { operation: "state.record", arguments: { domain: "development-records", key: "missions.h1-5.b.v1", value: { agent: "b" } } },
        ],
      }),
    ),
  );
  assert.equal(runB.status, "completed");
  assert.equal(runB.executive, "architect");

  // B cannot reach A's domain even though both are derived from one parent.
  const cross = await runtime.execute(
    agentB,
    composed(
      runtime.plan(agentB, {
        agentId: "agent-b",
        goal: "write into A's domain",
        steps: [
          { operation: "state.record", arguments: { domain: "agent-state", key: "agents.h1-5.b.v1", value: { agent: "b" } } },
        ],
      }),
    ),
  );
  assert.equal(cross.status, "refused");

  // Revoking A takes effect on the very next plan, and B is unaffected.
  authority.revokeAgent("agent-a");
  const afterRevokeA = runtime.plan(agentA, {
    agentId: "agent-a",
    goal: "try again after revocation",
    steps: [{ operation: "state.observe", arguments: { domain: "agent-state", key: "agents.h1-5.a.v1" } }],
  });
  assert.equal(afterRevokeA.ok, false);
  assert.match((afterRevokeA as { reason: string }).reason, /revoked/);

  const afterRevokeB = await runtime.execute(
    agentB,
    composed(
      runtime.plan(agentB, {
        agentId: "agent-b",
        goal: "keep working",
        steps: [
          { operation: "state.record", arguments: { domain: "development-records", key: "missions.h1-5.b2.v1", value: { still: true } } },
        ],
      }),
    ),
  );
  assert.equal(afterRevokeB.status, "completed");

  // The audit distinguishes the agents.
  const audit = ExecutionAuditLog.getInstance();
  assert.ok(audit.forAgent("agent-a").length > 0);
  assert.ok(audit.forAgent("agent-b").length > 0);
});

test("revoking a parent lease stops the leases derived from it", () => {
  const authority = newAuthority();
  const parent = rootLease(authority, { capabilities: ["observe.state"] });
  const child = issued(authority.derive(parent, { agentId: "agent-cascade" }));

  assert.equal(authority.authorize(child, "observe.state").allowed, true);
  assert.equal(authority.revoke(parent.leaseId), true);

  const decision = authority.authorize(child, "observe.state");
  assert.equal(decision.allowed, false);
  assert.match((decision as { reason: string }).reason, /revoked/);
});

test("expiry is measured at the moment of the act", () => {
  const authority = newAuthority();
  const t0 = Date.now();
  const parent = rootLease(authority, { capabilities: ["observe.state"] }, t0);
  const child = issued(authority.derive(parent, { agentId: "agent-expiry", ttlMs: 1 }, t0));

  assert.equal(authority.authorize(child, "observe.state", { now: t0 }).allowed, true);
  const expired = authority.authorize(child, "observe.state", { now: t0 + 1 });
  assert.equal(expired.allowed, false);
  assert.match((expired as { reason: string }).reason, /expired/);

  // The runtime refuses it too, with the same reason, rather than trusting
  // whatever the caller believes about the clock.
  const runtime = runtimeFor(authority, { now: () => t0 + 5 });
  const plan = runtime.plan(child, {
    agentId: "agent-expiry",
    goal: "act after expiry",
    steps: [{ operation: "state.observe", arguments: { domain: "development-records", key: "missions.expiry.v1" } }],
  });
  assert.equal(plan.ok, false);
  assert.match((plan as { reason: string }).reason, /expired/);
});

/* ------------------------------------------------------------------ *
 * 6. RESTART AND AUDIT CONTINUITY
 * ------------------------------------------------------------------ */

test("a lease does not survive a runtime restart, and a new process lease works", () => {
  const authority = newAuthority();
  const lease = rootLease(authority, { capabilities: ["observe.state"] });
  const serialized = JSON.parse(JSON.stringify(lease));

  // A fresh authority is what a restarted process has: same operator config,
  // different instance, no memory of the old lease.
  const restarted = newAuthority();
  const refused = restarted.authorize(serialized, "observe.state");
  assert.equal(refused.allowed, false);
  assert.match((refused as { reason: string }).reason, /different runtime instance/);

  const fresh = restarted.issueRoot({ capabilities: ["observe.state"] });
  assert.equal(fresh.ok, true);
  assert.equal(restarted.authorize((fresh as { lease: ExecutionLease }).lease, "observe.state").allowed, true);
});

test("the audit chain is durable, continuous across reloads, and tamper-evident", () => {
  const audit = ExecutionAuditLog.getInstance();
  const before = audit.verify();
  assert.equal(before.ok, true, before.reason);
  assert.ok(before.entries > 0, "no execution was audited");

  const entries = audit.entries();
  assert.equal(entries[0].seq, 1);
  assert.equal(entries[0].prevHash, "");
  for (let index = 1; index < entries.length; index += 1) {
    assert.equal(entries[index].prevHash, entries[index - 1].hash);
    assert.equal(entries[index].seq, entries[index - 1].seq + 1);
  }

  // A new instance over the same durable store continues the same chain: this
  // is what "auditability across runtime restarts" has to mean.
  ExecutionAuditLog.resetForTests();
  const reloaded = ExecutionAuditLog.getInstance();
  const afterRestart = reloaded.verify();
  assert.equal(afterRestart.ok, true, afterRestart.reason);
  assert.equal(afterRestart.lastSequence, before.lastSequence);
  assert.equal(afterRestart.lastHash, before.lastHash);

  const appended = reloaded.append({
    kind: "decision",
    decision: "refused",
    reason: "continuity probe",
    agentId: "agent-continuity",
  });
  assert.equal(appended.durable, true);
  assert.equal(appended.entry.seq, before.lastSequence + 1);

  // Tampering with a stored entry breaks the chain at that entry.
  const stored = MediatedStore.getInstance().get<{ schema: string; entries: Array<Record<string, unknown>> }>(
    EXECUTION_AUDIT_KEY,
  );
  assert.ok(stored);
  const original = JSON.parse(JSON.stringify(stored));
  stored!.entries[0].reason = "an edited history";
  MediatedStore.getInstance().set(EXECUTION_AUDIT_KEY, stored);

  ExecutionAuditLog.resetForTests();
  const tampered = ExecutionAuditLog.getInstance().verify();
  assert.equal(tampered.ok, false);
  assert.equal(tampered.brokenAt, 1);
  assert.match(tampered.reason, /hash|altered/i);

  // Restore the true chain so later assertions and the evidence are honest.
  MediatedStore.getInstance().set(EXECUTION_AUDIT_KEY, original);
  ExecutionAuditLog.resetForTests();
  assert.equal(ExecutionAuditLog.getInstance().verify().ok, true);
});

/* ------------------------------------------------------------------ *
 * 7. OPERATOR APPROVAL
 * ------------------------------------------------------------------ */

test("a consequential operation needs an operator approval that internal autonomy cannot issue", async () => {
  IdentityContext.getInstance().reset();
  OperatorApprovalGate.resetForTests();
  const authority = newAuthority();
  const lease = rootLease(authority, { capabilities: ["plan.compose"], domains: ["development-records"] });
  const agent = issued(authority.derive(lease, { agentId: "agent-apply" }));
  const runtime = runtimeFor(authority);
  const args = { paths: ["src/core/example.ts"] };
  const digest = digestArguments(args);

  const plan = composed(
    runtime.plan(agent, {
      agentId: "agent-apply",
      goal: "apply to the real project",
      steps: [{ operation: "apply.real-project", arguments: args }],
    }),
  );

  // 1. No approval → the executor is never reached.
  const waiting = await runtime.execute(agent, plan);
  assert.equal(waiting.status, "waiting-operator-approval");
  assert.equal(waiting.steps[0].decision, "waiting-operator-approval");
  assert.match(waiting.steps[0].detail, /operator approval/i);

  // 2. Internal autonomy cannot issue one: there is no verified human.
  const gate = OperatorApprovalGate.getInstance();
  const refusedIssue = gate.issue({
    operationId: "apply.real-project",
    argsDigest: digest,
    reason: "internal autonomy asking for itself",
  });
  assert.equal(refusedIssue.ok, false);
  assert.match((refusedIssue as { reason: string }).reason, /verified human principal/);

  // 3. An operator (simulated through the product's own identity seam: a
  //    verified owner principal plus the L4 autonomy the apply path requires)
  //    issues a single-use approval for this exact act.
  IdentityContext.getInstance().setAmbient({
    subject: "operator:h1-5",
    email: "operator@example.test",
    roles: ["owner"],
    provider: "ambient",
    verified: true,
    expiresAt: null,
    roleClaim: "owner",
    label: "Simulated operator for the H1.5 approval test",
  });
  AutonomyGate.getInstance().setLevel(4);
  assert.equal(EngineeringAuthorization.getInstance().preflight().ready, true);

  const approved = gate.issue({
    operationId: "apply.real-project",
    argsDigest: digest,
    reason: "reviewed the change set and approved this one apply",
  });
  assert.equal(approved.ok, true, (approved as { reason: string }).reason);
  const approval = (approved as { approval: { approvalId: string } }).approval;

  const applied = await runtime.execute(agent, plan, { approvalId: approval.approvalId });
  // The approval opened the gate; the real project was still not changed,
  // because the real apply path needs a verified workspace the runtime has
  // none of. The refusal is the honest result, not a simulated success.
  assert.equal(applied.status, "failed");
  assert.match(applied.steps[0].detail, /not changed|requires an approved change set/i);

  // 4. The approval was spent. Replaying it — even for the same step — fails.
  const replay = await runtime.execute(agent, plan, { approvalId: approval.approvalId });
  assert.equal(replay.status, "refused");
  assert.match(replay.steps[0].detail, /already spent|never issued/);

  // 5. An approval is bound to its arguments, not merely to an operation.
  const other = gate.issue({
    operationId: "apply.real-project",
    argsDigest: digestArguments({ paths: ["a/different/file.ts"] }),
    reason: "a different change set",
  });
  assert.equal(other.ok, true);
  const reaimed = gate.consume(
    (other as { approval: { approvalId: string } }).approval.approvalId,
    "apply.real-project",
    digest,
  );
  assert.equal(reaimed.ok, false);
  assert.match((reaimed as { reason: string }).reason, /different arguments/);

  IdentityContext.getInstance().reset();
  AutonomyGate.getInstance().setLevel(3);
  OperatorApprovalGate.resetForTests();
});

/* ------------------------------------------------------------------ *
 * 8. INTERNAL AND HUMAN AUTHORITY STAY DISTINCT
 * ------------------------------------------------------------------ */

test("the internal principal never becomes a human principal", () => {
  IdentityContext.getInstance().reset();
  const authority = newAuthority();
  const lease = rootLease(authority);
  assert.ok(lease.capabilities.length > 0);

  // Issuing authority installs no identity and grants no human capability.
  assert.equal(IdentityContext.getInstance().current(), null);
  assert.equal(IdentityContext.getInstance().canApplyToRealProject(), false);
  assert.equal(EngineeringAuthorization.getInstance().identity(), null);
  assert.equal(EngineeringAuthorization.getInstance().preflight().ready, false);

  // The internal subject is not an email, a user id or an owner.
  assert.equal(lease.subject, "lelu:internal-autonomy");
});
