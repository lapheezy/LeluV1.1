import test from "node:test";
import assert from "node:assert/strict";
import { runVisualProbeSuite, runVisualRepairLoop, type VisualProbe } from "../src/core/visual/VisualRepairLoop.ts";

test("verified probe passes on first observation without calling repair", async () => {
  let repairs = 0;
  const report = await runVisualRepairLoop({
    id: "ok",
    description: "healthy control",
    expected: "control visible",
    observe: async () => ({ ok: true, evidence: "control visible" }),
    repair: async () => {
      repairs += 1;
    },
  });
  assert.equal(report.state, "verified");
  assert.equal(repairs, 0);
  assert.equal(report.attempts.length, 1);
});

test("broken probe is observed, diagnosed, repaired and verified with before/after evidence", async () => {
  let broken = true;
  const steps: string[] = [];
  const report = await runVisualRepairLoop(
    {
      id: "missing-briefing",
      description: "opening briefing missing",
      expected: "opening briefing present",
      observe: async () => ({ ok: !broken, evidence: broken ? "briefing missing" : "briefing present", data: { broken } }),
      repair: async () => {
        broken = false;
      },
    },
    { onStep: (step) => steps.push(step) },
  );
  assert.equal(report.state, "repaired");
  assert.equal(report.attempts.length, 1);
  assert.equal(report.attempts[0].before.ok, false);
  assert.equal(report.attempts[0].after?.ok, true);
  assert.match(report.attempts[0].diagnosis, /expected "opening briefing present"/);
  assert.deepEqual(steps, ["observe", "diagnose", "repair", "verify"]);
});

test("repair that does not fix the fault retries up to the limit and never claims success", async () => {
  let repairs = 0;
  const report = await runVisualRepairLoop(
    {
      id: "stuck",
      description: "control stays dead",
      expected: "control responds",
      observe: async () => ({ ok: false, evidence: "control still dead" }),
      repair: async () => {
        repairs += 1;
      },
    },
    { maxAttempts: 2 },
  );
  assert.equal(report.state, "failed");
  assert.equal(repairs, 2);
  assert.equal(report.attempts.length, 2);
  assert.equal(report.final?.ok, false);
});

test("probe without a repair path is reported blocked, not failed silently", async () => {
  const report = await runVisualRepairLoop({
    id: "no-repair",
    description: "missing service",
    expected: "calendar data",
    observe: async () => ({ ok: false, evidence: "no calendar integration" }),
  });
  assert.equal(report.state, "blocked");
  assert.equal(report.attempts.length, 1);
  assert.match(report.summary, /^blocked:/);
});

test("repair that throws is blocked and does not loop", async () => {
  let repairs = 0;
  const report = await runVisualRepairLoop(
    {
      id: "throws",
      description: "repair throws",
      expected: "fixed",
      observe: async () => ({ ok: false, evidence: "broken" }),
      repair: async () => {
        repairs += 1;
        throw new Error("repair unavailable");
      },
    },
    { maxAttempts: 3 },
  );
  assert.equal(report.state, "blocked");
  assert.equal(repairs, 1);
  assert.match(report.attempts[0].after?.evidence ?? "", /repair threw: repair unavailable/);
});

test("suite counts verified, repaired, failed and blocked probes", async () => {
  const probes: VisualProbe[] = [
    { id: "a", description: "ok", expected: "ok", observe: async () => ({ ok: true, evidence: "ok" }) },
    {
      id: "b",
      description: "repairable",
      expected: "ok",
      observe: async () => ({ ok: false, evidence: "bad" }),
      repair: async () => undefined,
      verify: async () => ({ ok: true, evidence: "fixed" }),
    },
    { id: "c", description: "blocked", expected: "ok", observe: async () => ({ ok: false, evidence: "missing" }) },
  ];
  const suite = await runVisualProbeSuite(probes);
  assert.equal(suite.passed, 2);
  assert.equal(suite.blocked, 1);
  assert.equal(suite.failed, 0);
});
