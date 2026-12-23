import test from "node:test";
import assert from "node:assert/strict";
import {
  describeContinuousStatus,
  isResumable,
  runContinuousExecution,
  type ContinuousLoopSnapshot,
} from "../src/core/autonomy/ContinuousExecutionLoop.ts";

test("continues bounded cycles without a new prompt and stops at completion", async () => {
  const seen: number[] = [];
  const snapshots: ContinuousLoopSnapshot[] = [];
  const result = await runContinuousExecution({
    maxCycles: 5,
    runCycle: async ({ cycle }) => {
      seen.push(cycle);
      return cycle < 3
        ? { status: "continue", detail: `step ${cycle} done` }
        : { status: "done", detail: "all steps complete" };
    },
    persist: (snapshot) => {
      snapshots.push(snapshot);
    },
  });
  assert.deepEqual(seen, [1, 2, 3]);
  assert.equal(result.status, "completed");
  assert.equal(result.cycles, 3);
  assert.equal(snapshots.at(-1)?.status, "completed");
  assert.match(result.visibleStatus, /Completed/i);
});

test("pauses on approval and sign-in wall and is resumable", async () => {
  const approval = await runContinuousExecution({
    runCycle: async () => ({ status: "paused", detail: "publish needs operator approval", reason: "approval" }),
  });
  assert.equal(approval.status, "paused");
  assert.match(approval.visibleStatus, /approval/i);
  // A paused snapshot is terminal for this run; a new explicit run decides to resume.
  assert.equal(isResumable(approval), false);

  const signIn = await runContinuousExecution({
    runCycle: async () => ({ status: "paused", detail: "Freebuff account needs the user to sign in", reason: "sign-in" }),
  });
  assert.equal(signIn.status, "paused");
  assert.match(signIn.visibleStatus, /sign-in needed/i);
});

test("stops after bounded consecutive failures and never retries forever", async () => {
  let calls = 0;
  const result = await runContinuousExecution({
    maxCycles: 50,
    maxConsecutiveFailures: 2,
    runCycle: async () => {
      calls += 1;
      return { status: "failed", detail: "provider error" };
    },
  });
  assert.equal(calls, 2);
  assert.equal(result.status, "failed");
  assert.equal(result.cycles, 2);
  assert.ok(result.finishedAt);
});

test("stops at the hard cycle limit with a visible status", async () => {
  let calls = 0;
  const result = await runContinuousExecution({
    maxCycles: 3,
    runCycle: async () => {
      calls += 1;
      return { status: "continue", detail: "more work" };
    },
  });
  assert.equal(calls, 3);
  assert.equal(result.status, "cycle-limit-reached");
  assert.equal(result.cycles, 3);
  assert.match(describeContinuousStatus(result), /cycle 3/);
});

test("persists each cycle and resumes from the saved snapshot", async () => {
  const snapshots: ContinuousLoopSnapshot[] = [];
  const first = await runContinuousExecution({
    maxCycles: 2,
    runCycle: async ({ cycle }) => ({ status: "continue", detail: `work ${cycle}` }),
    persist: (s) => {
      snapshots.push(s);
    },
  });
  assert.equal(first.status, "cycle-limit-reached");
  assert.equal(snapshots.length, 3);

  const { status: _status, ...withoutTerminal } = first;
  void _status;
  const saved = { ...withoutTerminal, status: "running" as const };
  const resumed = await runContinuousExecution({
    maxCycles: 4,
    resumeFrom: saved,
    runCycle: async ({ cycle }) => ({ status: "continue", detail: `resumed ${cycle}` }),
  });
  assert.equal(resumed.cycles, 4);
  assert.equal(resumed.history[0].detail, "work 1");
  assert.equal(resumed.history[3].detail, "resumed 4");
});

test("an exception in a cycle becomes a failed cycle, not a crash", async () => {
  const result = await runContinuousExecution({
    maxCycles: 2,
    maxConsecutiveFailures: 2,
    runCycle: async () => {
      throw new Error("boom");
    },
  });
  assert.equal(result.status, "failed");
  assert.equal(result.detail, "boom");
  assert.equal(result.history.length, 2);
});
