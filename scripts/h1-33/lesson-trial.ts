/**
 * ==========================================================
 * H1.33 — THE LESSON TRIAL ON A MINED TASK (PART 36)
 *
 *   tsx scripts/h1-33/lesson-trial.ts --fix <commit> --path <module> \
 *     --id task-10 --label h1-36-task10 --arm both --trials 5
 *
 * The task is mined from her own git history: parent = the incomplete state,
 * fix = the correct one, the commit message = the brief, the commit's own test
 * = the proof. The proof is checked BEFORE any trial: the test must fail on
 * the parent module and pass on the fix module.
 *
 * The writer is the strong lane from PART 35 (`PART35_LANES`): Groq
 * gpt-oss-120b first, then the two OpenRouter free lanes, the local model
 * last. Every call prints the lane and the model id that answered. A provider
 * error, refusal or 429 is retried up to 3 times, written down word for word,
 * and never counted as a trial.
 *
 * `--screen` runs the control arm only and rejects the task when control
 * passes more than once in five.
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import {
  buildTrialPrompt,
  extractTestFile,
  importLine,
  testFileComplete,
  buildStatedProbe,
  mineContractTask,
  mineTask,
  moduleSpecifier,
  moduleTests,
  parseStatedLine,
  parseStatedProbeImport,
  parseStatedProbeOutput,
  scoreExecutedLines,
  type ExecutedLineRow,
  type MinedTask,
  type StatedLineScore,
} from "../../src/core/engineering/LessonTrial.ts";
import { LESSON_09, lessonText } from "../../src/core/engineering/LessonStore.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { PART35_LANES } from "./lanes.ts";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");

function arg(name: string, fallback = ""): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const FIX = arg("fix");
const MODULE = arg("path");
const TASK_ID = arg("id", "task-10");
const LABEL = arg("label", `h1-36-${TASK_ID}`);
const TRIALS = Number(arg("trials", "5"));
const ARM = arg("arm", "both");
const SCREEN = process.argv.includes("--screen");
const SELF_CHECK_ONLY = process.argv.includes("--self-check-only");
const FIRST_LANE = arg("from-lane", "");
const LINES_FILE = arg("lines-file", "");
const LANE_ID = arg("lane", "");
const STRICT_LANE = LANE_ID.length > 0;
const PACE_MS = Number(arg("pace-ms", "60000"));
const STARTED_MS = Date.now();
const STARTED_AT = new Date(STARTED_MS).toISOString();
const MAX_CALLS_PER_TRIAL = 3;
/** Groq's free tier allows 8000 tokens per minute; a short pause keeps each call on lane 1. */
const RETRY_WAIT_MS = PACE_MS;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

if (!FIX || !MODULE) throw new Error("--fix <commit> and --path <module> are required");

const BRIEF_MODE = arg("brief", "contract");

function lessonFor(task: MinedTask): string {
  const lineNames = [...new Set((task.expectedLines ?? []).map((line) => parseStatedLine(line)?.fn).filter((name): name is string => Boolean(name)))];
  const names = lineNames.length > 0 ? lineNames.filter((name) => task.exports.includes(name)) : task.testedNames?.length ? task.testedNames : task.exports;
  const chosen = names.length > 0 ? names : task.exports;
  const base = {
    module: moduleSpecifier(task),
    names: chosen.join(", "),
    importLine: importLine(task, chosen),
  };
  const withTypes = task.testedTypes && task.testedTypes.length > 0 ? task.testedTypes.join(", ") : "<types>";
  try {
    return lessonText(LESSON_09, { ...base, types: withTypes });
  } catch {
    // Keep lesson-09 unedited and under the 900-char ceiling: the type
    // placeholder stays a placeholder when listing the types would overflow.
    return lessonText(LESSON_09, { ...base, types: "<types>" });
  }
}

let lockedLane: (typeof PART35_LANES)[number] | null = null;
let router = createReasoningRouter({
  lanes: PART35_LANES,
  allowCloud: true,
  localTimeoutMs: 300_000,
  cloudTimeoutMs: 45_000,
});

/** PART 37/38 — one lane and one model for every trial of the whole part. */
async function lockLane(): Promise<void> {
  if (LANE_ID) {
    const lane = PART35_LANES.find((candidate) => candidate.id === LANE_ID);
    if (!lane) throw new Error(`--lane ${LANE_ID} is not one of PART35_LANES`);
    lockedLane = lane;
    router = createReasoningRouter({
      lanes: [lane],
      allowCloud: true,
      localTimeoutMs: 300_000,
      cloudTimeoutMs: 45_000,
    });
    process.stdout.write(
      `[${LABEL}] LOCKED LANE: ${lane.id} (${lane.model}) — fixed by --lane; every trial runs on this lane only, no fallback\n`,
    );
    return;
  }
  const probe = createReasoningRouter({
    lanes: PART35_LANES,
    allowCloud: true,
    localTimeoutMs: 300_000,
    cloudTimeoutMs: 45_000,
  });
  const startAt = PART35_LANES.findIndex((lane) => lane.id === FIRST_LANE);
  for (const lane of PART35_LANES.slice(Math.max(0, startAt))) {
    const single = createReasoningRouter({
      lanes: [lane],
      allowCloud: true,
      localTimeoutMs: 300_000,
      cloudTimeoutMs: 45_000,
    });
    const reply = await single.reason({
      system: "You are LÉLU. Answer with one word.",
      prompt: "Reply with the single word: ready",
      maxTokens: 16,
      temperature: 0,
      purpose: `lesson-trial:probe:${lane.id}`,
    });
    for (const entry of single.ledger()) {
      if (!entry.ok) {
        process.stdout.write(
          `[${LABEL}] lane probe: lane ${entry.lane ?? entry.backend} (${entry.model}) REFUSED word for word: ${JSON.stringify(entry.error ?? entry.skipped ?? "unknown")}\n`,
        );
      }
    }
    probe.ledger();
    if (reply.ok && reply.text.trim()) {
      lockedLane = lane;
      router = createReasoningRouter({
        lanes: [lane],
        allowCloud: true,
        localTimeoutMs: 300_000,
        cloudTimeoutMs: 45_000,
      });
      (router as unknown as { ledger?: () => unknown[] }).ledger?.();
      process.stdout.write(`[${LABEL}] LOCKED LANE: ${lane.id} (${lane.model}) — every trial of both arms runs on this lane only\n`);
      return;
    }
  }
  throw new Error("no lane answered the probe; no trial can run");
}

const factory = createIsolatedCopyFactory({
  adapter: createNodeEngineerAdapter("node"),
  root: path.join(ROOT, ".lelu-runtime", "h1-33", "lesson-trial", "workspaces"),
});

interface RunResult {
  ok: boolean;
  exitCode: number | null;
  output: string;
}

/** Run one test file in a fresh copy with the module at the given state. */
async function runTest(
  runId: string,
  task: MinedTask,
  moduleText: string,
  testPath: string,
  testText: string,
): Promise<RunResult> {
  const copy = await factory.create(runId);
  await copy.write(task.path, moduleText);
  await copy.write(testPath, testText);
  const result = await copy.run("test-files", [testPath]);
  return { ok: result.ok, exitCode: result.exitCode ?? null, output: result.output.slice(-4_000) };
}

interface CallRecord {
  attempt: number;
  lane: string;
  model: string;
  ok: boolean;
  durationMs: number;
  chars: number;
  error?: string;
}

class RefusalStop extends Error {
  constructor(
    readonly record: CallRecord,
    readonly arm: "control" | "lesson",
    readonly trial: number,
  ) {
    super(`refusal in ${arm} trial ${trial}: ${record.error ?? "unknown"}`);
  }
}

interface ProbeRunResult extends RunResult {
  rows: ExecutedLineRow[] | null;
}

/** PART 40 — run the stated lines as real calls against a module copy. */
async function runStatedProbe(
  runId: string,
  task: MinedTask,
  moduleText: string,
  lines: string[],
): Promise<ProbeRunResult> {
  const copy = await factory.create(runId);
  await copy.write(task.path, moduleText);
  const probePath = "tests/lesson-trial-probe.ts";
  await copy.write(probePath, buildStatedProbe(task, lines));
  // The "score-assertions" runner needs two files and runs both with tsx; the
  // probe is a single pure script, so name it twice and read the last marker.
  const result = await copy.run("score-assertions", [probePath, probePath]);
  return {
    ok: result.ok,
    exitCode: result.exitCode ?? null,
    output: result.output.slice(-4_000),
    rows: parseStatedProbeOutput(result.output),
  };
}

interface TrialRecord {
  trial: number;
  arm: "control" | "lesson";
  lane: string;
  model: string;
  calls: CallRecord[];
  refusals: CallRecord[];
  testFile: string;
  score: StatedLineScore | null;
  red: RunResult | null;
  green: RunResult | null;
  /** PART 40 — the executed stated-line probe on the good copy. */
  probe?: ProbeRunResult | null;
  counted: boolean;
  startedAt: string;
  endedAt: string;
  minutes: number;
  note?: string;
}

function emptyStatedScore(task: MinedTask, note: string): StatedLineScore {
  const lines = (task.expectedLines ?? []).map((line) => ({ line, passed: false, detail: note }));
  const detail: Record<string, string> = {};
  lines.forEach((line, index) => {
    detail[`line ${index + 1}`] = `${line.line}: fail (${note})`;
  });
  detail.redGreen = note;
  return { lines, score: 0, total: lines.length, pass: false, redGreen: false, detail };
}

async function ask(task: MinedTask, arm: "control" | "lesson", trial: number): Promise<{ text: string; calls: CallRecord[]; refusals: CallRecord[] }> {
  const lesson = arm === "lesson" ? lessonFor(task) : undefined;
  if (lesson) {
    process.stdout.write(`[${LABEL}] ${arm} trial ${trial}: the injected lesson text (${lesson.length} chars):\n${lesson}\n`);
  }
  const prompt = buildTrialPrompt(task, lesson);
  const calls: CallRecord[] = [];
  const refusals: CallRecord[] = [];
  for (let attempt = 1; attempt <= MAX_CALLS_PER_TRIAL; attempt += 1) {
    if (attempt > 1) await sleep(RETRY_WAIT_MS);
    const before = router.ledger().length;
    const reply = await router.reason({
      system:
        "You are LÉLU. You write one test file for a brief, with node:test and node:assert/strict. Answer with the file only.",
      prompt,
      maxTokens: 6_000,
      temperature: 0,
      purpose: `lesson-trial:${arm}:${trial}`,
    });
    for (const entry of router.ledger().slice(before)) {
      if (!entry.ok) {
        process.stdout.write(
          `[${LABEL}] ${arm} trial ${trial} call ${attempt}: lane ${entry.lane ?? entry.backend} (${entry.model}) REFUSED word for word: ${JSON.stringify(entry.error ?? entry.skipped ?? "unknown")}\n`,
        );
      }
    }
    const record: CallRecord = {
      attempt,
      lane: reply.lane ?? "(no lane)",
      model: reply.model,
      ok: reply.ok,
      durationMs: reply.durationMs,
      chars: reply.text.length,
      error: reply.error,
    };
    calls.push(record);
    if (reply.ok && reply.text.trim()) {
      if (testFileComplete(reply.text)) return { text: reply.text, calls, refusals };
      process.stdout.write(
        `[${LABEL}] ${arm} trial ${trial} call ${attempt}: lane ${record.lane} (${record.model}) reply cut at the token ceiling (${record.chars} chars); retried, not counted as a trial\n`,
      );
      record.error = "reply cut at the token ceiling";
      refusals.push(record);
      continue;
    }
    record.error = record.error ?? "empty reply";
    refusals.push(record);
    process.stdout.write(
      `[${LABEL}] ${arm} trial ${trial} call ${attempt}: lane ${record.lane} (${record.model}) REFUSED word for word: ${JSON.stringify(record.error)}\n`,
    );
    if (STRICT_LANE) throw new RefusalStop(record, arm, trial);
  }
  return { text: "", calls, refusals };
}

async function runArm(task: MinedTask, arm: "control" | "lesson", records: TrialRecord[]): Promise<TrialRecord[]> {
  let trial = 0;
  let guard = 0;
  while (trial < TRIALS && guard < TRIALS * 6) {
    guard += 1;
    trial += 1;
    if (trial > 1) await sleep(RETRY_WAIT_MS);
    const trialStartedMs = Date.now();
    const startedAt = new Date(trialStartedMs).toISOString();
    const { text, calls, refusals } = await ask(task, arm, trial);
    const answered = calls[calls.length - 1] ?? { lane: "(none)", model: "(none)" };
    if (!text) {
      const cutOnly = refusals.length > 0 && refusals.every((refusal) => refusal.error === "reply cut at the token ceiling");
      if (!cutOnly && !STRICT_LANE) {
        // Every call was refused by a provider: never counted as a trial; try the trial again.
        process.stdout.write(`[${LABEL}] ${arm} trial ${trial}: all 3 calls refused by a provider; not counted as a trial, trial retried\n`);
        trial -= 1;
        continue;
      }
      // The writer's own replies were cut at the token ceiling in all 3 calls: count the trial as a fail.
      const endedMs = Date.now();
      const score = emptyStatedScore(task, "no usable reply after 3 calls: cut at the token ceiling");
      records.push({
        trial,
        arm,
        lane: answered.lane ?? "(none)",
        model: answered.model ?? "(none)",
        calls,
        refusals,
        testFile: "",
        score,
        red: null,
        green: null,
        probe: null,
        counted: true,
        startedAt,
        endedAt: new Date(endedMs).toISOString(),
        minutes: Number(((endedMs - trialStartedMs) / 60_000).toFixed(2)),
        note: "no usable reply after 3 calls: refused or cut at the token ceiling",
      });
      process.stdout.write(
        `[${LABEL}] ${arm} trial ${trial}: lane ${answered.lane} (${answered.model}) score ${score.score}/${score.total} fail — no usable reply after 3 calls\n`,
      );
      continue;
    }
    const testFile = extractTestFile(text);
    const testPath = `tests/lesson-trial-${arm}-${trial}.test.ts`;
    const red = await runTest(`${LABEL}-${arm}-${trial}-red`, task, task.parentText, testPath, testFile);
    const green = await runTest(`${LABEL}-${arm}-${trial}-green`, task, task.fixText, testPath, testFile);
    const redGreen = !red.ok && green.ok;
    const probe = await runStatedProbe(`${LABEL}-${arm}-${trial}-probe`, task, task.fixText, task.expectedLines ?? []);
    const score = scoreExecutedLines(
      task.expectedLines ?? [],
      probe.rows,
      redGreen,
      probe.rows ? "" : `probe did not print a result (exit ${probe.exitCode})`,
    );
    const endedMs = Date.now();
    const minutes = Number(((endedMs - trialStartedMs) / 60_000).toFixed(2));
    records.push({
      trial,
      arm,
      lane: answered.lane,
      model: answered.model,
      calls,
      refusals,
      testFile,
      score,
      red,
      green,
      probe,
      counted: true,
      startedAt,
      endedAt: new Date(endedMs).toISOString(),
      minutes,
    });
    process.stdout.write(
      `[${LABEL}] ${arm} trial ${trial}: lane ${answered.lane} (${answered.model}) score ${score.score}/${score.total} ` +
        `${score.pass ? "PASS" : "fail"} — test exit red ${red.exitCode}, green ${green.exitCode}; probe exit ${probe.exitCode}; ` +
        `${score.lines.map((line, index) => `line ${index + 1} ${line.passed ? "pass" : "fail"}: ${line.line} (${line.detail})`).join("; ")}; ` +
        `redGreen: ${score.redGreen}; minutes ${minutes}\n`,
    );
  }
  return records;
}

function summary(records: TrialRecord[]): {
  pass: number;
  counted: number;
  scores: number[];
  total: number;
  mean: number;
  spread: number;
  spreadFraction: number;
  fraction: number;
} {
  const counted = records.filter((record) => record.counted);
  const scores = counted.map((record) => record.score!.score);
  const totals = counted.map((record) => record.score!.total);
  const total = totals.length ? Math.max(...totals) : 0;
  const pass = counted.filter((record) => record.score!.pass).length;
  const spread = scores.length ? Math.max(...scores) - Math.min(...scores) : 0;
  const mean = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 0;
  return {
    pass,
    counted: counted.length,
    scores,
    total,
    mean,
    spread,
    spreadFraction: total > 0 ? spread / total : 0,
    fraction: counted.length ? pass / counted.length : 0,
  };
}

const overriddenLines = LINES_FILE
  ? (JSON.parse(readFileSync(path.resolve(ROOT, LINES_FILE), "utf8")) as string[])
  : undefined;
if (overriddenLines !== undefined && (!Array.isArray(overriddenLines) || overriddenLines.some((line) => typeof line !== "string"))) {
  throw new Error(`--lines-file ${LINES_FILE} must hold a JSON array of stated lines`);
}
const mined =
  BRIEF_MODE === "contract"
    ? mineContractTask(ROOT, FIX, MODULE, TASK_ID, overriddenLines)
    : {
        ...mineTask(ROOT, FIX, MODULE, TASK_ID),
        apiSentences: [] as string[],
        lineSentences: [] as string[],
        expectedLines: overriddenLines ?? [],
      };
const task: MinedTask = mined;
const statedLines = mined.expectedLines;
const lessonForTask = lessonFor(task);
const controlPrompt = buildTrialPrompt(task);
const lessonPrompt = buildTrialPrompt(task, lessonForTask);
const promptCheck = {
  lines: statedLines.map((line) => ({
    line,
    control: controlPrompt.includes(line),
    lesson: lessonPrompt.includes(line),
  })),
  controlAll: statedLines.length > 0 && statedLines.every((line) => controlPrompt.includes(line)),
  lessonAll: statedLines.length > 0 && statedLines.every((line) => lessonPrompt.includes(line)),
};
process.stdout.write(
  `[${LABEL}] mined ${task.id}: parent ${task.parent} → fix ${task.fix}; module ${task.path}; its test ${task.testPath}\n` +
    `[${LABEL}] brief mode: ${BRIEF_MODE}\n` +
    `[${LABEL}] brief: ${task.brief.replace(/\n+/g, " ").slice(0, 700)}\n` +
    `[${LABEL}] API sentences (state the public name and signature):\n` +
    (mined.apiSentences.length ? mined.apiSentences.map((sentence) => `  [API] ${sentence}`).join("\n") : "  (none)") +
    "\n" +
    `[${LABEL}] STATED LINES (${statedLines.length}) — self-contained literal calls -> expected return value on the good copy${LINES_FILE ? ` (lines file ${LINES_FILE})` : ` (copied from ${task.testPath})`}:\n` +
    (statedLines.length ? statedLines.map((line, index) => `  ${index + 1}. ${line}`).join("\n") : "  (none)") +
    "\n" +
    `[${LABEL}] prompt check: every stated line appears in the writer's control prompt: ${promptCheck.controlAll ? "PASS" : "FAIL"}; in the writer's lesson prompt: ${promptCheck.lessonAll ? "PASS" : "FAIL"}\n` +
    `[${LABEL}] ${task.requirements.length} requirement sentence(s):\n` +
    task.requirements.map((sentence, index) => `  ${index + 1}. ${sentence}`).join("\n") +
    "\n",
);
if (statedLines.length === 0) {
  process.stdout.write(`[${LABEL}] no stated lines were copied from ${task.testPath}; the brief cannot state red and green.\n`);
  process.exit(3);
}
if (!promptCheck.controlAll || !promptCheck.lessonAll) {
  const missing = promptCheck.lines.filter((entry) => !entry.control || !entry.lesson);
  process.stdout.write(
    `[${LABEL}] PROMPT CHECK FAILED — the writer's prompt is missing: ${missing
      .map((entry) => `${entry.line} (control ${entry.control ? "yes" : "NO"}, lesson ${entry.lesson ? "yes" : "NO"})`)
      .join("; ")}\n`,
  );
  process.exit(3);
}

/* ------------------------- the fixture check ------------------------- */

const ownTest = String(execFileSync("git", ["show", `${task.fix}:${task.testPath}`], { cwd: ROOT, encoding: "utf8" }));
const own = moduleTests(ownTest, [...task.exports, ...(task.defaultExport ? [task.defaultExport] : [])]);
const fixtureRed = await runTest(`${LABEL}-fixture-red`, task, task.parentText, task.testPath, own.text);
const fixtureGreen = await runTest(`${LABEL}-fixture-green`, task, task.fixText, task.testPath, own.text);
const fixtureOk = !fixtureRed.ok && fixtureGreen.ok;
process.stdout.write(
  `[${LABEL}] fixture check (its own test, ${own.kept}/${own.total} tests name the module's exports): broken copy exit ${fixtureRed.exitCode} ` +
    `${fixtureRed.ok ? "PASS (wrong)" : "FAIL (right)"}; good copy exit ${fixtureGreen.exitCode} ${fixtureGreen.ok ? "PASS (right)" : "FAIL (wrong)"} → ${fixtureOk ? "fixture valid" : "FIXTURE INVALID"}\n`,
);
if (!fixtureOk) {
  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(
    path.join(EVIDENCE, `lesson-trial-${LABEL}.json`),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        label: LABEL,
        task: { id: task.id, fix: task.fix, parent: task.parent, path: task.path, testPath: task.testPath, brief: task.brief, requirements: task.requirements },
        fixture: {
          ok: false,
          kept: own.kept,
          total: own.total,
          broken: { exitCode: fixtureRed.exitCode, ok: fixtureRed.ok, output: fixtureRed.output },
          good: { exitCode: fixtureGreen.exitCode, ok: fixtureGreen.ok, output: fixtureGreen.output },
        },
        rejected: "the task's own test does not separate the two copies",
      },
      null,
      1,
    ),
    "utf8",
  );
  process.stdout.write(`[${LABEL}] the task is not usable: its own test does not separate the two copies.\n`);
  process.exit(2);
}

/* ------------------- PART 41 self-check before any trial ------------------- */

interface SelfCheckCopy {
  exitCode: number | null;
  moduleImported: boolean;
  importError: string | null;
  results: Array<{
    index: number;
    line: string;
    passed: boolean;
    actual?: string;
    expected?: string;
    error?: string;
    detail: string;
  }>;
  passed: number;
  total: number;
  rowsFound: number;
}

function selfCheckCopy(run: ProbeRunResult, importStatus: ReturnType<typeof parseStatedProbeImport>): SelfCheckCopy {
  const rows = run.rows ?? [];
  const results = statedLines.map((line, index) => {
    const row = rows.find((entry) => entry.index === index + 1);
    const detail = !row
      ? `no probe result (probe exit ${run.exitCode ?? "null"})`
      : row.error
        ? `execution failed: ${row.error}`
        : `returned ${row.actual ?? "(no value)"}; expected ${row.expected ?? "(no expected)"}`;
    return {
      index: index + 1,
      line,
      passed: row?.passed === true,
      actual: row?.actual,
      expected: row?.expected,
      error: row?.error,
      detail,
    };
  });
  return {
    exitCode: run.exitCode,
    moduleImported: importStatus?.ok === true,
    importError: importStatus?.error ?? null,
    results,
    passed: results.filter((row) => row.passed).length,
    total: statedLines.length,
    rowsFound: rows.length,
  };
}

const selfGood = await runStatedProbe(`${LABEL}-selfcheck-good`, task, task.fixText, statedLines);
const selfBroken = await runStatedProbe(`${LABEL}-selfcheck-broken`, task, task.parentText, statedLines);
const selfGoodStatus = parseStatedProbeImport(selfGood.output);
const selfBrokenStatus = parseStatedProbeImport(selfBroken.output);
const selfGoodCheck = selfCheckCopy(selfGood, selfGoodStatus);
const selfBrokenCheck = selfCheckCopy(selfBroken, selfBrokenStatus);
const goodAllPass =
  selfGoodCheck.moduleImported &&
  selfGood.rows !== null &&
  selfGoodCheck.rowsFound === statedLines.length &&
  selfGoodCheck.passed === statedLines.length;
const brokenDifferCount = selfBrokenCheck.results.filter((row) => !row.passed).length;
const brokenDiffers =
  selfBroken.rows !== null && selfBrokenCheck.rowsFound === statedLines.length && brokenDifferCount >= 1;
const selfCheckOk = goodAllPass && brokenDiffers;
const selfCheckLog = [
  `[${LABEL}] SELF-CHECK (${statedLines.length} stated lines, executed fresh against both copies before any trial)`,
  `[${LABEL}] self-check GOOD copy: module import ${selfGoodCheck.moduleImported ? "loaded" : `FAILED: ${selfGoodCheck.importError ?? "no import marker"}`}; ${selfGoodCheck.passed}/${selfGoodCheck.total} lines return the stated value; probe exit ${selfGoodCheck.exitCode} → ${goodAllPass ? "PASS" : "FAIL"}`,
  ...selfGoodCheck.results.map((row) => `[${LABEL}] self-check GOOD line ${row.index} ${row.passed ? "PASS" : "FAIL"}: ${row.line} — ${row.detail}`),
  `[${LABEL}] self-check BROKEN copy: module import ${selfBrokenCheck.moduleImported ? "loaded" : `FAILED: ${selfBrokenCheck.importError ?? "no import marker"}`}; ${selfBrokenCheck.passed}/${selfBrokenCheck.total} lines still pass; ${brokenDifferCount} line(s) differ; probe exit ${selfBrokenCheck.exitCode} → ${brokenDiffers ? "PASS" : "FAIL"}`,
  ...selfBrokenCheck.results.map((row) => `[${LABEL}] self-check BROKEN line ${row.index} ${row.passed ? "SAME PASS" : "DIFFERS"}: ${row.line} — ${row.detail}`),
  `[${LABEL}] self-check: ${selfCheckOk ? "PASS — every line returns its stated value on the good copy and at least one line differs on the broken copy" : "FAIL — fix the stated lines or brief before any trial"}`,
];
process.stdout.write(`${selfCheckLog.join("\n")}\n`);
const selfCheck = {
  ok: selfCheckOk,
  goodOk: goodAllPass,
  brokenOk: brokenDiffers,
  brokenDifferences: brokenDifferCount,
  lines: statedLines,
  modulePath: task.path,
  calledExports: [...new Set(statedLines.map((line) => parseStatedLine(line)?.fn).filter((name): name is string => Boolean(name)))],
  good: selfGoodCheck,
  broken: selfBrokenCheck,
};
if (!selfCheckOk) {
  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(
    path.join(EVIDENCE, `lesson-trial-${LABEL}-selfcheck.json`),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        label: LABEL,
        task: { id: task.id, fix: task.fix, parent: task.parent, path: task.path, testPath: task.testPath, brief: task.brief, expectedLines: statedLines },
        selfCheck,
        rejected: "the stated lines did not pass the good/broken self-check",
      },
      null,
      1,
    ),
    "utf8",
  );
  process.stdout.write(`[${LABEL}] self-check failed; no trial was run.\n`);
  process.exit(3);
}
if (SELF_CHECK_ONLY) {
  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(
    path.join(EVIDENCE, `lesson-trial-${LABEL}-selfcheck.json`),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        label: LABEL,
        task: { id: task.id, fix: task.fix, parent: task.parent, path: task.path, testPath: task.testPath, brief: task.brief, expectedLines: statedLines },
        selfCheck,
      },
      null,
      1,
    ),
    "utf8",
  );
  process.stdout.write(`[${LABEL}] self-check complete; --self-check-only stops before any model call.\n`);
  process.exit(0);
}

/* --------------------- one lane for the whole part --------------------- */

const control: TrialRecord[] = [];
const lesson: TrialRecord[] = [];
let rejected: string | null = null;
let stopped: { arm: string; trial: number; lane: string; model: string; error: string; at: string } | null = null;
await lockLane();

/* ----------------------------- the arms ----------------------------- */

try {
  if (ARM === "control" || ARM === "both" || SCREEN) await runArm(task, "control", control);
  const cs = summary(control);
  process.stdout.write(
    `[${LABEL}] control: ${cs.pass}/${cs.counted} pass, scores ${cs.scores.join(",") || "(none)"} = ${cs.fraction.toFixed(2)}, mean ${cs.mean.toFixed(2)}/${cs.total}, spread ${cs.spread} (${cs.spreadFraction.toFixed(2)} of ${cs.total})\n`,
  );
  if (SCREEN) {
    if (cs.pass > 1) {
      rejected = `control passed ${cs.pass} of ${cs.counted}; a task must fail at least 4 of 5`;
      process.stdout.write(`[${LABEL}] REJECTED: ${rejected}\n`);
    }
  } else if (ARM === "lesson" || ARM === "both") {
    // PART 38: the bar is judged on both arms, so the lesson arm runs even when
    // the control arm has already missed the 0.20 pass bar. The control fail
    // rate is measured and printed first.
    await sleep(RETRY_WAIT_MS);
    await runArm(task, "lesson", lesson);
    const ls = summary(lesson);
    process.stdout.write(
      `[${LABEL}] lesson: ${ls.pass}/${ls.counted} pass, scores ${ls.scores.join(",") || "(none)"} = ${ls.fraction.toFixed(2)}, mean ${ls.mean.toFixed(2)}/${ls.total}, spread ${ls.spread} (${ls.spreadFraction.toFixed(2)} of ${ls.total})\n`,
    );
  }
} catch (error) {
  if (error instanceof RefusalStop) {
    stopped = {
      arm: error.arm,
      trial: error.trial,
      lane: error.record.lane,
      model: error.record.model,
      error: error.record.error ?? "unknown",
      at: new Date().toISOString(),
    };
    process.stdout.write(
      `[${LABEL}] STOPPED: ${error.arm} trial ${error.trial} refused on lane ${error.record.lane} (${error.record.model}) — no other lane tried. REFUSED word for word: ${JSON.stringify(stopped.error)}\n`,
    );
  } else {
    throw error;
  }
}

const controlSummary = summary(control);
const lessonSummary = summary(lesson);
const endedMs = Date.now();
const wallMinutes = Number(((endedMs - STARTED_MS) / 60_000).toFixed(2));
process.stdout.write(
  `[${LABEL}] end: control ${controlSummary.pass}/${controlSummary.counted} pass (scores ${controlSummary.scores.join(",") || "(none)"}, spread ${controlSummary.spread}); ` +
    `lesson ${lessonSummary.pass}/${lessonSummary.counted} pass (scores ${lessonSummary.scores.join(",") || "(none)"}, spread ${lessonSummary.spread}); wall ${wallMinutes} min\n`,
);

const evidence = {
  at: new Date().toISOString(),
  label: LABEL,
  task: {
    id: task.id,
    fix: task.fix,
    parent: task.parent,
    path: task.path,
    testPath: task.testPath,
    brief: task.brief,
    requirements: task.requirements,
    exports: task.exports,
    types: task.types,
    expectedLines: statedLines,
  },
  writer: {
    lanes: PART35_LANES,
    lockedLane: lockedLane ? { id: lockedLane.id, model: lockedLane.model, backend: lockedLane.backend } : null,
    policy: (await router.describe()).policy,
  },
  promptCheck,
  contract: {
    apiSentences: mined.apiSentences,
    lineSentences: mined.lineSentences,
    expectedLines: statedLines,
  },
  lesson: {
    id: LESSON_09.id,
    text: lessonForTask,
    chars: lessonForTask.length,
  },
  fixture: {
    ok: fixtureOk,
    broken: { exitCode: fixtureRed.exitCode, ok: fixtureRed.ok, output: fixtureRed.output },
    good: { exitCode: fixtureGreen.exitCode, ok: fixtureGreen.ok, output: fixtureGreen.output },
  },
  selfCheck,
  control: { records: control, summary: controlSummary },
  lessonArm: { records: lesson, summary: lessonSummary },
  rejected,
  stopped,
  wall: { startedAt: STARTED_AT, endedAt: new Date(endedMs).toISOString(), minutes: wallMinutes },
  router: router.ledger(),
};
mkdirSync(EVIDENCE, { recursive: true });
const out = path.join(EVIDENCE, `lesson-trial-${LABEL}.json`);
writeFileSync(out, JSON.stringify(evidence, null, 1), "utf8");
process.stdout.write(`[${LABEL}] evidence: ${path.relative(ROOT, out)}\n`);
if (stopped) process.exit(4);
