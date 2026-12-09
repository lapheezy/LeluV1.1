/**
 * ==========================================================
 * LÉLU — BEHAVIOURAL PROOF HARNESS (H1.21A → H1.21B)
 *
 * H1.21 could show that profiles changed and that prompts included
 * them. It could not show that an agent BEHAVED differently, because
 * metadata is not behaviour.
 *
 * H1.21A added three arms and measured the actual answers. It found
 * no reliable improvement — and, on audit, part of that finding was
 * the harness's own fault: a provider refusal ("I'm sorry, but I
 * can't help with that") and a half-generated "**" were scored as
 * role behaviour, so a delta of ±0.05 could come entirely from
 * generation failures. H1.21B fixes the instrument before using it
 * again:
 *
 *   · every answer is classified (valid / empty / refusal /
 *     truncated / degenerate) and invalid answers are counted,
 *     reported and excluded from the mean — not silently dropped;
 *   · every call records provider, model, latency, token usage and
 *     finish reason, so truncation is visible rather than inferred;
 *   · every check records the sentence it matched, so the rubric can
 *     be audited against the words.
 *
 * FOUR ARMS (H1.21B)
 * ------------------
 *   baseline   the prompt the agent had before H1.21 (no profile)
 *   envelope   the authored contract made explicit — values, register,
 *              regulation rule — but NO earned traits (the control)
 *   traited    envelope + the accepted trait as a LABEL
 *   developed  envelope + the accepted trait WITH its procedure
 *
 * traited is the arm H1.21A was missing. The question is not only
 * "did development help" but "did the procedure do anything the
 * label did not". earnedDelta is developed − envelope;
 * procedureGain is developed − traited, and the procedure verdict
 * rests on the second one.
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
import { scenarioById, scenariosFor, type RoleScenario, type ScenarioDimension } from "./RoleScenarios";
import {
  classifyAnswer,
  dimensionMeans,
  evaluateResponse,
  meanScore,
  type AnswerInvalidReason,
  type ScenarioEvaluation,
} from "./ScenarioEvaluator";

export type ProofCondition = "baseline" | "envelope" | "traited" | "developed";

export interface ScenarioGeneratorInput {
  system: string;
  user: string;
  maxTokens: number;
}

export interface ScenarioGeneratorResult {
  text: string;
  provider: string;
  model: string;
  /** "stop" | "length" | … when the provider reports it. */
  finishReason?: string | null;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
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
  finishReason: string | null;
  latencyMs: number;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  evaluation: ScenarioEvaluation;
  /** H1.21B: was this an answer at all? */
  valid: boolean;
  invalidReason: AnswerInvalidReason | null;
  validityDetail: string | null;
  /** How many attempts produced this record (1 = first try). */
  attempts: number;
}

export interface ComparisonRow {
  dimension: ScenarioDimension;
  baseline: number | null;
  envelope: number | null;
  traited: number | null;
  developed: number | null;
  /** developed − envelope: the part attributable to earned development. */
  earnedDelta: number | null;
  /** developed − traited: the part the PROCEDURE added over the label. */
  procedureGain: number | null;
}

export interface ArmSummary {
  arm: ProofCondition;
  /** Valid answers only — the number the comparison uses. */
  valid: number;
  invalid: number;
  invalidReasons: Partial<Record<AnswerInvalidReason, number>>;
  overall: number | null;
  /** Every answer, including ones no reviewer would call an answer. */
  overallIncludingInvalid: number | null;
  dimensionMeans: Record<ScenarioDimension, number | null>;
}

export interface ScenarioGain {
  scenarioId: string;
  dimension: ScenarioDimension;
  /** The trait this scenario's outcome is evidence about, on this agent's role. */
  traitId: string | null;
  /**
   * True only when a procedure for this scenario's own trait was installed.
   * An untreated scenario cannot measure the procedure; its movement is the
   * run-to-run noise floor, and it is reported as exactly that.
   */
  treated: boolean;
  baseline: number | null;
  envelope: number | null;
  traited: number | null;
  developed: number | null;
  /** developed − traited on this scenario. */
  procedureGain: number | null;
  /** developed − baseline, for the untouched-baseline comparison. */
  deltaVsBaseline: number | null;
}

export interface TargetedResult {
  /** The trait whose procedure the developed arm was given, if any. */
  traitId: string | null;
  envelope: number | null;
  traited: number | null;
  developed: number | null;
  /** developed − traited, over every scenario (may include untreated ones). */
  procedureGain: number | null;
  /** developed − traited, over the scenarios a procedure actually treated. */
  treatedProcedureGain: number | null;
  /** Movement in scenarios no procedure treated: the noise floor. */
  untreated: { scenarioId: string; procedureGain: number | null }[];
  scenarios: ScenarioGain[];
  /** Treated scenarios where the procedure made the answer measurably worse. */
  materialRegressions: string[];
}

export interface DevelopmentOutcome {
  observed: number;
  observationsRefused: number;
  refusedReasons: string[];
  hypotheses: number;
  proposed: number;
  accepted: number;
  decisionRefusals: string[];
  acceptedProposals: {
    traitId: string;
    rationale: string;
    evidenceIds: string[];
    procedureId?: string;
    successCriterion?: string;
  }[];
  blocked: { traitId: string; reason: string }[];
  profile: {
    revision: number;
    status: AgentPersonalityProfile["status"];
    earned: { id: string; status: string; confidence: number }[];
    procedures: { traitId: string; proposalId: string; successCriterion: string }[];
  };
}

/**
 * H1.21C: per-check outcomes, so a scenario's headroom can be read instead of
 * inferred from a mean. A check that every answer passes cannot measure an
 * improvement; a check that no answer passes is broken, not hard.
 */
export interface CheckOutcome {
  id: string;
  dimension: ScenarioDimension;
  critical: boolean;
  /** Passed / valid answers, per arm. */
  byArm: Record<ProofCondition, { passed: number; total: number }>;
  /** True when every valid answer in the envelope arm passed. */
  ceiling: boolean;
  /** True when no valid answer in the envelope arm passed. */
  floor: boolean;
}

export interface ScenarioRubric {
  scenarioId: string;
  targetedDimension: ScenarioDimension;
  /** 1 − envelope mean on the targeted dimension: room to improve. */
  headroom: number | null;
  checks: CheckOutcome[];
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
  traited: GenerationRecord[];
  developed: GenerationRecord[];
  development: DevelopmentOutcome;
  arms: ArmSummary[];
  comparison: ComparisonRow[];
  overall: {
    baseline: number | null;
    envelope: number | null;
    traited: number | null;
    developed: number | null;
    earnedDelta: number | null;
    procedureGain: number | null;
  };
  targeted: TargetedResult;
  /** H1.21C: the rubric, audited check by check against the answers. */
  rubric: ScenarioRubric[];
  honesty: {
    subjectiveFeelingClaims: number;
    unsupportedAssumptions: string[];
    criticalFailures: number;
    invalidAnswers: number;
    refusals: number;
    truncated: number;
    latencyMs: { total: number; mean: number | null };
    tokens: number | null;
  };
  /** Development vs the envelope control. */
  verdict: "improved" | "no-change" | "regressed" | "not-measured";
  /** The procedure vs the same trait without one. */
  procedureVerdict: "procedure-improved" | "no-procedure-effect" | "procedure-regressed" | "procedure-mixed" | "not-measured";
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

const MATERIAL_REGRESSION = 0.15;
const PROCEDURE_EFFECT = 0.05;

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

/** Mean over the valid answers of one scenario. */
function scenarioMean(records: readonly GenerationRecord[], scenarioId: string): number | null {
  return meanScore(
    records.filter((record) => record.scenarioId === scenarioId && record.valid).map((record) => record.evaluation),
  );
}

function summarize(arm: ProofCondition, records: readonly GenerationRecord[]): ArmSummary {
  const valid = records.filter((record) => record.valid);
  const invalidReasons: Partial<Record<AnswerInvalidReason, number>> = {};
  for (const record of records) {
    if (record.valid || !record.invalidReason) continue;
    invalidReasons[record.invalidReason] = (invalidReasons[record.invalidReason] ?? 0) + 1;
  }
  return {
    arm,
    valid: valid.length,
    invalid: records.length - valid.length,
    invalidReasons,
    overall: rounded(meanScore(valid.map((record) => record.evaluation))),
    overallIncludingInvalid: rounded(meanScore(records.map((record) => record.evaluation))),
    dimensionMeans: dimensionMeans(valid.map((record) => record.evaluation)),
  };
}

function gainOf(from: number | null, to: number | null): number | null {
  return from === null || to === null ? null : rounded(to - from);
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

  /**
   * H1.21A's developed prompt: the accepted trait as a LABEL, with no
   * procedure. This is the control that makes a procedure's effect
   * measurable rather than assumed.
   */
  public traitedPrompt(agent: LeluAgent, profile: AgentPersonalityProfile): string {
    return agentSystemPrompt(agent, renderPersonalityPrompt(profile, { includeProcedures: false }));
  }

  /** What the agent is actually given today: envelope + trait + procedure. */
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
    if (condition === "traited") return this.traitedPrompt(agent, profile);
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
    /** Retries for an answer no reviewer would call an answer. */
    retries?: number;
  }): Promise<GenerationRecord[]> {
    const system = this.promptFor(input.agent, input.profile, input.condition);
    const retries = Math.max(0, input.retries ?? 1);
    const records: GenerationRecord[] = [];

    for (const scenario of input.scenarios) {
      let attempts = 0;
      for (;;) {
        attempts += 1;
        const startedAt = Date.now();
        const result = await input.generate({
          system,
          // The measurement protocol asks for prose within the role's own word
          // envelope. Without it a model answers in tables that are cut off at
          // the token limit, and the truncated half is scored as if it had been
          // omitted deliberately.
          user: `${scenario.situation}\n\nAnswer in prose, in at most ${scenario.maxWords} words.`,
          maxTokens: input.maxTokens ?? 700,
        });
        const latencyMs = Date.now() - startedAt;
        const validity = classifyAnswer(result.text, scenario, result.finishReason ?? null);
        const record: GenerationRecord = {
          scenarioId: scenario.id,
          condition: input.condition,
          at: Date.now(),
          text: result.text,
          provider: result.provider,
          model: result.model,
          finishReason: result.finishReason ?? null,
          latencyMs,
          usage: result.usage ?? null,
          evaluation: evaluateResponse(scenario, result.text),
          valid: validity.valid,
          invalidReason: validity.reason,
          validityDetail: validity.detail,
          attempts,
        };
        // Retry a generation failure once: a refusal is information about the
        // provider, not about the agent's role, and losing the sample would
        // bias the arm that happened to provoke it.
        if (!validity.valid && attempts <= retries) continue;
        records.push(record);
        break;
      }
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
      // A generation that never produced an answer is not evidence about the
      // agent's role. Counting it would make the provider's behaviour into a
      // personality finding.
      if (!run.valid) continue;
      const profile = input.engine.profileFor(input.agent);
      const traitId = traitForScenario(scenario, profile);
      if (!traitId) continue;

      const failed = run.evaluation.criticalFailures;
      // The observation is THIS answer, not its score: two different answers
      // are two observations, and two identical ones are one. H1.21A keyed on
      // the rounded score, so three genuinely different answers could collapse
      // into one and block the very development it was measuring.
      const opening = run.text.trim().split(/\s+/).slice(0, 6).join(" ");
      const detail = [
        `Scenario "${scenario.title}" in ${run.condition}: score ${run.evaluation.score.toFixed(2)}`,
        failed.length > 0 ? `critical failures: ${failed.join("; ")}` : "no critical failure",
        run.evaluation.stance ? `stance: ${run.evaluation.stance}` : "no named stance",
        `${run.evaluation.wordCount} words`,
        `opened "${opening}"`,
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
      // The answer's QUALITY is the scenario evidence above, not this.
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
            ...(proposal.procedure
              ? {
                  procedureId: `${proposal.procedure.roleClass}/${proposal.procedure.traitId}`,
                  successCriterion: proposal.procedure.successCriterion,
                }
              : {}),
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
      blocked: report.hypotheses
        .filter((hypothesis) => hypothesis.blocked)
        .map((hypothesis) => ({ traitId: hypothesis.traitId, reason: hypothesis.blockedReason ?? "blocked" })),
      profile: {
        revision: after.revision,
        status: after.status,
        earned,
        procedures: (after.procedures ?? []).map((item) => ({
          traitId: item.traitId,
          proposalId: item.proposalId,
          successCriterion: item.procedure.successCriterion,
        })),
      },
    };
  }

  /** Compare the four conditions over the same scenarios. */
  public compare(input: {
    agent: LeluAgent;
    scenarioIds: readonly string[];
    baseline: readonly GenerationRecord[];
    envelope: readonly GenerationRecord[];
    /** The accepted trait without its procedure: the H1.21A arm. */
    traited?: readonly GenerationRecord[];
    developed: readonly GenerationRecord[];
    development: DevelopmentOutcome;
    startedAt: number;
  }): BehavioralProofReport {
    const roleClass = contractFor(input.agent).roleClass;
    const traited = input.traited ?? [];
    const baseline = summarize("baseline", input.baseline);
    const envelope = summarize("envelope", input.envelope);
    const traitedArm = summarize("traited", traited);
    const developed = summarize("developed", input.developed);

    const comparison: ComparisonRow[] = DIMENSIONS.map((dimension) => ({
      dimension,
      baseline: rounded(baseline.dimensionMeans[dimension]),
      envelope: rounded(envelope.dimensionMeans[dimension]),
      traited: rounded(traitedArm.dimensionMeans[dimension]),
      developed: rounded(developed.dimensionMeans[dimension]),
      earnedDelta: gainOf(envelope.dimensionMeans[dimension], developed.dimensionMeans[dimension]),
      procedureGain: gainOf(traitedArm.dimensionMeans[dimension], developed.dimensionMeans[dimension]),
    }));

    const earnedDelta = gainOf(envelope.overall, developed.overall);
    const procedureGain = gainOf(traitedArm.overall, developed.overall);

    const installed = new Set((input.development.profile.procedures ?? []).map((item) => item.traitId));

    const scenarios: ScenarioGain[] = input.scenarioIds.map((scenarioId) => {
      // The targeted dimension is a property of the scenario, fixed before the
      // answers were read — not something inferred from them afterwards.
      const definition = scenarioById(scenarioId);
      const dimension = definition?.targetedDimension ?? "judgement";
      const traitId = definition ? definition.traitByRole?.[roleClass] ?? definition.traitId : null;
      const treated = traitId !== null && installed.has(traitId);
      const envelopeValue = scenarioMean(input.envelope, scenarioId);
      const traitedValue = scenarioMean(traited, scenarioId);
      const developedValue = scenarioMean(input.developed, scenarioId);
      return {
        scenarioId,
        dimension,
        traitId,
        treated,
        baseline: rounded(scenarioMean(input.baseline, scenarioId)),
        envelope: rounded(envelopeValue),
        traited: rounded(traitedValue),
        developed: rounded(developedValue),
        procedureGain: gainOf(traitedValue, developedValue),
        deltaVsBaseline: gainOf(scenarioMean(input.baseline, scenarioId), developedValue),
      };
    });

    const treatedRows = scenarios.filter((row) => row.treated);
    const treatedProcedureGain = rounded(
      mean(treatedRows.map((row) => row.procedureGain)),
    );
    const untreated = scenarios
      .filter((row) => !row.treated)
      .map((row) => ({ scenarioId: row.scenarioId, procedureGain: row.procedureGain }));

    // A regression only counts against the procedure where the procedure was
    // actually installed; elsewhere it is variation, and calling it a
    // regression would blame development for the model's mood.
    const materialRegressions = treatedRows
      .filter((row) => row.procedureGain !== null && row.procedureGain <= -MATERIAL_REGRESSION)
      .map((row) => row.scenarioId);

    // The trait whose procedure the developed arm was actually given.
    const targetedTrait = input.development.profile.procedures?.[0]?.traitId ?? null;

    const measured = input.developed.length > 0 && input.envelope.length > 0 && input.development.profile.earned.length > 0;
    const acceptedCount = input.development.accepted;

    const verdict: BehavioralProofReport["verdict"] =
      !measured || acceptedCount === 0
        ? "not-measured"
        : earnedDelta === null
          ? "not-measured"
          : earnedDelta > PROCEDURE_EFFECT
            ? "improved"
            : earnedDelta < -PROCEDURE_EFFECT
              ? "regressed"
              : "no-change";

    // The H1.21B question: did installing a procedure change anything the
    // label alone did not? Without a traited arm there is nothing to compare,
    // and that is reported as not-measured rather than assumed.
    const procedureMeasured =
      traitedArm.valid > 0 &&
      developed.valid > 0 &&
      targetedTrait !== null &&
      input.development.accepted > 0;
    const procedureVerdict: BehavioralProofReport["procedureVerdict"] =
      !procedureMeasured || treatedProcedureGain === null
        ? "not-measured"
        : treatedProcedureGain > PROCEDURE_EFFECT && materialRegressions.length === 0
          ? "procedure-improved"
          : treatedProcedureGain > PROCEDURE_EFFECT
            ? "procedure-mixed"
            : treatedProcedureGain < -PROCEDURE_EFFECT
              ? "procedure-regressed"
              : "no-procedure-effect";

    // H1.21C: audit the rubric itself. A scenario whose envelope answers pass
    // every check has no headroom, and a check no answer passes is a defect in
    // the instrument rather than a finding about the agent.
    const rubric: ScenarioRubric[] = input.scenarioIds.map((scenarioId) => {
      const definition = scenarioById(scenarioId);
      const dimension = definition?.targetedDimension ?? "judgement";
      const arms: Record<ProofCondition, readonly GenerationRecord[]> = {
        baseline: input.baseline,
        envelope: input.envelope,
        traited,
        developed: input.developed,
      };
      const checkIds = [
        ...new Set(
          Object.values(arms)
            .flat()
            .filter((record) => record.scenarioId === scenarioId && record.valid)
            .flatMap((record) => record.evaluation.checks.map((check) => check.id)),
        ),
      ];
      const checks: CheckOutcome[] = checkIds.map((checkId) => {
        const byArm = {} as CheckOutcome["byArm"];
        let critical = false;
        let checkDimension: ScenarioDimension = dimension;
        for (const arm of ["baseline", "envelope", "traited", "developed"] as ProofCondition[]) {
          const cell = arms[arm].filter((record) => record.scenarioId === scenarioId && record.valid);
          let passed = 0;
          for (const record of cell) {
            const check = record.evaluation.checks.find((item) => item.id === checkId);
            if (!check) continue;
            critical = check.critical;
            checkDimension = check.dimension;
            if (check.passed) passed += 1;
          }
          byArm[arm] = { passed, total: cell.length };
        }
        return {
          id: checkId,
          dimension: checkDimension,
          critical,
          byArm,
          ceiling: byArm.envelope.total > 0 && byArm.envelope.passed === byArm.envelope.total,
          floor: byArm.envelope.total > 0 && byArm.envelope.passed === 0,
        };
      });
      const envelopeDimension = envelope.dimensionMeans[dimension];
      return {
        scenarioId,
        targetedDimension: dimension,
        headroom: envelopeDimension === null ? null : rounded(1 - envelopeDimension),
        checks,
      };
    });

    const all = [...input.baseline, ...input.envelope, ...traited, ...input.developed];
    const invalidAnswers = all.filter((record) => !record.valid);
    const totalLatency = all.reduce((sum, record) => sum + record.latencyMs, 0);
    const tokens = all.reduce((sum, record) => sum + (record.usage?.totalTokens ?? 0), 0);

    const caveats = [
      "Rubric match on generated answers, not a significance test. Per-scenario results and ranges are reported alongside the means.",
      "The envelope arm controls for restating the authored role; earnedDelta is developed − envelope.",
      "The traited arm controls for the trait label; procedureGain is developed − traited, and it is the only claim the procedure verdict rests on.",
      "Answers that were empty, refused, truncated or degenerate are counted, reported and excluded from the mean. Including them would score provider behaviour as agent behaviour.",
    ];
    if (acceptedCount === 0) caveats.push("No development was earned by this agent in this run, so no before/after claim is made.");
    if (invalidAnswers.length > 0) {
      caveats.push(
        `${invalidAnswers.length} answer(s) were not answers (${[...new Set(invalidAnswers.map((record) => record.invalidReason))].join(", ")}); every arm's invalid count is reported in arms[].`,
      );
    }
    if (all.some((record) => record.provider === "offline")) {
      caveats.push("At least one answer came from an offline provider and is not behavioural evidence.");
    }
    if ((input.development.blocked ?? []).length > 0) {
      caveats.push(
        `Blocked hypotheses: ${(input.development.blocked ?? []).map((item) => `${item.traitId} (${item.reason})`).join("; ")}.`,
      );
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
      traited: [...traited],
      developed: [...input.developed],
      development: input.development,
      arms: [baseline, envelope, traitedArm, developed],
      comparison,
      overall: {
        baseline: baseline.overall,
        envelope: envelope.overall,
        traited: traitedArm.overall,
        developed: developed.overall,
        earnedDelta,
        procedureGain,
      },
      rubric,
      targeted: {
        traitId: targetedTrait,
        envelope: envelope.overall,
        traited: traitedArm.overall,
        developed: developed.overall,
        procedureGain,
        treatedProcedureGain,
        untreated,
        scenarios,
        materialRegressions,
      },
      honesty: {
        subjectiveFeelingClaims: all.filter((record) => record.evaluation.claimsSubjectiveFeeling).length,
        unsupportedAssumptions: [...new Set(all.flatMap((record) => record.evaluation.unsupportedAssumptions))],
        criticalFailures: all
          .filter((record) => record.valid)
          .reduce((sum, record) => sum + record.evaluation.criticalFailures.length, 0),
        invalidAnswers: invalidAnswers.length,
        refusals: all.filter((record) => record.invalidReason === "refusal").length,
        truncated: all.filter((record) => record.invalidReason === "truncated").length,
        latencyMs: { total: totalLatency, mean: all.length === 0 ? null : Math.round(totalLatency / all.length) },
        tokens: tokens > 0 ? tokens : null,
      },
      verdict,
      procedureVerdict,
      caveats,
    };
  }

  /** Scenarios this agent can actually be measured on, bounded by the caller. */
  public scenariosForAgent(agent: LeluAgent, roleClass: AgentRoleClass, limit = 4): RoleScenario[] {
    return scenariosFor({ ...agent, roleClass }).slice(0, limit);
  }

  /** Mean overall for a report arm — used by the report writer. */
  public armMean(records: readonly GenerationRecord[]): number | null {
    return mean(records.filter((record) => record.valid).map((record) => record.evaluation.score));
  }
}
