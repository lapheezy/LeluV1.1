/**
 * ==========================================================
 * LÉLU — H1.7 WP04/WP06 — EXECUTE THE OBJECTIVE SHE CHOSE
 *
 * The objective is read from `.lelu-runtime/h1-7/objective.json`,
 * which discover.ts wrote from her own reply. Nothing in this
 * file decides what the objective is, what files it touches, or
 * how it is implemented: it installs the internal engineering
 * principal, prints the authority state it acted under, hands
 * the objective to her production workflow, persists the run,
 * journals it, and applies the validated result through the real
 * `apply.real-project` operation with read-back hashes.
 *
 *   ./node_modules/.bin/tsx scripts/h1-7/execute.ts [--no-apply]
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import MediatedStore from "../../src/core/persistence/MediatedStore.ts";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders.ts";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../../plugins/runtimePersistence.ts";
import ExecutionAuthority from "../../src/core/access/ExecutionAuthority.ts";
import ExecutionAuditLog from "../../src/core/autonomy/ExecutionAuditLog.ts";
import AutonomousExecutionRuntime, {
  intentKeyFor,
  type ExecutionPlan,
  type PlanExecution,
} from "../../src/core/autonomy/AutonomousExecutionRuntime.ts";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization.ts";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { groqReasoner } from "../../src/core/engineering/InternalEngineeringReasoner.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { applyPersistedRun } from "../../plugins/engineeringApply.ts";
import type { PersistenceDomainId } from "../../src/core/persistence/domainInventory.ts";

const ROOT = process.cwd();
const RUNTIME_DIR = path.join(ROOT, ".lelu-runtime/h1-7");
const STORE_FILE = path.join(RUNTIME_DIR, "runtime-store.json");
const PERSIST_ROOT = path.join(RUNTIME_DIR, "engineering");
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-7/evidence");
const objectiveArg = process.argv.find((argument) => argument.startsWith("--objective="))?.split("=")[1];
const OBJECTIVE_FILE = objectiveArg
  ? path.resolve(ROOT, objectiveArg)
  : path.join(RUNTIME_DIR, "objective.json");

const shouldApply = !process.argv.includes("--no-apply");

if (!existsSync(OBJECTIVE_FILE)) {
  console.error("No objective: run scripts/h1-7/discover.ts first. Nothing is chosen here.");
  process.exit(2);
}

const chosen = JSON.parse(readFileSync(OBJECTIVE_FILE, "utf8")) as {
  selectedId: string;
  title: string;
  objective: string;
  acceptance: string[];
  plan: Record<string, unknown>;
  authoredBy: string;
  evidence: string;
  selectionDigest: string;
  at: string;
};

const objective = String(chosen.objective ?? "");
if (objective.trim().length < 12) {
  console.error("The recorded objective is empty; refusing to invent one.");
  process.exit(2);
}

mkdirSync(RUNTIME_DIR, { recursive: true });
mkdirSync(path.join(PERSIST_ROOT, "runs"), { recursive: true });
mkdirSync(EVIDENCE_DIR, { recursive: true });

resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
ExecutionAuditLog.resetForTests();
const store = installRuntimePersistence({ file: STORE_FILE });

const principal = InternalEngineeringPrincipal.getInstance().install({ issuedBy: "owner:h1-7-mission" });
const authorization = EngineeringAuthorization.getInstance();
const preflight = authorization.preflight();
const consequential = authorization.consequentialAuthority();
const principalStatus = InternalEngineeringPrincipal.getInstance().status();

const adapter = createNodeEngineerAdapter("h1-7-execute");
const copyFactory = createIsolatedCopyFactory({ adapter });

const startedAt = Date.now();
const run = await runInternalEngineering(objective, {
  copyFactory,
  reason: groqReasoner,
  hash: (text) => createHash("sha256").update(text, "utf8").digest("hex"),
  maxRevisionPasses: 5,
});

const runFile = path.join(PERSIST_ROOT, "runs", `${run.runId}.json`);
writeFileSync(runFile, JSON.stringify(run, null, 1));

let journalRecorded = false;
let journalError: string | null = null;
try {
  DevelopmentJournal.getInstance().record({
    title: `H1.7 engineering run ${run.runId}: ${run.status}`,
    detail:
      `Objective she chose (${chosen.selectedId}): ${objective}\n` +
      `Files changed: ${run.filesChanged.join(", ") || "(none)"}\n` +
      `Checks: ${run.checks.map((check) => `${check.name}=${check.ok}`).join(", ") || "(none)"}\n` +
      `Revisions: ${run.revisions}. Provider: ${run.provider ?? "none"} / ${run.model ?? "none"}.`,
    kind: "engineering",
    capabilities: ["internal-engineering"],
    evidence: [`docs/missions/h1-7/evidence/execution.json`, path.relative(ROOT, OBJECTIVE_FILE)],
  });
  journalRecorded = true;
} catch (error) {
  journalError = error instanceof Error ? error.message : String(error);
}

let application: Record<string, unknown> | null = null;
let execution: PlanExecution | null = null;

if (shouldApply && run.status === "awaiting-approval") {
  const authority = new ExecutionAuthority((name) => {
    const base: Record<string, string | undefined> = {
      LELU_INTERNAL_AUTONOMY: "1",
      LELU_INTERNAL_AUTONOMY_DOMAINS: "development-records",
      LELU_INTERNAL_AUTONOMY_CAPABILITIES: "plan.compose,execute.project-write",
    };
    return base[name];
  });
  const runtime = new AutonomousExecutionRuntime({
    authority,
    projectApplier: async (request) =>
      applyPersistedRun({
        workspaceRoot: ROOT,
        persistRoot: PERSIST_ROOT,
        runId: request.runId,
        ...(request.paths ? { paths: request.paths } : {}),
      }),
  });

  const domains: PersistenceDomainId[] = ["development-records"];
  const capabilities = ["plan.compose", "execute.project-write"] as const;
  const root = authority.issueRoot({ capabilities: [...capabilities], domains });
  if (!root.ok) throw new Error(`Root lease refused: ${root.reason}`);
  const derived = authority.derive(root.lease, {
    agentId: "lelu:engineer",
    capabilities: [...capabilities],
    domains,
  });
  if (!derived.ok) throw new Error(`Derived lease refused: ${derived.reason}`);

  const composed = runtime.plan(derived.lease, {
    agentId: "lelu:engineer",
    goal: `Apply validated H1.7 engineering run ${run.runId} to the real project`,
    steps: [{ operation: "apply.real-project", arguments: { runId: run.runId } }],
  });
  if (!composed.ok) throw new Error(`Plan refused: ${composed.reason}`);
  const plan: ExecutionPlan = composed.plan;
  intentKeyFor(plan, plan.steps[0]);

  const leaseFacts = {
    id: root.lease.leaseId,
    agentId: root.lease.agentId,
    capabilities: root.lease.capabilities,
    domains: root.lease.domains,
    expiresAt: new Date(root.lease.expiresAt).toISOString(),
    ttlMs: root.lease.expiresAt - Date.now(),
    derivedId: derived.lease.leaseId,
  };

  execution = await runtime.execute(derived.lease, plan);
  const step = execution.steps[0] as unknown as {
    ok: boolean;
    detail: string;
    data?: Record<string, unknown>;
  };
  application = {
    status: execution.status,
    ok: step.ok,
    detail: step.detail,
    data: step.data ?? null,
    lease: leaseFacts,
  };
}

const evidence = {
  mission: "H1.7",
  workPackages: ["WP04 authority and execution", "WP06 autonomous test engineering"],
  generatedAt: new Date().toISOString(),
  pid: process.pid,
  objective: {
    selectedId: chosen.selectedId,
    title: chosen.title,
    authoredBy: chosen.authoredBy,
    text: objective,
    acceptance: chosen.acceptance,
    selectionDigest: chosen.selectionDigest,
    chosenAt: chosen.at,
    discoveryEvidence: chosen.evidence,
  },
  authority: {
    principal: principal.principalId,
    principalStatus,
    preflight,
    consequential,
    storeInstalled: store.installed,
    applyRequested: shouldApply,
  },
  run: {
    runId: run.runId,
    status: run.status,
    summary: run.summary,
    failure: run.failure ?? null,
    provider: run.provider ?? null,
    model: run.model ?? null,
    revisions: run.revisions,
    filesInspected: run.filesInspected,
    filesChanged: run.filesChanged,
    checks: run.checks.map((check) => ({
      name: check.name,
      ok: check.ok,
      exitCode: check.exitCode ?? null,
      detail: check.detail.slice(0, 400),
    })),
    diff: run.diff.map((entry) => `${entry.status} ${entry.path} +${entry.addedLines}/-${entry.removedLines}`),
    baseHashes: run.baseHashes ?? {},
    replies: (run.replies ?? []).map((reply) => ({
      purpose: reply.purpose,
      ok: reply.ok,
      model: reply.model,
      finishReason: reply.finishReason ?? null,
      chars: reply.text.length,
      error: reply.error ?? null,
    })),
    attribution: run.attribution.map((entry) => `${entry.actor}: ${entry.action}`),
    durationMs: Date.now() - startedAt,
    persisted: path.relative(ROOT, runFile),
  },
  application,
  journalRecorded,
  journalError,
};

writeFileSync(path.join(EVIDENCE_DIR, "execution.json"), JSON.stringify(evidence, null, 1));

console.log(
  JSON.stringify(
    {
      runId: run.runId,
      status: run.status,
      summary: run.summary,
      failure: run.failure ?? null,
      provider: run.provider,
      model: run.model,
      revisions: run.revisions,
      filesInspected: run.filesInspected,
      filesChanged: run.filesChanged,
      checks: evidence.run.checks.map((check) => `${check.name}=${check.ok}`),
      diff: evidence.run.diff,
      application,
      preflight,
      journalRecorded,
      evidence: "docs/missions/h1-7/evidence/execution.json",
    },
    null,
    2,
  ),
);
