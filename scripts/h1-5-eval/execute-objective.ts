/**
 * ==========================================================
 * LÉLU — EXECUTE ONE ENGINEERING OBJECTIVE, END TO END
 *
 * This is the driver the evaluator uses to keep HER session
 * going. It performs no engineering itself: it installs the
 * internal engineering principal, hands the objective to her
 * production workflow, persists the run, and then applies the
 * validated result through the real `apply.real-project`
 * runtime operation.
 *
 *   ./node_modules/.bin/tsx scripts/h1-5-eval/execute-objective.ts "<objective>" [--apply]
 *
 * Nothing is simulated:
 *   • the copy is her real git-tracked isolated copy,
 *   • the checks are the project's own commands,
 *   • the apply writes the real files, reads them back and hashes them,
 *   • the journal entry is a real DevelopmentJournal record.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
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
const RUNTIME_DIR = path.join(ROOT, ".lelu-runtime", "engineering");
const STORE_FILE = path.join(RUNTIME_DIR, "runtime-store.json");
const PERSIST_ROOT = path.join(ROOT, ".lelu-runtime", "self-engineering");

const objective = process.argv[2] ?? "";
const shouldApply = process.argv.includes("--apply");

if (objective.trim().length < 12) {
  console.error("Usage: execute-objective.ts \"<objective>\" [--apply]");
  process.exit(2);
}

/* ------------------------------ runtime ------------------------------ */

mkdirSync(RUNTIME_DIR, { recursive: true });
resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
ExecutionAuditLog.resetForTests();
const store = installRuntimePersistence({ file: STORE_FILE });

const principal = InternalEngineeringPrincipal.getInstance().install({
  issuedBy: "owner:capability-test-phase",
});
const preflight = EngineeringAuthorization.getInstance().preflight();

/* --------------------------- her engineering -------------------------- */

const adapter = createNodeEngineerAdapter("h1-5-execute");
const copyFactory = createIsolatedCopyFactory({ adapter });

const run = await runInternalEngineering(objective, {
  copyFactory,
  reason: groqReasoner,
  hash: (text) => createHash("sha256").update(text, "utf8").digest("hex"),
  maxRevisionPasses: 4,
});

/* ----------------------------- persist run ---------------------------- */

mkdirSync(path.join(PERSIST_ROOT, "runs"), { recursive: true });
const runFile = path.join(PERSIST_ROOT, "runs", `${run.runId}.json`);
writeFileSync(runFile, JSON.stringify(run, null, 1));

/* ------------------------------ journal ------------------------------- */

let journalRecorded = false;
let journalError: string | null = null;
try {
  DevelopmentJournal.getInstance().record({
    title: `Engineering run ${run.runId}: ${run.status}`,
    detail:
      `Objective: ${objective}\n` +
      `Files changed: ${run.filesChanged.join(", ") || "(none)"}\n` +
      `Checks: ${run.checks.map((check) => `${check.name}=${check.ok}`).join(", ") || "(none)"}\n` +
      `Revisions: ${run.revisions}. Provider: ${run.provider ?? "none"} / ${run.model ?? "none"}.`,
    kind: "engineering",
    capabilities: ["internal-engineering"],
    evidence: [`docs/missions/h1-5/evidence/${run.runId}.json`],
  });
  journalRecorded = true;
} catch (error) {
  journalError = error instanceof Error ? error.message : String(error);
}

/* ------------------------------- apply -------------------------------- */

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
  const derived = authority.derive(root.lease, { agentId: "lelu:engineer", capabilities: [...capabilities], domains });
  if (!derived.ok) throw new Error(`Derived lease refused: ${derived.reason}`);

  const composed = runtime.plan(derived.lease, {
    agentId: "lelu:engineer",
    goal: `Apply validated engineering run ${run.runId} to the real project`,
    steps: [{ operation: "apply.real-project", arguments: { runId: run.runId } }],
  });
  if (!composed.ok) throw new Error(`Plan refused: ${composed.reason}`);
  const plan: ExecutionPlan = composed.plan;
  intentKeyFor(plan, plan.steps[0]);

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
  };
}

console.log(
  JSON.stringify(
    {
      runId: run.runId,
      status: run.status,
      summary: run.summary,
      failure: run.failure ?? null,
      provider: run.provider ?? null,
      model: run.model ?? null,
      revisions: run.revisions,
      filesInspected: run.filesInspected,
      filesChanged: run.filesChanged,
      checks: run.checks.map((check) => ({ name: check.name, ok: check.ok, exitCode: check.exitCode ?? null, detail: check.detail.slice(0, 300) })),
      diffLines: run.diff.map((entry) => `${entry.status} ${entry.path} +${entry.addedLines}/-${entry.removedLines}`),
      baseHashes: run.baseHashes ?? {},
      replies: (run.replies ?? []).map((reply) => ({
        purpose: reply.purpose,
        ok: reply.ok,
        provider: reply.provider,
        model: reply.model,
        finishReason: reply.finishReason ?? null,
        truncated: reply.truncated ?? false,
        chars: reply.text.length,
        error: reply.error ?? null,
      })),
      attribution: run.attribution.map((entry) => `${entry.actor}: ${entry.action}`),
      persisted: path.relative(ROOT, runFile),
      principal: { installed: principal.principalId, preflight: preflight.ready, reason: preflight.reason },
      storeInstalled: store.installed,
      journalRecorded,
      journalError,
      application,
    },
    null,
    2,
  ),
);
