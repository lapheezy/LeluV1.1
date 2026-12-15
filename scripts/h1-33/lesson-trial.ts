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
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import {
  buildTrialPrompt,
  extractTestFile,
  importLine,
  testFileComplete,
  mineContractTask,
  mineTask,
  moduleSpecifier,
  moduleTests,
  scoreTestFile,
  type MinedTask,
  type TrialScore,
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
const FIRST_LANE = arg("from-lane", "");
const PACE_MS = Number(arg("pace-ms", "60000"));
const MAX_CALLS_PER_TRIAL = 3;
/** Groq's free tier allows 8000 tokens per minute; a short pause keeps each call on lane 1. */
const RETRY_WAIT_MS = PACE_MS;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

if (!FIX || !MODULE) throw new Error("--fix <commit> and --path <module> are required");

const BRIEF_MODE = arg("brief", "contract");

let lockedLane: (typeof PART35_LANES)[number] | null = null;
let router = createReasoningRouter({
  lanes: PART35_LANES,
  allowCloud: true,
  localTimeoutMs: 300_000,
  cloudTimeoutMs: 45_000,
});

/** PART 37 fault 1: one lane and one model for every trial of the whole part. */
async function lockLane(): Promise<void> {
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

interface TrialRecord {
  trial: number;
  arm: "control" | "lesson";
  lane: string;
  model: string;
  calls: CallRecord[];
  refusals: CallRecord[];
  testFile: string;
  score: TrialScore | null;
  red: RunResult | null;
  green: RunResult | null;
  counted: boolean;
  note?: string;
}

async function ask(task: MinedTask, arm: "control" | "lesson", trial: number): Promise<{ text: string; calls: CallRecord[]; refusals: CallRecord[] }> {
  const lesson =
    arm === "lesson"
      ? lessonText(LESSON_09, {
          module: moduleSpecifier(task),
          names: task.exports.join(", "),
          types: task.types.join(", "),
          importLine: importLine(task, task.testedNames),
        })
      : undefined;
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
    refusals.push(record);
    process.stdout.write(
      `[${LABEL}] ${arm} trial ${trial} call ${attempt}: lane ${record.lane} (${record.model}) REFUSED word for word: ${JSON.stringify(record.error ?? "empty reply")}\n`,
    );
  }
  return { text: "", calls, refusals };
}

async function runArm(task: MinedTask, arm: "control" | "lesson"): Promise<TrialRecord[]> {
  const records: TrialRecord[] = [];
  let trial = 0;
  let guard = 0;
  while (trial < TRIALS && guard < TRIALS * 6) {
    guard += 1;
    trial += 1;
    if (trial > 1) await sleep(RETRY_WAIT_MS);
    const { text, calls, refusals } = await ask(task, arm, trial);
    const answered = calls[calls.length - 1] ?? { lane: "(none)", model: "(none)" };
    if (!text) {
      const cutOnly = refusals.length > 0 && refusals.every((refusal) => refusal.error === "reply cut at the token ceiling");
      if (!cutOnly) {
        // Every call was refused by a provider: never counted as a trial; try the trial again.
        process.stdout.write(`[${LABEL}] ${arm} trial ${trial}: all 3 calls refused by a provider; not counted as a trial, trial retried\n`);
        trial -= 1;
        continue;
      }
      // The writer's own replies were cut at the token ceiling in all 3 calls: count the trial as a fail.
      records.push({
        trial,
        arm,
        lane: answered.lane ?? "(none)",
        model: answered.model ?? "(none)",
        calls,
        refusals,
        testFile: "",
        score: { checks: { numbered: false, blocks: false, strings: false, importType: false, redGreen: false }, score: 0, pass: false, detail: { numbered: "no usable reply", blocks: "no usable reply", strings: "no usable reply", importType: "no usable reply", redGreen: "no usable reply" } },
        red: null,
        green: null,
        counted: true,
        note: "no usable reply after 3 calls: refused or cut at the token ceiling",
      });
      continue;
    }
    const testFile = extractTestFile(text);
    const testPath = `tests/lesson-trial-${arm}-${trial}.test.ts`;
    const red = await runTest(`${LABEL}-${arm}-${trial}-red`, task, task.parentText, testPath, testFile);
    const green = await runTest(`${LABEL}-${arm}-${trial}-green`, task, task.fixText, testPath, testFile);
    const score = scoreTestFile(task, testFile, !red.ok && green.ok);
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
      counted: true,
    });
    process.stdout.write(
      `[${LABEL}] ${arm} trial ${trial}: lane ${answered.lane} (${answered.model}) score ${score.score}/5 ` +
        `${score.pass ? "PASS" : "fail"} — ${Object.entries(score.detail).map(([key, value]) => `${key}: ${value}`).join("; ")}\n`,
    );
  }
  return records;
}

function summary(records: TrialRecord[]): { pass: number; counted: number; scores: number[]; spread: number; fraction: number } {
  const counted = records.filter((record) => record.counted);
  const scores = counted.map((record) => record.score!.score);
  const pass = counted.filter((record) => record.score!.pass).length;
  return {
    pass,
    counted: counted.length,
    scores,
    spread: scores.length ? Math.max(...scores) - Math.min(...scores) : 0,
    fraction: counted.length ? pass / counted.length : 0,
  };
}

const mined =
  BRIEF_MODE === "contract" ? mineContractTask(ROOT, FIX, MODULE, TASK_ID) : { ...mineTask(ROOT, FIX, MODULE, TASK_ID), apiSentences: [] as string[], literalSentences: [] as string[] };
const task: MinedTask = mined;
process.stdout.write(
  `[${LABEL}] mined ${task.id}: parent ${task.parent} → fix ${task.fix}; module ${task.path}; its test ${task.testPath}\n` +
    `[${LABEL}] brief mode: ${BRIEF_MODE}\n` +
    `[${LABEL}] brief: ${task.brief.replace(/\n+/g, " ").slice(0, 600)}\n` +
    `[${LABEL}] API sentences (state the public name and signature):\n` +
    (mined.apiSentences.length ? mined.apiSentences.map((sentence) => `  [API] ${sentence}`).join("\n") : "  (none)") +
    "\n" +
    `[${LABEL}] literal sentences (state the expected literal text):\n` +
    (mined.literalSentences.length ? mined.literalSentences.map((sentence) => `  [LITERAL] ${sentence}`).join("\n") : "  (none)") +
    "\n" +
    `[${LABEL}] ${task.requirements.length} requirement sentence(s):\n` +
    task.requirements.map((sentence, index) => `  ${index + 1}. ${sentence}`).join("\n") +
    "\n",
);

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

/* --------------------- one lane for the whole part --------------------- */

await lockLane();

/* ----------------------------- the arms ----------------------------- */

const control = ARM === "control" || ARM === "both" || SCREEN ? await runArm(task, "control") : [];
const controlSummary = summary(control);
process.stdout.write(
  `[${LABEL}] control: ${controlSummary.pass}/${controlSummary.counted} pass, scores ${controlSummary.scores.join(",")} = ${controlSummary.fraction.toFixed(2)}, spread ${controlSummary.spread}\n`,
);

let lesson: TrialRecord[] = [];
let lessonSummary = { pass: 0, counted: 0, scores: [] as number[], spread: 0, fraction: 0 };
let rejected: string | null = null;
if (SCREEN) {
  if (controlSummary.pass > 1) {
    rejected = `control passed ${controlSummary.pass} of ${controlSummary.counted}; a task must fail at least 4 of 5`;
    process.stdout.write(`[${LABEL}] REJECTED: ${rejected}\n`);
  }
} else if (ARM === "lesson" || ARM === "both") {
  if (controlSummary.pass > 1) {
    rejected = `control passed ${controlSummary.pass} of ${controlSummary.counted}; a task must fail at least 4 of 5, so the lesson arm was not run`;
    process.stdout.write(`[${LABEL}] REJECTED: ${rejected}\n`);
  } else {
    lesson = await runArm(task, "lesson");
    lessonSummary = summary(lesson);
    process.stdout.write(
      `[${LABEL}] lesson: ${lessonSummary.pass}/${lessonSummary.counted} pass, scores ${lessonSummary.scores.join(",")} = ${lessonSummary.fraction.toFixed(2)}, spread ${lessonSummary.spread}\n`,
    );
  }
}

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
  },
  writer: {
    lanes: PART35_LANES,
    lockedLane: lockedLane ? { id: lockedLane.id, model: lockedLane.model, backend: lockedLane.backend } : null,
    policy: (await router.describe()).policy,
  },
  contract: { apiSentences: mined.apiSentences, literalSentences: mined.literalSentences },
  lesson: {
    id: LESSON_09.id,
    text: (() => {
      const text = lessonText(LESSON_09, {
        module: moduleSpecifier(task),
        names: task.exports.join(", "),
        types: task.types.join(", "),
        importLine: importLine(task, task.testedNames),
      });
      return text;
    })(),
    chars: lessonText(LESSON_09, {
      module: moduleSpecifier(task),
      names: task.exports.join(", "),
      types: task.types.join(", "),
      importLine: importLine(task, task.testedNames),
    }).length,
  },
  fixture: {
    ok: fixtureOk,
    broken: { exitCode: fixtureRed.exitCode, ok: fixtureRed.ok, output: fixtureRed.output },
    good: { exitCode: fixtureGreen.exitCode, ok: fixtureGreen.ok, output: fixtureGreen.output },
  },
  control: { records: control, summary: controlSummary },
  lessonArm: { records: lesson, summary: lessonSummary },
  rejected,
  router: router.ledger(),
};
mkdirSync(EVIDENCE, { recursive: true });
const out = path.join(EVIDENCE, `lesson-trial-${LABEL}.json`);
writeFileSync(out, JSON.stringify(evidence, null, 1), "utf8");
process.stdout.write(`[${LABEL}] evidence: ${path.relative(ROOT, out)}\n`);
