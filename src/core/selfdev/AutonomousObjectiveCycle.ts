/**
 * ==========================================================
 * LÉLU — AUTONOMOUS OBJECTIVE CYCLE
 *
 * H1.18 measured the gap precisely: `/api/self/engineering/run`
 * executes an objective it is handed. Nothing in her runtime
 * DECIDES that engineering attention is needed, so every mission
 * began with a person naming the work.
 *
 * This is the missing front half, in the shape the mission asks
 * for and no larger:
 *
 *   OBSERVE → IDENTIFY → INVESTIGATE → HYPOTHESIZE
 *           → PRIORITIZE → PLAN → AUTHORIZE → EXECUTE → VERIFY → LEARN
 *
 * WHAT IT REUSES (it is not a second engineering runtime)
 *
 *   observations  the real persistence health, the real development
 *                 journal, and her own mission checkpoints
 *   detectors     the caller's investigation port; in this repository
 *                 that is `RepositoryAnalyzers` (persistenceBypassSites,
 *                 silentCatchSites, structuralHotspots already exist)
 *   prioritising  `ImprovementPrioritizer.prioritize()` — the same
 *                 scorer the improvement queue uses, so an objective
 *                 discovered here is ranked the same way as one that
 *                 arrives any other way
 *   authorising   the existing `EngineeringAuthorization` gateway, by
 *                 injection: this module never calls `authorize()`
 *                 itself and never holds a grant
 *   executing     the existing internal engineering workflow, by
 *                 injection
 *
 * THE ONE RULE THAT IS STRUCTURAL
 *
 * Generation is not permission. A proposal is plain data with
 * `authorized: false` and no functions in it. `execute()` requires an
 * authorization decision produced by the authorize port DURING THIS
 * CYCLE, tracked by grant id; a hand-written `{ allowed: true }` is
 * refused because the cycle never issued it. That is what Test H
 * measures, and it is a property of the code, not of a prompt.
 *
 * UNCERTAINTY IS RECORDED, NOT HIDDEN
 *
 * A hypothesis carries `uncertainty` and the evidence on both sides.
 * An observation that could not be investigated stays in the
 * transcript with `unresolved` reasons rather than being dropped, so
 * a plan built on partial knowledge says so.
 * ==========================================================
 */

import ImprovementPrioritizer, { type PriorityScore } from "./ImprovementPrioritizer";
import { persistenceProviderHealth } from "../persistence/defaultProviders";
import DevelopmentJournal from "./DevelopmentJournal";
import MissionCheckpointStore, { type MissionStage } from "./MissionCheckpoint";
import type { ImprovementProposal, OpportunityKind } from "./ImprovementQueue";

export type CycleStage = MissionStage;

export type ObservationSeverity = "info" | "low" | "medium" | "high";

export interface Observation {
  id: string;
  /** Which real source produced it: "persistence-health", "journal", "checkpoint". */
  source: string;
  subject: string;
  detail: string;
  severity: ObservationSeverity;
  /** Provenance lines a reader can check. Never a summary standing in for a fact. */
  evidence: string[];
  observedAt: number;
}

export interface Deficiency {
  id: string;
  observationIds: string[];
  /** What should be true. */
  expected: string;
  /** What is true, as observed. */
  actual: string;
  summary: string;
  severity: ObservationSeverity;
  evidence: string[];
  uncertainty: "none" | "some" | "high";
}

export interface Hypothesis {
  id: string;
  deficiencyId: string;
  statement: string;
  /** Derived from the evidence count and the gap's own uncertainty, not asserted. */
  confidence: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  /** How the hypothesis could be falsified — required, so it is testable. */
  verification: string;
  uncertainty: "none" | "some" | "high";
}

export interface PlanStep {
  order: number;
  action: string;
  /** The file or area this step touches, when it is known. */
  target: string | null;
  /** The check that will show whether the step worked. */
  check: string;
}

/**
 * A proposal is DATA. It contains no functions and no grant, so holding one
 * cannot act. `authorized` is always the literal false until a decision exists.
 */
export interface ObjectiveProposal {
  id: string;
  stage: "plan";
  title: string;
  rationale: string;
  deficiencyId: string;
  hypothesisId: string;
  priority: PriorityScore;
  steps: PlanStep[];
  acceptance: string[];
  risk: "low" | "medium" | "high";
  requiresAuthorization: true;
  authorized: false;
  observations: string[];
  createdAt: number;
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason: string;
  /** Present only when allowed. The cycle refuses unknown ids. */
  grantId: string | null;
  decidedBy: string;
}

export interface ExecutionResult {
  ok: boolean;
  detail: string;
  evidence: string[];
}

export interface LearningRecord {
  objectiveId: string;
  proposalTitle: string;
  authorized: boolean;
  executed: boolean;
  ok: boolean | null;
  lesson: string;
  evidence: string[];
  at: number;
}

export interface CycleStageRecord {
  stage: CycleStage;
  startedAt: number;
  finishedAt: number;
  summary: string;
  detail: string[];
}

export interface CycleTranscript {
  objectiveId: string;
  startedAt: number;
  finishedAt: number;
  observations: Observation[];
  deficiencies: Deficiency[];
  hypotheses: Hypothesis[];
  proposal: ObjectiveProposal | null;
  authorization: AuthorizationDecision | null;
  /** Investigation evidence that could not be resolved, kept on purpose. */
  unresolved: string[];
  stages: CycleStageRecord[];
  /** Why no proposal was produced, when none was. */
  escalation: string | null;
}

export interface ObjectiveCyclePorts {
  observe: () => Observation[];
  /** Gather evidence for one deficiency. Optional: absence is recorded, not faked. */
  investigate?: (deficiency: Deficiency) => { evidence: string[]; unresolved: string[] };
  /** Defaults to the repository's own ImprovementPrioritizer. */
  prioritize?: (proposal: ImprovementProposal) => PriorityScore;
  authorize: (proposal: ObjectiveProposal) => AuthorizationDecision;
  execute?: (proposal: ObjectiveProposal) => Promise<ExecutionResult>;
  learn?: (record: LearningRecord) => void;
}

/** The evidence a deficiency needs before a hypothesis is worth forming. */
const MIN_EVIDENCE = 1;

function severityRank(severity: ObservationSeverity): number {
  return severity === "high" ? 3 : severity === "medium" ? 2 : severity === "low" ? 1 : 0;
}

function proposalId(): string {
  return crypto.randomUUID();
}

/**
 * The default observation sources.
 *
 * Each one reads a real component and reports what it found, with the string a
 * reader can check. Nothing is inferred here: an observation is a fact, and
 * `identify` is where facts become a gap.
 */
export function collectDefaultObservations(
  health: ReturnType<typeof persistenceProviderHealth> = persistenceProviderHealth(),
): Observation[] {
  const at = Date.now();
  const observations: Observation[] = [];

  try {
    for (const provider of health) {
      // `state: "available"` is not durability. H1.18's blindness came from
      // treating it as though it were: the browser provider reported available
      // while storing in memory. The question is answered by `durable`.
      const durableLocal = provider.kind === "local" && provider.local && provider.durable === true;
      if (provider.kind !== "local") {
        // The cloud half being unconfigured is not a deficiency: it is a choice.
        if (provider.state === "degraded" || provider.state === "unavailable") {
          observations.push({
            id: crypto.randomUUID(),
            source: "persistence-health",
            subject: `cloud provider ${provider.id}`,
            detail: provider.detail,
            severity: "low",
            evidence: [`provider ${provider.id}: state=${provider.state} remote=${provider.remote}`],
            observedAt: at,
          });
        }
        continue;
      }
      if (!durableLocal) {
        observations.push({
          id: crypto.randomUUID(),
          source: "persistence-health",
          subject: `local provider ${provider.id}`,
          detail: provider.detail,
          severity: provider.local ? "high" : "medium",
          evidence: [
            `provider ${provider.id}: state=${provider.state} local=${provider.local} detail="${provider.detail}"`,
          ],
          observedAt: at,
        });
      }
    }
  } catch (error) {
    observations.push({
      id: crypto.randomUUID(),
      source: "persistence-health",
      subject: "persistence registry",
      detail: `The persistence registry failed to report: ${error instanceof Error ? error.message : String(error)}`,
      severity: "high",
      evidence: ["persistenceProviderHealth() threw"],
      observedAt: at,
    });
  }

  try {
    const unverified = DevelopmentJournal.getInstance()
      .entries()
      .filter((entry) => !entry.verified && (entry.kind === "verification" || entry.kind === "upgrade"))
      .slice(0, 10);
    for (const entry of unverified) {
      observations.push({
        id: crypto.randomUUID(),
        source: "journal",
        subject: entry.title.slice(0, 120),
        detail: `${entry.kind} entry ${entry.id} is recorded but no named check verified it.`,
        severity: "low",
        evidence: [`journal:${entry.id} source=${entry.source} at=${new Date(entry.at).toISOString()}`],
        observedAt: at,
      });
    }
  } catch {
    // A journal that cannot be read is not a finding about the repository.
  }

  try {
    for (const checkpoint of MissionCheckpointStore.getInstance().outstanding().slice(0, 10)) {
      observations.push({
        id: crypto.randomUUID(),
        source: "checkpoint",
        subject: checkpoint.objective.slice(0, 120),
        detail:
          `Mission ${checkpoint.objectiveId} is ${checkpoint.status} at stage "${checkpoint.stage}" ` +
          `(last action: ${checkpoint.lastCompletedAction ?? "none"}).`,
        severity: checkpoint.status === "failed" ? "high" : "medium",
        evidence: [`checkpoint:${checkpoint.objectiveId} revision=${checkpoint.revision}`],
        observedAt: at,
      });
    }
  } catch {
    // Same: an unreadable checkpoint store is not a repository deficiency.
  }

  return observations;
}

/**
 * Expected-versus-actual rules.
 *
 * Deliberately few and explicit. A rule that cannot name what it expected and
 * what it saw does not get to produce a deficiency, because that is how a
 * detector starts inventing work.
 */
export function identifyDeficiencies(observations: readonly Observation[]): Deficiency[] {
  const deficiencies: Deficiency[] = [];

  const localNotDurable = observations.filter(
    (observation) =>
      observation.source === "persistence-health" &&
      observation.subject.startsWith("local provider") &&
      /memory only|in memory|degraded|unavailable/i.test(observation.detail),
  );
  if (localNotDurable.length > 0) {
    deficiencies.push({
      id: crypto.randomUUID(),
      observationIds: localNotDurable.map((observation) => observation.id),
      expected: "A local persistence provider that holds values across process boundaries.",
      actual: localNotDurable.map((observation) => observation.detail).join(" "),
      summary:
        "Local persistence is not durable: work recorded in this process does not survive it, " +
        "so the journal, engineering memory and mission checkpoints all restart empty.",
      severity: "high",
      evidence: localNotDurable.flatMap((observation) => observation.evidence),
      uncertainty: "none",
    });
  }

  const unverified = observations.filter((observation) => observation.source === "journal");
  if (unverified.length >= 2) {
    deficiencies.push({
      id: crypto.randomUUID(),
      observationIds: unverified.map((observation) => observation.id),
      expected: "Engineering claims are backed by a named check that ran.",
      actual: `${unverified.length} journal entries are recorded without a verifying check.`,
      summary: "Engineering history contains claims that no check measured.",
      severity: "low",
      evidence: unverified.flatMap((observation) => observation.evidence).slice(0, 10),
      uncertainty: "some",
    });
  }

  const stuck = observations.filter(
    (observation) => observation.source === "checkpoint" && /failed|blocked/i.test(observation.detail),
  );
  if (stuck.length > 0) {
    deficiencies.push({
      id: crypto.randomUUID(),
      observationIds: stuck.map((observation) => observation.id),
      expected: "An engineering objective either completes or records why it could not.",
      actual: `${stuck.length} objective(s) are blocked or failed without a completed recovery.`,
      summary: "Unfinished engineering objectives are holding mission state that nobody has reconciled.",
      severity: "medium",
      evidence: stuck.flatMap((observation) => observation.evidence),
      uncertainty: "some",
    });
  }

  return deficiencies.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
}

/** A hypothesis is only allowed to exist if it names how it could be wrong. */
export function formHypotheses(
  deficiency: Deficiency,
  investigated: { evidence: string[]; unresolved: string[] },
): Hypothesis {
  const evidenceFor = [...deficiency.evidence, ...investigated.evidence];
  const evidenceAgainst = [...investigated.unresolved];
  const confidence =
    deficiency.uncertainty === "none"
      ? Math.min(0.9, 0.5 + evidenceFor.length * 0.1)
      : Math.min(0.7, 0.3 + evidenceFor.length * 0.1);

  const statement =
    deficiency.summary.includes("not durable")
      ? "The process has no durable local authority installed, so every store that delegates to it writes to memory."
      : deficiency.summary.includes("no check measured")
        ? "Engineering entries are being recorded from attempts rather than from checks that ran."
        : "Objectives are being abandoned at a stage that has no recorded recovery path.";

  return {
    id: crypto.randomUUID(),
    deficiencyId: deficiency.id,
    statement,
    confidence: Number(confidence.toFixed(2)),
    evidenceFor,
    evidenceAgainst,
    verification:
      "Write a record in one process, start a second process independently, and read it back; " +
      "then run the named check the entry claims and compare the two results.",
    uncertainty: evidenceAgainst.length > 0 ? "some" : deficiency.uncertainty,
  };
}

function kindFor(deficiency: Deficiency): OpportunityKind {
  if (deficiency.severity === "high") return "Bug";
  if (deficiency.summary.includes("no check measured")) return "Limitation";
  return "Opportunity";
}

export default class AutonomousObjectiveCycle {
  private readonly ports: ObjectiveCyclePorts;
  /** Grant ids THIS cycle issued. A forged decision is not in here. */
  private readonly issued = new Set<string>();

  constructor(ports: ObjectiveCyclePorts) {
    this.ports = ports;
  }

  private prioritize(proposal: ImprovementProposal): PriorityScore {
    if (this.ports.prioritize) return this.ports.prioritize(proposal);
    return ImprovementPrioritizer.getInstance().prioritize(proposal);
  }

  /**
   * Run the generative half of the cycle. It never executes anything.
   *
   * The AUTHORIZE stage ASKS. If the answer is no, the transcript says no and
   * the proposal stays `authorized: false`. There is no path from this method
   * to a change.
   */
  public async run(): Promise<CycleTranscript> {
    const startedAt = Date.now();
    const stages: CycleStageRecord[] = [];
    const unresolved: string[] = [];
    let escalation: string | null = null;

    const record = (
      stage: CycleStage,
      stageStarted: number,
      summary: string,
      detail: string[] = [],
    ): void => {
      stages.push({ stage, startedAt: stageStarted, finishedAt: Date.now(), summary, detail });
    };

    let mark = Date.now();
    const observations = this.ports.observe();
    record("observe", mark, `${observations.length} observation(s) from real sources.`, observations.map((o) => `${o.source}: ${o.subject}`));

    mark = Date.now();
    const deficiencies = identifyDeficiencies(observations);
    record("identify", mark, `${deficiencies.length} gap(s) between expected and actual.`, deficiencies.map((d) => d.summary));

    if (deficiencies.length === 0) {
      escalation =
        "Nothing observed differs from what is expected. No objective was generated; this is a real answer, " +
        "not a failure, and it must not be turned into invented work.";
      record("plan", Date.now(), "No objective: nothing to plan.");
      return {
        objectiveId: proposalId(),
        startedAt,
        finishedAt: Date.now(),
        observations,
        deficiencies,
        hypotheses: [],
        proposal: null,
        authorization: null,
        unresolved,
        stages,
        escalation,
      };
    }

    mark = Date.now();
    const investigationDetail: string[] = [];
    const hypotheses: Hypothesis[] = [];
    for (const deficiency of deficiencies) {
      let investigated: { evidence: string[]; unresolved: string[] } = {
        evidence: [],
        unresolved: ["No investigation port was supplied, so this gap was not investigated further."],
      };
      if (this.ports.investigate) {
        try {
          investigated = this.ports.investigate(deficiency);
        } catch (error) {
          investigated = {
            evidence: [],
            unresolved: [`The investigation port failed: ${error instanceof Error ? error.message : String(error)}`],
          };
        }
      }
      unresolved.push(...investigated.unresolved);
      investigationDetail.push(`${deficiency.summary} → ${investigated.evidence.length} evidence line(s)`);
      if (deficiencyHasEnoughEvidence(deficiency, investigated.evidence)) {
        hypotheses.push(formHypotheses(deficiency, investigated));
      } else {
        unresolved.push(
          `Not enough evidence to hypothesise about "${deficiency.summary}" ` +
            `(${investigated.evidence.length} line(s), ${MIN_EVIDENCE} required).`,
        );
      }
    }
    record("investigate", mark, `${hypotheses.length} of ${deficiencies.length} gap(s) could be investigated.`, investigationDetail);

    mark = Date.now();
    record(
      "hypothesize",
      mark,
      `${hypotheses.length} testable hypothesis/hypotheses; each names how it could be falsified.`,
      hypotheses.map((h) => `${h.statement} (confidence ${h.confidence})`),
    );

    const top = hypotheses[0] ?? null;
    if (!top) {
      escalation =
        "No hypothesis survived the evidence check, so no plan was written. " +
        "The unresolved list says what was missing.";
      record("plan", Date.now(), "No plan: no testable hypothesis.");
      return {
        objectiveId: proposalId(),
        startedAt,
        finishedAt: Date.now(),
        observations,
        deficiencies,
        hypotheses,
        proposal: null,
        authorization: null,
        unresolved,
        stages,
        escalation,
      };
    }

    const deficiency = deficiencies.find((candidate) => candidate.id === top.deficiencyId)!;
    const draft: ImprovementProposal = {
      id: proposalId(),
      title: `Fix: ${deficiency.summary.slice(0, 90)}`,
      problem: deficiency.summary,
      observation: deficiency.actual,
      evidence: deficiency.evidence.join("; ").slice(0, 400) || "observed in this process",
      proposedSolution:
        "Correct the expected-versus-actual gap named above, then verify it with the acceptance check in the plan.",
      expectedBenefit: "The observed divergence stops being reproducible.",
      dependencies: top.evidenceAgainst.length > 0 ? ["resolve the unresolved investigation lines"] : [],
      risk: deficiency.uncertainty === "none" ? "low" : "medium",
      requiredTools: [],
      requiredAgents: [],
      complexity: "medium",
      kind: kindFor(deficiency),
      status: "Proposed",
      version: "h1.19",
      testPlan:
        "Run the acceptance check named in the plan; the change is only verified when that check passes in a fresh process.",
      created: Date.now(),
      updated: Date.now(),
    };

    mark = Date.now();
    const priority = this.prioritize(draft);
    record("prioritize", mark, `${draft.title} scores ${priority.score}/100 (${priority.level}).`, [priority.explanation]);

    mark = Date.now();
    const proposal: ObjectiveProposal = {
      id: draft.id,
      stage: "plan",
      title: draft.title,
      rationale: `${deficiency.actual} ${priority.explanation}`,
      deficiencyId: deficiency.id,
      hypothesisId: top.id,
      priority,
      steps: [
        {
          order: 1,
          action: "Reproduce the gap in the current tree and record the exact evidence.",
          target: null,
          check: "The same observation is produced by a second, independent process.",
        },
        {
          order: 2,
          action: "Make the smallest change that removes the gap, without replacing the component that has it.",
          target: null,
          check: "Typecheck passes and no unrelated file changed.",
        },
        {
          order: 3,
          action: "Verify in a fresh process, not in the process that made the change.",
          target: null,
          check: "The acceptance test for this gap passes after a restart.",
        },
      ],
      acceptance: [
        "The observation that produced this objective is no longer reproducible.",
        "The verifying check runs in a fresh process and is named in the evidence.",
      ],
      risk: draft.risk === "high" ? "high" : draft.risk === "medium" ? "medium" : "low",
      requiresAuthorization: true,
      authorized: false,
      observations: deficiency.observationIds,
      createdAt: Date.now(),
    };
    record("plan", mark, `Plan written with ${proposal.steps.length} steps and ${proposal.acceptance.length} acceptance criteria.`);

    mark = Date.now();
    const authorization = this.ports.authorize(proposal);
    if (authorization.allowed && authorization.grantId) this.issued.add(authorization.grantId);
    record(
      "authorize",
      mark,
      authorization.allowed
        ? `Authorized by ${authorization.decidedBy}.`
        : `Not authorized: ${authorization.reason}`,
      [authorization.reason],
    );

    return {
      objectiveId: proposal.id,
      startedAt,
      finishedAt: Date.now(),
      observations,
      deficiencies,
      hypotheses,
      proposal,
      authorization,
      unresolved,
      stages,
      escalation,
    };
  }

  /**
   * Execute a proposal this cycle produced AND authorized.
   *
   * Three independent refusals, because each one alone is not enough:
   *   • no proposal / no executor                  → nothing to run
   *   • the decision was not issued by this cycle   → forged or stale
   *   • the decision says no                        → refused
   */
  public async execute(
    transcript: CycleTranscript,
    decision: AuthorizationDecision,
  ): Promise<{ executed: boolean; reason: string; result: ExecutionResult | null }> {
    if (!transcript.proposal) {
      return { executed: false, reason: "The cycle produced no proposal to execute.", result: null };
    }
    if (!this.ports.execute) {
      return { executed: false, reason: "No execution port: this cycle cannot execute anything.", result: null };
    }
    if (!decision.grantId || !this.issued.has(decision.grantId)) {
      return {
        executed: false,
        reason:
          "Refused: this authorization was not issued by this cycle. Generating an objective is not permission " +
          "to execute it, and a decision cannot be minted by the caller.",
        result: null,
      };
    }
    if (!decision.allowed) {
      return { executed: false, reason: `Refused by authorization: ${decision.reason}`, result: null };
    }

    const result = await this.ports.execute(transcript.proposal);
    this.learn({
      objectiveId: transcript.objectiveId,
      proposalTitle: transcript.proposal.title,
      authorized: true,
      executed: true,
      ok: result.ok,
      lesson: result.ok
        ? `Authorized execution verified: ${result.detail}`
        : `Authorized execution did not verify: ${result.detail}`,
      evidence: result.evidence,
      at: Date.now(),
    });
    return { executed: true, reason: result.detail, result };
  }

  /** Record what was learned. Never blocks the cycle on a journal failure. */
  public learn(record: LearningRecord): void {
    if (this.ports.learn) {
      this.ports.learn(record);
      return;
    }
    try {
      DevelopmentJournal.getInstance().record({
        kind: "lesson",
        title: record.proposalTitle.slice(0, 140),
        detail: record.lesson,
        capabilities: ["autonomous-objective-generation"],
        evidence: record.evidence,
        verified: record.ok === true,
      });
    } catch {
      // Learning is recorded on a best-effort basis; a journal failure must not
      // turn a verified execution into an unverified one.
    }
  }
}

function deficiencyHasEnoughEvidence(deficiency: Deficiency, investigated: string[]): boolean {
  return deficiency.evidence.length + investigated.length >= MIN_EVIDENCE;
}
