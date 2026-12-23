/**
 * H1.21 — the rules that stop "autonomous discovery" from being a story.
 *
 * These are the validators that sit between her reasoning and the work:
 * a candidate built on an invented fact is refused, a chosen candidate that
 * does not exist is refused, unselected candidates need reasons, and a
 * learning claim must cite a lesson that is really in the journal.
 *
 * The reasoner is a stub here on purpose: what is under test is what the
 * module ACCEPTS, not what a particular model happens to say.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  parseDecomposition,
  parseDiagnosis,
  parseDiscovery,
  scoreCandidate,
  type DiscoveryContext,
  type Lesson,
} from "../src/core/selfdev/IndependentEngineeringCycle.ts";

const context: DiscoveryContext = {
  mission: "H1.21",
  evidence: ["tests-batch: test batch (8 files): exit 1 — 1 failing", "typecheck: exit 0 at abc12345 (run)"],
  inventory: ["src/core/selfdev/DevelopmentJournal.ts", "tests/h1-21-independent-cycle.test.ts"],
  lessons: [],
  completedObjectives: [],
};

const lesson: Lesson = {
  id: "lesson-123",
  kind: "lesson",
  title: "A line-addressed edit is safer than a remembered anchor",
  detail: "Three attempts failed on an anchor written from memory.",
  verified: true,
  at: Date.now(),
};

function candidate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "Fix the failing batch test",
    defect: "The batch reports one failing test at the recorded revision.",
    evidence: ["tests-batch: test batch (8 files): exit 1 — 1 failing"],
    impact: 8,
    urgency: 6,
    feasibility: 9,
    dependencies: [],
    risk: "low",
    why: "A failing check means the runtime is not what the tests claim.",
    ...overrides,
  };
}

test("a candidate citing a line that is not in the bundle is refused", () => {
  const outcome = parseDiscovery(
    {
      candidates: [candidate({ evidence: ["tests-batch: 41 failures in a suite that never ran"] }), candidate({ title: "Second", impact: 1 })],
      selected: "Second",
      rejected: [{ title: "Fix the failing batch test", reason: "cited nothing real" }],
    },
    context,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.refusals.join(" "), /not in the evidence bundle/);
});

test("a selection that is not one of the validated candidates is refused", () => {
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Something nobody proposed",
      rejected: [{ title: "Fix the failing batch test", reason: "x" }, { title: "Second", reason: "y" }],
    },
    context,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /not one of the candidates/);
});

test("an unselected candidate without a rejection reason is refused", () => {
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [],
    },
    context,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /no rejection reason/);
});

test("a valid discovery keeps every rejected objective and its reason", () => {
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second, less urgent", impact: 2, urgency: 2, feasibility: 5 })],
      selected: "Fix the failing batch test",
      selectionReason: "The only candidate with a measured failing check behind it.",
      rejected: [{ title: "Second, less urgent", reason: "Nothing measured supports it yet." }],
      lessonsUsed: [],
      lessonsInfluence: "",
      investigationTargets: ["src/core/selfdev/DevelopmentJournal.ts", "src/does-not-exist.ts"],
    },
    context,
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.result?.rejected.length, 1);
  assert.equal(outcome.result?.selectionRank, 1);
  // A target outside the real inventory is dropped rather than investigated.
  assert.deepEqual(outcome.result?.investigationTargets, ["src/core/selfdev/DevelopmentJournal.ts"]);
});

test("with lessons in the journal, a discovery that cites none is refused", () => {
  const withLessons: DiscoveryContext = { ...context, lessons: [lesson] };
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact" }],
      lessonsUsed: [],
      lessonsInfluence: "",
    },
    withLessons,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /none was named/);
});

test("a lesson id that is not in the journal is refused", () => {
  const withLessons: DiscoveryContext = { ...context, lessons: [lesson] };
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact" }],
      lessonsUsed: ["lesson-imaginary"],
      lessonsInfluence: "it changed nothing, really",
    },
    withLessons,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /not in this journal/);
});

test("a real lesson citation is accepted and kept with the decision", () => {
  const withLessons: DiscoveryContext = { ...context, lessons: [lesson] };
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact" }],
      lessonsUsed: [lesson.id],
      lessonsInfluence: "The prior anchor failure is why this candidate names a line range.",
      investigationTargets: ["src/core/selfdev/DevelopmentJournal.ts"],
    },
    withLessons,
  );
  assert.equal(outcome.ok, true);
  assert.deepEqual(outcome.result?.lessonsUsed, [lesson.id]);
  assert.match(outcome.result?.lessonsInfluence ?? "", /line range/);
});

test("her own scores decide the ranking, and dependencies cost points", () => {
  const strong = scoreCandidate({ impact: 9, urgency: 9, feasibility: 9, dependencies: [] });
  const weak = scoreCandidate({ impact: 9, urgency: 9, feasibility: 9, dependencies: ["a", "b"] });
  assert.ok(strong > weak);
  assert.equal(scoreCandidate({ impact: 0, urgency: 0, feasibility: 0, dependencies: [] }), 0);
});

test("a plan step that nobody could execute is refused", () => {
  const outcome = parseDecomposition(
    { approach: "Read the file and correct the condition.", steps: [{ goal: "fix it", objective: "fix it", verification: "", done: "" }] },
    context.inventory,
    [],
  );
  assert.equal(outcome.ok, false);
  assert.ok(outcome.refusals.some((line) => /too short/.test(line)));
});

test("a valid plan keeps the order, the target and the acceptance criterion", () => {
  const outcome = parseDecomposition(
    {
      approach: "Make durability answer for the write that happened, not for a write nobody attempted.",
      hypothesis: "lastPersist.ok starts false, so durable can never be true before a write.",
      steps: [
        {
          goal: "durability() reports the provider's durability before the first write",
          objective: "In src/core/selfdev/DevelopmentJournal.ts change durability() so that before any write it reports the serving provider's durability instead of treating an unattempted write as a failed one.",
          target: "src/core/selfdev/DevelopmentJournal.ts",
          verification: "tests/h1-21-independent-cycle.test.ts",
          done: "A fresh process reports durable=true from a durable provider before recording anything.",
        },
      ],
      risks: ["reporting durable while a write might still fail"],
      lessonsApplied: [],
    },
    context.inventory,
    [],
  );
  assert.equal(outcome.ok, true);
  assert.equal(outcome.result?.steps.length, 1);
  assert.equal(outcome.result?.steps[0].target, "src/core/selfdev/DevelopmentJournal.ts");
});

test("a diagnosis must name a cause and choose one of the three decisions", () => {
  const missing = parseDiagnosis({ cause: "", decision: "retry" }, context.inventory, []);
  assert.equal(missing.ok, false);
  const invalid = parseDiagnosis({ cause: "the edit applied to the wrong line", decision: "maybe" }, context.inventory, []);
  assert.equal(invalid.ok, false);
  const retry = parseDiagnosis(
    {
      cause: "The objective described the behaviour but not the line, so the edit was written against a remembered anchor.",
      decision: "retry",
      revisedObjective: "In src/core/selfdev/DevelopmentJournal.ts, replace the line `durable = serving?.durable === true && this.lastPersist.ok;` with a form that treats an unattempted write as neutral.",
    },
    context.inventory,
    [],
  );
  assert.equal(retry.ok, true);
  assert.equal(retry.result?.decision, "retry");
});

test("a refused discovery spends the repair budget and quotes the refusal back", async () => {
  const { default: IndependentEngineeringCycle } = await import("../src/core/selfdev/IndependentEngineeringCycle.ts");
  const prompts: string[] = [];
  const replies = [
    JSON.stringify({
      candidates: [
        candidate({ evidence: ["lesson-123"] }),
        candidate({ title: "Second", evidence: ["lesson-123"] }),
      ],
      selected: "Second",
      rejected: [{ title: "Fix the failing batch test", reason: "cited a lesson id where an evidence line was required" }],
      lessonsUsed: [],
    }),
    JSON.stringify({
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact, so it waits" }],
      lessonsUsed: [],
      investigationTargets: ["src/core/selfdev/DevelopmentJournal.ts"],
    }),
  ];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      return {
        ok: true,
        text: replies[Math.min(prompts.length - 1, replies.length - 1)],
        provider: "stub",
        model: "stub",
        durationMs: 1,
      };
    },
  });
  const outcome = await cycle.discover(context);
  assert.equal(prompts.length, 2, "the refused first reply must be revised, not accepted as the end of the stage");
  assert.equal(outcome.ok, true);
  assert.equal(outcome.result?.selected.title, "Fix the failing batch test");
  assert.match(prompts[1], /COULD NOT BE USED/);
  assert.match(prompts[1], /not in the evidence bundle/);
  assert.match(prompts[1], /A lesson id in brackets is not an evidence line/);
});

test("evidence is cited by id and resolved to its real line; a journal lesson id is refused", () => {
  const uuidLesson: Lesson = { ...lesson, id: "5222e720-e1ef-4ced-bbe9-f807b9dcbdc3" };
  const withLessons: DiscoveryContext = { ...context, lessons: [uuidLesson] };
  const refused = parseDiscovery(
    {
      candidates: [candidate({ evidence: [uuidLesson.id] }), candidate({ title: "Second", evidence: ["E1"] })],
      selected: "Second",
      rejected: [{ title: "Fix the failing batch test", reason: "cited a lesson id where an evidence id was required" }],
      lessonsUsed: [uuidLesson.id],
      lessonsInfluence: "the lesson is what taught the id form",
      investigationTargets: ["src/core/selfdev/DevelopmentJournal.ts"],
    },
    withLessons,
  );
  assert.equal(refused.ok, false);
  assert.match(refused.refusals.join(" "), /cites the journal lesson id/);

  const accepted = parseDiscovery(
    {
      candidates: [candidate({ evidence: ["E1"] }), candidate({ title: "Second", evidence: ["E2"] })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact" }],
      lessonsUsed: [uuidLesson.id],
      lessonsInfluence: "the lesson is what taught the id form",
      investigationTargets: ["src/core/selfdev/DevelopmentJournal.ts"],
    },
    withLessons,
  );
  assert.equal(accepted.ok, true);
  assert.equal(
    accepted.result?.candidates.find((entry) => entry.title === "Fix the failing batch test")?.evidence[0],
    context.evidence[0],
    "the id is stored as the real evidence line, not as the id",
  );
});

test("a discovery that names no real investigation target is refused", () => {
  const outcome = parseDiscovery(
    {
      candidates: [candidate(), candidate({ title: "Second", impact: 1 })],
      selected: "Fix the failing batch test",
      rejected: [{ title: "Second", reason: "lower impact" }],
      investigationTargets: ["src/invented/nowhere.ts"],
    },
    context,
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /investigation target/);
});

test("a plan that repeats itself or does not name its target is refused", () => {
  const objective =
    "In src/core/selfdev/DevelopmentJournal.ts change durability() so an unattempted write is neutral rather than failed.";
  const repeated = parseDecomposition(
    {
      approach: "Make durability answer for writes that actually happened.",
      steps: [
        { goal: "a", objective, target: "src/core/selfdev/DevelopmentJournal.ts", verification: "tests/x.test.ts", done: "durable is true" },
        { goal: "b", objective, target: "src/core/selfdev/DevelopmentJournal.ts", verification: "tests/x.test.ts", done: "durable is true" },
      ],
    },
    context.inventory,
    [],
  );
  assert.equal(repeated.ok, true);
  assert.equal(repeated.result?.steps.length, 1, "the repeated step must be dropped, not executed twice");
  assert.ok(repeated.refusals.some((line) => /repeats an earlier step/.test(line)));

  const unanchored = parseDecomposition(
    {
      approach: "Make durability answer for writes that actually happened.",
      steps: [
        {
          goal: "a",
          objective: "Change the durability method so an unattempted write is neutral rather than failed.",
          target: "src/core/selfdev/DevelopmentJournal.ts",
          verification: "tests/x.test.ts",
          done: "durable is true",
        },
      ],
    },
    context.inventory,
    [],
  );
  assert.equal(unanchored.ok, false);
  assert.ok(unanchored.refusals.some((line) => /does not name its target/.test(line)));
});

test("a refused diagnosis spends the repair budget and quotes the failure back", async () => {
  const { default: IndependentEngineeringCycle } = await import("../src/core/selfdev/IndependentEngineeringCycle.ts");
  const prompts: string[] = [];
  const replies = [
    "The anchor was probably wrong, so the edit failed. I would move it.",
    JSON.stringify({
      cause: "The change used investigationTargets before its declaration, so the file did not parse.",
      evidence: ["TS2448: Block-scoped variable used before its declaration"],
      decision: "retry",
      revisedObjective:
        "In src/core/selfdev/IndependentEngineeringCycle.ts, add the guard after the investigationTargets declaration so the name is in scope.",
      steps: [],
      reason: "the guard moves below its declaration",
    }),
  ];
  const cycle = new IndependentEngineeringCycle({
    repairs: 1,
    reason: async (request) => {
      prompts.push(request.prompt);
      return { ok: true, text: replies[Math.min(prompts.length - 1, replies.length - 1)], provider: "stub", model: "stub", durationMs: 1 };
    },
  });
  const outcome = await cycle.diagnose(
    {
      step: {
        order: 1,
        goal: "guard discovery",
        objective:
          "Add the guard to parseDiscovery in src/core/selfdev/IndependentEngineeringCycle.ts after the declaration.",
        target: "src/core/selfdev/IndependentEngineeringCycle.ts",
        verification: "tests/h1-21-independent-cycle.test.ts",
        done: "the guard runs",
      },
      attempt: 1,
      checks: [{ name: "syntax", ok: false, detail: "exit 1 — TS2448" }],
      replyText: "partial reply",
      failure: "syntax: exit 1 — TS2448: Block-scoped variable used before its declaration",
    },
    context.inventory,
    [],
  );
  assert.equal(prompts.length, 2, "an unusable diagnosis must be revised, not end the recovery stage");
  assert.equal(outcome.ok, true);
  assert.equal(outcome.result?.decision, "retry");
  assert.match(prompts[1], /COULD NOT BE USED/);
  assert.match(prompts[1], /ONE JSON object/);
});
