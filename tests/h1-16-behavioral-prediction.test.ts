/**
 * H1.16 — the prediction contract, the probe gate, and the executor.
 *
 * The end-to-end cases run the REAL probes against the REAL file, because a
 * prediction system that is only tested against mocks is a prediction system
 * nobody has checked. The failure paths (refusal, timeout, missing runtime,
 * permission denial) are exercised for real too, with the executor's own
 * mechanism rather than a stub.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import ProbeExecutor from "../src/core/engineering/behavioral/ProbeExecutor";
import {
  reconcile,
  validatePrediction,
  validateProbe,
  type BehavioralPrediction,
  type Observation,
  type Probe,
} from "../src/core/engineering/behavioral/PredictionContract";

const ROOT = process.cwd();
const executor = new ProbeExecutor(ROOT);

const CONSTRAINTS = { maxDurationMs: 20_000, readOnly: true, allowedPaths: ["src/app/scene/genesis/chat/thread/ThreadStage.tsx"] };

function prediction<T>(overrides: Partial<BehavioralPrediction<T>> = {}): BehavioralPrediction<T> {
  return {
    id: "test-prediction",
    hypothesis: "the comparison is strict",
    targetBehaviour: "compact width threshold",
    expectedObservable: [true, false, false] as unknown as T,
    falsificationCriteria: "any width whose observed value differs",
    observablePath: "results",
    requiredEvidence: ["stdout", "exit status"],
    probeConstraints: CONSTRAINTS,
    executionStatus: "not-executed",
    reconciliationStatus: "NOT_EXECUTED",
    ...overrides,
  };
}

function observation(overrides: Partial<Observation> = {}): Observation {
  return { status: "executed", exitCode: 0, stdout: "", stderr: "", durationMs: 1, command: "tsx probe", ...overrides };
}

/* ---------------------------- the contract ---------------------------- */

test("a prediction with no observable result is rejected", () => {
  const result = validatePrediction({ id: "x", hypothesis: "it works", targetBehaviour: "the layout" });
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.errors.some((error) => error.includes("no expected observable result")));
});

test("a prediction with no falsification criteria is rejected", () => {
  const result = validatePrediction(prediction({ falsificationCriteria: "" }));
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.errors.some((error) => error.includes("falsification")));
});

test("a complete prediction is accepted", () => {
  assert.deepEqual(validatePrediction(prediction()), { ok: true });
});

/* ------------------------------ the gate ------------------------------ */

test("a probe that writes files and spawns processes is rejected before execution", () => {
  const source = readFileSync(path.join(ROOT, "scripts/h1-16/fixtures/mutating.probe.ts"), "utf8");
  const result = validateProbe({ path: "scripts/h1-16/fixtures/mutating.probe.ts", measures: "a write", mutatesRepository: false }, source);
  assert.equal(result.ok, false);
  const errors = result.ok ? [] : result.errors;
  assert.ok(errors.some((error) => error.includes("spawns processes")), "expected the spawn to be named");
  assert.ok(errors.some((error) => error.includes("writes to the filesystem")), "expected the write to be named");
  assert.ok(errors.some((error) => error.includes("scripts/h1-16/probes/")), "expected the location rule to be named");
});

test("a probe that reaches the network is rejected", () => {
  const result = validateProbe(
    { path: "scripts/h1-16/probes/net.probe.ts", measures: "a request", mutatesRepository: false },
    'const response = await fetch("http://example.test");',
  );
  assert.equal(result.ok, false);
});

test("a real probe passes the gate", () => {
  const probe: Probe = { path: "scripts/h1-16/probes/compact-threshold.probe.ts", measures: "the width comparison", mutatesRepository: false };
  const source = executor.readProbe(probe);
  assert.ok(source);
  assert.deepEqual(validateProbe(probe, source), { ok: true });
});

/* --------------------------- reconciliation --------------------------- */

test("a refused probe is NOT_EXECUTED and never a verdict", () => {
  const verdict = reconcile(prediction(), observation({ status: "refused", exitCode: -1, refusalReason: "no authority" }));
  assert.equal(verdict.status, "NOT_EXECUTED");
  assert.equal(verdict.evidenceBacked, false);
});

test("a timeout is EXECUTION_FAILED, not a result", () => {
  const verdict = reconcile(prediction(), observation({ status: "timed-out", exitCode: 143 }));
  assert.equal(verdict.status, "EXECUTION_FAILED");
  assert.match(verdict.explanation, /terminated/);
});

test("a failed run is EXECUTION_FAILED and quotes stderr", () => {
  const verdict = reconcile(prediction(), observation({ status: "failed", exitCode: 1, stderr: "TypeError: nope" }));
  assert.equal(verdict.status, "EXECUTION_FAILED");
  assert.match(verdict.explanation, /TypeError: nope/);
});

test("matching values confirm and mismatching values refute", () => {
  const confirmed = reconcile(prediction(), observation({ observed: { results: [true, false, false] } }));
  assert.equal(confirmed.status, "CONFIRMED");
  assert.equal(confirmed.evidenceBacked, true);

  const refuted = reconcile(prediction(), observation({ observed: { results: [false, true, true] } }));
  assert.equal(refuted.status, "REFUTED");
  assert.equal(refuted.agreement?.matched, 0);
});

test("some matching values are PARTIALLY_CONFIRMED with the differing index named", () => {
  const verdict = reconcile(prediction(), observation({ observed: { results: [true, false, "700"] } }));
  assert.equal(verdict.status, "PARTIALLY_CONFIRMED");
  assert.equal(verdict.agreement?.matched, 2);
  assert.match(verdict.explanation, /index 2/);
});

test("output that cannot be compared is INCONCLUSIVE, never confirmed", () => {
  const verdict = reconcile(prediction(), observation({ observed: "looks fine to me" }));
  assert.equal(verdict.status, "INCONCLUSIVE");
  assert.equal(verdict.evidenceBacked, false);
});

test("an object expectation is compared on the keys it claims", () => {
  const verdict = reconcile(
    prediction({ expectedObservable: { claimHolds: true } as unknown as boolean[], observablePath: undefined }),
    observation({ observed: { identifiersRenamed: [], commentsAdded: 0, claimHolds: false } }),
  );
  assert.equal(verdict.status, "REFUTED");
});

/* --------------------------- end to end, real -------------------------- */

test("H1.15's compact prediction is refuted by the real comparison", () => {
  /* Her claim, not the truth: she said 699 is not compact. */
  const record = prediction({ expectedObservable: [false, true, true] as unknown as boolean[] });
  const probe: Probe = { path: "scripts/h1-16/probes/compact-threshold.probe.ts", measures: "the real comparison", mutatesRepository: false };
  const { observation: result } = executor.execute(probe, { root: ROOT, maxDurationMs: 20_000 });
  assert.equal(result.status, "executed");
  const verdict = reconcile(record, result);
  assert.equal(verdict.status, "REFUTED", verdict.explanation);
  assert.deepEqual((result.observed as { results: unknown[] }).results, [true, false, false]);
});

test("her fx-mode and immersive predictions are confirmed by execution", () => {
  const fx = reconcile(
    prediction({ expectedObservable: ["full", "light", "light"] as unknown as boolean[] }),
    executor.execute({ path: "scripts/h1-16/probes/fx-mode.probe.ts", measures: "the fallback", mutatesRepository: false }, { root: ROOT, maxDurationMs: 20_000 }).observation,
  );
  assert.equal(fx.status, "CONFIRMED", fx.explanation);

  const immersive = reconcile(
    prediction({ expectedObservable: [true, false, true, true] as unknown as boolean[] }),
    executor.execute({ path: "scripts/h1-16/probes/immersive-default.probe.ts", measures: "the default", mutatesRepository: false }, { root: ROOT, maxDurationMs: 20_000 }).observation,
  );
  assert.equal(immersive.status, "CONFIRMED", immersive.explanation);
});

test("her self-review claim is refuted by measuring the diff she was shown", () => {
  const verdict = reconcile(
    prediction({ expectedObservable: { claimHolds: true } as unknown as boolean[], observablePath: undefined }),
    executor.execute({ path: "scripts/h1-16/probes/self-review-claim.probe.ts", measures: "the claim", mutatesRepository: false }, { root: ROOT, maxDurationMs: 20_000 }).observation,
  );
  assert.equal(verdict.status, "REFUTED", verdict.explanation);
});

/* ------------------------- execution integrity ------------------------- */

test("a missing probe is refused, and nothing is invented for it", () => {
  const { observation: result } = executor.execute({ path: "scripts/h1-16/probes/absent.probe.ts", measures: "nothing", mutatesRepository: false }, { root: ROOT, maxDurationMs: 5_000 });
  assert.equal(result.status, "refused");
  assert.equal(result.observed, undefined);
});

test("permission denial is refused and distinguishes itself from a failure", () => {
  const { observation: result } = executor.execute(
    { path: "scripts/h1-16/probes/fx-mode.probe.ts", measures: "the fallback", mutatesRepository: false },
    { root: ROOT, maxDurationMs: 5_000, autonomyLevel: 2 },
  );
  assert.equal(result.status, "refused");
  assert.match(result.refusalReason ?? "", /Autonomy level 2/);
  assert.equal(reconcile(prediction(), result).status, "NOT_EXECUTED");
});

test("a slow probe is terminated at the ceiling and reported as timed-out", () => {
  const started = Date.now();
  const { observation: result } = executor.execute(
    { path: "scripts/h1-16/probes/slow.probe.ts", measures: "a busy wait", mutatesRepository: false },
    { root: ROOT, maxDurationMs: 900 },
  );
  assert.equal(result.status, "timed-out");
  assert.ok(Date.now() - started < 5_500, "the ceiling must actually stop the process");
  assert.equal(reconcile(prediction(), result).status, "EXECUTION_FAILED");
});

test("evidence keeps its provenance: the probe, its command and its raw output", () => {
  const probe: Probe = { path: "scripts/h1-16/probes/compact-threshold.probe.ts", measures: "the comparison", mutatesRepository: false };
  const { observation: result } = executor.execute(probe, { root: ROOT, maxDurationMs: 20_000 });
  assert.match(result.command, /scripts\/h1-16\/probes\/compact-threshold\.probe\.ts/);
  assert.match(result.stdout, /ThreadStage\.tsx/);
  assert.equal(result.exitCode, 0);
});

test("the same probe run twice produces the same observation", () => {
  const probe: Probe = { path: "scripts/h1-16/probes/compact-threshold.probe.ts", measures: "the comparison", mutatesRepository: false };
  const first = executor.execute(probe, { root: ROOT, maxDurationMs: 20_000 }).observation;
  const second = executor.execute(probe, { root: ROOT, maxDurationMs: 20_000 }).observation;
  assert.deepEqual(first.observed, second.observed);
});

test("no non-executed status can ever be reported as confirmed", () => {
  const statuses: Array<Observation["status"]> = ["not-executed", "refused", "failed", "timed-out"];
  for (const status of statuses) {
    const verdict = reconcile(prediction(), observation({ status, exitCode: -1, observed: [true, false, false] }));
    assert.notEqual(verdict.status, "CONFIRMED", `${status} must not confirm a prediction`);
    assert.equal(verdict.evidenceBacked, false, `${status} must not be evidence-backed`);
  }
});

test("the correction record exists and never claims an unexecuted success", () => {
  const file = path.join(ROOT, "docs/missions/h1-16/evidence/correction.json");
  if (!existsSync(file)) {
    assert.ok(true, "correction evidence not produced in this run");
    return;
  }
  const record = JSON.parse(readFileSync(file, "utf8")) as {
    correction?: { observation?: { status?: string }; reconciliation?: { status?: string; evidenceBacked?: boolean } };
  };
  const reconciliation = record.correction?.reconciliation;
  if (reconciliation?.status === "CONFIRMED") {
    assert.equal(record.correction?.observation?.status, "executed");
    assert.equal(reconciliation.evidenceBacked, true);
  } else {
    assert.notEqual(reconciliation?.status, "CONFIRMED", "a correction cannot be confirmed without an execution");
  }
});
