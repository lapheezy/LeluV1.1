/**
 * ==========================================================
 * LÉLU — H1.21 SYSTEM-WIDE AGENT PERSONALITY DEVELOPMENT
 *
 * CATEGORY: unit + contract. These tests exist to make the
 * mission's ten acceptance claims falsifiable, using the real
 * engine, the real contract and the real observatory — no mocks
 * of the behaviour under test.
 *
 * What is deliberately NOT tested with a fake: persistence uses
 * an in-memory PersonalityStore so a "restart" is a second engine
 * over the same store, which is the same relationship the real
 * MediatedStore has across a reload.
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
import {
  allAuthoredPersonalities,
  contractFor,
  roleClassOf,
  verifyAuthoredIdentity,
} from "../src/core/identity/personality/AgentIdentityContract";
import AgentDevelopmentEngine, {
  MemoryPersonalityStore,
} from "../src/core/identity/personality/AgentDevelopmentEngine";
import { renderPersonalityPrompt } from "../src/core/identity/personality/AgentPersonalityProfile";
import AgentKnowledgeExchange from "../src/core/agents/AgentKnowledgeExchange";
import {
  HUMAN_NATURE_FINDINGS,
  assessRelationalContext,
  detectSuperficialEmpathy,
  isBoundedFinding,
  validateFinding,
} from "../src/core/caretaker/HumanNatureObservatory";
import { appraise } from "../src/core/identity/voice/EmotionAppraisal";
import type { LeluAgent } from "../src/core/agents/AgentTypes";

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

function feed(engine: AgentDevelopmentEngine, agent: LeluAgent, traitId: string, at?: number): void {
  for (let index = 0; index < 3; index += 1) {
    const result = engine.observe(agent, {
      kind: "observation",
      traitId,
      detail: `Observation ${index} about ${agent.name}: the ${traitId} behaviour showed up in a real task.`,
      outcome: "success",
      ...(at !== undefined ? { at: at + index } : {}),
    });
    assert.equal(result.ok, true, result.reason);
  }
}

// ---------------------------------------------------------------
// 1. Every agent retains its original authored identity.
// ---------------------------------------------------------------

test("H1.21.1 all 26 agents keep their authored identity through development", () => {
  assert.equal(ALL_TEMPLATES.length, 26, "the inventory this mission is written against");
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());

  for (const template of ALL_TEMPLATES) {
    const agent = agentFromTemplate(template);
    const contract = contractFor(agent);
    const trait = contract.traitSeeds[0];
    assert.ok(trait, `${template.name} must have a seeded trait`);

    feed(engine, agent, trait.id);
    const report = engine.reflect(agent);
    assert.equal(report.proposals.length, 1, `${template.name} should produce one pending proposal`);
    const decision = engine.decide(agent, report.proposals[0]!.id, "accept", { by: "owner" });
    assert.equal(decision.ok, true, decision.reason);

    assert.equal(decision.profile.authored.name, agent.name);
    assert.equal(decision.profile.authored.role, agent.role);
    assert.equal(decision.profile.authored.personality, agent.personality);
    assert.equal(verifyAuthoredIdentity(contract, agent).ok, true);
    assert.equal(decision.profile.integrity.ok, true);
    assert.equal(decision.profile.templateId, template.id);
  }
});

// ---------------------------------------------------------------
// 2. Agents can independently develop traits.
// ---------------------------------------------------------------

test("H1.21.2 two agents develop independently from their own evidence", () => {
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const first = agentFor("designer");
  const second = agentFor("designer");
  const firstTrait = contractFor(first).traitSeeds[0]!.id;
  const secondTrait = contractFor(second).traitSeeds[1]!.id;

  feed(engine, first, firstTrait);
  const firstReport = engine.reflect(first);
  assert.equal(firstReport.proposals.length, 1);

  const secondProfile = engine.profileFor(second);
  assert.equal(secondProfile.revision, 0, "the second agent has developed nothing");
  assert.equal(
    secondProfile.traits.filter((trait) => trait.evidenceCount > 0).length,
    0,
    "no agent's evidence leaks into another's profile",
  );
  assert.equal(engine.reflect(second).proposals.length, 0);
  assert.ok(
    engine.profileFor(first).traits.every((trait) => trait.id !== secondTrait || trait.evidenceCount === 0),
    "first agent was not given the second agent's trait evidence",
  );
});

// ---------------------------------------------------------------
// 3. Development requires evidence; nothing is auto-accepted.
// ---------------------------------------------------------------

test("H1.21.3 development requires evidence and never auto-accepts", () => {
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const agent = agentFor("builder");

  const blank = engine.reflect(agent);
  assert.equal(blank.proposals.length, 0, "no evidence, no proposal");
  assert.equal(blank.hypotheses.length, 0);
  assert.equal(engine.profileFor(agent).revision, 0);

  const refused = engine.decide(agent, "pp-does-not-exist", "accept", { by: "owner" });
  assert.equal(refused.ok, false);

  const wrongTrait = engine.observe(agent, {
    kind: "observation",
    traitId: "not-a-real-trait",
    detail: "This cannot be recorded against a trait the contract does not have.",
    outcome: "success",
  });
  assert.equal(wrongTrait.ok, false);

  feed(engine, agent, contractFor(agent).traitSeeds[0]!.id);
  const report = engine.reflect(agent);
  assert.equal(report.proposals.length, 1);
  assert.equal(engine.profileFor(agent).revision, 0, "a proposal is not a change");
  assert.equal(engine.profileFor(agent).status, "authored");
});

// ---------------------------------------------------------------
// 4. Contradictory evidence prevents inappropriate changes.
// ---------------------------------------------------------------

test("H1.21.4 contradictory evidence blocks an acceptance that was already proposed", () => {
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const agent = agentFor("biomedical");
  const traitId = contractFor(agent).traitSeeds[0]!.id;
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();

  feed(engine, agent, traitId, now - 3 * day);
  const report = engine.reflect(agent);
  assert.equal(report.proposals.length, 1, "supporting evidence proposed a change");

  for (let index = 0; index < 3; index += 1) {
    const contradictory = engine.observe(agent, {
      kind: "correction",
      traitId,
      detail: `Contradiction ${index}: the behaviour did not appear when the role required it.`,
      outcome: "failure",
      contradiction: true,
      at: now - day + index,
    });
    assert.equal(contradictory.ok, true, contradictory.reason);
  }

  const decision = engine.decide(agent, report.proposals[0]!.id, "accept", { by: "owner" });
  assert.equal(decision.ok, false);
  assert.match(decision.reason ?? "", /[Cc]ontradict/);
  const trait = engine.profileFor(agent).traits.find((item) => item.id === traitId);
  assert.notEqual(trait?.status, "established");
});

// ---------------------------------------------------------------
// 5. Personality changes are traceable and reversible.
// ---------------------------------------------------------------

test("H1.21.5 an accepted change is traceable and restores exactly", () => {
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const agent = agentFor("researcher");
  const traitId = contractFor(agent).traitSeeds[0]!.id;

  feed(engine, agent, traitId);
  const earned = engine.reflect(agent);
  const decision = engine.decide(agent, earned.proposals[0]!.id, "accept", { by: "owner" });
  assert.equal(decision.ok, true, decision.reason);

  const accepted = decision.profile;
  assert.equal(accepted.revision, 1);
  assert.equal(accepted.history.length, 1, "the pre-change state is preserved");
  assert.equal(accepted.proposals[0]!.decidedBy, "owner");
  assert.equal(typeof accepted.proposals[0]!.decidedAt, "number");
  const earnedTrait = accepted.traits.find((item) => item.id === traitId);
  assert.equal(earnedTrait?.status, "emerging");
  assert.match(renderPersonalityPrompt(accepted), /Developed traits:/);

  const restored = engine.rollback(agent, 0, "owner");
  assert.equal(restored.ok, true, restored.reason);
  assert.equal(restored.profile.revision, 2);
  assert.equal(restored.profile.status, "restored");
  assert.equal(restored.profile.history.length, 2, "the history of the change is kept");
  const restoredTrait = restored.profile.traits.find((item) => item.id === traitId);
  assert.equal(restoredTrait?.status, "candidate", "the earned status was rolled back");
  assert.equal(restored.profile.authored.personality, agent.personality, "rollback never touches authorship");
});

// ---------------------------------------------------------------
// 6. Shared knowledge does not overwrite individual identity.
// ---------------------------------------------------------------

test("H1.21.6 shared knowledge is re-derived, never imported as identity", () => {
  const exchange = AgentKnowledgeExchange.create(new MemoryPersonalityStore());
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const sender = agentFor("researcher");
  const receiver = agentFor("marketing");

  const published = exchange.publish(sender, {
    domain: "communication",
    claim: "Advice offered before acknowledgement is often experienced as dismissive when someone is distressed.",
    findingId: "acknowledge-before-advice",
    evidence: ["A project thread where early advice was rejected before any acknowledgement."],
  });
  assert.equal(published.ok, true, published.ok ? "" : published.refusal);

  const before = engine.profileFor(receiver);
  const handOff = exchange.handOff(published.claim.id, receiver, contractFor(receiver));
  assert.equal(handOff.ok, true, handOff.ok ? "" : handOff.refusal);
  assert.match(handOff.task, new RegExp(receiver.name));
  assert.match(handOff.task, /Do not adopt/);
  assert.equal(engine.profileFor(receiver).revision, before.revision, "handing over a claim changes nothing");
  assert.deepEqual(engine.profileFor(receiver).values, before.values);

  const applied = exchange.recordApplication(
    receiver,
    published.claim.id,
    `In my ${receiver.role} role, I acknowledge the campaign setback before proposing the repositioning, and I cite the claim's provenance.`,
  );
  assert.equal(applied.ok, true, applied.ok ? "" : applied.refusal);
  assert.equal(applied.evidence.kind, "peer-lesson");
  assert.equal(applied.evidence.provenance?.fromAgentId, sender.id);

  const identityImport = exchange.publish(sender, {
    domain: "empathy",
    claim: allAuthoredPersonalities()[0] ?? "",
    evidence: ["attempted import"],
  });
  assert.equal(identityImport.ok, false, "another agent's authored personality is not a shareable lesson");
});

// ---------------------------------------------------------------
// 7. Agents retain distinguishable communication patterns.
// ---------------------------------------------------------------

test("H1.21.7 roles stay distinguishable and convergence is detected", () => {
  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const designer = agentFor("designer");
  const guard = agentFor("biosecurity");

  assert.equal(roleClassOf(designer), "creative");
  assert.equal(roleClassOf(guard), "safety");
  const designerContract = contractFor(designer);
  const guardContract = contractFor(guard);
  assert.notEqual(designerContract.expression.register, guardContract.expression.register);
  assert.equal(designerContract.expression.humor, "playful");
  assert.equal(guardContract.expression.humor, "none");
  assert.equal(guardContract.regulation.escalateTo, "maat");

  const exchange = AgentKnowledgeExchange.create(new MemoryPersonalityStore());
  const distinct = exchange.convergence([engine.profileFor(designer), engine.profileFor(guard)]);
  assert.equal(distinct[0]?.flagged, false, "different roles must not be flagged as converged");

  const guardProfile = engine.profileFor(guard);
  const collided = {
    ...guardProfile,
    agentId: "collided-copy",
    expression: { ...designerContract.expression },
    values: [...engine.profileFor(designer).values],
    traits: engine.profileFor(designer).traits.map((trait) => ({ ...trait })),
  };
  const flagged = exchange.convergence([engine.profileFor(designer), collided], 0.8);
  assert.equal(flagged[0]?.flagged, true, "a copied voice must be detected");
  assert.ok((flagged[0]?.shared.length ?? 0) > 0, "the flag must name what is shared");
});

// ---------------------------------------------------------------
// 8. Emotional intelligence produces measurable improvement.
// ---------------------------------------------------------------

test("H1.21.8 relational reading guides behaviour and improvement is measured", () => {
  const assessment = assessRelationalContext("I'm overwhelmed, everything is due today and I can't keep up", {
    role: "safety",
  });
  assert.equal(assessment.actionable, true);
  assert.ok(assessment.guidance.length >= 2);
  assert.ok(
    assessment.boundaries.some((line) => /diagnose|Ma'at|professional/i.test(line)),
    "a safety role must carry its clinical boundary",
  );

  const engine = AgentDevelopmentEngine.create(new MemoryPersonalityStore());
  const agent = agentFor("holistic-health");
  for (const [index, score] of [0.3, 0.35, 0.6, 0.8].entries()) {
    engine.recordScenario(agent, { id: `scenario-${index}`, score, passed: score >= 0.6, at: 1_000 + index });
  }
  const measurement = engine.measurement(agent);
  assert.equal(measurement.samples, 4);
  assert.ok((measurement.delta ?? 0) > 0.02);
  assert.equal(measurement.improved, true);
  assert.match(measurement.caveat, /Small sample/);
  assert.equal(measurement.before !== null && measurement.after !== null, true);

  const unmeasured = AgentDevelopmentEngine.create(new MemoryPersonalityStore()).measurement(agentFor("artist"));
  assert.equal(unmeasured.before, null, "not measured is null, never zero");
  assert.equal(unmeasured.improved, false);
});

// ---------------------------------------------------------------
// 9. Caretaker's research is evidence-graded and bounded.
// ---------------------------------------------------------------

test("H1.21.9 every finding is graded, limited, sourced and cannot inflate itself", () => {
  assert.ok(HUMAN_NATURE_FINDINGS.length >= 10);
  for (const finding of HUMAN_NATURE_FINDINGS) {
    assert.deepEqual(validateFinding(finding), [], `${finding.id} must be usable as evidence`);
    assert.equal(isBoundedFinding(finding), true);
    assert.ok(finding.limits.length > 0, `${finding.id} must say where it stops`);
  }

  const fabricated = {
    ...HUMAN_NATURE_FINDINGS[0]!,
    id: "fabricated",
    grade: "established" as const,
    citation: undefined,
  };
  assert.ok(
    validateFinding(fabricated).some((problem) => /citation/i.test(problem)),
    "an unsourced 'established' claim must be refused",
  );

  const reading = appraise("I'm overwhelmed and I can't keep up");
  const performed = detectSuperficialEmpathy(
    "I'm really sorry you're going through this. That sounds really hard.",
    reading,
    "I'm overwhelmed and I can't keep up",
  );
  assert.equal(performed.superficial, true, "stock warmth without a specific cue is superficial");

  const specific = detectSuperficialEmpathy(
    "You said you're overwhelmed and can't keep up. Which deadline is actually first?",
    reading,
    "I'm overwhelmed and I can't keep up",
  );
  assert.equal(specific.specificity, true);
  assert.equal(specific.superficial, false);
  assert.ok(specific.score < performed.score);
});

// ---------------------------------------------------------------
// 10. Development persists across sessions and restarts.
// ---------------------------------------------------------------

test("H1.21.10 a profile survives a restart and re-verifies integrity", () => {
  const store = new MemoryPersonalityStore();
  const first = AgentDevelopmentEngine.create(store);
  const agent = agentFor("builder");
  const traitId = contractFor(agent).traitSeeds[0]!.id;

  feed(first, agent, traitId);
  const report = first.reflect(agent);
  const decision = first.decide(agent, report.proposals[0]!.id, "accept", { by: "owner" });
  assert.equal(decision.ok, true, decision.reason);
  first.recordScenario(agent, { id: "s1", score: 0.4, passed: false, at: 1 });
  first.recordScenario(agent, { id: "s2", score: 0.7, passed: true, at: 2 });

  // A second engine over the same store IS a restart: nothing is shared in memory.
  const second = AgentDevelopmentEngine.create(store);
  const restored = second.profileFor(agent);
  assert.equal(restored.revision, 1);
  assert.equal(restored.history.length, 1);
  assert.equal(restored.scenarios.length, 2);
  assert.equal(restored.integrity.ok, true);
  assert.ok(restored.traits.some((trait) => trait.status === "emerging"));
  assert.match(second.promptBlock(agent), /Developed traits:/);
});
