/**
 * ==========================================================
 * H1.7 WP07 — NEW AUTONOMOUS DIAGNOSTIC CYCLE AFTER RESTART
 *
 * Run in a fresh process, after the runtime was stopped and
 * restarted. It re-runs her own engineering cognition over the
 * real tree and records: whether the objective she completed is
 * still present, what now ranks first, and whether her recorded
 * state (objective, journal, run history) is still readable from
 * the runtime store. It claims nothing it did not re-measure.
 *
 *   ./node_modules/.bin/tsx scripts/h1-7/post-restart-cycle.ts
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization";
import MediatedStore from "../../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../../plugins/runtimePersistence";
import type {
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  RuntimeProbeRun,
} from "../../src/core/selfdev/EngineeringCognitionTypes";

const ROOT = process.cwd();
const RUNTIME_DIR = path.join(ROOT, ".lelu-runtime/h1-7");
const STORE_FILE = path.join(RUNTIME_DIR, "runtime-store.json");
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-7/evidence");

function walk(directory: string, acc: string[] = []): string[] {
  if (!existsSync(directory)) return acc;
  for (const name of readdirSync(directory)) {
    if (name === "node_modules" || name === ".git" || name === "dist") continue;
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) {
      acc.push(path.relative(ROOT, full).split(path.sep).join("/"));
    }
  }
  return acc.sort();
}

const repository: EngineeringRepositoryPort = {
  list: async (prefix) => walk(path.join(ROOT, prefix)),
  read: async (pathname) => {
    const full = path.join(ROOT, pathname);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  },
  describe: () => "REPOSITORY FILESYSTEM — post-restart fresh process.",
};

const runtime: EngineeringRuntimePort = {
  typecheck: async (): Promise<RuntimeProbeRun> => {
    const started = Date.now();
    const result = spawnSync("npx", ["tsc", "-b", "--force"], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
    return {
      available: true,
      command: "npx tsc -b --force",
      exitCode: result.status,
      durationMs: Date.now() - started,
      summary: result.status === 0 ? "Workspace typecheck passed." : `${result.stdout ?? ""}${result.stderr ?? ""}`.slice(0, 300),
    };
  },
};

mkdirSync(RUNTIME_DIR, { recursive: true });
resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
const store = installRuntimePersistence({ file: STORE_FILE });

const principal = InternalEngineeringPrincipal.getInstance().install({ issuedBy: "owner:h1-7-post-restart" });
const preflight = EngineeringAuthorization.getInstance().preflight();

const objectiveFile = path.join(RUNTIME_DIR, "objective.json");
const previous = existsSync(objectiveFile)
  ? (JSON.parse(readFileSync(objectiveFile, "utf8")) as { selectedId: string; title: string; objective: string })
  : null;

const cognition = await AutonomousEngineeringCognition.getInstance().run({
  repository,
  runtime,
  persist: true,
  commit: spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout?.trim() ?? null,
});

const previousStillPresent = previous ? cognition.findings.some((finding) => finding.id === previous.selectedId) : null;
const journal = DevelopmentJournal.getInstance().entries();
const runsDir = path.join(RUNTIME_DIR, "engineering", "runs");
const runFiles = existsSync(runsDir) ? readdirSync(runsDir).filter((name) => name.endsWith(".json")) : [];

const evidence = {
  mission: "H1.7",
  kind: "post-restart autonomous diagnostic cycle",
  generatedAt: new Date().toISOString(),
  pid: process.pid,
  runtime: {
    storeFile: path.relative(ROOT, STORE_FILE),
    storeInstalled: store.installed,
    principalInstalled: principal.principalId,
    preflight,
  },
  recovered: {
    previousObjective: previous,
    previousObjectiveStillExists: previousStillPresent,
    journalEntriesReadable: journal.length,
    recordedRuns: runFiles.length,
    recordedRunFiles: runFiles.slice(0, 12),
  },
  newCycle: {
    runId: cognition.runId,
    treeDigest: cognition.treeDigest,
    findings: cognition.findings.length,
    ranked: cognition.ranked.slice(0, 8),
    selected: cognition.selected,
    selectionRule: cognition.selection.rule,
    topFinding: cognition.findings[0]
      ? {
          id: cognition.findings[0].id,
          title: cognition.findings[0].title,
          confidence: cognition.findings[0].confidence,
          score: cognition.findings[0].score.total,
        }
      : null,
    persistence: cognition.persistence,
  },
  verdict: previousStillPresent === false
    ? "The objective she completed is no longer present in her own detectors, and a new cycle ranked fresh findings."
    : previousStillPresent === true
      ? "The objective she completed is STILL REPORTED by her detectors: the change did not resolve it."
      : "No previous objective was recorded; only the new cycle is reported.",
};

mkdirSync(EVIDENCE_DIR, { recursive: true });
writeFileSync(path.join(EVIDENCE_DIR, "post-restart.json"), JSON.stringify(evidence, null, 1));
console.log(JSON.stringify(evidence, null, 2));
