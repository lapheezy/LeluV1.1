/**
 * H1.28 — RECOVERY IS BOUNDED, AND IT ENDS SOMEWHERE SAFE
 *
 * The recovery arm is exercised through the real diagnosis stage: a failed
 * first attempt must produce a GROUNDED diagnosis (a cause quoted from the
 * failure) and one bounded retry, and the retry must be promoted only after
 * its own complete checks pass. The reasoner is a stub because what is under
 * test is the machinery around it, not a model's wording.
 */

import assert from "node:assert/strict";
import test from "node:test";

import IndependentEngineeringCycle, { type PlanStep } from "../src/core/selfdev/IndependentEngineeringCycle.ts";
import VerifiedState, { type CandidateFile, type Vault, type VerificationRecord, type WorkingCopy } from "../src/core/selfdev/VerifiedState.ts";

const digest = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, "0")}${text.length.toString(16)}`;
};

class MemoryVault implements Vault {
  private readonly objects = new Map<string, string>();
  private pointerValue: string | null = null;
  put(key: string, payload: string): void {
    const existing = this.objects.get(key);
    if (existing !== undefined && existing !== payload) throw new Error("refusing to replace proven state");
    this.objects.set(key, payload);
  }
  get(key: string): string | null {
    return this.objects.get(key) ?? null;
  }
  pointer(): string | null {
    return this.pointerValue;
  }
  setPointer(value: string): void {
    this.pointerValue = value;
  }
}

const REQUIRED = ["typecheck", "tests"];
const INITIAL: CandidateFile[] = [{ path: "src/split.ts", text: 'export function split(text: string): string[] {\n  return text.split("\\n");\n}\n' }];

const STEP: PlanStep = {
  order: 1,
  goal: "a trailing newline is not an added line",
  objective: 'In src/split.ts, make split() drop the empty element a trailing newline produces, so line counts stop inventing a line.',
  target: "src/split.ts",
  verification: "tests/line-diff.test.ts",
  done: 'lineChangeCounts("a\\nb", "a\\nb\\n") is {0,0}',
};

function verification(candidateDigest: string, runId: string, ok = true): VerificationRecord {
  return {
    candidateDigest,
    runId,
    requiredChecks: [...REQUIRED],
    checks: [
      { name: "typecheck", ok },
      { name: "tests", ok },
    ],
    startedAt: 1,
    finishedAt: 2,
  };
}

function store(): VerifiedState {
  return new VerifiedState({ vault: new MemoryVault(), digest, requiredChecks: REQUIRED });
}

test("a grounded diagnosis is accepted and its bounded retry can be promoted", async () => {
  const state = store();
  const begun = state.beginRevision({ label: "h28-recovery", files: INITIAL });
  const copy = (begun as { copy: WorkingCopy }).copy;

  // Attempt 1: the edit refers to a name that does not exist.
  const broken: CandidateFile[] = [{ path: "src/split.ts", text: 'export function split(text: string): string[] {\n  return text.split("\\n").filter(Boolean).map(normalise);\n}\n' }];
  const failure = 'typecheck: exit 2<br>src/split.ts(2,50): error TS2304: Cannot find name \'normalise\'.';
  const attempts: WorkingCopy[] = [];
  const prompts: string[] = [];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      return {
        ok: true,
        text: JSON.stringify({
          cause: "The replacement called normalise, which this file never declares or imports, so the module does not compile.",
          evidence: ["TS2304: Cannot find name 'normalise'"],
          decision: "retry",
          revisedObjective: 'In src/split.ts, drop the final empty element with a local check instead of calling normalise, so the function compiles.',
          steps: [],
          reason: "the retry uses only names the file already has",
        }),
        provider: "stub",
        model: "stub",
        durationMs: 1,
      };
    },
  });

  const diagnosis = await cycle.diagnose(
    {
      step: STEP,
      attempt: 1,
      checks: [{ name: "typecheck", ok: false, detail: "exit 2 — TS2304: Cannot find name 'normalise'" }],
      replyText: broken[0].text,
      failure,
    },
    ["src/split.ts", "tests/line-diff.test.ts"],
    [],
  );
  assert.equal(diagnosis.ok, true, diagnosis.error ?? "");
  assert.equal(diagnosis.result?.decision, "retry");
  assert.match(diagnosis.result?.revisedObjective ?? "", /local check/);
  assert.equal(prompts.length, 1, "a usable diagnosis spends no repair");
  assert.match(prompts[0], /TS2304/, "the cause is answered from the real failure");

  // The failed copy records its attempt, and it can never be promoted.
  const failed = state.recordFailure(copy, "typecheck: TS2304");
  attempts.push(failed);
  const refused = state.promoteRevision(failed, verification(state.digestOf(broken), "verify-bad"));
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /already failed 1 attempt/);
  assert.equal(state.lastKnownGood().candidate, null, "nothing was promoted from the failed attempt");

  // The retry is a fresh disposable copy of the same verified base.
  const retried = state.beginRevision({ label: "h28-recovery-retry", files: INITIAL });
  const retryCopy = (retried as { copy: WorkingCopy }).copy;
  const corrected: CandidateFile[] = [
    {
      path: "src/split.ts",
      text: 'export function split(text: string): string[] {\n  const lines = text.length > 0 ? text.split("\\n") : [];\n  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();\n  return lines;\n}\n',
    },
  ];
  const revised = state.revise(retryCopy, corrected);
  assert.equal(revised.ok, true);
  const working = (revised as { copy: WorkingCopy }).copy;
  const promoted = state.promoteRevision(working, verification(state.digestOf(corrected), "verify-retry"));
  assert.equal(promoted.ok, true, (promoted as { refusal?: string }).refusal ?? "");
  assert.equal(state.lastKnownGood().candidate?.files[0].text, corrected[0].text);
});

test("a diagnosis that is not grounded in the failure cannot authorise a retry", async () => {
  const cycle = new IndependentEngineeringCycle({
    repairs: 0,
    reason: async () => ({
      ok: true,
      text: JSON.stringify({
        cause: "The model believes the problem is a stale cache from an earlier run of the tool.",
        evidence: ["earlier run of the tool reported the same thing"],
        decision: "retry",
        revisedObjective: "Run the same change again, exactly as written, because the first attempt was probably unlucky.",
        steps: [],
        reason: "it seemed unlucky",
      }),
      provider: "stub",
      model: "stub",
      durationMs: 1,
    }),
  });
  const diagnosis = await cycle.diagnose(
    {
      step: STEP,
      attempt: 1,
      checks: [{ name: "typecheck", ok: false, detail: "exit 2 — TS2304: Cannot find name 'normalise'" }],
      replyText: "partial",
      failure: "typecheck: exit 2 — src/split.ts(2,50): error TS2304: Cannot find name 'normalise'.",
    },
    ["src/split.ts"],
    [],
  );
  assert.equal(diagnosis.ok, false);
  assert.match(diagnosis.refusals.join(" "), /not in the failure output or check results/);
});

test("a diagnosis reply that is not valid JSON spends the repair budget instead of ending the recovery arm", async () => {
  const prompts: string[] = [];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      if (prompts.length === 1) {
        return {
          ok: false,
          text: "",
          provider: "stub",
          model: "stub",
          durationMs: 1,
          error: 'structured output invalid (JSON did not parse: Expected \',\' or \'}\' after property value in JSON at position 427)',
        };
      }
      return {
        ok: true,
        text: JSON.stringify({
          cause: "The replacement dropped interior blank lines, which the probe asserts must stay.",
          evidence: ["blank lines inside the file are real lines"],
          decision: "retry",
          revisedObjective: "In plugins/lineDiff.ts, drop only the empty element a trailing newline produces and keep every interior blank line.",
          steps: [],
          reason: "only the trailing artefact moves",
        }),
        provider: "stub",
        model: "stub",
        durationMs: 1,
      };
    },
  });
  const outcome = await cycle.diagnose(
    {
      step: { ...STEP, target: "plugins/lineDiff.ts" },
      attempt: 1,
      checks: [{ name: "tests", ok: false, detail: "exit 1 — blank lines inside the file are real lines" }],
      replyText: "function split() { return text.split('\\n').filter((line) => line.length > 0); }",
      failure: "tests: exit 1 — assertion failed: blank lines inside the file are real lines (expected 1, actual 0)",
    },
    ["plugins/lineDiff.ts"],
    [],
  );
  assert.equal(prompts.length, 2, "an unparseable answer is a repair, not a dead provider");
  assert.match(prompts[1], /COULD NOT BE USED/);
  assert.match(prompts[1], /raw line break/);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.result?.decision, "retry");
  assert.match(outcome.result?.revisedObjective ?? "", /interior blank line/);
});

test("a diagnosis object followed by prose is accepted instead of being thrown away", async () => {
  const cycle = new IndependentEngineeringCycle({
    repairs: 0,
    reason: async () => ({
      ok: true,
      text:
        '{"cause":"The replacement dropped interior blank lines that the probe requires to stay.","evidence":["blank lines inside the file are real lines"],"decision":"retry","revisedObjective":"In plugins/lineDiff.ts, drop only the empty element a trailing newline produces and keep interior blank lines.","steps":[],"reason":"too broad"} Here is why: {the filter was too broad}.' ,
      provider: "stub",
      model: "stub",
      durationMs: 1,
    }),
  });
  const outcome = await cycle.diagnose(
    {
      step: { ...STEP, target: "plugins/lineDiff.ts" },
      attempt: 1,
      checks: [{ name: "tests", ok: false, detail: "exit 1 — blank lines inside the file are real lines" }],
      replyText: "x",
      failure: "tests: exit 1 — assertion failed: blank lines inside the file are real lines (expected 1, actual 0)",
    },
    ["plugins/lineDiff.ts"],
    [],
  );
  assert.equal(outcome.ok, true, outcome.error ?? "");
  assert.equal(outcome.result?.decision, "retry");
  assert.match(outcome.result?.cause ?? "", /interior blank lines/);
});

test("a refused diagnosis tells the next attempt why, not a copy of its own reply", async () => {
  const prompts: string[] = [];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      return {
        ok: true,
        text: JSON.stringify({
          cause: "A plausible but ungrounded story about a cache from an earlier run of the tool.",
          evidence: ["the cache was stale"],
          decision: "retry",
          revisedObjective: "Run the same change again exactly as written, because the cache was stale.",
          steps: [],
          reason: "",
        }),
        provider: "stub",
        model: "stub",
        durationMs: 1,
      };
    },
  });
  const outcome = await cycle.diagnose(
    {
      step: { ...STEP, target: "plugins/lineDiff.ts" },
      attempt: 1,
      checks: [{ name: "tests", ok: false, detail: "exit 1 — blank lines inside the file are real lines" }],
      replyText: "x",
      failure: "tests: exit 1 — assertion failed: blank lines inside the file are real lines (expected 1, actual 0)",
    },
    ["plugins/lineDiff.ts"],
    [],
  );
  assert.equal(outcome.ok, false);
  assert.equal(prompts.length, 2, "an ungrounded cause is a repair, not the end of the stage");
  assert.match(prompts[1], /not in the failure output or check results/);
  assert.match(prompts[1], /COPIED VERBATIM/);
  assert.doesNotMatch(prompts[1], /raw reply:/);
});

test("an unusable diagnosis is revised once, then the stage stops without touching the verified state", async () => {
  const state = store();
  const begun = state.beginRevision({ label: "unusable-diagnosis", files: INITIAL, maxAttempts: 1 });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const failed = state.recordFailure(copy, "typecheck: TS2304");
  const before = state.lastKnownGood();

  const prompts: string[] = [];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      return { ok: true, text: "I think it is probably fine, try again.", provider: "stub", model: "stub", durationMs: 1 };
    },
  });
  const diagnosis = await cycle.diagnose(
    {
      step: STEP,
      attempt: 1,
      checks: [{ name: "typecheck", ok: false, detail: "exit 2 — TS2304" }],
      replyText: "partial",
      failure: "typecheck: exit 2 — TS2304: Cannot find name 'normalise'.",
    },
    ["src/split.ts"],
    [],
  );
  assert.equal(diagnosis.ok, false);
  assert.equal(prompts.length, 2, "the repair budget is spent before the stage gives up");
  assert.match(prompts[1], /COULD NOT BE USED/);

  assert.equal(state.isExhausted(failed), true);
  const promote = state.promoteRevision(failed, verification(state.digestOf(failed.files.map((file) => ({ path: file.path, text: file.text }))), "verify-nothing"));
  assert.equal(promote.ok, false);
  assert.deepEqual(state.lastKnownGood(), before, "the verified state is exactly as it was");
});
