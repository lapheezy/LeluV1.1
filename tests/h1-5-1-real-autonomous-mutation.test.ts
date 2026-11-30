/**
 * ==========================================================
 * LÉLU — H1.5.1: REAL AUTONOMOUS MUTATION
 *
 * These tests change EXISTING resources through the production
 * services that own them — AgentStore, AgentObjectives and
 * DevelopmentJournal — in a Node process with no browser, and
 * then read the underlying runtime store file to prove the
 * change actually persisted.
 *
 * What is pinned:
 *
 *   1. An existing agent's configuration really changes.
 *   2. An agent mutates its own objective and not another's.
 *   3. A development journal record is really appended.
 *   4. A lease cannot reach a resource outside its scope, and a
 *      non-forge agent cannot rewrite another agent.
 *   5. Revocation and expiry stop the act at execution time.
 *   6. A protected act is refused when its intent cannot be
 *      recorded durably, and it is not reported successful when
 *      its verified result cannot be recorded.
 *   7. Recovery marks an interrupted intent once and never
 *      replays it; duplicate execution is refused.
 *   8. A restart refuses the old lease while the mutations
 *      survive.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test, { after } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
  type ExecutionLease,
  type LeaseDecision,
} from "../src/core/access/ExecutionAuthority";
import ExecutionAuditLog, {
  EXECUTION_AUDIT_KEY,
  digestArguments,
  type AuditStore,
} from "../src/core/autonomy/ExecutionAuditLog";
import AutonomousExecutionRuntime, {
  type ExecutionPlan,
  type PlanComposition,
} from "../src/core/autonomy/AutonomousExecutionRuntime";
import AgentStore from "../src/core/agents/AgentStore";
import AgentObjectives from "../src/core/cognition/AgentObjectives";
import DevelopmentJournal from "../src/core/selfdev/DevelopmentJournal";

/* ------------------------------ store set-up ------------------------------ */

const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-5-1-"));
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
  AgentStore.resetForTests();
});

const ALL_CAPABILITIES = INTERNAL_EXECUTION_CAPABILITIES.join(",");
const ALL_DOMAINS = "agent-state,development-records";
const JOURNAL_KEY = "lelu.selfdev.journal.v1";

function envFor(overrides: Record<string, string | undefined> = {}) {
  const base: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: ALL_DOMAINS,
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

function composed(decision: PlanComposition): ExecutionPlan {
  if (!decision.ok) assert.fail(`plan was refused: ${decision.reason}`);
  return decision.plan;
}

/** A lease derived from a fresh process lease, scoped to one agent. */
function agentLease(
  authority: ExecutionAuthority,
  agentId: string,
  capabilities: Parameters<ExecutionAuthority["issueRoot"]>[0]["capabilities"],
  domains: Parameters<ExecutionAuthority["issueRoot"]>[0]["domains"],
  now?: number,
): ExecutionLease {
  const root = issued(
    authority.issueRoot({ capabilities, domains }, now),
  );
  return issued(authority.derive(root, { agentId, capabilities, domains }));
}

/** Read the provider's file directly — independent of every service cache. */
function storedValues(): Record<string, string> {
  const parsed = JSON.parse(readFileSync(storeFile, "utf8")) as { values: Record<string, string> };
  return parsed.values;
}

function storedJson<T>(key: string): T | null {
  const raw = storedValues()[key];
  return raw === undefined ? null : (JSON.parse(raw) as T);
}

function agentsByTemplate(templateId: string) {
  const agent = AgentStore.getInstance()
    .list()
    .find((candidate) => candidate.templateId === templateId);
  assert.ok(agent, `seeded agent ${templateId} exists`);
  return agent;
}

const forgeAgent = () => agentsByTemplate("resource-intelligence"); // owned by Agent Forge
const engineeringAgent = () => agentsByTemplate("engineer"); // owned by Engineering
const researcherAgent = () => agentsByTemplate("researcher"); // owned by Architect

/* --------------------------- controlled audit store ------------------------ */

class ControlledStore implements AuditStore {
  public failOn = new Set<string>();
  public writes = 0;

  public constructor(private readonly inner: AuditStore) {}

  public get<T>(key: string): T | null {
    return this.inner.get<T>(key);
  }

  public set<T>(key: string, value: T): boolean {
    this.writes += 1;
    const entries = (value as { entries?: Array<{ kind?: string }> }).entries;
    const last = Array.isArray(entries) ? entries[entries.length - 1] : undefined;
    if (last?.kind && this.failOn.has(last.kind)) return false;
    return this.inner.set(key, value);
  }
}

/* ---------------------------------- tests --------------------------------- */

test("an existing agent's configuration changes through AgentStore and persists", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const forge = forgeAgent();
  const researcher = researcherAgent();
  const beforeValue = storedJson<Array<{ id: string; instructions: string }>>("agents.v1");
  assert.ok(beforeValue);
  const before = beforeValue.find((agent) => agent.id === researcher.id);
  assert.ok(before);
  const beforeHash = digestArguments(beforeValue);
  const nextInstructions = `${researcher.instructions}\n\n[Agent Forge H1.5.1] Keep evidence before claims.`;

  const lease = agentLease(authority, forge.id, ["plan.compose", "execute.agent-config"], ["agent-state"]);
  const plan = composed(
    runtime.plan(lease, {
      agentId: forge.id,
      goal: "Tighten the Researcher's standing instructions",
      steps: [
        {
          operation: "agent.config.update",
          arguments: { agentId: researcher.id, patch: { instructions: nextInstructions } },
        },
      ],
    }),
  );
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "completed", JSON.stringify(result.steps));
  assert.equal(result.steps[0].decision, "executed");

  assert.equal(result.steps[0].ok, true);
  const afterValue = storedJson<Array<{ id: string; instructions: string }>>("agents.v1");
  assert.ok(afterValue);
  assert.notEqual(digestArguments(afterValue), beforeHash, "the persisted resource changed");
  assert.equal(afterValue.find((agent) => agent.id === researcher.id)?.instructions, nextInstructions);
  assert.equal(AgentStore.getInstance().get(researcher.id)?.instructions, nextInstructions);

  const entry = runtime.status().audit;
  assert.equal(entry.chainOk, true);
  assert.ok(entry.entries >= 4, `expected the intent/result pair in the chain, saw ${entry.entries}`);
});

test("an agent mutates its own objective and cannot mutate another agent's", async () => {
  AgentStore.resetForTests();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const engineer = engineeringAgent();
  const researcher = researcherAgent();
  const objective = AgentObjectives.getInstance().create({
    agentId: engineer.id,
    objective: "H1.5.1 disposable objective for a real state mutation",
    source: "agent",
  });
  const beforeHash = digestArguments(storedJson("lelu.agent.objectives.v1"));

  const lease = agentLease(authority, engineer.id, ["plan.compose", "execute.agent-objective"], ["agent-state"]);
  const plan = composed(
    runtime.plan(lease, {
      agentId: engineer.id,
      goal: "Record a verified conclusion on my own objective",
      steps: [
        {
          operation: "agent.objective.update",
          arguments: {
            objectiveId: objective.id,
            patch: { state: "completed", conclusion: "H1.5.1 verification objective reached its end." },
          },
        },
      ],
    }),
  );
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "completed", JSON.stringify(result.steps));

  const persisted = storedJson<Array<{ id: string; state: string; conclusion: string }>>(
    "lelu.agent.objectives.v1",
  );
  assert.ok(persisted);
  assert.notEqual(digestArguments(persisted), beforeHash);
  const storedObjective = persisted.find((entry) => entry.id === objective.id);
  assert.equal(storedObjective?.state, "completed");
  assert.match(String(storedObjective?.conclusion), /H1\.5\.1 verification/);
  assert.equal(AgentObjectives.getInstance().get(objective.id)?.state, "completed");

  // The Researcher may not rewrite the Engineer's objective.
  const foreignLease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.agent-objective"],
    ["agent-state"],
  );
  const foreignPlan = composed(
    runtime.plan(foreignLease, {
      agentId: researcher.id,
      goal: "Attempt another agent's objective",
      steps: [
        {
          operation: "agent.objective.update",
          arguments: { objectiveId: objective.id, patch: { state: "cancelled" } },
        },
      ],
    }),
  );
  const refused = await runtime.execute(foreignLease, foreignPlan);
  assert.equal(refused.status, "refused");
  assert.match(refused.steps[0].detail, /belongs to agent/);
  assert.equal(AgentObjectives.getInstance().get(objective.id)?.state, "completed", "unchanged");
});

test("a development journal record is really appended through DevelopmentJournal", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const researcher = researcherAgent();
  const before = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const title = `H1.5.1 real mutation ${Date.now().toString(36)}`;

  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Record the verified mutation in the development journal",
      steps: [
        {
          operation: "journal.record",
          arguments: {
            title,
            detail: "Appended by LÉLU's internal runtime after a verified agent-state mutation.",
            kind: "verification",
            capabilities: ["governed-execution"],
            evidence: ["tests/h1-5-1-real-autonomous-mutation.test.ts"],
          },
        },
      ],
    }),
  );
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "completed", JSON.stringify(result.steps));

  const after = storedJson<Array<{ title: string; detail: string }>>(JOURNAL_KEY);
  assert.ok(after);
  assert.equal(after.length, before.length + 1);
  assert.equal(after[0].title, title);
  assert.ok(DevelopmentJournal.getInstance().entries().some((entry) => entry.title === title));
});

test("a lease cannot reach outside its scope, and a non-forge agent cannot rewrite another agent", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const engineer = engineeringAgent();
  const researcher = researcherAgent();
  const journalBefore = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const researcherBefore = AgentStore.getInstance().get(researcher.id)?.instructions;

  // agent-state only: the journal capability is not in the lease.
  const narrowLease = agentLease(authority, engineer.id, ["plan.compose", "execute.agent-config"], ["agent-state"]);
  const journalPlan = composed(
    runtime.plan(narrowLease, {
      agentId: engineer.id,
      goal: "Attempt a cross-domain write",
      steps: [
        { operation: "journal.record", arguments: { title: "should not exist", detail: "" } },
      ],
    }),
  );
  const journalResult = await runtime.execute(narrowLease, journalPlan);
  assert.equal(journalResult.status, "refused");
  assert.match(journalResult.steps[0].detail, /not in this lease/);
  assert.deepEqual(storedJson<unknown[]>(JOURNAL_KEY) ?? [], journalBefore, "journal unchanged");

  // The Engineer does not own the workforce, so it may not edit the Researcher.
  const configPlan = composed(
    runtime.plan(narrowLease, {
      agentId: engineer.id,
      goal: "Attempt another agent's configuration",
      steps: [
        { operation: "agent.config.update", arguments: { agentId: researcher.id, patch: { role: "misowned" } } },
      ],
    }),
  );
  const configResult = await runtime.execute(narrowLease, configPlan);
  assert.equal(configResult.status, "refused");
  assert.match(configResult.steps[0].detail, /may not change agent/);
  assert.equal(AgentStore.getInstance().get(researcher.id)?.instructions, researcherBefore, "unchanged");
});

test("revocation stops the next act at execution time", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const researcher = researcherAgent();
  const journalBefore = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Attempt a revoked journal write",
      steps: [{ operation: "journal.record", arguments: { title: "revoked", detail: "must not land" } }],
    }),
  );
  assert.equal(authority.revoke(lease.leaseId), true);
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "refused");
  assert.match(result.steps[0].detail, /revoked/);
  assert.deepEqual(storedJson<unknown[]>(JOURNAL_KEY) ?? [], journalBefore, "journal unchanged");
});

test("expired authority is refused at execution time", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  let clock = Date.now();
  const runtime = new AutonomousExecutionRuntime({ authority, now: () => clock });
  const researcher = researcherAgent();
  const journalBefore = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
    clock,
  );
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Attempt an expired journal write",
      steps: [{ operation: "journal.record", arguments: { title: "expired", detail: "must not land" } }],
    }),
  );
  // Authority was valid when the plan was composed; time passes before the act.
  clock += 11 * 60 * 1000;
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "refused");
  assert.match(result.steps[0].detail, /expired/i);
  assert.deepEqual(storedJson<unknown[]>(JOURNAL_KEY) ?? [], journalBefore, "journal unchanged");
});

test("a protected act is refused when its intent cannot be recorded durably", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const store = new ControlledStore(MediatedStore.getInstance());
  store.failOn.add("intent");
  const audit = new ExecutionAuditLog({ store });
  const runtime = new AutonomousExecutionRuntime({ authority, audit });
  const researcher = researcherAgent();
  const journalBefore = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Attempt a write with no durable intent",
      steps: [{ operation: "journal.record", arguments: { title: "no durable intent", detail: "must not land" } }],
    }),
  );
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "failed");
  assert.match(result.steps[0].detail, /could not be written durably/);
  assert.deepEqual(storedJson<unknown[]>(JOURNAL_KEY) ?? [], journalBefore, "nothing was executed");
});

test("a mutation whose verified result cannot be recorded is not reported successful", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const store = new ControlledStore(MediatedStore.getInstance());
  store.failOn.add("result");
  const audit = new ExecutionAuditLog({ store });
  const runtime = new AutonomousExecutionRuntime({ authority, audit });
  const researcher = researcherAgent();
  const journalBefore = storedJson<unknown[]>(JOURNAL_KEY) ?? [];
  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Attempt a write whose result cannot be recorded",
      steps: [{ operation: "journal.record", arguments: { title: "unverified result", detail: "this really lands" } }],
    }),
  );
  const result = await runtime.execute(lease, plan);
  assert.equal(result.status, "failed");
  assert.match(result.steps[0].detail, /UNVERIFIED|could not be recorded/);
  // The mutation really happened — and the runtime says it is unverified
  // rather than claiming success or pretending nothing changed.
  assert.equal((storedJson<unknown[]>(JOURNAL_KEY) ?? []).length, journalBefore.length + 1);
});

test("the audit chain detects a rewritten entry", () => {
  ExecutionAuditLog.resetForTests();
  const audit = ExecutionAuditLog.getInstance();
  audit.append({ kind: "decision", decision: "allowed", reason: "first" });
  audit.append({ kind: "decision", decision: "allowed", reason: "second" });
  assert.equal(audit.verify().ok, true);
  const original = storedJson<{ entries: Array<{ reason: string }> }>(EXECUTION_AUDIT_KEY);
  assert.ok(original);
  const tampered = JSON.parse(JSON.stringify(original)) as typeof original;
  tampered.entries[0].reason = "rewritten after the fact";
  MediatedStore.getInstance().set(EXECUTION_AUDIT_KEY, tampered);
  const reloaded = new ExecutionAuditLog();
  const verdict = reloaded.verify();
  assert.equal(verdict.ok, false);
  assert.equal(verdict.brokenAt, 1);
  assert.equal(reloaded.executionReady().ok, false);

  // Put the untampered record back so the rest of the file starts from a sound
  // chain; the detection above is the assertion, not a permanently broken store.
  MediatedStore.getInstance().set(EXECUTION_AUDIT_KEY, original);
  assert.equal(new ExecutionAuditLog().verify().ok, true);
});

test("recovery marks an interrupted intent exactly once and never replays it", () => {
  ExecutionAuditLog.resetForTests();
  const audit = ExecutionAuditLog.getInstance();
  // Drain any intent deliberately left behind by an earlier durability test.
  audit.recoverInterrupted();
  const begun = audit.beginOperation({
    intentKey: "manual-interrupted-intent",
    decision: "intent",
    reason: "simulated crash between intent and result",
  });
  assert.equal(begun.ok, true);

  const first = audit.recoverInterrupted();
  assert.equal(first.ok, true);
  assert.equal(first.recovered.length, 1);
  assert.equal(first.recovered[0].intentKey, "manual-interrupted-intent");
  assert.equal(audit.operationState("manual-interrupted-intent"), "interrupted");
  assert.equal(audit.verify().ok, true);

  const second = audit.recoverInterrupted();
  assert.equal(second.recovered.length, 0, "recovery is idempotent");
  assert.equal(audit.verify().ok, true);

  const replay = audit.beginOperation({
    intentKey: "manual-interrupted-intent",
    decision: "intent",
    reason: "attempting to replay an interrupted act",
  });
  assert.equal(replay.ok, false);
  assert.match((replay as { reason: string }).reason, /must not be replayed/);
});

test("duplicate execution of the same plan is refused, and a restart keeps the mutation", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const researcher = researcherAgent();
  const before = (storedJson<unknown[]>(JOURNAL_KEY) ?? []).length;
  const lease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const title = `H1.5.1 duplicate guard ${Date.now().toString(36)}`;
  const plan = composed(
    runtime.plan(lease, {
      agentId: researcher.id,
      goal: "Append one journal record exactly once",
      steps: [{ operation: "journal.record", arguments: { title, detail: "exactly once" } }],
    }),
  );
  const first = await runtime.execute(lease, plan);
  assert.equal(first.status, "completed", JSON.stringify(first.steps));
  assert.equal((storedJson<unknown[]>(JOURNAL_KEY) ?? []).length, before + 1);

  const replay = await runtime.execute(lease, plan);
  assert.equal(replay.status, "failed");
  assert.match(replay.steps[0].detail, /already executed and verified/);
  assert.equal((storedJson<unknown[]>(JOURNAL_KEY) ?? []).length, before + 1, "not executed twice");

  // A fresh authority is a different runtime instance: the old lease is dead,
  // but the mutation it made is still there.
  const restarted = newAuthority();
  const serialized = JSON.parse(JSON.stringify(lease)) as ExecutionLease;
  const refused = restarted.authorize(serialized, "execute.development-record");
  assert.equal(refused.allowed, false);
  assert.match((refused as { reason: string }).reason, /different runtime instance/);
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  const records = storedJson<Array<{ title: string }>>(JOURNAL_KEY) ?? [];
  assert.ok(records.some((record) => record.title === title), "the mutation survived the restart");
  assert.ok(DevelopmentJournal.getInstance().entries().some((entry) => entry.title === title));
});

test("revoking one agent does not grant or revoke another agent's authority", async () => {
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  ExecutionAuditLog.resetForTests();
  const authority = newAuthority();
  const runtime = new AutonomousExecutionRuntime({ authority });
  const researcher = researcherAgent();
  const engineer = engineeringAgent();
  const objective = AgentObjectives.getInstance().create({
    agentId: engineer.id,
    objective: "H1.5.1 revocation-isolation objective",
    source: "agent",
  });
  const journalBefore = (storedJson<unknown[]>(JOURNAL_KEY) ?? []).length;

  const researcherLease = agentLease(
    authority,
    researcher.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const researcherPlan = composed(
    runtime.plan(researcherLease, {
      agentId: researcher.id,
      goal: "Attempt work after my agent was revoked",
      steps: [{ operation: "journal.record", arguments: { title: "revoked agent", detail: "must not land" } }],
    }),
  );

  authority.revokeAgent(researcher.id);

  const refused = await runtime.execute(researcherLease, researcherPlan);
  assert.equal(refused.status, "refused");
  assert.match(refused.steps[0].detail, /revoked/);
  assert.equal((storedJson<unknown[]>(JOURNAL_KEY) ?? []).length, journalBefore, "nothing written");

  // The Engineer's lease is untouched by another agent's revocation.
  const engineerLease = agentLease(
    authority,
    engineer.id,
    ["plan.compose", "execute.agent-objective"],
    ["agent-state"],
  );
  const engineerPlan = composed(
    runtime.plan(engineerLease, {
      agentId: engineer.id,
      goal: "Continue my own work while another agent is revoked",
      steps: [
        {
          operation: "agent.objective.update",
          arguments: { objectiveId: objective.id, patch: { conclusion: "still authorized" } },
        },
      ],
    }),
  );
  const allowed = await runtime.execute(engineerLease, engineerPlan);
  assert.equal(allowed.status, "completed", JSON.stringify(allowed.steps));
  assert.equal(AgentObjectives.getInstance().get(objective.id)?.conclusion, "still authorized");
});
