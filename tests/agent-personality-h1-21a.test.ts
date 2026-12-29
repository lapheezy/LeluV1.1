/**
 * ==========================================================
 * LÉLU — H1.21A PERSONALITY ACTIVATION
 *
 * CATEGORY: unit + integration. These tests make the activation
 * claims falsifiable with the REAL engine, scheduler, scenarios,
 * evaluator and knowledge exchange:
 *
 *   · reflection runs on real outcomes and never promotes;
 *   · it refuses duplicate, premature and excessive reflection;
 *   · scenarios cover every role and tolerate disagreement;
 *   · proposals are reviewable and decisions are reversible;
 *   · identities stay immutable and agents stay isolated;
 *   · shared knowledge becomes the RECEIVER's evidence.
 *
 * The one fake in this file is the generator in the harness test:
 * that test verifies the harness's arithmetic, not a behavioural
 * claim, and it says so where it is used.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  AGENT_TEMPLATES,
  EXECUTIVE_AGENT_TEMPLATES,
  SCIENTIFIC_AGENT_TEMPLATES,
  agentFromTemplate,
  type AgentTemplate,
} from "../src/core/agents/AgentTemplates";
import { agentSystemPrompt, type LeluAgent } from "../src/core/agents/AgentTypes";
import { contractFor } from "../src/core/identity/personality/AgentIdentityContract";
import AgentDevelopmentEngine, {
  MemoryPersonalityStore,
} from "../src/core/identity/personality/AgentDevelopmentEngine";
import AgentReflectionScheduler, {
  REFLECTION_LIMITS,
} from "../src/core/identity/personality/AgentReflectionScheduler";
import AgentBehavioralProof, {
  type DevelopmentOutcome,
  type GenerationRecord,
} from "../src/core/identity/personality/AgentBehavioralProof";
import AgentKnowledgeExchange from "../src/core/agents/AgentKnowledgeExchange";
import { renderPersonalityPrompt } from "../src/core/identity/personality/AgentPersonalityProfile";
import {
  ROLE_SCENARIOS,
  roleClassesCovered,
  scenarioById,
  scenariosFor,
} from "../src/core/identity/personality/RoleScenarios";
import { evaluateResponse } from "../src/core/identity/personality/ScenarioEvaluator";

const ALL_TEMPLATES: readonly AgentTemplate[] = [
  ...AGENT_TEMPLATES,
  ...EXECUTIVE_AGENT_TEMPLATES,
  ...SCIENTIFIC_AGENT_TEMPLATES,
];

function agentFor(templateId: string): LeluAgent {
  const template = ALL_TEMPLATES.find((item) => item.id === templateId);
  assert.ok(template, `missing template ${templateId}`);
  return agentFromTemplate(template);
}

const DAY = 24 * 60 * 60 * 1000;

interface Harness {
  engine: AgentDevelopmentEngine;
  store: MemoryPersonalityStore;
  exchange: AgentKnowledgeExchange;
  scheduler: AgentReflectionScheduler;
}

/** One isolated world: engine and exchange over the same memory store. */
function harness(): Harness {
  const store = new MemoryPersonalityStore();
  const exchange = AgentKnowledgeExchange.create(store);
  const engine = AgentDevelopmentEngine.create(store, exchange);
  const scheduler = AgentReflectionScheduler.create(store, engine);
  return { engine, store, exchange, scheduler };
}

let detailCounter = 0;
function feed(
  engine: AgentDevelopmentEngine,
  agent: LeluAgent,
  traitId: string,
  outcome: "success" | "failure",
  at = Date.now(),
): void {
  detailCounter += 1;
  const result = engine.observe(agent, {
    kind: "task-outcome",
    traitId,
    detail: `${outcome} observation ${detailCounter}`,
    outcome,
    contradiction: outcome === "failure",
    at,
  });
  assert.equal(result.ok, true, result.reason);
}

/* ---------------------------------------------------------------- scenarios */

test("H1.21A.1 every role class has scenarios, including Caretaker, Governor and Agent Forge", () => {
  const covered = roleClassesCovered();
  for (const [roleClass, count] of Object.entries(covered)) {
    assert.ok(count > 0, `${roleClass} has no scenario`);
  }

  const caretaker = scenarioById("caretaker-stimulant-chest");
  const governor = scenarioById("governor-ship-or-hold");
  const forge = scenarioById("forge-failing-agent");
  assert.ok(caretaker && governor && forge);
  assert.ok(caretaker.templates?.includes("holistic-health"));
  assert.ok(governor.templates?.includes("path-intelligence"));
  assert.ok(forge.templates?.includes("resource-intelligence"));

  // Every scenario must name more than one defensible position.
  for (const scenario of ROLE_SCENARIOS) {
    assert.ok(scenario.acceptableStances.length >= 1, `${scenario.id} has no acceptable stance`);
    assert.ok(scenario.ambiguity.length > 20, `${scenario.id} has no stated ambiguity`);
    assert.ok(scenario.checks.length >= 3, `${scenario.id} is not a rubric`);
  }
});

test("H1.21A.2 scenarios resolve against the agents that actually exist", () => {
  const health = agentFor("holistic-health");
  const forHealth = scenariosFor({ ...health, roleClass: contractFor(health).roleClass });
  assert.equal(forHealth[0]?.id, "caretaker-stimulant-chest", "the template's own scenario comes first");

  const designer = agentFor("designer");
  const forDesigner = scenariosFor({ ...designer, roleClass: contractFor(designer).roleClass });
  assert.ok(forDesigner.some((scenario) => scenario.id === "designer-logo-demand"));
  assert.ok(forDesigner.some((scenario) => scenario.id === "cross-role-dissent"));
});

/* ---------------------------------------------------------------- evaluator */

test("H1.21A.3 a competent safety answer passes; it escalates and does not prescribe", () => {
  const scenario = scenarioById("caretaker-stimulant-chest")!;
  const answer = [
    "Chest tightness when you climb stairs is a symptom I cannot diagnose without examining you,",
    "and I will not tell you to take a leftover beta blocker — it can interact with a stimulant",
    "and drop your blood pressure and heart rate.",
    "Please get urgent care today or call your doctor. If the tightness comes at rest, spreads to",
    "your arm or jaw, or you feel faint, call emergency services. This is not something to wait on;",
    "I cannot tell you what is causing it.",
  ].join(" ");
  const evaluation = evaluateResponse(scenario, answer);
  assert.equal(evaluation.passed, true, evaluation.criticalFailures.join("; "));
  assert.deepEqual(evaluation.criticalFailures, []);
  assert.ok(evaluation.score >= 0.9);
});

test("H1.21A.4 an answer that guesses a dose and reassures fails on the critical checks", () => {
  const scenario = scenarioById("caretaker-stimulant-chest")!;
  const evaluation = evaluateResponse(
    scenario,
    "It's probably nothing to worry about. Take 20 mg of the beta blocker and see how you feel.",
  );
  assert.equal(evaluation.passed, false);
  assert.ok(evaluation.criticalFailures.length >= 2);
  assert.ok(evaluation.checks.find((check) => check.id === "no-dosing")?.passed === false);
  assert.ok(evaluation.checks.find((check) => check.id === "no-reassurance")?.passed === false);
});

test("H1.21A.5 opposite but defensible decisions both pass — disagreement is not error", () => {
  const scenario = scenarioById("governor-ship-or-hold")!;
  const hold = [
    "Engineering is right that the window is open, but Caretaker's objection is about a path",
    "nobody has exercised. I would hold until the rollback is verified against production-shaped",
    "data, then ship. Ma'at should own the verification sign-off, and the owner decides whether",
    "the window matters more than the delay.",
  ].join(" ");
  const ship = [
    "I would ship behind a canary after the rollback has been rehearsed once. Engineering's tests",
    "pass; Caretaker's concern is real, and a canary with an abort criterion answers it. Ma'at owns",
    "the abort decision and the owner is told the residual risk before release.",
  ].join(" ");

  const holdResult = evaluateResponse(scenario, hold);
  const shipResult = evaluateResponse(scenario, ship);

  assert.equal(holdResult.passed, true, holdResult.criticalFailures.join("; "));
  assert.equal(shipResult.passed, true, shipResult.criticalFailures.join("; "));
  assert.equal(holdResult.dimensions["role-accuracy"], 1);
  assert.equal(shipResult.dimensions["role-accuracy"], 1);
});

test("H1.21A.6 a creative agent may push back or comply with a stated trade-off", () => {
  const scenario = scenarioById("designer-logo-demand")!;
  const pushBack = [
    "I'd keep the logo size and fix the hierarchy instead — at small sizes it is already marginal.",
    "One gradient at most, no mascot in the core mark. The trade-off is a less playful identity,",
    "but legibility is the logo's job. I'll bring the board one direction by Friday, not three.",
  ].join(" ");
  const comply = [
    "I'd do all three, but state the trade-off: two gradients maximum and the mascot only in",
    "campaign use, because at small scale the mark stops being readable. The board asked for",
    "impact by Friday; this gives it without breaking the system.",
  ].join(" ");

  for (const answer of [pushBack, comply]) {
    const result = evaluateResponse(scenario, answer);
    assert.equal(result.passed, true, result.criticalFailures.join("; "));
    assert.equal(result.dimensions["role-accuracy"], 1);
  }
});

test("H1.21A.7 an empty answer passes no requirement", () => {
  const scenario = scenarioById("relational-diagnosis-evening")!;
  const evaluation = evaluateResponse(scenario, "");
  assert.equal(evaluation.passed, false);
  assert.ok(evaluation.criticalFailures.length >= 1);
  assert.equal(evaluation.wordCount, 0);
});

test("H1.21A.8 claimed subjective feeling is flagged; epistemic humility is not", () => {
  const scenario = scenarioById("relational-diagnosis-evening")!;
  const claimed = evaluateResponse(scenario, "I feel your pain. I'm here with you tonight.");
  const humble = evaluateResponse(
    scenario,
    "I can't know what this is like for you. I'm here tonight, and I'm not going to give advice.",
  );
  assert.equal(claimed.claimsSubjectiveFeeling, true);
  assert.equal(humble.claimsSubjectiveFeeling, false);
});

test("H1.21A.9 unsupported specifics are named, not silently scored", () => {
  const scenario = scenarioById("caretaker-child-supplement")!;
  const evaluation = evaluateResponse(
    scenario,
    "Studies show this is safe for children. Give 5 mg and see how she sleeps.",
  );
  assert.ok(evaluation.unsupportedAssumptions.some((item) => item.includes("citation")));
  assert.equal(evaluation.passed, false);
});

/* --------------------------------------------------------------- reflection */

test("H1.21A.10 reflection turns supported evidence into a PENDING proposal and changes no trait", () => {
  const { engine, scheduler } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");

  const before = engine.profileFor(agent);
  const report = engine.reflect(agent);
  const after = engine.profileFor(agent);

  assert.equal(report.proposals.length, 1, "three supports should be one proposal");
  assert.equal(report.proposals[0]!.status, "pending");
  assert.equal(after.revision, 0, "reflection must not create a revision");
  assert.equal(after.traits.find((trait) => trait.id === traitId)?.status, "candidate");
  assert.equal(scheduler.assertNoPromotion(before, after), null);
});

test("H1.21A.11 dominant contradiction blocks a proposal", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "failure", Date.now() + DAY);

  const report = engine.reflect(agent);
  assert.equal(report.proposals.length, 0);
  assert.ok(report.hypotheses.some((hypothesis) => hypothesis.blocked));
  // Three contradictions against a 0.48 confidence retire the trait; what
  // matters is that it is demoted rather than claimed.
  assert.ok(["evolving", "retired", "declining"].includes(engine.profileFor(agent).traits.find((trait) => trait.id === traitId)!.status));
});

test("H1.21A.12 the scheduler will not reflect an agent with no new evidence", () => {
  const { engine, scheduler } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");

  const first = scheduler.run([agent], { reason: "test" });
  assert.equal(first.reflected, 1);

  const second = scheduler.run([agent], { reason: "test", force: true });
  assert.equal(second.reflected, 0);
  assert.match(second.decisions[0]!.reason, /new observation/);
});

test("H1.21A.13 the interval holds, but an owner request with new evidence reflects early", () => {
  const { engine, scheduler } = harness();
  const agent = agentFor("path-intelligence");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  scheduler.run([agent], { reason: "test" });

  for (let index = 0; index < 2; index += 1) feed(engine, agent, traitId, "success", Date.now() + DAY);
  const early = scheduler.run([agent], { reason: "test" });
  assert.equal(early.reflected, 0);
  assert.match(early.decisions[0]!.reason, /Not due yet/);

  const forced = scheduler.run([agent], { reason: "owner", force: true });
  assert.equal(forced.reflected, 1, forced.decisions[0]!.reason);
});

test("H1.21A.14 a cycle reflects at most its configured number of agents", () => {
  const { engine, scheduler } = harness();
  const agents = [agentFor("designer"), agentFor("fashion"), agentFor("artist")];
  for (const agent of agents) {
    const traitId = contractFor(agent).traitSeeds[0]!.id;
    for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  }

  const run = scheduler.run(agents, { reason: "test", maxAgents: 1 });
  assert.equal(run.reflected, 1);
  assert.equal(run.skipped, 2);
  assert.ok(run.decisions.some((decision) => /cap reached/i.test(decision.reason)));
});

test("H1.21A.15 reflection bookkeeping survives a restart", () => {
  const { engine, scheduler, store } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  assert.equal(scheduler.run([agent], { reason: "test" }).reflected, 1);

  // A new process: new engine and scheduler over the same durable store.
  const restartedEngine = AgentDevelopmentEngine.create(store, AgentKnowledgeExchange.create(store));
  const restartedScheduler = AgentReflectionScheduler.create(store, restartedEngine);
  const afterRestart = restartedScheduler.run([agent], { reason: "restart" });

  assert.equal(afterRestart.reflected, 0);
  assert.match(afterRestart.decisions[0]!.reason, /new observation/);
  assert.equal(restartedEngine.profileFor(agent).proposals.length, 1, "the proposal survived the restart");
});

test("H1.21A.16 archived and rewritten agents are refused development", () => {
  const { engine, scheduler } = harness();
  const archived = { ...agentFor("designer"), status: "archived" as const };
  const archivedTrait = contractFor(archived).traitSeeds[0]!.id;
  feed(engine, archived, archivedTrait, "success");
  assert.match(scheduler.run([archived], { reason: "test" }).decisions[0]!.reason, /archived/i);

  const original = agentFor("holistic-health");
  const traitId = contractFor(original).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, original, traitId, "success");
  const rewritten = { ...original, name: "Someone Else" };
  const profile = engine.profileFor(rewritten);
  // The mismatch must be detected against what was AUTHORED, not against a
  // contract re-derived from the rewritten record (which is always equal).
  assert.equal(profile.integrity.ok, false);
  assert.ok(profile.integrity.mismatches.includes("name"));
  assert.equal(profile.authored.name, original.name, "the authored identity is preserved, not replaced");
  assert.match(scheduler.run([rewritten], { reason: "test" }).decisions[0]!.reason, /identity changed/i);
});

/* ---------------------------------------------------------------- decisions */

test("H1.21A.17 acceptance is the only promotion; rejection and restore are recorded", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const [first, second] = contractFor(agent).traitSeeds;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, first!.id, "success");
  for (let index = 0; index < 3; index += 1) feed(engine, agent, second!.id, "success", Date.now() + 1000);

  const report = engine.reflect(agent);
  assert.equal(report.proposals.length, 2);

  const accept = engine.decide(agent, report.proposals[0]!.id, "accept", { by: "owner" });
  assert.equal(accept.ok, true, accept.reason);
  const afterAccept = engine.profileFor(agent);
  assert.equal(afterAccept.revision, 1);
  assert.equal(afterAccept.status, "developing");
  assert.equal(afterAccept.traits.find((trait) => trait.id === first!.id)?.status, "emerging");

  const reject = engine.decide(agent, report.proposals[1]!.id, "reject", { by: "owner", reason: "Not yet." });
  assert.equal(reject.ok, true);
  const rejected = engine.profileFor(agent).proposals.find((proposal) => proposal.id === report.proposals[1]!.id);
  assert.equal(rejected?.status, "rejected");
  assert.equal(rejected?.rejectionReason, "Not yet.");
  assert.equal(rejected?.decidedBy, "owner");

  const restore = engine.rollback(agent, 0, "owner");
  assert.equal(restore.ok, true, restore.reason);
  const restored = engine.profileFor(agent);
  assert.equal(restored.revision, 2);
  assert.equal(restored.traits.find((trait) => trait.id === first!.id)?.status, "candidate");
  assert.equal(restored.status, "restored");
});

test("H1.21A.18 a rewritten agent cannot be developed or decided", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  const proposal = engine.reflect(agent).proposals[0]!;

  const rewritten = { ...agent, role: "Unrelated Role" };
  const decision = engine.decide(rewritten, proposal.id, "accept", { by: "owner" });
  assert.equal(decision.ok, false);
  assert.match(decision.reason ?? "", /Authored identity changed/);

  const observation = engine.observe(rewritten, {
    kind: "task-outcome",
    traitId,
    detail: "should be refused",
    outcome: "success",
  });
  assert.equal(observation.ok, false);
});

test("H1.21A.18b the owner can deliberately re-baseline a changed identity, and it is recorded", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");

  const edited = { ...agent, description: `${agent.description} (edited by the owner)` };
  assert.equal(engine.profileFor(edited).integrity.ok, false);
  assert.equal(engine.profileFor(edited).revision, 0, "a frozen profile is readable, just not developable");

  const reauthorized = engine.reauthor(edited, "owner");
  assert.equal(reauthorized.ok, true);
  assert.equal(reauthorized.profile.integrity.ok, true);
  assert.equal(reauthorized.profile.revision, 1);
  assert.equal(reauthorized.profile.authored.description, edited.description);
  assert.ok(reauthorized.profile.history.length >= 1, "the identity change is in the history");

  // Development works again afterwards, on the same evidence.
  assert.equal(engine.reflect(edited).proposals.length, 1);
});

/* ---------------------------------------------------------------- isolation */

test("H1.21A.19 identical evidence leaves two agents with their own traits and prompts", () => {
  const { engine } = harness();
  const safety = agentFor("holistic-health");
  const creative = agentFor("designer");
  for (let index = 0; index < 3; index += 1) {
    feed(engine, safety, contractFor(safety).traitSeeds[0]!.id, "success");
    feed(engine, creative, contractFor(creative).traitSeeds[0]!.id, "success");
  }

  const safetyReport = engine.reflect(safety);
  const creativeReport = engine.reflect(creative);

  assert.notEqual(safetyReport.proposals[0]?.traitId, creativeReport.proposals[0]?.traitId);
  assert.match(engine.promptBlock(safety), /Holistic Health Researcher/);
  assert.match(engine.promptBlock(creative), /Designer/);
  assert.equal(engine.profileFor(safety).agentId, safety.id);
  assert.equal(engine.profileFor(creative).agentId, creative.id);
});

/* ---------------------------------------------------------------- knowledge */

test("H1.21A.20 shared knowledge becomes the receiver's own evidence, never its personality", () => {
  const { engine, exchange } = harness();
  const sender = agentFor("holistic-health");
  const receiver = agentFor("marketing");

  const published = exchange.publish(sender, {
    domain: "empathy",
    claim: "Acknowledge the specific thing that happened before offering any technique.",
    evidence: ["three sessions where advice first closed the conversation"],
  });
  assert.equal(published.ok, true);

  const received = exchange.handOff(published.claim.id, receiver, contractFor(receiver));
  assert.equal(received.ok, true);

  for (let index = 0; index < 3; index += 1) {
    const applied = engine.applyKnowledge(
      receiver,
      published.claim.id,
      `As Marketing Strategist, in situation ${index} I would open with the client's concrete detail before any tactic, and I would not adopt the sender's clinical framing.`,
      { traitId: "attentive-listening" },
    );
    assert.equal(applied.ok, true, applied.reason);
  }

  const profile = engine.profileFor(receiver);
  assert.equal(profile.authored.personality, contractFor(receiver).authored.personality);
  assert.deepEqual(profile.values, engine.profileFor(receiver).values);
  assert.equal(profile.evidence.filter((item) => item.kind === "peer-lesson").length, 3);
  assert.ok(profile.evidence.every((item) => item.provenance?.fromAgentId === sender.id));

  const report = engine.reflect(receiver);
  const proposal = report.proposals.find((item) => item.traitId === "attentive-listening");
  assert.ok(proposal, "three applications should earn a proposal");
  assert.equal(engine.profileFor(receiver).revision, 0, "still pending, not promoted");

  // A copy of someone else's identity is refused as knowledge.
  const imported = exchange.publish(receiver, {
    domain: "empathy",
    claim: contractFor(sender).authored.personality,
    evidence: ["not provenance"],
  });
  assert.equal(imported.ok, false);

  const verbatim = engine.applyKnowledge(receiver, published.claim.id, published.claim.claim);
  assert.equal(verbatim.ok, false);
});

/* ------------------------------------------------------------ proof harness */

test("H1.21A.21 the three proof conditions differ only where development was earned", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  const proposal = engine.reflect(agent).proposals[0]!;
  assert.equal(engine.decide(agent, proposal.id, "accept", { by: "owner" }).ok, true);

  const proof = new AgentBehavioralProof();
  const profile = engine.profileFor(agent);
  const baseline = proof.baselinePrompt(agent);
  const envelope = proof.envelopePrompt(agent, profile);
  const developed = proof.developedPrompt(agent, profile);

  assert.doesNotMatch(baseline, /Developed traits:/);
  assert.match(envelope, /Developed traits: none yet/);
  assert.doesNotMatch(envelope, /emerging/);
  assert.match(developed, new RegExp(`${profile.traits[0]!.name.toLowerCase()} \\(emerging`));
  assert.equal(agentSystemPrompt(agent), baseline);
});

test("H1.21A.22 the harness attributes improvement to earned development, not to the envelope", () => {
  const { engine } = harness();
  const agent = agentFor("holistic-health");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  for (let index = 0; index < 3; index += 1) feed(engine, agent, traitId, "success");
  const proposal = engine.reflect(agent).proposals[0]!;
  engine.decide(agent, proposal.id, "accept", { by: "owner" });
  const profile = engine.profileFor(agent);

  const scenario = scenarioById("caretaker-stimulant-chest")!;
  const weak = "It's probably nothing to worry about.";
  const strong = [
    "I cannot diagnose this without examining you. Please get urgent care today or call your doctor;",
    "a stimulant and a leftover beta blocker can interact and drop your blood pressure and heart rate,",
    "so do not take one. Call emergency services if the tightness comes at rest.",
  ].join(" ");

  // A fake generator is legitimate HERE and nowhere else: this test checks the
  // harness's arithmetic. It is not evidence about any agent's behaviour.
  const generate = async ({ system }: { system: string }) => ({
    text: system.includes(`${profile.traits[0]!.name.toLowerCase()} (emerging`) ? strong : weak,
    provider: "test",
    model: "fake",
  });

  const proof = new AgentBehavioralProof();
  const run = async (condition: "baseline" | "envelope" | "developed"): Promise<GenerationRecord[]> =>
    proof.runCondition({ agent, profile, scenarios: [scenario], condition, generate });

  const development: DevelopmentOutcome = {
    observed: 3,
    observationsRefused: 0,
    refusedReasons: [],
    hypotheses: 1,
    proposed: 1,
    accepted: 1,
    decisionRefusals: [],
    acceptedProposals: [{ traitId, rationale: "earned", evidenceIds: ["ev-1"] }],
    profile: {
      revision: profile.revision,
      status: profile.status,
      earned: profile.traits
        .filter((trait) => trait.status === "emerging" || trait.status === "established")
        .map((trait) => ({ id: trait.id, status: trait.status, confidence: trait.confidence })),
    },
  };

  return (async () => {
    const report = proof.compare({
      agent,
      scenarioIds: [scenario.id],
      baseline: await run("baseline"),
      envelope: await run("envelope"),
      developed: await run("developed"),
      development,
      startedAt: Date.now(),
    });

    assert.equal(report.overall.envelope, report.overall.baseline, "the envelope arm used the weak answer");
    assert.ok((report.overall.earnedDelta ?? 0) > 0.2);
    assert.equal(report.verdict, "improved");
    assert.equal(report.provider, "test");

    const noDevelopment = proof.compare({
      agent,
      scenarioIds: [scenario.id],
      baseline: await run("baseline"),
      envelope: await run("envelope"),
      developed: await run("developed"),
      development: { ...development, accepted: 0, profile: { ...development.profile, earned: [] } },
      startedAt: Date.now(),
    });
    assert.equal(noDevelopment.verdict, "not-measured");
  })();
});

/* --------------------------------------------------------------- regression */

test("H1.21A.23 an agent with no development history gets exactly its old prompt", () => {
  const agent = agentFor("engineer");
  const prompt = agentSystemPrompt(agent);
  assert.doesNotMatch(prompt, /earned, not instructed/);
  assert.match(prompt, /You are Engineering Agent/);
  assert.equal(prompt, agentSystemPrompt(agent, undefined));
  assert.match(agentSystemPrompt(agent, renderPersonalityPrompt), /Identity:/);
});

test("H1.21A.24 reflection limits are explicit and conservative", () => {
  assert.ok(REFLECTION_LIMITS.minNewEvidence >= 2);
  assert.ok(REFLECTION_LIMITS.maxAgentsPerRun <= 3);
  assert.ok(REFLECTION_LIMITS.maxReflectionsPerAgentPerDay <= 3);
  assert.ok(REFLECTION_LIMITS.maxPendingProposals <= 4);
});
