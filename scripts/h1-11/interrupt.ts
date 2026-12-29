/**
 * ==========================================================
 * H1.11 — INTERRUPTION BOUNDARY MATRIX
 *
 * H1.8 proved ONE boundary: a SIGKILL during implementation. H1.11
 * has to show every boundary, and the only way to show an
 * interruption is to really interrupt:
 *
 *   for each boundary:
 *     1. start the session so it kills ITSELF with SIGKILL at that point
 *     2. verify the process actually died from SIGKILL (status null, signal)
 *     3. start a FRESH process for the same stage
 *     4. read what that process reconciled from disk
 *     5. check the repository, not the claim: no duplicated mutation,
 *        no stage marked done that did not run, no success after an
 *        interrupted operation
 *
 * The session's own checkpoint is never trusted — the reconciliation it
 * prints is compared with `git status` and with the run record on disk.
 *
 *   ./node_modules/.bin/tsx scripts/h1-11/interrupt.ts [--boundaries=a,b]
 * ==========================================================
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime/h1-11");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-11/evidence");
const SESSION = "scripts/h1-11/session.ts";

/**
 * boundary → the stage that must run to reach it.
 *
 * `tests` and `test-run` are the same stage seen from two sides: one is
 * reached before any test file is inspected, the other after a test has
 * actually executed.
 */
const BOUNDARIES: Array<{ boundary: string; stage: string; mutating: boolean; note: string }> = [
  { boundary: "select", stage: "select", mutating: false, note: "objective selection" },
  { boundary: "inspect", stage: "plan", mutating: false, note: "source inspection" },
  { boundary: "plan", stage: "plan", mutating: false, note: "planning" },
  { boundary: "authorize", stage: "authorize", mutating: false, note: "authorization" },
  { boundary: "implement", stage: "implement", mutating: true, note: "initial mutation (run produced, not applied)" },
  { boundary: "apply", stage: "apply", mutating: true, note: "partial mutation" },
  { boundary: "tests", stage: "tests", mutating: false, note: "test generation" },
  { boundary: "test-run", stage: "tests", mutating: false, note: "test execution" },
  { boundary: "verify", stage: "verify", mutating: false, note: "final verification" },
];

const argv = process.argv.slice(2);
const requested = argv.find((entry) => entry.startsWith("--boundaries="))?.split("=")[1]?.split(",").filter(Boolean);
const selected = requested?.length
  ? BOUNDARIES.filter((entry) => requested.includes(entry.boundary))
  : BOUNDARIES;

interface RunOutcome {
  exitCode: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
  durationMs: number;
}

function runSession(args: string[], timeoutMs: number): RunOutcome {
  const started = Date.now();
  const result = spawnSync("./node_modules/.bin/tsx", [SESSION, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: timeoutMs,
    env: {
      ...process.env,
      LELU_ALLOW_CLOUD: process.env.LELU_ALLOW_CLOUD ?? "0",
      LELU_REASON_THROTTLE_MS: process.env.LELU_REASON_THROTTLE_MS ?? "0",
      ...(process.env.LELU_LOCAL_MODEL ? { LELU_LOCAL_MODEL: process.env.LELU_LOCAL_MODEL } : {}),
    },
  });
  return {
    exitCode: result.status,
    signal: result.signal ?? null,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    durationMs: Date.now() - started,
  };
}

function gitStatus(): string[] {
  const result = spawnSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" });
  return (result.stdout ?? "").split("\n").map((line) => line.trim()).filter(Boolean);
}

/** The JSON object the session prints at the end of a completed run. */
function sessionReport(stdout: string): Record<string, unknown> | null {
  const start = stdout.indexOf("{");
  if (start < 0) return null;
  const end = stdout.lastIndexOf("}");
  if (end <= start) return null;
  try {
    return JSON.parse(stdout.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function stageRecord(report: Record<string, unknown> | null, stage: string): Record<string, unknown> | null {
  const stages = (report?.stages as Array<Record<string, unknown>> | undefined) ?? [];
  return stages.find((entry) => entry.stage === stage) ?? null;
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  const sessionFile = path.join(RUNTIME, "session.json");

  const results: Array<Record<string, unknown>> = [];
  for (const entry of selected) {
    const before = gitStatus();
    const killpointFile = path.join(RUNTIME, `killpoint-${entry.boundary}.json`);
    const stageBefore = readJson(sessionFile);

    /* 1 — run until the process kills itself at this boundary. */
    const killed = runSession([`--stage=${entry.stage}`, `--kill-at=${entry.boundary}`], 900_000);
    /*
     * tsx wraps the session in another Node process, so the wrapper reports a
     * non-zero exit rather than the inner process's signal. Real death is:
     * the boundary marker was written (only the boundary hook writes it, and it
     * writes it immediately before `process.kill(SIGKILL)`), the wrapper did not
     * exit cleanly, and the checkpoint still believes the stage is running.
     */
    const marker = readJson(killpointFile);
    const diedBySignal =
      marker !== null && (killed.signal === "SIGKILL" || (killed.exitCode !== null && killed.exitCode !== 0));

    /* 2 — what the checkpoint CLAIMED while dying. */
    const claimsAfterKill = readJson(sessionFile);
    const runningClaims = ((claimsAfterKill?.stages as Array<Record<string, unknown>> | undefined) ?? []).filter(
      (stage) => stage.status === "running",
    );
    const killedBeforeCompletion = runningClaims.some((stage) => stage.id === entry.stage);

    /* 3 — a fresh process resumes the same stage. */
    const resumed = runSession([`--stage=${entry.stage}`], 1_200_000);
    const report = sessionReport(resumed.stdout);
    const reconciliations = ((report?.reconciliations as Array<Record<string, unknown>> | undefined) ?? []).concat(
      ((readJson(sessionFile)?.reconciliations as Array<Record<string, unknown>> | undefined) ?? []),
    );
    const reconciliation = reconciliations.find((record) => record.stage === entry.stage) ?? null;

    /* 4 — the repository, not the claim. */
    const after = gitStatus();
    const duplicateMutation = entry.mutating
      ? after.filter((line) => !before.includes(line) && !line.startsWith("??"))
      : [];

    const resumedStage = stageRecord(report, entry.stage);
    const falseCompletion =
      resumedStage !== null &&
      resumedStage.status === "done" &&
      /nothing to apply|no run record|/i.test(String(resumedStage.detail ?? "")) &&
      entry.boundary === "apply" &&
      !String(resumedStage.detail ?? "").startsWith("applied");

    const checks = [
      { claim: "the process really died at the boundary (SIGKILL marker, unclean exit)", pass: diedBySignal },
      {
        claim: "the checkpoint never recorded the boundary as completed",
        pass: diedBySignal ? killedBeforeCompletion : true,
      },
      {
        claim: "a fresh process reconciled the interrupted stage instead of trusting it",
        pass: reconciliation !== null,
      },
      {
        claim: "the interrupted stage was not left recorded as running after the resume",
        pass: !((readJson(sessionFile)?.stages as Array<Record<string, unknown>> | undefined) ?? []).some(
          (stage) => stage.id === entry.stage && stage.status === "running",
        ),
      },
      { claim: "no duplicated repository mutation", pass: duplicateMutation.length === 0 },
      { claim: "no success claimed after an interrupted operation", pass: !falseCompletion },
    ];

    const record = {
      boundary: entry.boundary,
      note: entry.note,
      stage: entry.stage,
      mutating: entry.mutating,
      kill: {
        exitCode: killed.exitCode,
        signal: killed.signal,
        durationMs: killed.durationMs,
        marker,
        stagesRecordedAsRunning: runningClaims.map((stage) => stage.id),
        stderrTail: killed.stderr.split("\n").filter(Boolean).slice(-3),
      },
      resume: {
        exitCode: resumed.exitCode,
        signal: resumed.signal,
        durationMs: resumed.durationMs,
        reconciliation,
        stage: resumedStage,
        git: { before: before.length, after: after.length, newEntries: duplicateMutation },
        stderrTail: resumed.stderr.split("\n").filter(Boolean).slice(-3),
      },
      checks,
      pass: checks.every((check) => check.pass),
      ...(stageBefore ? {} : {}),
    };
    results.push(record);
    console.info(
      `[${entry.boundary}] killed=${diedBySignal} reconciled=${reconciliation !== null} ` +
        `${checks.every((check) => check.pass) ? "PASS" : "FAIL"} ` +
        checks.map((check) => `${check.pass ? "✓" : "✗"} ${check.claim}`).join("; "),
    );
  }

  const passed = results.filter((record) => record.pass === true);
  writeFileSync(
    path.join(EVIDENCE, "interruption.json"),
    JSON.stringify(
      {
        mission: "H1.11",
        kind: "interruption and recovery boundaries",
        generatedAt: new Date().toISOString(),
        environment: {
          reasoner: process.env.LELU_LOCAL_MODEL ?? "policy default",
          allowCloud: process.env.LELU_ALLOW_CLOUD ?? "0",
        },
        summary: { total: results.length, passed: passed.length, failed: results.length - passed.length },
        boundaries: results,
      },
      null,
      1,
    ),
  );
  console.info(`\n${passed.length}/${results.length} boundaries passed every check.`);
  if (passed.length !== results.length) process.exitCode = 1;
}

await main();
