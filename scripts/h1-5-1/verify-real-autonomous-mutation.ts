/**
 * ==========================================================
 * LÉLU — H1.5.1 EXECUTABLE EVIDENCE
 *
 * Two separate OS processes, one real runtime store file, and
 * the production services that own each resource:
 *
 *   AgentStore          → an existing agent's configuration
 *   AgentObjectives     → an existing objective's state
 *   DevelopmentJournal  → a real development record
 *
 * Nothing here trusts a return value. After every mutation the
 * store file is read again, independently, and its content hash
 * is compared with the hash the operation reported. The verify
 * process starts from a different PID and reads the same file.
 *
 * Run:
 *   tsx scripts/h1-5-1/verify-real-autonomous-mutation.ts write
 *   tsx scripts/h1-5-1/verify-real-autonomous-mutation.ts verify
 * ==========================================================
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import MediatedStore from "../../src/core/persistence/MediatedStore.ts";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders.ts";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../../plugins/runtimePersistence.ts";
import ExecutionAuthority, {
  INTERNAL_EXECUTION_CAPABILITIES,
  type ExecutionCapability,
  type ExecutionLease,
} from "../../src/core/access/ExecutionAuthority.ts";
import OperatorApprovalGate from "../../src/core/access/OperatorApprovalGate.ts";
import ExecutionAuditLog, {
  EXECUTION_AUDIT_KEY,
  digestArguments,
  type AuditStore,
} from "../../src/core/autonomy/ExecutionAuditLog.ts";
import AutonomousExecutionRuntime, {
  intentKeyFor,
  type ExecutionPlan,
  type PlanExecution,
} from "../../src/core/autonomy/AutonomousExecutionRuntime.ts";
import AgentStore from "../../src/core/agents/AgentStore.ts";
import AgentObjectives from "../../src/core/cognition/AgentObjectives.ts";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import IdentityContext from "../../src/core/identity/IdentityContext.ts";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization.ts";
import AutonomyGate from "../../src/core/cognition/AutonomyGate.ts";
import type { PersistenceDomainId } from "../../src/core/persistence/domainInventory.ts";

/* ------------------------------- paths ------------------------------- */

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-5-1/evidence");
const STORE_FILE = path.join(EVIDENCE_DIR, "runtime-store.json");
const WRITE_EVIDENCE = path.join(EVIDENCE_DIR, "real-mutation.json");
const VERIFY_EVIDENCE = path.join(EVIDENCE_DIR, "real-mutation-verify.json");

const AGENTS_KEY = "agents.v1";
const OBJECTIVES_KEY = "lelu.agent.objectives.v1";
const JOURNAL_KEY = "lelu.selfdev.journal.v1";
const ALL_CAPABILITIES = INTERNAL_EXECUTION_CAPABILITIES.join(",");

/* ------------------------------- helpers ------------------------------ */

type Json = Record<string, unknown>;

interface Evidence {
  mission: string;
  phase: "write" | "verify";
  generatedAt: string;
  process: { pid: number; ppid: number; node: string; platform: string; windowPresent: boolean };
  store: { file: string; providerId: string; bytes: number | null };
  environment: Json;
  resources: Json;
  mutations: Json[];
  negative: Json[];
  approval: Json;
  durability: Json;
  recovery: Json;
  audit: Json;
  latency: Json;
  restart: Json | null;
}

function envFor(): (name: string) => string | undefined {
  const base: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: "agent-state,development-records",
    LELU_INTERNAL_AUTONOMY_CAPABILITIES: ALL_CAPABILITIES,
  };
  return (name) => base[name];
}

function installStore(): void {
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  resetRuntimePersistenceForTests();
  ExecutionAuditLog.resetForTests();
  AgentStore.resetForTests();
  DevelopmentJournal.reset();
  installRuntimePersistence({ file: STORE_FILE });
}

function storedValues(): Record<string, string> {
  const parsed = JSON.parse(readFileSync(STORE_FILE, "utf8")) as { values: Record<string, string> };
  return parsed.values;
}

function storedJson<T>(key: string): T | null {
  const raw = storedValues()[key];
  return raw === undefined ? null : (JSON.parse(raw) as T);
}

/** Hashes computed from the FILE, never from a service cache. */
function fileHashes(): { agents: string | null; objectives: string | null; journal: string | null } {
  const values = storedValues();
  const hash = (key: string) =>
    values[key] === undefined ? null : digestArguments(JSON.parse(values[key]));
  return { agents: hash(AGENTS_KEY), objectives: hash(OBJECTIVES_KEY), journal: hash(JOURNAL_KEY) };
}

function storeBytes(): number | null {
  try {
    return readFileSync(STORE_FILE).byteLength;
  } catch {
    return null;
  }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function agentByTemplate(templateId: string) {
  const agent = AgentStore.getInstance()
    .list()
    .find((candidate) => candidate.templateId === templateId);
  if (!agent) throw new Error(`Seeded agent \"${templateId}\" was not found.`);
  return agent;
}

function leaseFor(
  authority: ExecutionAuthority,
  agentId: string,
  capabilities: ExecutionCapability[],
  domains: PersistenceDomainId[],
  now?: number,
): ExecutionLease {
  const root = authority.issueRoot({ capabilities, domains }, now);
  if (!root.ok) throw new Error(`Root lease refused: ${root.reason}`);
  const derived = authority.derive(root.lease, { agentId, capabilities, domains });
  if (!derived.ok) throw new Error(`Derived lease refused: ${derived.reason}`);
  return derived.lease;
}

function planFor(
  runtime: AutonomousExecutionRuntime,
  lease: ExecutionLease,
  goal: string,
  operation: string,
  args: Json,
): { plan: ExecutionPlan; intentKey: string } {
  const composed = runtime.plan(lease, {
    agentId: lease.agentId ?? "",
    goal,
    steps: [{ operation, arguments: args }],
  });
  if (!composed.ok) throw new Error(`Plan refused: ${composed.reason}`);
  return { plan: composed.plan, intentKey: intentKeyFor(composed.plan, composed.plan.steps[0]) };
}

function summarizeExecution(result: PlanExecution): Json {
  return {
    planId: result.planId,
    status: result.status,
    durationMs: round(result.durationMs),
    auditSequence: result.auditSequence,
    steps: result.steps.map((step) => ({
      stepId: step.stepId,
      operation: step.operation,
      capability: step.capability,
      phase: step.phase,
      decision: step.decision,
      ok: step.ok,
      detail: step.detail,
      durationMs: round(step.durationMs),
    })),
  };
}

function processInfo() {
  return {
    pid: process.pid,
    ppid: process.ppid,
    node: process.version,
    platform: process.platform,
    windowPresent: typeof window !== "undefined",
  };
}

class ControlledStore implements AuditStore {
  public failOn = new Set<string>();
  public constructor(private readonly inner: AuditStore) {}
  public get<T>(key: string): T | null {
    return this.inner.get<T>(key);
  }
  public set<T>(key: string, value: T): boolean {
    const entries = (value as { entries?: Array<{ kind?: string }> }).entries;
    const last = Array.isArray(entries) ? entries[entries.length - 1] : undefined;
    if (last?.kind && this.failOn.has(last.kind)) return false;
    return this.inner.set(key, value);
  }
}

/* -------------------------------- write ------------------------------- */

async function write(): Promise<Evidence> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  rmSync(STORE_FILE, { force: true });
  installStore();

  const startedAt = new Date().toISOString();
  const store = installRuntimePersistence({ file: STORE_FILE });
  const authority = new ExecutionAuthority(envFor());
  const runtime = new AutonomousExecutionRuntime({ authority });

  // Real seeded agents from AgentStore; each has its own executive and scope.
  const forgeAgent = agentByTemplate("resource-intelligence");
  const engineeringAgent = agentByTemplate("engineer");
  const researcherAgent = agentByTemplate("researcher");
  const operatorObjective = AgentObjectives.getInstance().create({
    agentId: engineeringAgent.id,
    objective: "H1.5.1 disposable objective: prove a verified operational-state mutation",
    source: "agent",
  });

  const baselineHashes = fileHashes();
  const baselineAgents = storedJson<Array<{ id: string; instructions: string }>>(AGENTS_KEY) ?? [];
  const baselineResearcher = baselineAgents.find((agent) => agent.id === researcherAgent.id);
  const baselineJournal = (storedJson<unknown[]>(JOURNAL_KEY) ?? []).length;

  const mutations: Json[] = [];
  const mutationLatencies: number[] = [];
  const verificationLatencies: number[] = [];

  const runMutation = async (input: {
    category: string;
    actor: { id: string; name: string; templateId?: string; executive: string };
    capabilities: ExecutionCapability[];
    domains: PersistenceDomainId[];
    operation: string;
    args: Json;
    resourceKey: string;
    description: string;
  }): Promise<void> => {
    const lease = leaseFor(authority, input.actor.id, input.capabilities, input.domains);
    const { plan, intentKey } = planFor(runtime, lease, input.description, input.operation, input.args);

    const beforeHashes = fileHashes();
    const executed = await runtime.execute(lease, plan);
    mutationLatencies.push(executed.durationMs);
    const step = executed.steps[0];
    const data = (step as unknown as { data?: Json }).data ?? {};
    const observed = step.ok ? (step as unknown as { data?: Json }).data : undefined;

    // INDEPENDENT read-back: re-read the file and hash it ourselves.
    const verifyStarted = process.hrtime.bigint();
    const afterHashes = fileHashes();
    const readBackMs = Number(process.hrtime.bigint() - verifyStarted) / 1_000_000;
    verificationLatencies.push(readBackMs);

    const reportedHash =
      observed && typeof (observed as Json).afterHash === "string"
        ? ((observed as Json).afterHash as string)
        : null;
    const independentHash =
      input.resourceKey === AGENTS_KEY
        ? afterHashes.agents
        : input.resourceKey === OBJECTIVES_KEY
          ? afterHashes.objectives
          : afterHashes.journal;

    mutations.push({
      category: input.category,
      description: input.description,
      actor: input.actor,
      lease: {
        leaseId: lease.leaseId,
        capabilities: lease.capabilities,
        domains: lease.persistenceGrant.domains,
        operations: lease.persistenceGrant.operations,
        expiresAt: new Date(lease.expiresAt).toISOString(),
      },
      requested: { operation: input.operation, arguments: input.args },
      intentKey,
      execution: summarizeExecution(executed),
      originalStateHash:
        input.resourceKey === AGENTS_KEY
          ? beforeHashes.agents
          : input.resourceKey === OBJECTIVES_KEY
            ? beforeHashes.objectives
            : beforeHashes.journal,
      newStateHash: independentHash,
      operationReportedHash: reportedHash,
      independentReadBackMatches: reportedHash !== null && reportedHash === independentHash,
      providerId: data.providerId ?? null,
      verificationLatencyMs: round(readBackMs),
    });
  };

  // 1. Agent configuration, changed by an Agent Forge-owned agent.
  const nextInstructions = `${baselineResearcher?.instructions ?? researcherAgent.instructions}\n\n[Agent Forge H1.5.1] Verify before claiming, and record what actually ran.`;
  await runMutation({
    category: "agent-configuration",
    actor: {
      id: forgeAgent.id,
      name: forgeAgent.name,
      templateId: forgeAgent.templateId,
      executive: "forge",
    },
    capabilities: ["plan.compose", "execute.agent-config"],
    domains: ["agent-state"],
    operation: "agent.config.update",
    args: { agentId: researcherAgent.id, patch: { instructions: nextInstructions } },
    resourceKey: AGENTS_KEY,
    description: "Agent Forge tightens an existing agent's standing instructions",
  });

  // 2. Operational agent state: the objective the Engineer owns.
  await runMutation({
    category: "agent-operational-state",
    actor: {
      id: engineeringAgent.id,
      name: engineeringAgent.name,
      templateId: engineeringAgent.templateId,
      executive: "engineering",
    },
    capabilities: ["plan.compose", "execute.agent-objective"],
    domains: ["agent-state"],
    operation: "agent.objective.update",
    args: {
      objectiveId: operatorObjective.id,
      patch: { state: "completed", conclusion: "H1.5.1: real objective state mutation verified." },
    },
    resourceKey: OBJECTIVES_KEY,
    description: "The Engineering Agent completes its own objective",
  });

  // 3. Development record: a real journal entry.
  const journalTitle = "H1.5.1 — a verified internal mutation, not a permission check";
  await runMutation({
    category: "development-record",
    actor: {
      id: researcherAgent.id,
      name: researcherAgent.name,
      templateId: researcherAgent.templateId,
      executive: "architect",
    },
    capabilities: ["plan.compose", "execute.development-record"],
    domains: ["development-records"],
    operation: "journal.record",
    args: {
      title: journalTitle,
      detail:
        "LÉLU's internal runtime changed an existing agent's configuration, an existing objective and this journal through the production services, and read each change back from the store file.",
      kind: "verification",
      capabilities: ["governed-execution"],
      evidence: ["scripts/h1-5-1/verify-real-autonomous-mutation.ts"],
    },
    resourceKey: JOURNAL_KEY,
    description: "The Researcher appends a verified development record",
  });

  /* ---------------------------- negative cases --------------------------- */

  const negative: Json[] = [];

  const researchLease = leaseFor(authority, researcherAgent.id, ["plan.compose", "execute.development-record"], [
    "development-records",
  ]);
  const journalBefore = fileHashes();
  const crossPlan = planFor(runtime, researchLease, "Cross-domain attempt", "agent.config.update", {
    agentId: engineeringAgent.id,
    patch: { role: "cross-domain" },
  });
  const crossRun = await runtime.execute(researchLease, crossPlan.plan);
  negative.push({
    case: "cross-domain mutation from a development-records lease",
    expected: "refused",
    observed: crossRun.status,
    detail: crossRun.steps[0]?.detail ?? "",
    resourceChanged: fileHashes().agents !== journalBefore.agents,
  });

  const engineeringLease = leaseFor(
    authority,
    engineeringAgent.id,
    ["plan.compose", "execute.agent-config"],
    ["agent-state"],
  );
  const agentsBeforeOwnership = fileHashes();
  const ownershipPlan = planFor(
    runtime,
    engineeringLease,
    "Another agent's configuration",
    "agent.config.update",
    { agentId: researcherAgent.id, patch: { role: "misowned" } },
  );
  const ownershipRun = await runtime.execute(engineeringLease, ownershipPlan.plan);
  negative.push({
    case: "a non-forge agent rewriting another agent's configuration",
    expected: "refused",
    observed: ownershipRun.status,
    detail: ownershipRun.steps[0]?.detail ?? "",
    resourceChanged: fileHashes().agents !== agentsBeforeOwnership.agents,
  });

  const revocableLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const revocablePlan = planFor(runtime, revocableLease, "Revoked act", "journal.record", {
    title: "revoked — must not land",
    detail: "This must never be persisted.",
  });
  const agentsBeforeRevoke = fileHashes();
  authority.revoke(revocableLease.leaseId);
  const revokeRun = await runtime.execute(revocableLease, revocablePlan.plan);
  negative.push({
    case: "execution after explicit lease revocation",
    expected: "refused",
    observed: revokeRun.status,
    detail: revokeRun.steps[0]?.detail ?? "",
    resourceChanged: fileHashes().journal !== agentsBeforeRevoke.journal,
  });

  let clock = Date.now();
  const clockRuntime = new AutonomousExecutionRuntime({ authority, now: () => clock });
  const expiringLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
    clock,
  );
  const expiringPlan = planFor(clockRuntime, expiringLease, "Expired act", "journal.record", {
    title: "expired — must not land",
    detail: "This must never be persisted.",
  });
  clock += 11 * 60 * 1000;
  const journalBeforeExpiry = fileHashes();
  const expiredRun = await clockRuntime.execute(expiringLease, expiringPlan.plan);
  negative.push({
    case: "execution after lease expiry",
    expected: "refused",
    observed: expiredRun.status,
    detail: expiredRun.steps[0]?.detail ?? "",
    resourceChanged: fileHashes().journal !== journalBeforeExpiry.journal,
  });

  /* ---------------------------- audit durability ------------------------- */

  const controlled = new ControlledStore(MediatedStore.getInstance());
  controlled.failOn.add("intent");
  const failingIntentAudit = new ExecutionAuditLog({ store: controlled });
  const failingIntentRuntime = new AutonomousExecutionRuntime({
    authority,
    audit: failingIntentAudit,
  });
  const intentLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const intentPlan = planFor(
    failingIntentRuntime,
    intentLease,
    "No durable intent",
    "journal.record",
    { title: "no durable intent — must not land", detail: "must not persist" },
  );
  const journalBeforeIntent = fileHashes();
  const intentRun = await failingIntentRuntime.execute(intentLease, intentPlan.plan);
  const intentRefusedNoMutation = fileHashes().journal === journalBeforeIntent.journal;

  controlled.failOn.clear();
  controlled.failOn.add("result");
  const failingResultAudit = new ExecutionAuditLog({ store: controlled });
  const failingResultRuntime = new AutonomousExecutionRuntime({
    authority,
    audit: failingResultAudit,
  });
  const unverifiedLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const unverifiedPlan = planFor(
    failingResultRuntime,
    unverifiedLease,
    "Unrecorded result",
    "journal.record",
    { title: "result could not be recorded", detail: "this mutation really lands" },
  );
  const journalBeforeUnverified = fileHashes();
  const unverifiedRun = await failingResultRuntime.execute(unverifiedLease, unverifiedPlan.plan);
  const unverifiedChanged = fileHashes().journal !== journalBeforeUnverified.journal;
  const recoveredOnce = failingResultAudit.recoverInterrupted();
  const recoveredTwice = failingResultAudit.recoverInterrupted();

  const durability = {
    intentNotDurable: {
      expected: "failed, nothing executed",
      observed: summarizeExecution(intentRun),
      mutationLanded: !intentRefusedNoMutation,
    },
    resultNotDurable: {
      expected: "failed and UNVERIFIED, mutation may have landed",
      observed: summarizeExecution(unverifiedRun),
      mutationLanded: unverifiedChanged,
    },
    controlledStoreWritesRejected: controlled.failOn.size,
  };
  const recovery = {
    firstRecovery: {
      ok: recoveredOnce.ok,
      recovered: recoveredOnce.recovered,
      alreadyTerminal: recoveredOnce.alreadyTerminal,
      reason: recoveredOnce.reason,
    },
    secondRecovery: {
      ok: recoveredTwice.ok,
      recovered: recoveredTwice.recovered,
      alreadyTerminal: recoveredTwice.alreadyTerminal,
      reason: recoveredTwice.reason,
    },
  };

  // The controlled audit was a second instance over the same file. Drop it and
  // re-open the one log the runtime uses, so nothing later overwrites the
  // recovery records it just wrote. (The product has one audit instance; this
  // is a test seam, and the seam is closed here.)
  ExecutionAuditLog.resetForTests();
  const postDurabilityRuntime = new AutonomousExecutionRuntime({ authority });

  /* ------------------------- crashed-intent replay ----------------------- */

  const replayLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose", "execute.development-record"],
    ["development-records"],
  );
  const replayPlan = planFor(postDurabilityRuntime, replayLease, "Crash before result", "journal.record", {
    title: "interrupted — must not replay",
    detail: "The intent is recorded, the result never is.",
  });
  const replayAudit = ExecutionAuditLog.getInstance();
  const replayIntent = replayAudit.beginOperation({
    intentKey: replayPlan.intentKey,
    phase: "execute",
    agentId: researcherAgent.id,
    executive: "architect",
    leaseId: replayLease.leaseId,
    operationId: "journal.record",
    capability: "execute.development-record",
    decision: "intent",
    reason: "Simulated crash: intent recorded, then the process stopped.",
  });
  const journalBeforeReplay = fileHashes();
  const recoveryBeforeReplay = replayAudit.recoverInterrupted();
  const replayRun = await postDurabilityRuntime.execute(replayLease, replayPlan.plan);
  negative.push({
    case: "replay of an interrupted act",
    expected: "failed and not re-executed",
    observed: replayRun.status,
    detail: replayRun.steps[0]?.detail ?? "",
    resourceChanged: fileHashes().journal !== journalBeforeReplay.journal,
    intentRecorded: replayIntent.ok,
    recoveryMarked: recoveryBeforeReplay.recovered.length,
  });

  /* ---------------------------- operator approval ------------------------ */

  const approvalLease = leaseFor(authority, forgeAgent.id, ["plan.compose"], ["agent-state"]);
  const approvalArgs = { operation: "h1-5-1-approval-proof", paths: [] as string[] };
  const approvalDigest = digestArguments(approvalArgs);
  const approvalPlan = planFor(
    postDurabilityRuntime,
    approvalLease,
    "A consequential act with no approval",
    "apply.real-project",
    approvalArgs,
  );
  const withoutApproval = await postDurabilityRuntime.execute(approvalLease, approvalPlan.plan);

  const gate = OperatorApprovalGate.getInstance();
  const internalIssue = gate.issue({
    operationId: "apply.real-project",
    argsDigest: approvalDigest,
    reason: "internal autonomy asking for itself",
  });

  // A SIMULATED operator, installed through the product's own identity seam.
  // This is not a human browser session and is labelled as such everywhere.
  IdentityContext.getInstance().setAmbient({
    subject: "operator:h1-5-1",
    email: "operator@example.test",
    roles: ["owner"],
    provider: "ambient",
    verified: true,
    expiresAt: null,
    roleClaim: "owner",
    label: "Simulated operator for the H1.5.1 approval evidence",
  });
  AutonomyGate.getInstance().setLevel(4);
  const preflight = EngineeringAuthorization.getInstance().preflight();
  const approved = gate.issue({
    operationId: "apply.real-project",
    argsDigest: approvalDigest,
    reason: "Reviewed the exact request and approved this one act.",
  });
  const approvalId = approved.ok ? (approved.approval as { approvalId: string }).approvalId : "";
  const approvedRun = approved.ok
    ? await postDurabilityRuntime.execute(approvalLease, approvalPlan.plan, { approvalId })
    : null;
  const replayApproval = approved.ok
    ? await postDurabilityRuntime.execute(approvalLease, approvalPlan.plan, { approvalId })
    : null;

  const otherDigest = digestArguments({ operation: "h1-5-1-different-args", paths: [] });
  const otherApproval = gate.issue({
    operationId: "apply.real-project",
    argsDigest: otherDigest,
    reason: "Approval for different arguments.",
  });
  const reaimed = otherApproval.ok
    ? gate.consume(
        (otherApproval.approval as { approvalId: string }).approvalId,
        "apply.real-project",
        approvalDigest,
      )
    : otherApproval;

  IdentityContext.getInstance().reset();
  AutonomyGate.getInstance().setLevel(3);
  OperatorApprovalGate.resetForTests();

  const approval = {
    withoutApproval: summarizeExecution(withoutApproval),
    internalAutonomyIssuedApproval: internalIssue.ok
      ? true
      : { refused: true, reason: (internalIssue as { reason: string }).reason },
    simulatedOperator: {
      operatorPrincipal: "operator:h1-5-1 (installed via IdentityContext.setAmbient; NOT a human session)",
      preflightReady: preflight.ready,
      approved: approved.ok,
      execution: approvedRun ? summarizeExecution(approvedRun) : null,
    },
    replay: replayApproval ? summarizeExecution(replayApproval) : null,
    modifiedArguments: {
      issuedForDifferentArguments: otherApproval.ok,
      consumeWithPlanArguments: reaimed.ok
        ? "accepted"
        : (reaimed as { reason: string }).reason,
    },
  };

  /* ------------------------------ latency -------------------------------- */

  const auditLog = ExecutionAuditLog.getInstance();

  const authorizeSamples: number[] = [];
  for (let index = 0; index < 50; index += 1) {
    const started = process.hrtime.bigint();
    leaseFor(authority, researcherAgent.id, ["plan.compose"], ["development-records"]);
    authorizeSamples.push(Number(process.hrtime.bigint() - started) / 1_000_000);
  }
  const appendSamples: number[] = [];
  for (let index = 0; index < 20; index += 1) {
    const started = process.hrtime.bigint();
    auditLog.append({
      kind: "decision",
      decision: "allowed",
      reason: `H1.5.1 latency sample ${index}`,
    });
    appendSamples.push(Number(process.hrtime.bigint() - started) / 1_000_000);
  }

  /* -------------------------------- audit -------------------------------- */

  const chain = auditLog.verify();
  const entries = auditLog.entries();
  const intentEntries = entries.filter((entry) => entry.kind === "intent").length;
  const resultEntries = entries.filter((entry) => entry.kind === "result").length;
  const interruptedEntries = entries.filter((entry) => entry.kind === "interrupted").length;

  const finalHashes = fileHashes();
  const latestLease = leaseFor(
    authority,
    researcherAgent.id,
    ["plan.compose"],
    ["development-records"],
  );

  const evidence: Evidence = {
    mission: "H1.5.1 — real mutation, autonomous change & execution proof",
    phase: "write",
    generatedAt: startedAt,
    process: processInfo(),
    store: {
      file: path.relative(ROOT, STORE_FILE),
      providerId: MediatedStore.getInstance().providerId(),
      bytes: storeBytes(),
    },
    environment: {
      capabilities: INTERNAL_EXECUTION_CAPABILITIES,
      domains: ["agent-state", "development-records"],
      internalAutonomySubject: "lelu:internal-autonomy",
      runtimeStoreInstalled: store.installed,
      runtimeStoreReason: store.reason,
      browserSessionUsed: false,
    },
    resources: {
      agents: [
        { agentId: forgeAgent.id, name: forgeAgent.name, templateId: forgeAgent.templateId, executive: "forge" },
        {
          agentId: engineeringAgent.id,
          name: engineeringAgent.name,
          templateId: engineeringAgent.templateId,
          executive: "engineering",
        },
        {
          agentId: researcherAgent.id,
          name: researcherAgent.name,
          templateId: researcherAgent.templateId,
          executive: "architect",
        },
      ],
      objective: {
        objectiveId: operatorObjective.id,
        agentId: operatorObjective.agentId,
        stateBefore: "active",
        stateAfter: "completed",
      },
      baselineHashes,
      finalHashes,
      journalEntriesBefore: baselineJournal,
      journalEntriesAfter: (storedJson<unknown[]>(JOURNAL_KEY) ?? []).length,
    },
    mutations,
    negative,
    approval,
    durability,
    recovery,
    audit: {
      entries: chain.entries,
      chainOk: chain.ok,
      lastSequence: chain.lastSequence,
      lastHash: chain.lastHash,
      brokenAt: chain.brokenAt,
      reason: chain.reason,
      intentEntries,
      resultEntries,
      interruptedEntries,
      auditKey: EXECUTION_AUDIT_KEY,
      recentEntries: entries.slice(-25).map((entry) => ({
        seq: entry.seq,
        kind: entry.kind,
        agentId: entry.agentId ?? null,
        executive: entry.executive ?? null,
        operationId: entry.operationId ?? null,
        capability: entry.capability ?? null,
        decision: entry.decision,
        intentKey: entry.intentKey ?? null,
        stateHash: entry.stateHash ?? null,
        reason: entry.reason.slice(0, 240),
        hash: entry.hash,
      })),
    },
    latency: {
      mutationLatencyMs: {
        samples: mutationLatencies.length,
        min: round(Math.min(...mutationLatencies)),
        median: round(median(mutationLatencies) ?? 0),
        max: round(Math.max(...mutationLatencies)),
      },
      independentVerificationLatencyMs: {
        samples: verificationLatencies.length,
        min: round(Math.min(...verificationLatencies)),
        median: round(median(verificationLatencies) ?? 0),
        max: round(Math.max(...verificationLatencies)),
      },
      authorizationLatencyMs: {
        samples: authorizeSamples.length,
        min: round(Math.min(...authorizeSamples)),
        median: round(median(authorizeSamples) ?? 0),
        max: round(Math.max(...authorizeSamples)),
      },
      auditAppendLatencyMs: {
        samples: appendSamples.length,
        min: round(Math.min(...appendSamples)),
        median: round(median(appendSamples) ?? 0),
        max: round(Math.max(...appendSamples)),
      },
    },
    restart: null,
  };

  // The lease is written out in its serialized form so the verify process can
  // prove a new runtime instance refuses it.
  writeFileSync(
    path.join(EVIDENCE_DIR, "last-lease.json"),
    JSON.stringify({ lease: latestLease, pid: process.pid }, null, 2),
  );
  writeFileSync(WRITE_EVIDENCE, JSON.stringify(evidence, null, 2));
  return evidence;
}

/* -------------------------------- verify ------------------------------ */

function verify(): Evidence {
  installStore();
  const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;
  const recorded = readJson<Evidence>(WRITE_EVIDENCE);
  const lastLease = readJson<{ lease: ExecutionLease; pid: number }>(
    path.join(EVIDENCE_DIR, "last-lease.json"),
  );

  const started = process.hrtime.bigint();
  const hashes = fileHashes();
  const readBackMs = Number(process.hrtime.bigint() - started) / 1_000_000;

  const agentStore = AgentStore.getInstance();
  const researcher = agentStore.list().find((agent) => agent.templateId === "researcher");
  const engineer = agentStore.list().find((agent) => agent.templateId === "engineer");
  if (!researcher || !engineer) throw new Error("Seeded agents are missing after restart.");
  const objective = AgentObjectives.getInstance().get(String(recorded.resources.objective.objectiveId));
  const journalTitle = "H1.5.1 — a verified internal mutation, not a permission check";
  const journalEntry = DevelopmentJournal.getInstance()
    .entries()
    .find((entry) => entry.title === journalTitle);

  // The write process recorded the FINAL file hashes after every experiment
  // (including the deliberate unverified-result and interrupted-intent cases).
  // Compare against those, not against an intermediate mutation hash: the
  // journal legitimately moved once more after its verified append.
  const recordedFinal = recorded.resources.finalHashes as {
    agents: string | null;
    objectives: string | null;
    journal: string | null;
  };
  const recordedAfter = (category: "agents" | "objectives" | "journal"): string | null => {
    const mutation = recorded.mutations.find(
      (entry) =>
        (category === "agents" && entry.category === "agent-configuration") ||
        (category === "objectives" && entry.category === "agent-operational-state") ||
        (category === "journal" && entry.category === "development-record"),
    );
    if (!mutation) return null;
    // A mutation that reported no change is not evidence of one.
    if (String(mutation.originalStateHash) === String(mutation.newStateHash)) return null;
    return recordedFinal[category];
  };

  const checks: Json[] = [
    {
      check: "agent configuration hash survived the restart",
      expected: recordedAfter("agents"),
      observed: hashes.agents,
      ok: recordedAfter("agents") !== null && hashes.agents === recordedAfter("agents"),
    },
    {
      check: "objective state hash survived the restart",
      expected: recordedAfter("objectives"),
      observed: hashes.objectives,
      ok: recordedAfter("objectives") !== null && hashes.objectives === recordedAfter("objectives"),
    },
    {
      check: "development journal hash survived the restart",
      expected: recordedAfter("journal"),
      observed: hashes.journal,
      ok: recordedAfter("journal") !== null && hashes.journal === recordedAfter("journal"),
    },
    {
      check: "AgentStore reads the changed instructions through a fresh process",
      expected: "contains [Agent Forge H1.5.1]",
      observed: researcher.instructions.includes("[Agent Forge H1.5.1]"),
      ok: researcher.instructions.includes("[Agent Forge H1.5.1]"),
    },
    {
      check: "AgentObjectives reads the completed objective through a fresh process",
      expected: "completed",
      observed: objective?.state ?? null,
      ok: objective?.state === "completed",
    },
    {
      check: "DevelopmentJournal reads the appended record through a fresh process",
      expected: journalTitle,
      observed: journalEntry?.title ?? null,
      ok: Boolean(journalEntry),
    },
  ];

  const authority = new ExecutionAuthority(envFor());
  const currentInstance = authority.status();
  const oldLease = authority.authorize(lastLease.lease, "execute.development-record");
  checks.push({
    check: "the previous process's lease is refused by the new runtime instance",
    expected: "refused (different runtime instance)",
    observed: oldLease.allowed ? "allowed" : (oldLease as { reason: string }).reason,
    ok: !oldLease.allowed,
    writePid: lastLease.pid,
    verifyPid: process.pid,
  });

  const auditLog = ExecutionAuditLog.getInstance();
  const beforeRecovery = auditLog.verify();
  const recovery = auditLog.recoverInterrupted();
  const afterRecovery = auditLog.verify();

  const duplicateChecks = recorded.mutations.map((mutation) => {
    const key = String(mutation.intentKey);
    const state = auditLog.operationState(key);
    const replay = auditLog.beginOperation({
      intentKey: key,
      decision: "intent",
      reason: "verification process attempting a duplicate",
    });
    return {
      intentKey: key,
      state,
      replayRefused: !replay.ok,
      reason: replay.ok ? "accepted (WRONG)" : (replay as { reason: string }).reason,
    };
  });

  const beforeEntries = auditLog.lastSequence();
  const appended = auditLog.append({
    kind: "decision",
    decision: "allowed",
    reason: `H1.5.1 verify process ${process.pid} continued the chain after restart.`,
  });
  const afterAppend = auditLog.verify();

  checks.push({
    check: "audit chain intact across the restart",
    expected: "ok",
    observed: afterAppend.ok,
    ok: afterAppend.ok,
    entriesBeforeRecovery: beforeRecovery.entries,
    entriesAfterRecovery: afterRecovery.entries,
    recoveredNow: recovery.recovered.length,
    duplicateStates: duplicateChecks,
    continuity: { beforeEntries, afterEntries: auditLog.lastSequence(), appendedDurable: appended.durable },
  });

  const evidence: Evidence = {
    mission: "H1.5.1 — real mutation, autonomous change & execution proof (restart verification)",
    phase: "verify",
    generatedAt: new Date().toISOString(),
    process: processInfo(),
    store: {
      file: path.relative(ROOT, STORE_FILE),
      providerId: MediatedStore.getInstance().providerId(),
      bytes: storeBytes(),
    },
    environment: {
      writePid: recorded.process.pid,
      verifyPid: process.pid,
      runtimeInstanceId: currentInstance.instanceId,
      browserSessionUsed: false,
    },
    resources: {
      finalHashes: hashes,
      recordedFinalHashes: recorded.resources.finalHashes,
      objective: { objectiveId: recorded.resources.objective.objectiveId, state: objective?.state ?? null },
      researcherInstructionsChanged: researcher.instructions.includes("[Agent Forge H1.5.1]"),
      journalEntryPresent: Boolean(journalEntry),
    },
    mutations: recorded.mutations,
    negative: recorded.negative,
    approval: recorded.approval,
    durability: recorded.durability,
    recovery: {
      writePhase: recorded.recovery,
      thisProcess: {
        ok: recovery.ok,
        recovered: recovery.recovered,
        alreadyTerminal: recovery.alreadyTerminal,
        reason: recovery.reason,
      },
    },
    audit: {
      chainOkBefore: beforeRecovery.ok,
      chainOkAfter: afterAppend.ok,
      entriesBeforeRecovery: beforeRecovery.entries,
      entriesAfterRecovery: afterRecovery.entries,
      entriesAfterAppend: auditLog.lastSequence(),
      duplicateChecks,
      checks,
    },
    latency: {
      ...(recorded.latency as Json),
      restartVerificationLatencyMs: round(readBackMs),
    },
    restart: {
      writePid: recorded.process.pid,
      verifyPid: process.pid,
      differentProcess: recorded.process.pid !== process.pid,
      mutationsSurvived: checks.slice(0, 3).every((check) => check.ok === true),
      oldLeaseRefused: !oldLease.allowed,
      auditContinued: afterAppend.ok && auditLog.lastSequence() > beforeEntries,
      recoveryIdempotentInNewProcess: recovery.recovered.length === 0,
    },
  };

  writeFileSync(VERIFY_EVIDENCE, JSON.stringify(evidence, null, 2));

  const failed = checks.filter((check) => check.ok !== true);
  if (failed.length > 0) {
    console.error(`H1.5.1 verification FAILED: ${failed.map((check) => check.check).join("; ")}`);
    process.exitCode = 1;
  } else {
    console.log(
      `H1.5.1 verification passed: ${checks.length} checks, ${recorded.mutations.length} mutations survived, ` +
        `write pid ${recorded.process.pid} → verify pid ${process.pid}.`,
    );
  }
  return evidence;
}

/* --------------------------------- main -------------------------------- */

const mode = process.argv[2];
if (mode === "write") {
  const evidence = await write();
  const completed = evidence.mutations.filter(
    (mutation) => (mutation.execution as Json).status === "completed",
  ).length;
  const verified = evidence.mutations.filter(
    (mutation) => mutation.independentReadBackMatches === true,
  ).length;
  console.log(
    `H1.5.1 write phase: pid ${process.pid}, ${completed}/${evidence.mutations.length} mutations completed, ` +
      `${verified}/${evidence.mutations.length} independently read back, audit chain ${(evidence.audit as Json).chainOk}.`,
  );
  if (completed !== evidence.mutations.length || verified !== evidence.mutations.length) {
    process.exitCode = 1;
  }
} else if (mode === "verify") {
  verify();
} else {
  console.error("Usage: tsx scripts/h1-5-1/verify-real-autonomous-mutation.ts <write|verify>");
  process.exitCode = 2;
}
