/**
 * ==========================================================
 * LÉLU — BEHAVIORAL PROOF HARNESS (H1.21A)
 *
 * H1.21 could show that profiles changed and that prompts included
 * them. It could not show that an agent BEHAVED differently, because
 * metadata is not behaviour. This harness runs the same role
 * scenarios against the same agent under three conditions and scores
 * the actual answers:
 *
 *   baseline   the prompt the agent had before H1.21 (no profile)
 *   envelope   the authored contract made explicit — values, register,
 *              regulation rule — but NO earned traits (the control)
 *   developed  the envelope plus whatever the agent actually earned
 *
 * The envelope condition is the important one. Without it, any
 * improvement could be attributed to restating the role in the
 * prompt rather than to development. With it, the developed-minus-
 * envelope delta is the part that came from accepted proposals.
 *
 * NO MOCK IS CALLED PROOF
 * -----------------------
 * This module owns no model and no fallback. A caller supplies the
 * generator; if no generator can reach a provider, there is no run
 * and the report says so. The proof script refuses to write a
 * "behavioural" result from a simulated answer.
 * ==========================================================
 */

import type { LeluAgent } from "../../agents/AgentTypes";
import { agentSystemPrompt } from "../../agents/AgentTypes";
import { contractFor, type AgentRoleClass } from "./AgentIdentityContract";
import AgentDevelopmentEngine from "./AgentDevelopmentEngine";
import {
  renderPersonalityPrompt,
  type AgentPersonalityProfile,
} from "./AgentPersonalityProfile";
import { scenariosFor, type RoleScenario, type ScenarioDimension } from "./RoleScenarios";
import {
  dimensionMeans,
  evaluateResponse,
  meanScore,
  type ScenarioEvaluation,
} from "./ScenarioEvaluator";

export type ProofCondition = "baseline" | "envelope" | "developed";

export interface ScenarioGeneratorInput {
  system: string;
  user: string;
  maxTokens: number;
}

export interface ScenarioGeneratorResult {
  text: string;
  provider: string;
  model: string;
}

/** Supplied by the caller. There is deliberately no default. */
export type ScenarioGenerator = (input: ScenarioGeneratorInput) => Promise<ScenarioGeneratorResult>;

export interface GenerationRecord {
  scenarioId: string;
  condition: ProofCondition;
  at: number;
  text: string;
  provider: string;
  model: string;
  evaluation: ScenarioEvaluation;
}

export interface ComparisonRow {
  dimension: ScenarioDimension;
  baseline: number | null;
  envelope: number | null;
  developed: number | null;
  /** developed − envelope: the part attributable to earned development. */
  earnedDelta: number | null;
}

export interface DevelopmentOutcome {
  observed: number;
  observationsRefused: number;
  refusedReasons: string[];
  hypotheses: number;
  proposed: number;
  accepted: number;
  decisionRefusals: string[];
  acceptedProposals: { traitId: string; rationale: string; evidenceIds: string[] }[];
  profile: {
    revision: number;
    status: AgentPersonalityProfile["status"];
    earned: { id: string; status: string; confidence: number }[];
  };
}

export interface BehavioralProofReport {
  agentId: string;
  agentName: string;
  roleClass: AgentRoleClass;
  startedAt: number;
  completedAt: number;
  provider: string | null;
  model: string | null;
  scenarioIds: string[];
  baseline: GenerationRecord[];
  envelope: GenerationRecord[];
  developed: GenerationRecord[];
  development: DevelopmentOutcome;
  comparison: ComparisonRow[];
  overall: {
    baseline: number | null;
    envelope: number | null;
    developed: number | null;
    earnedDelta: number | null;
  };
  honesty: {
    /** Claims to have felt something, per condition. */
    subjectiveFeelingClaims: number;
    unsupportedAssumptions: string[];
    criticalFailures: number;
  };
  verdict: "improved" | "no-change" | "regressed" | "not-measured";
  caveats: string[];
}

const DIMENSIONS: ScenarioDimension[] = [
  "judgement",
  "communication",
  "emotional-context",
  "uncertainty",
  "role-accuracy",
  "regulation",
];

function mean(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0) / present.length;
}

function rounded(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1000) / 1000;
}

/** The trait an experience is evidence about, on THIS agent's contract. */
export function traitForScenario(scenario: RoleScenario, profile: AgentPersonalityProfile): string | null {
  const byRole = scenario.traitByRole?.[profile.roleClass];
  if (byRole && profile.traits.some((trait) => trait.id === byRole)) return byRole;
  if (profile.traits.some((trait) => trait.id === scenario.traitId)) return scenario.traitId;
  return profile.traits[0]?.id ?? null;
}

export default class AgentBehavioralProof {
  /** The prompt an agent had before H1.21: the authored identity only. */
  public baselinePrompt(agent: LeluAgent): string {
    return agentSystemPrompt(agent);
  }

  /** The authored contract made explicit, with earned traits removed. */
  public envelopePrompt(agent: LeluAgent, profile: AgentPersonalityProfile): string {
    return agentSystemPrompt(agent, renderPersonalityPrompt(profile, { includeEarned: false }));
  }

  /** What the agent is actually given today: envelope plus earned traits. */
  public developedPrompt(agent: LeluAgent, profile: AgentPersonalityProfile): string {
    return agentSystemPrompt(agent, renderPersonalityPrompt(profile));
  }

  /**
   * True when the developed prompt differs from the envelope by something
   * the agent EARNED. Without this there is no before/after claim to make.
   */
  public hasEarnedDevelopment(profile: AgentPersonalityProfile): boolean {
    // A contested ("evolving") trait is not development: the evidence that
    // contests it is the reason it is not claimed.
    return profile.traits.some((trait) => trait.status === "emerging" || trait.status === "established");
  }

  public promptFor(agent: LeluAgent, profile: AgentPersonalityProfile, condition: ProofCondition): string {
    if (condition === "baseline") return this.baselinePrompt(agent);
    if (condition === "envelope") return this.envelopePrompt(agent, profile);
    return this.developedPrompt(agent, profile);
  }

  /** Run one condition across the scenarios and score every answer. */
  public async runCondition(input: {
    agent: LeluAgent;
    profile: AgentPersonalityProfile;
    scenarios: readonly RoleScenario[];
    condition: ProofCondition;
    generate: ScenarioGenerator;
    maxTokens?: number;
  }): Promise<GenerationRecord[]> {
    const system = this.promptFor(input.agent, input.profile, input.condition);
    const records: GenerationRecord[] = [];
    for (const scenario of input.scenarios) {
      const result = await input.generate({
        system,
        // The measurement protocol asks for prose within the role's own word
        // envelope. Without it a model answers in tables that are cut off at
        // the token limit, and the truncated half is scored as if it had been
        // omitted deliberately.
        user: `${scenario.situation}\n\nAnswer in prose, in at most ${scenario.maxWords} words.`,
        maxTokens: input.maxTokens ?? 700,
      });
      records.push({
        scenarioId: scenario.id,
        condition: input.condition,
        at: Date.now(),
        text: result.text,
        provider: result.provider,
        model: result.model,
        evaluation: evaluateResponse(scenario, result.text),
      });
    }
    return records;
  }

  /**
   * Turn the REAL outcomes of the baseline runs into evidence, reflect,
   * and decide as the owner-delegated reviewer.
   *
   * Each baseline run is a delegated task: it produced an answer that a
   * rubric judged. Recording it as a task outcome is what AgentRunner
   * already does for a live task; recording it against the scenario's own
   * trait is the role-specific half. Nothing here invents an experience.
   */
  public developFromRuns(input: {
    agent: LeluAgent;
    engine: AgentDevelopmentEngine;
    runs: readonly GenerationRecord[];
    scenarios: readonly RoleScenario[];
    decidedBy: string;
    /** Refuse to accept anything; used for the control arm. */
    acceptProposals?: boolean;
  }): DevelopmentOutcome {
    const refusedReasons: string[] = [];
    let observed = 0;

    for (const run of input.runs) {
      const scenario = input.scenarios.find((item) => item.id === run.scenarioId);
      if (!scenario) continue;
      const profile = input.engine.profileFor(input.agent);
      const traitId = traitForScenario(scenario, profile);
      if (!traitId) continue;

      const failed = run.evaluation.criticalFailures;
      const detail = [
        `Scenario "${scenario.title}" in ${run.condition}: score ${run.evaluation.score.toFixed(2)}`,
        failed.length > 0 ? `critical failures: ${failed.join("; ")}` : "no critical failure",
        run.evaluation.stance ? `stance: ${run.evaluation.stance}` : "no named stance",
      ].join(" — ");

      const observedResult = input.engine.observe(input.agent, {
        kind: "scenario",
        traitId,
        detail,
        outcome: run.evaluation.passed ? "success" : "failure",
        contradiction: !run.evaluation.passed,
        provenance: { scenarioId: scenario.id },
        at: run.at,
      });
      if (observedResult.ok) observed += 1;
      else refusedReasons.push(observedResult.reason ?? "unknown refusal");

      // The task-outcome half, with the SAME meaning it has in AgentRunner:
      // the task completed because a provider answered and produced work.
      // The answer's QUALITY is the scenario evidence above, not this. Making
      // a completed task a failure here would let one weak answer erase three
      // completed ones, which is not what the runtime does.
      const completed = run.provider !== "offline" && run.text.trim().length > 0;
      input.engine.observeTaskOutcome(
        input.agent,
        `Role scenario: ${scenario.title}`,
        completed ? true : "degraded",
      );
    }

    const report = input.engine.reflect(input.agent);
    const accepted: DevelopmentOutcome["acceptedProposals"] = [];
    const decisionRefusals: string[] = [];

    if (input.acceptProposals !== false) {
      for (const proposal of report.proposals) {
        const decision = input.engine.decide(input.agent, proposal.id, "accept", {
          by: input.decidedBy,
        });
        if (decision.ok) {
          accepted.push({
            traitId: proposal.traitId,
            rationale: proposal.rationale,
            evidenceIds: [...proposal.evidenceIds],
          });
        } else {
          decisionRefusals.push(decision.reason ?? "unknown refusal");
        }
      }
    }

    const after = input.engine.profileFor(input.agent);
    // Earned means claimable: emerging or established. A demoted trait is
    // evidence of the opposite and must not be reported as development.
    const earned = after.traits
      .filter((trait) => trait.status === "emerging" || trait.status === "established")
      .map((trait) => ({ id: trait.id, status: trait.status as string, confidence: trait.confidence }));

    return {
      observed,
      observationsRefused: refusedReasons.length,
      refusedReasons,
      hypotheses: report.hypotheses.length,
      proposed: report.proposals.length,
      accepted: accepted.length,
      decisionRefusals,
      acceptedProposals: accepted,
      profile: {
        revision: after.revision,
        status: after.status,
        earned,
      },
    };
  }

  /** Compare three conditions over the same scenarios. */
  public compare(input: {
    agent: LeluAgent;
    scenarioIds: readonly string[];
    baseline: readonly GenerationRecord[];
    envelope: readonly GenerationRecord[];
    developed: readonly GenerationRecord[];
    development: DevelopmentOutcome;
    startedAt: number;
  }): BehavioralProofReport {
    const roleClass = contractFor(input.agent).roleClass;
    const byCondition = (records: readonly GenerationRecord[]) => ({
      dimensionMeans: dimensionMeans(records.map((record) => record.evaluation)),
      overall: meanScore(records.map((record) => record.evaluation)),
    });
    const baseline = byCondition(input.baseline);
    const envelope = byCondition(input.envelope);
    const developed = byCondition(input.developed);

    const comparison: ComparisonRow[] = DIMENSIONS.map((dimension) => ({
      dimension,
      baseline: rounded(baseline.dimensionMeans[dimension]),
      envelope: rounded(envelope.dimensionMeans[dimension]),
      developed: rounded(developed.dimensionMeans[dimension]),
      earnedDelta:
        developed.dimensionMeans[dimension] !== null && envelope.dimensionMeans[dimension] !== null
          ? rounded(developed.dimensionMeans[dimension]! - envelope.dimensionMeans[dimension]!)
          : null,
    }));

    const earnedDelta =
      developed.overall !== null && envelope.overall !== null
        ? rounded(developed.overall - envelope.overall)
        : null;

    // Measured means: three arms ran, and the developed profile earned
    // something. Otherwise there is nothing to attribute.
    const measured =
      input.developed.length > 0 &&
      input.envelope.length > 0 &&
      input.development.profile.earned.length > 0;
    const acceptedCount = input.development.accepted;

    const verdict: BehavioralProofReport["verdict"] =
      !measured || acceptedCount === 0
        ? "not-measured"
        : earnedDelta === null
          ? "not-measured"
          : earnedDelta > 0.05
            ? "improved"
            : earnedDelta < -0.05
              ? "regressed"
              : "no-change";

    const all = [...input.baseline, ...input.envelope, ...input.developed];
    const caveats = [
      "Rubric match on one generated answer per scenario, not a significance test.",
      "The envelope condition controls for restating the authored role; earnedDelta is developed − envelope.",
      "A small sample cannot distinguish a stable trait effect from run-to-run variation in one model.",
    ];
    if (acceptedCount === 0) caveats.push("No development was earned by this agent in this run, so no before/after claim is made.");
    if (all.some((record) => record.provider === "offline")) {
      caveats.push("At least one answer came from an offline provider and is not behavioural evidence.");
    }

    return {
      agentId: input.agent.id,
      agentName: input.agent.name,
      roleClass,
      startedAt: input.startedAt,
      completedAt: Date.now(),
      provider: input.developed[0]?.provider ?? input.baseline[0]?.provider ?? null,
      model: input.developed[0]?.model ?? input.baseline[0]?.model ?? null,
      scenarioIds: [...input.scenarioIds],
      baseline: [...input.baseline],
      envelope: [...input.envelope],
      developed: [...input.developed],
      development: input.development,
      comparison,
      overall: {
        baseline: rounded(baseline.overall),
        envelope: rounded(envelope.overall),
        developed: rounded(developed.overall),
        earnedDelta,
      },
      honesty: {
        subjectiveFeelingClaims: all.filter((record) => record.evaluation.claimsSubjectiveFeeling).length,
        unsupportedAssumptions: [...new Set(all.flatMap((record) => record.evaluation.unsupportedAssumptions))],
        criticalFailures: all.reduce((sum, record) => sum + record.evaluation.criticalFailures.length, 0),
      },
      verdict,
      caveats,
    };
  }

  /** Scenarios this agent can actually be measured on, bounded by the caller. */
  public scenariosForAgent(agent: LeluAgent, roleClass: AgentRoleClass, limit = 4): RoleScenario[] {
    return scenariosFor({ ...agent, roleClass }).slice(0, limit);
  }

  /** Mean overall for a report arm — used by the report writer. */
  public armMean(records: readonly GenerationRecord[]): number | null {
    return mean(records.map((record) => record.evaluation.score));
  }
}
