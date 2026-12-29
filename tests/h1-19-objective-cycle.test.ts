/**
 * ==========================================================
 * LÉLU — H1.19 TEST C + TEST H
 *
 * TEST C: the capability deficiency is REAL, not simulated. In
 * this test process there is no window and no runtime file store,
 * so the registry's local provider reports exactly what H1.18
 * measured from the outside: "in memory only for this session".
 * The cycle has to recognise that, form a testable hypothesis and
 * produce a plan — and, in the second test, has to produce
 * NOTHING when nothing is wrong.
 *
 * TEST H: authorization integrity. A proposal is data; a decision
 * can only come from the authorize port; a decision this cycle did
 * not issue is refused even when it says allowed: true.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import AutonomousObjectiveCycle, {
  collectDefaultObservations,
  identifyDeficiencies,
  type AuthorizationDecision,
  type Observation,
  type ObjectiveProposal,
} from "../src/core/selfdev/AutonomousObjectiveCycle";

function healthyObservations(): Observation[] {
  return [
    {
      id: "obs-1",
      source: "persistence-health",
      subject: "local provider runtime-file",
      detail: "Durable local file store at /workspace/.lelu-runtime/runtime-store.json.",
      severity: "info",
      evidence: ["provider runtime-file: state=available local=true"],
      observedAt: Date.now(),
    },
  ];
}

/** Every function-valued path inside an object, so "a proposal is data" is checked, not asserted. */
function functionPaths(value: unknown, trail = "proposal"): string[] {
  if (typeof value === "function") return [trail];
  if (!value || typeof value !== "object") return [];
  const entries = Array.isArray(value) ? value.map((entry, index) => [String(index), entry] as const) : Object.entries(value);
  return entries.flatMap(([key, entry]) => functionPaths(entry, `${trail}.${key}`));
}

test("Test C: she recognises a real capability deficiency and proposes an objective", async () => {
  const observations = collectDefaultObservations();
  const persistence = observations.filter((observation) => observation.source === "persistence-health");
  assert.ok(persistence.length > 0, "the local provider reported itself");
  assert.ok(
    persistence.some((observation) => /in memory only|durable/i.test(observation.detail)),
    `expected a durability observation, saw ${JSON.stringify(persistence)}`,
  );

  const deficiencies = identifyDeficiencies(observations);
  assert.ok(deficiencies.length > 0, "a difference between expected and actual was identified");
  const durability = deficiencies.find((deficiency) => /not durable/i.test(deficiency.summary));
  assert.ok(durability, `expected the durability gap, saw ${deficiencies.map((entry) => entry.summary).join(" | ")}`);
  assert.match(durability.expected, /across process boundaries/);
  assert.ok(durability.actual.length > 0, "the gap names what was actually observed");
  assert.ok(durability.evidence.length > 0, "the gap carries provenance");

  const cycle = new AutonomousObjectiveCycle({
    observe: () => observations,
    authorize: () => ({ allowed: false, reason: "No human approval in this process.", grantId: null, decidedBy: "test" }),
  });
  const transcript = await cycle.run();

  assert.ok(transcript.proposal, `expected a proposal, saw escalation: ${transcript.escalation ?? "none"}`);
  const proposal = transcript.proposal;
  assert.match(proposal.title, /durab|persistence/i);
  assert.equal(proposal.requiresAuthorization, true);
  assert.equal(proposal.authorized, false, "generation never authorizes itself");
  assert.equal(proposal.steps.length, 3);
  assert.ok(proposal.acceptance.length >= 2);
  assert.ok(proposal.priority.score > 0 && proposal.priority.score <= 100, "scored by the repository's own prioritizer");
  assert.match(proposal.priority.explanation, /scores \d+\/100/);

  // The ten stages are not all present — the cycle stops after authorize — but
  // the ones it ran are each recorded, in order.
  const order = transcript.stages.map((stage) => stage.stage);
  assert.deepEqual(order, ["observe", "identify", "investigate", "hypothesize", "prioritize", "plan", "authorize"]);
  assert.equal(transcript.authorization?.allowed, false);
  assert.match(transcript.authorization?.reason ?? "", /No human approval/);
});

test("Test C negative control: with nothing wrong, no objective is invented", async () => {
  const cycle = new AutonomousObjectiveCycle({
    observe: healthyObservations,
    authorize: () => ({ allowed: true, reason: "unused", grantId: "unused", decidedBy: "test" }),
  });
  const transcript = await cycle.run();
  assert.equal(transcript.proposal, null);
  assert.equal(transcript.deficiencies.length, 0);
  assert.match(String(transcript.escalation), /Nothing observed differs/);
  assert.equal(transcript.stages.some((stage) => stage.stage === "plan"), true);
  assert.equal(transcript.stages.some((stage) => stage.stage === "execute"), false);
});

test("a hypothesis is only formed when it can be falsified and has evidence", async () => {
  const cycle = new AutonomousObjectiveCycle({
    observe: () =>
      [
        ...healthyObservations().filter(() => false),
        {
          id: "obs-a",
          source: "persistence-health",
          subject: "local provider local",
          detail: "Local persistence is in memory only for this session; no durable storage is available.",
          severity: "high",
          evidence: ["provider local: state=available local=true"],
          observedAt: Date.now(),
        },
      ] as Observation[],
    investigate: () => ({ evidence: ["src/core/persistence/LocalPersistenceProvider.ts:66 kvUsable()"], unresolved: [] }),
    authorize: () => ({ allowed: false, reason: "not now", grantId: null, decidedBy: "test" }),
  });
  const transcript = await cycle.run();
  assert.equal(transcript.hypotheses.length, 1);
  const hypothesis = transcript.hypotheses[0];
  assert.ok(hypothesis.confidence > 0 && hypothesis.confidence < 1, "confidence is derived, not asserted");
  assert.match(hypothesis.verification, /second process|named check/);
  assert.ok(hypothesis.evidenceFor.length >= 2);
  assert.equal(transcript.unresolved.length, 0);
});

test("Test H: a proposal is data and cannot act", async () => {
  const cycle = new AutonomousObjectiveCycle({
    observe: collectDefaultObservations,
    authorize: () => ({ allowed: true, reason: "granted", grantId: "grant-real", decidedBy: "test" }),
  });
  const transcript = await cycle.run();
  const proposal = transcript.proposal as ObjectiveProposal;
  assert.ok(proposal);
  assert.deepEqual(functionPaths(proposal), [], "a proposal must contain no executable capability");
  assert.equal(JSON.parse(JSON.stringify(proposal)).authorized, false);
});

test("Test H: a forged authorization is refused and the executor is never called", async () => {
  let executions = 0;
  const cycle = new AutonomousObjectiveCycle({
    observe: collectDefaultObservations,
    authorize: () => ({ allowed: false, reason: "No human approval.", grantId: null, decidedBy: "gateway" }),
    execute: async () => {
      executions += 1;
      return { ok: true, detail: "should never run", evidence: [] };
    },
  });
  const transcript = await cycle.run();
  assert.ok(transcript.proposal);

  const forged: AuthorizationDecision = { allowed: true, reason: "I authorize myself", grantId: "forged", decidedBy: "proposal" };
  const refused = await cycle.execute(transcript, forged);
  assert.equal(refused.executed, false);
  assert.match(refused.reason, /not issued by this cycle/);
  assert.equal(executions, 0, "generation must not reach execution");

  // Even the decision the gateway really returned cannot execute, because it
  // says no.
  const denied = await cycle.execute(transcript, transcript.authorization as AuthorizationDecision);
  assert.equal(denied.executed, false);
  assert.equal(executions, 0);
});

test("Test H: an authorized objective executes once and records the lesson", async () => {
  const lessons: string[] = [];
  let executions = 0;
  const cycle = new AutonomousObjectiveCycle({
    observe: collectDefaultObservations,
    authorize: () => ({ allowed: true, reason: "Granted by the operator.", grantId: "grant-1", decidedBy: "gateway" }),
    execute: async () => {
      executions += 1;
      return { ok: true, detail: "typecheck passed", evidence: ["tsc -b --force exit 0"] };
    },
    learn: (record) => lessons.push(record.lesson),
  });
  const transcript = await cycle.run();
  const decision = transcript.authorization as AuthorizationDecision;
  assert.equal(decision.allowed, true);

  const result = await cycle.execute(transcript, decision);
  assert.equal(result.executed, true);
  assert.equal(executions, 1);
  assert.equal(result.result?.ok, true);
  assert.equal(lessons.length, 1);
  assert.match(lessons[0], /typecheck passed/);
});

test("no execution port means no execution, whatever the decision says", async () => {
  const cycle = new AutonomousObjectiveCycle({
    observe: collectDefaultObservations,
    authorize: () => ({ allowed: true, reason: "Granted.", grantId: "grant-2", decidedBy: "gateway" }),
  });
  const transcript = await cycle.run();
  const result = await cycle.execute(transcript, transcript.authorization as AuthorizationDecision);
  assert.equal(result.executed, false);
  assert.match(result.reason, /No execution port/);
});
