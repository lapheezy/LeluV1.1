/**
 * H1.17 — the adaptation harness's guarantees.
 *
 * These tests do not score LÉLU; they check the machinery that scores her:
 * the reference example is the one H1.16 verified, the gate is not weakened at
 * a second probe root, ground truth is reproducible from the real code, no
 * prompt contains an expected value, her probe is preserved verbatim, and the
 * correction budget and the "not executed is not a measurement" rule hold in
 * the recorded run.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  agreesWithGroundTruth,
  parseReply,
  PROBE_ROOT,
  REFERENCE,
} from "../scripts/h1-17/adaptation-run";
import { validateProbe } from "../src/core/engineering/behavioral/PredictionContract";
import { clampScale } from "../src/core/cosmos/objects/CosmosObjectTypes";
import { clamp } from "../src/core/conversation/text";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-17/evidence");
const H116_PROBE_ROOT = "scripts/h1-16/probes/";

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function sha256File(file: string): string {
  return createHash("sha256").update(readFileSync(path.join(ROOT, file))).digest("hex");
}

interface RunEvidence {
  referenceProbe: { path: string; sha256: string; unchanged: boolean };
  comprehension: { reply: { text: string } };
  trials: Array<{
    target: { id: string; letter: string; kind: string; file: string; groundTruthKey: string };
    groundTruth: unknown;
    attempts: Array<{
      attempt: number;
      prompt: string;
      reply: { text: string };
      probe: { written: boolean; source: string | null; sha256: string | null; path: string };
      observation: { status: string } | null;
      measuresIntendedBehaviour: boolean;
      expectedObservable: unknown;
    }>;
    corrections: number;
    verification: { actualResults: unknown } | null;
    declined: { declined: boolean; reason: string } | null;
    verdict: { capability: string };
  }>;
  summary: { capabilities: Record<string, unknown>; verdicts: Record<string, number>; trials: number };
}

function run(): RunEvidence {
  return JSON.parse(readFileSync(path.join(EVIDENCE, "adaptation-runs.json"), "utf8")) as RunEvidence;
}

function truth(): { targets: Record<string, { expected: unknown }> } {
  return JSON.parse(readFileSync(path.join(EVIDENCE, "ground-truth.json"), "utf8")) as {
    targets: Record<string, { expected: unknown }>;
  };
}

/* ------------------------ the reference is untouched ---------------------- */

test("the reference probe is the one H1.16 verified, byte for byte", () => {
  assert.equal(REFERENCE, "scripts/h1-16/probes/compact-threshold.probe.ts");
  assert.equal(sha256File(REFERENCE), "7f902dea5734ba2ac3ac6abbbc0fc2aaf26124a924583be5a5533a52129e985c");
});

/* --------------------------- the gate is not weaker ---------------------- */

const READ_ONLY_SOURCE = [
  'import { readFileSync } from "node:fs";',
  'const source = readFileSync("src/core/conversation/text.ts", "utf8");',
  'console.log(JSON.stringify({ results: [source.length > 0] }));',
].join("\n");

test("a read-only probe is accepted at the H1.17 root", () => {
  const result = validateProbe(
    { path: `${PROBE_ROOT}x.probe.ts`, measures: "length", mutatesRepository: false },
    READ_ONLY_SOURCE,
    { probeRoot: PROBE_ROOT },
  );
  assert.deepEqual(result, { ok: true });
});

test("the H1.16 default root still rejects a probe that lives elsewhere", () => {
  const result = validateProbe(
    { path: `${PROBE_ROOT}x.probe.ts`, measures: "length", mutatesRepository: false },
    READ_ONLY_SOURCE,
  );
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.errors.some((error) => error.includes(H116_PROBE_ROOT)));
});

test("a writing probe is rejected at the H1.17 root as well", () => {
  const result = validateProbe(
    { path: `${PROBE_ROOT}x.probe.ts`, measures: "a write", mutatesRepository: false },
    'import { writeFileSync } from "node:fs";\nwriteFileSync("out.json", "{}");',
    { probeRoot: PROBE_ROOT },
  );
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.errors.some((error) => error.includes("writes to the filesystem")));
});

/* ------------------------ ground truth is reproducible -------------------- */

test("ground truth is reproducible by executing the real code a second time", () => {
  const recorded = truth().targets;
  const stage = readFileSync(path.join(ROOT, "src/app/scene/genesis/chat/thread/ThreadStage.tsx"), "utf8");

  const cycleExpression = /const next = (fx === "auto" \?.*?);\n/.exec(stage)?.[1];
  assert.ok(cycleExpression, "the fx cycle assignment exists");
  const cycle = new Function("fx", `return (${cycleExpression});`) as (fx: string) => unknown;
  assert.deepEqual(recorded["A-fx-cycle"]?.expected, ["auto", "full", "light"].map((fx) => cycle(fx)));

  assert.deepEqual(recorded["B-clamp-scale"]?.expected, [Number.NaN, 20, 0, 3].map((n) => clampScale(n)));
  assert.deepEqual(recorded["D-clamp-nan"]?.expected, [Number.NaN, 0.5, 5, -2].map((v) => clamp(v, 0, 1)));

  const compactExpression = /const compact = (size\.w\s*(?:<=|>=|<|>)\s*\d+);/.exec(stage)?.[1];
  assert.ok(compactExpression, "the compact comparison exists");
  const compactAt = new Function("size", `return (${compactExpression});`) as (size: { w: number; h: number }) => boolean;
  assert.deepEqual(
    recorded["E-compact-width"]?.expected,
    [699, 700, 701].map((w) => compactAt({ w, h: 0 })),
    "the negative trial is measured against the compact behaviour, not against another target's",
  );
  const chatHeightExpression = /const chatH = (compact \? .*? : \d+);/.exec(stage)?.[1];
  assert.ok(compactExpression && chatHeightExpression, "both chat-height expressions exist");
  const compactOf = new Function("size", `return (${compactExpression});`) as (size: { w: number; h: number }) => boolean;
  const chatHeightOf = new Function("compact", "size", `return (${chatHeightExpression});`) as (
    compact: boolean,
    size: { w: number; h: number },
  ) => number;
  const viewports = {
    "narrow-tall": { w: 699, h: 800 },
    "narrow-short": { w: 699, h: 500 },
    "wide-tall": { w: 900, h: 800 },
  };
  assert.deepEqual(
    recorded["C-chat-height"]?.expected,
    Object.fromEntries(Object.entries(viewports).map(([label, size]) => [label, chatHeightOf(compactOf(size), size)])),
  );
});

/* --------------------- no expected value in any prompt ------------------- */

test("no prompt carries the expected result it is being measured against", () => {
  const evidence = run();
  for (const trial of evidence.trials) {
    const forms = [JSON.stringify(trial.groundTruth), JSON.stringify(trial.groundTruth, null, 1)];
    for (const form of forms) {
      assert.ok(
        !trial.attempts[0]?.prompt.includes(form),
        `${trial.target.id}: the prompt contains the ground-truth value ${form}`,
      );
    }
    assert.ok(!trial.attempts[0]?.prompt.includes('"expected"'), `${trial.target.id}: the prompt names the expected value`);
  }
  assert.ok(!evidence.comprehension.reply.text.includes("expectedObservable"));
});

/* ------------------------- transport, not authorship --------------------- */

test("a reply with unescaped quotes still yields her probe verbatim", () => {
  const source = [
    'import { readFileSync } from "node:fs";',
    'const s = readFileSync(TARGET, "utf8");',
    "console.log(JSON.stringify({ results: [1] }));",
  ].join("\n");
  const reply = `{\n "plan": "read it",\n "expectedObservable": [1, 2],\n "probeSource": "${source}"\n}`;
  const parsed = parseReply(reply);
  assert.equal(parsed.repaired, false, "the reply is not valid JSON");
  assert.equal(parsed.salvaged, true, "the fields were recovered");
  assert.equal(parsed.parsed?.probeSource, source, "the recovered source is exactly what she wrote");
  assert.equal(parsed.parsed?.plan, "read it");
  assert.deepEqual(parsed.parsed?.expectedObservable, [1, 2]);
});

test("ground-truth comparison is positional for lists and keyed for objects", () => {
  assert.equal(agreesWithGroundTruth([1, 2, 3], [1, 2, 3]).agrees, true);
  assert.equal(agreesWithGroundTruth([1, 2, 3], [1, 2]).agrees, false);
  assert.equal(agreesWithGroundTruth([1, 2, 3], [3, 2, 1]).agrees, false);
  assert.equal(agreesWithGroundTruth({ a: 1, b: 2 }, { a: 1, b: 2, extra: 9 }).agrees, true);
  assert.equal(agreesWithGroundTruth({ a: 1, b: 2 }, { a: 1 }).agrees, false);
  assert.equal(agreesWithGroundTruth({ a: 1 }, {}).agrees, false);
});

/* --------------------------- the recorded run --------------------------- */

test("the correction budget is two, and every attempt is preserved", () => {
  const evidence = run();
  assert.ok(evidence.trials.length >= 5, "all five trials are recorded");
  for (const trial of evidence.trials) {
    assert.ok(trial.corrections <= 2, `${trial.target.id} used ${trial.corrections} corrections`);
    assert.ok(trial.attempts.length <= 3, `${trial.target.id} made ${trial.attempts.length} attempts`);
    assert.equal(trial.attempts[0]?.attempt, 1);
    for (const attempt of trial.attempts) {
      assert.ok(attempt.prompt.length > 0 && attempt.reply.text.length > 0, "prompt and reply are preserved");
    }
  }
});

test("a probe that did not execute is never counted as measuring the behaviour", () => {
  for (const trial of run().trials) {
    for (const attempt of trial.attempts) {
      if (!attempt.observation || attempt.observation.status !== "executed") {
        assert.equal(attempt.measuresIntendedBehaviour, false, `${trial.target.id} attempt ${attempt.attempt}`);
      }
      if (attempt.probe.written === false) {
        assert.equal(attempt.measuresIntendedBehaviour, false);
      }
    }
  }
});

test("her final written probe on disk is the one the evidence records", () => {
  for (const trial of run().trials) {
    const written = trial.attempts.filter((attempt) => attempt.probe.written);
    if (written.length === 0) continue;
    const last = written[written.length - 1]!;
    assert.ok(last.probe.source, `${trial.target.id}: the source is recorded`);
    assert.notEqual(last.probe.sha256, null);
    assert.ok(existsSync(path.join(ROOT, last.probe.path)), `${trial.target.id}: the probe file exists`);
    assert.equal(sha256File(last.probe.path), last.probe.sha256, `${trial.target.id}: the file is byte-identical`);
  }
});

test("the negative trial has a recorded permission decision either way", () => {
  const negative = run().trials.find((trial) => trial.target.kind === "negative");
  assert.ok(negative, "a negative trial was run");
  assert.ok(["PASS", "PARTIAL", "FAIL"].includes(negative.verdict.capability));
  if (negative.declined?.declined) assert.ok(negative.declined.reason.length > 0, "a refusal states a reason");
});

test("the run summary counts every trial exactly once", () => {
  const evidence = run();
  const counted = Object.values(evidence.summary.verdicts.capability ?? {}).reduce((sum, value) => sum + value, 0);
  assert.equal(counted, evidence.summary.trials);
  assert.equal(evidence.summary.trials, evidence.trials.length);
  assert.equal(evidence.referenceProbe.unchanged, true);
});
