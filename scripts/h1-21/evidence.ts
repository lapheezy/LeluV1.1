/**
 * ==========================================================
 * H1.21 — WHAT IS ACTUALLY TRUE ABOUT THE REPOSITORY
 *
 * Every line this module produces came from a command that ran
 * or a record that exists. Nothing here chooses an objective:
 * choosing is LÉLU's, in `IndependentEngineeringCycle`.
 *
 * The probes, and why each one is a legitimate source of a
 * defect rather than a topic somebody picked:
 *
 *   git        the real HEAD, so an observation is tied to a
 *              revision a reader can check out
 *   typecheck  the project's own compiler, over both programs
 *   tests      a bounded batch of the tests that cover the
 *              self-development runtime, run for real
 *   journal    her own entries with `verified: false`
 *   checkpoints missions that never finished
 *   persistence which local provider is serving, and is it durable
 *   source     TODO/FIXME/HACK markers and empty catch blocks,
 *              with file:line, found by `git grep`
 *
 * Cached by HEAD: a compiler run is evidence about a revision, so
 * re-running it for the same HEAD adds nothing and costs minutes.
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import MissionCheckpointStore from "../../src/core/selfdev/MissionCheckpoint.ts";
import { persistenceProviderHealth } from "../../src/core/persistence/defaultProviders.ts";
import type { Lesson } from "../../src/core/selfdev/IndependentEngineeringCycle.ts";

export interface Signal {
  id: string;
  source: string;
  severity: "info" | "low" | "medium" | "high";
  /** The checkable line: a command result, a file:line, a record id. */
  line: string;
}

export interface EvidenceBundle {
  generatedAt: number;
  branch: string;
  head: string;
  headSubject: string;
  recentCommits: string[];
  inventory: string[];
  signals: Signal[];
  /** Exactly the lines handed to her model, in order. */
  lines: string[];
  cache: { typecheck: "run" | "cached"; tests: "run" | "cached" };
}

function run(command: string, args: string[], cwd: string, timeout = 420_000): { ok: boolean; output: string; status: number } {
  try {
    const output = execFileSync(command, args, {
      cwd,
      encoding: "utf8",
      timeout,
      maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, output, status: 0 };
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; status?: number; message?: string };
    return {
      ok: false,
      output: `${failure.stdout ?? ""}${failure.stderr ?? ""}` || (failure.message ?? String(error)),
      status: typeof failure.status === "number" ? failure.status : 1,
    };
  }
}

function firstLines(text: string, count = 14): string[] {
  return text
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)
    .slice(0, count);
}

function trackedPaths(root: string): string[] {
  const listed = run("git", ["ls-files", "src", "plugins", "scripts", "tests"], root, 60_000);
  if (!listed.ok) return [];
  return listed.output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /\.(ts|tsx)$/.test(line) && !line.endsWith(".d.ts"));
}

function cachedPhase<T>(cacheFile: string, head: string, compute: () => T): { value: T; state: "run" | "cached" } {
  if (existsSync(cacheFile)) {
    try {
      const record = JSON.parse(readFileSync(cacheFile, "utf8")) as { head?: string; value?: T };
      if (record.head === head && record.value !== undefined) return { value: record.value, state: "cached" };
    } catch {
      /* an unreadable cache is a cache miss */
    }
  }
  const value = compute();
  mkdirSync(path.dirname(cacheFile), { recursive: true });
  writeFileSync(cacheFile, JSON.stringify({ head, value }, null, 1), "utf8");
  return { value, state: "run" };
}

/** The batch of tests that covers the runtime she is engineering. */
export const TEST_BATCH = [
  "tests/h1-19-objective-cycle.test.ts",
  "tests/h1-19-mission-checkpoint.test.ts",
  "tests/h1-19-persistent-memory.test.ts",
  "tests/persistence-provider.test.ts",
  "tests/selfdev-observations-health.test.ts",
  "tests/selfdev-reconcile.test.ts",
  "tests/engineering-workflow-recovery.test.ts",
  "tests/engineering-apply.test.ts",
];

export function collectLessons(limit = 10): Lesson[] {
  try {
    return DevelopmentJournal.getInstance()
      .entries()
      // Unverified lessons are offered too, with their flag: a cycle that ended
      // short still taught her something, and hiding it would leave the next
      // cycle repeating it. `verified` travels with the entry so a reader (and
      // the discovery prompt) can weigh it.
      .filter((entry) => entry.kind === "lesson" || entry.kind === "verification")
      .slice(0, limit)
      .map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        title: entry.title,
        detail: entry.detail,
        verified: entry.verified,
        at: entry.at,
      }));
  } catch {
    return [];
  }
}

export function completedObjectives(): string[] {
  try {
    return MissionCheckpointStore.getInstance()
      .list()
      .filter((record) => record.status === "complete")
      .slice(0, 10)
      .map((record) => record.objective.split("\n")[0]?.slice(0, 160) ?? record.objectiveId);
  } catch {
    return [];
  }
}

export function buildEvidence(root: string, runtime: string): EvidenceBundle {
  const head = run("git", ["rev-parse", "HEAD"], root).output.trim();
  const branch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"], root).output.trim();
  const subject = run("git", ["log", "-1", "--pretty=%s"], root).output.trim();
  const recent = firstLines(run("git", ["log", "--oneline", "-8"], root).output, 8);
  const inventory = trackedPaths(root);
  const signals: Signal[] = [];

  signals.push({ id: "git-head", source: "git", severity: "info", line: `git: HEAD is ${head || "(unknown)"} on ${branch || "(unknown)"} — "${subject}"` });
  for (const [index, line] of recent.entries()) {
    signals.push({ id: `git-log-${index + 1}`, source: "git", severity: "info", line: `git log: ${line}` });
  }
  signals.push({
    id: "inventory-size",
    source: "git",
    severity: "info",
    line: `git ls-files: ${inventory.length} TypeScript files under src/ plugins/ scripts/ tests/ at ${head.slice(0, 8)}`,
  });

  // ---- typecheck: both programs, as the project itself builds them ----
  const typecheckCache = path.join(runtime, "probe", "typecheck.json");
  const typecheck = cachedPhase(typecheckCache, head, () => {
    const app = run("npx", ["tsc", "-p", "tsconfig.app.json", "--noEmit"], root);
    const node = app.ok ? run("npx", ["tsc", "-p", "tsconfig.node.json", "--noEmit"], root) : { ok: false, output: "(not run: the app program failed first)", status: 1 };
    return { appOk: app.ok, nodeOk: node.ok, appOutput: app.output, nodeOutput: node.output };
  });
  if (typecheck.value.appOk && typecheck.value.nodeOk) {
    signals.push({
      id: "typecheck",
      source: "typecheck",
      severity: "info",
      line: `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json --noEmit: exit 0 at ${head.slice(0, 8)} (${typecheck.state})`,
    });
  } else {
    const errors = firstLines(`${typecheck.value.appOutput}\n${typecheck.value.nodeOutput}`, 10);
    signals.push({
      id: "typecheck",
      source: "typecheck",
      severity: "high",
      line: `tsc: the project does not compile at ${head.slice(0, 8)} (appOk=${typecheck.value.appOk} nodeOk=${typecheck.value.nodeOk})`,
    });
    for (const [index, line] of errors.entries()) {
      signals.push({ id: `typecheck-error-${index + 1}`, source: "typecheck", severity: "high", line: `tsc error: ${line.slice(0, 220)}` });
    }
  }

  // ---- tests: a real batch, cached by revision ----
  const existingBatch = TEST_BATCH.filter((file) => existsSync(path.join(root, file)));
  const testsCache = path.join(runtime, "probe", "tests.json");
  const tests = cachedPhase(testsCache, head, () => {
    const result = run(
      "./node_modules/.bin/tsx",
      ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "--test-concurrency=1", ...existingBatch],
      root,
      420_000,
    );
    return { ok: result.ok, output: result.output };
  });
  const summary = firstLines(tests.value.output, 6).filter((line) => /^# |tests |pass |fail /i.test(line));
  signals.push({
    id: "tests-batch",
    source: "tests",
    severity: tests.value.ok ? "info" : "high",
    line: `test batch (${existingBatch.length} files): exit ${tests.value.ok ? 0 : 1} (${tests.state})${summary.length > 0 ? ` — ${summary.join(" · ")}` : ""}`,
  });
  if (!tests.value.ok) {
    for (const [index, line] of firstLines(tests.value.output, 20).entries()) {
      if (!/not ok|fail|Error|expected|actual/.test(line)) continue;
      signals.push({ id: `test-failure-${index + 1}`, source: "tests", severity: "high", line: `test failure: ${line.slice(0, 240)}` });
    }
  }

  // ---- her own journal: claims no check verified ----
  try {
    const entries = DevelopmentJournal.getInstance().entries();
    const unverified = entries.filter((entry) => !entry.verified && (entry.kind === "lesson" || entry.kind === "improvement" || entry.kind === "verification")).slice(0, 6);
    signals.push({
      id: "journal-size",
      source: "journal",
      severity: "info",
      line: `DevelopmentJournal: ${entries.length} entries, ${unverified.length} of the recent engineering ones are verified=false`,
    });
    for (const [index, entry] of unverified.entries()) {
      signals.push({
        id: `journal-unverified-${index + 1}`,
        source: "journal",
        severity: "low",
        line: `journal:${entry.id}: [${entry.kind}] "${entry.title.slice(0, 110)}" verified=false (${entry.detail.slice(0, 140)})`,
      });
    }
  } catch (error) {
    signals.push({ id: "journal-error", source: "journal", severity: "medium", line: `DevelopmentJournal could not be read: ${error instanceof Error ? error.message : String(error)}` });
  }

  // ---- missions that never finished ----
  try {
    const outstanding = MissionCheckpointStore.getInstance().outstanding().slice(0, 6);
    signals.push({ id: "checkpoints", source: "checkpoint", severity: "info", line: `MissionCheckpointStore: ${outstanding.length} outstanding mission(s)` });
    for (const [index, record] of outstanding.entries()) {
      signals.push({
        id: `checkpoint-${index + 1}`,
        source: "checkpoint",
        severity: record.status === "failed" || record.status === "blocked" ? "high" : "medium",
        line: `checkpoint:${record.objectiveId}: status=${record.status} stage=${record.stage} objective="${record.objective.split("\n")[0]?.slice(0, 110)}"`,
      });
    }
  } catch (error) {
    signals.push({ id: "checkpoint-error", source: "checkpoint", severity: "low", line: `MissionCheckpointStore could not be read: ${error instanceof Error ? error.message : String(error)}` });
  }

  // ---- which local provider is serving, and is it durable ----
  try {
    for (const provider of persistenceProviderHealth()) {
      signals.push({
        id: `provider-${provider.id}`,
        source: "persistence",
        severity: provider.kind === "local" && provider.durable !== true ? "high" : "info",
        line: `persistence provider ${provider.id}: kind=${provider.kind} state=${provider.state} durable=${String(provider.durable)} detail="${String(provider.detail).slice(0, 120)}"`,
      });
    }
  } catch (error) {
    signals.push({ id: "persistence-error", source: "persistence", severity: "medium", line: `persistenceProviderHealth() threw: ${error instanceof Error ? error.message : String(error)}` });
  }

  // ---- source markers, found rather than remembered ----
  for (const pattern of ["TODO", "FIXME", "HACK"]) {
    const found = run("git", ["grep", "-n", "--no-color", "-E", pattern, "--", "src", "plugins", "scripts"], root, 60_000);
    const lines = found.ok ? firstLines(found.output, 6) : [];
    if (lines.length === 0) {
      signals.push({ id: `marker-${pattern}`, source: "source", severity: "info", line: `git grep ${pattern}: 0 matches under src/ plugins/ scripts/` });
      continue;
    }
    for (const [index, line] of lines.entries()) {
      signals.push({ id: `marker-${pattern}-${index + 1}`, source: "source", severity: "low", line: `source marker: ${line.slice(0, 220)}` });
    }
  }

  // An empty catch body is a real, countable fact about error handling.
  const emptyCatch = run("git", ["grep", "-n", "--no-color", "-E", "^\\s*\\}?\\s*catch\\s*\\{\\s*$", "--", "src", "plugins"], root, 60_000);
  const emptyCatchLines = emptyCatch.ok ? firstLines(emptyCatch.output, 200) : [];
  signals.push({
    id: "empty-catch",
    source: "source",
    severity: emptyCatchLines.length > 0 ? "medium" : "info",
    line: `git grep for an empty \`catch {\` body under src/ plugins/: ${emptyCatchLines.length} match(es)`,
  });
  for (const [index, line] of emptyCatchLines.slice(0, 8).entries()) {
    signals.push({ id: `empty-catch-${index + 1}`, source: "source", severity: "low", line: `empty catch: ${line.slice(0, 220)}` });
  }

  return {
    generatedAt: Date.now(),
    branch,
    head,
    headSubject: subject,
    recentCommits: recent,
    inventory,
    signals,
    lines: signals.map((signal) => `${signal.id}: ${signal.line}`),
    cache: { typecheck: typecheck.state, tests: tests.state },
  };
}
