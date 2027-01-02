/**
 * ==========================================================
 * LÉLU
 * SELF-STUDY ENGINE — cognition that generates its own next step
 *
 * The shape of the process, and the reason this file exists:
 *
 *   PROJECT MISSION  →  CURRENT STATE  →  KNOWLEDGE GAPS
 *        →  INVESTIGATION  →  LEARNING  →  UPDATED STATE
 *        →  NEW KNOWLEDGE GAPS  →  NEXT INVESTIGATION  →  CONTINUE
 *
 * NOT:  objective queue → exhaustion → stop.
 *
 * The objective ledger (StudyObjectives) is a WORK BUFFER. An
 * empty buffer is not the end of thinking — it is the signal to
 * generate the next objectives from the persistent mission and
 * from everything the last cycle actually discovered. `runCycle()`
 * therefore has no terminating branch: while a mission exists,
 * `nextObjective()` always returns something, and the floor case
 * (re-validating the knowledge that has gone longest unchecked)
 * is renewable by construction.
 *
 * One cycle, in order:
 *   1  observe real state (mission, self-model, knowledge, code,
 *      capabilities, runtime, providers, memory)
 *   2  reconcile — reevaluate existing gaps against what is now known
 *   3  select or GENERATE the next objective
 *   4  retrieve relevant memory
 *   5  route to the existing agent/tool that can answer it
 *   6  execute the investigation against real systems
 *   7  evaluate the evidence (provider chain when available,
 *      deterministic evaluation when not)
 *   8  incorporate into short-term cognitive state
 *      (KnowledgeLibrary + SelfModel)
 *   9  consolidate durable learning into long-term memory (Brain)
 *  10  derive the NEW questions this learning created, prioritize,
 *      and continue
 *
 * Nothing here fabricates internal dialogue and nothing here is a
 * timer that blindly calls a model: every objective is derived from
 * real project state, real discoveries and real unresolved questions,
 * and a cycle only calls a provider when it has evidence to weigh.
 *
 * AUTHORIZATION: studying, analysing, remembering and planning are
 * thinking, and are never gated. The autonomy gate constrains
 * ACTIONS — running workspace commands, writing files, applying
 * candidates — which live in WorkspaceRuntime and the
 * SelfDevelopmentLoop, not here.
 * ==========================================================
 */

import AIService from "../AIService";
import { untilPersonTalks } from "../voice/personFloor";
import AgentEventBus from "../agent/AgentEvents";
import KvStore from "../storage/KvStore";
import ProjectStore from "../projects/ProjectStore";
import ArchitectureMap from "../selfdev/ArchitectureMap";
import CapabilityRegistry from "../selfdev/CapabilityRegistry";
import SourceAccess from "../selfdev/SourceAccess";
import KnowledgeLibrary, { GAP_STATUSES, type KnowledgeEntry } from "./KnowledgeLibrary";
import SelfModel from "./SelfModel";
import StudyAgentRouter, { type Investigation } from "./StudyAgentRouter";
import { backgroundTimeout, type BackgroundTimer } from "../runtime/BackgroundTimer";
import { lessonFromTarget, lessonSubject, nextLesson } from "../astro/curriculum";
import LearningLedger from "../conversation/LearningLedger";
import ObjectiveLearning from "./ObjectiveLearning";
import { computePriority, type PriorityAdjustment } from "./Prioritization";
import ImprovementQueue, { isSelfStudyOrigin, isSettledByOwner } from "../selfdev/ImprovementQueue";
import UsageBudgetGate from "../observability/UsageBudgetGate";
import {
  categoryFor,
  deterministicConclusion,
  evidenceFingerprint,
  isGroundedChange,
  isRelevantLead,
  isSourcePath,
  parseConclusion,
  purposeFor,
  synthesisPrompt,
  type StudyConclusion,
} from "./StudyConclusion";
import StudyObjectives, {
  type StudyDomain,
  type StudyObjective,
  type StudyObjectiveInput,
} from "./StudyObjectives";

/** The persistent source new objectives are generated from. */
export interface CognitiveMission {
  /** LÉLU's own statement of what she is. */
  identity: string;
  /** Long-term objectives from the self-model. */
  longTerm: string[];
  /** Active goals. */
  goals: string[];
  /** Active projects and what each is for. */
  projects: { id: string; name: string; objective: string }[];
  /** True when there is something to pursue — always true in practice. */
  active: boolean;
}

/** What LÉLU currently believes about herself and the project. */
export interface CognitiveState {
  observedAt: number;
  knowledgeEntries: number;
  knowledgeGaps: number;
  verified: number;
  subsystems: number;
  unfinishedSubsystems: string[];
  lackingCapabilities: string[];
  partialCapabilities: string[];
  /** "development-runtime" vs "static-snapshot" — real environmental access. */
  sourceAccess: string;
  runtimeReachable: boolean;
  memories: number;
  openObjectives: number;
}

export interface StudyCycleReport {
  cycle: number;
  startedAt: number;
  finishedAt: number;
  /** The question this cycle worked on. */
  objective: StudyObjective | null;
  /** How the objective was obtained: taken from the buffer, or generated. */
  objectiveSource: "buffer" | "generated" | "none";
  /** Objectives generated this cycle, and by which origin. */
  generated: { question: string; origin: string }[];
  agent: string;
  tool: string;
  /** development-runtime | static-snapshot | none */
  evidenceOrigin: string;
  evidence: string[];
  evaluation: string;
  /** True when the cycle produced knowledge it did not have before. */
  learned: boolean;
  /**
   * Authoritative memories RETRIEVED before reasoning (step 1 of the
   * memory path). Non-zero here on a later cycle is what shows a
   * durable write from an earlier cycle coming back into use.
   */
  memoryRetrieved: number;
  memoryConsolidated: boolean;
  /** New questions this cycle's learning revealed. */
  derived: string[];
  /**
   * Where each derived question actually came from, so a causal chain
   * can be audited rather than assumed: "lead" (a concrete file or
   * subsystem the tool surfaced), "provider-next" (the evaluating
   * model's own follow-up), "failure" (an observed failure signature),
   * or "snapshot-revalidation".
   */
  derivedFrom: { question: string; cause: string; evidence?: string }[];
  /** Provider actually used to evaluate, or null when none was reachable. */
  provider: string | null;
  providerFallback: boolean;
  /**
   * The finished study, or null when the cycle had nothing to conclude.
   * A verdict of "insufficient" means the question stays open.
   */
  conclusion: StudyConclusion | null;
  state: CognitiveState;
  bufferRemaining: number;
  note?: string;
}

/**
 * The durable trace of the last completed cycle. Persisted so LÉLU's
 * cognitive state can be READ — by the chat route, by the UI, by
 * anything — without running a cycle to produce it, and so it survives
 * a reload. The in-memory report is richer; this is the part that has
 * to outlive the process.
 */
interface PersistedCognitiveTrace {
  cycle: number;
  finishedAt: number;
  objectiveId: string | null;
  question: string | null;
  origin: string | null;
  domain: string | null;
  target?: string;
  createdInCycle: number | null;
  objectiveSource: string;
  agent: string;
  tool: string;
  evidenceOrigin: string;
  evidenceCount: number;
  evaluation: string;
  provider: string | null;
  providerFallback: boolean;
  learned: boolean;
  memoryConsolidated: boolean;
  derived: string[];
  conclusion?: StudyConclusion | null;
  state: CognitiveState;
  note?: string;
}

/**
 * LÉLU's cognitive state, assembled for reading. Every field comes from
 * state her autonomous cycles already produced — nothing here starts a
 * cycle, and nothing here is generated on demand for the reader.
 */
export interface CognitiveStateView {
  /** True when the continuous loop is scheduling its own cycles. */
  running: boolean;
  /** Cycles completed in this process. */
  cycle: number;
  /** Cycle recorded in durable storage (survives reload). */
  persistedCycle: number;
  /** When the last cycle finished, or null if none has yet. */
  lastCycleAt: number | null;
  /** Whether this view came from live memory or durable storage. */
  source: "live" | "persisted" | "none";

  /** What she is currently focused on. */
  focus: {
    question: string;
    origin: string;
    domain: string;
    target?: string;
    /** Which cycle first raised this question. */
    createdInCycle: number | null;
    /** Why this question was selected over the others. */
    whySelected: string;
  } | null;

  /** The investigation that ran (or is running) for that focus. */
  investigation: {
    agent: string;
    tool: string;
    evidenceOrigin: string;
    evidenceCount: number;
    provider: string | null;
    providerFallback: boolean;
    learned: boolean;
    memoryConsolidated: boolean;
    conclusion: string;
  } | null;

  /** What recent cycles actually established. */
  discoveries: string[];
  /** Questions she carries that are not settled. */
  unresolved: string[];
  /** Her current understanding of the project and of herself. */
  understanding: {
    mission: string[];
    knowledgeEntries: number;
    verified: number;
    openGaps: number;
    sourceAccess: string;
    runtimeReachable: boolean;
    agents: string[];
  };
  /** The next question she intends to investigate. */
  nextIntended: { question: string; origin: string; domain: string; whySelected: string } | null;
  /** How many questions are carried in the buffer. */
  carried: number;
  /** What finished studies concluded, newest first. Read from persisted objectives. */
  conclusions: {
    subject: string;
    category: string;
    verdict: string;
    learned: string;
    change?: string;
    cycle: number;
    synthesizedBy: string;
    proposalId?: string;
    proposalStatus?: string;
    held?: string;
  }[];
  /** The self-study proposal awaiting the owner's decision, if any. */
  pendingProposal: { id: string; title: string; status: string; subject: string } | null;
}

type Listener = (report: StudyCycleReport) => void;

const TRACE_KEY = "lelu.selfstudy.trace.v1";

/**
 * Pace between cycles. This is NOT "call the model every N ms": each
 * tick performs the real observe → derive → investigate → evaluate
 * work, and schedules the next tick only after the previous one has
 * finished, so cycles never overlap and a slow investigation simply
 * takes as long as it takes.
 */
const DEFAULT_INTERVAL_MS = 45_000;
/** Cheap cycles (no provider, no network) may follow much sooner. */
const FAST_INTERVAL_MS = 8_000;
const OPENING_MS = 20_000;
/**
 * Pace while the page is HIDDEN. Cognition keeps its mission and its
 * queue; it just stops spending a billed provider call every 45 s on a tab
 * nobody is looking at. Measured before this existed: an idle, unattended
 * tab made a model request every ~49 s (≈73 billed calls an hour), and
 * every additional tab multiplied it. The moment the page is visible
 * again the next cycle is brought forward (see onVisibility).
 */
const HIDDEN_INTERVAL_MS = 5 * 60_000;
/** Web Lock that elects the ONE tab per browser that runs self-study. */
const LEADER_LOCK = "lelu-self-study-leader";
/** An objective that keeps producing nothing is parked, not retried forever. */
const MAX_ATTEMPTS = 3;
/**
 * The most model-synthesized conclusions self-study may spend per rolling
 * hour. Everything past it concludes deterministically. Background study
 * draws on the same provider quotas as conversation, so it is capped.
 */
export const SYNTHESIS_PER_HOUR = 12;
/** How often the standing self-test check is raised. */
const SELF_TEST_WINDOW_MS = 6 * 60 * 60_000;
/**
 * Origins whose conclusions are worth a model's judgement. Follow-ups that
 * only read a surfaced file ("discovery") and snapshot re-checks
 * ("revalidation") are concluded from the structured evidence alone.
 */
const JUDGEMENT_ORIGINS = new Set<string>([
  "knowledge-gap",
  "contradiction",
  "architecture",
  "mission",
  "self-model",
  "unresolved",
]);
/** Why a "change" conclusion is waiting instead of being proposed. */
export const HELD_FOR_DECISION = "Another self-study proposal is not finished yet (awaiting your approval, in development, or awaiting your acceptance); this one is held until then.";
const CLOSED_PROPOSAL_STATUSES = ["Integrated", "Recorded", "Rejected", "Rolled Back", "Failed"];
/**
 * Hard ceiling on any single external step (an investigation, a provider
 * evaluation, a memory write). Without it, one call that never settles
 * would leave the cycle permanently in-flight, `running` stuck true, and
 * cognition silently stopped — the exact failure this engine exists to
 * prevent. A step that overruns is reported as a timeout and the cycle
 * carries on with what it has.
 */
const STEP_DEADLINE_MS = 60_000;

/**
 * Resolve `work` or, if it overruns, `fallback`. Never rejects: a step
 * that fails or hangs must degrade into evidence, not into a dead loop.
 */
export async function withDeadline<T>(work: Promise<T>, fallback: T, ms = STEP_DEADLINE_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.catch(() => fallback),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * A question made safe to quote inside another question.
 *
 * Drops its quote marks and EVERY question mark, and bounds its
 * length, so the wrapper carries exactly one question mark — its own —
 * and a chain of unresolved follow-ups cannot grow by accretion.
 *
 * Every one, not just the trailing one: a parent that asks two things
 * would otherwise still nest, and the guarantee is worth more than the
 * punctuation.
 *
 * Exported because it is pure and because the escalation line it feeds
 * runs only after three failed attempts on one question — too deep
 * inside a live cycle to pin from outside, and the nesting it prevents
 * was structurally guaranteed every time that line ran.
 */
export function quotableQuestion(question: string): string {
  return question
    .replace(/[“”"']/g, "")
    .replace(/\?/g, "")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s,;:]+$/, "")
    .slice(0, 120)
    .trim();
}

export default class SelfStudyEngine {
  private static instance: SelfStudyEngine | null = null;

  private readonly objectives = StudyObjectives.getInstance();
  private readonly router = StudyAgentRouter.getInstance();
  private readonly knowledge = KnowledgeLibrary.getInstance();
  private readonly self = SelfModel.getInstance();

  private readonly listeners = new Set<Listener>();
  private cycle = 0;
  private running = false;
  private continuous = false;
  private timer: BackgroundTimer | null = null;
  private lastReport: StudyCycleReport | null = null;
  private history: StudyCycleReport[] = [];
  /** Domains worked in recent cycles — feeds the attention-fatigue term. */
  private recentDomains: StudyDomain[] = [];
  /** When model synthesis was spent, for the rolling SYNTHESIS_PER_HOUR cap. */
  private synthesisTimes: number[] = [];

  private constructor() {}

  public static getInstance(): SelfStudyEngine {
    if (!SelfStudyEngine.instance) {
      SelfStudyEngine.instance = new SelfStudyEngine();
    }
    return SelfStudyEngine.instance;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    if (this.lastReport) {
      try {
        listener(this.lastReport);
      } catch {
        /* contained */
      }
    }
    return () => this.listeners.delete(listener);
  }

  public getLastReport(): StudyCycleReport | null {
    return this.lastReport;
  }

  public getHistory(limit = 40): StudyCycleReport[] {
    return this.history.slice(-limit);
  }

  public getCycle(): number {
    return this.cycle;
  }

  public isRunning(): boolean {
    return this.continuous;
  }

  /**
   * True while a cycle is actually in flight. `isRunning()` says the
   * loop is scheduling itself; this says one is executing right now.
   * Cycles never overlap, so a caller that wants to drive a cycle has
   * to wait for this to clear or it will get the previous report back.
   */
  public isBusy(): boolean {
    return this.running;
  }

  /* ------------------------- continuous operation ------------------------- */

  /**
   * Start thinking continuously. Cognition does not wait for chat: the
   * first cycle runs shortly after start and each subsequent cycle is
   * scheduled only once the previous one has finished.
   */
  public start(intervalMs = DEFAULT_INTERVAL_MS): void {
    if (this.continuous) return;
    this.continuous = true;
    this.intervalMs = intervalMs;
    this.claimLeadership();
    if (typeof document !== "undefined" && !this.visibilityListener) {
      this.visibilityListener = () => this.onVisibility();
      document.addEventListener("visibilitychange", this.visibilityListener);
    }
    this.schedule(1_500, intervalMs);
  }

  public stop(): void {
    this.continuous = false;
    this.timer?.stop();
    this.timer = null;
    this.releaseLeadership?.();
    this.releaseLeadership = null;
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
    }
    this.visibilityListener = null;
  }

  /* --------------------------- resource policy ---------------------------- */

  private intervalMs = DEFAULT_INTERVAL_MS;
  /**
   * Whether THIS tab is the one that thinks. Several open tabs of the same
   * app share one memory and one mission, so each running its own cycle
   * meant the same investigation paid for once per tab. Outside a browser
   * (tests, server) there is nothing to share with and this stays true.
   */
  private leader = true;
  private releaseLeadership: (() => void) | null = null;
  private visibilityListener: (() => void) | null = null;

  private claimLeadership(): void {
    const locks = (typeof navigator !== "undefined"
      ? (navigator as unknown as { locks?: { request: (name: string, cb: () => Promise<void>) => Promise<void> } }).locks
      : undefined);
    if (typeof document === "undefined" || !locks?.request) return; // not a browser tab: always the leader
    this.leader = false;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    this.releaseLeadership = release;
    // Granted to exactly one tab at a time; the next waiting tab gets it
    // the moment the holder closes or stops.
    void locks
      .request(LEADER_LOCK, () => {
        this.leader = true;
        // A page that just opened belongs to the person who opened it.
        if (this.continuous) this.schedule(OPENING_MS, this.intervalMs);
        return held;
      })
      .catch(() => {
        this.leader = true; // locks unusable: behave as before rather than never think
      });
  }

  /** Visible again: the hidden backoff ends now, not up to 5 minutes later. */
  private onVisibility(): void {
    if (!this.continuous || this.pageHidden() || this.cycleInFlight) return;
    this.schedule(1_500, this.intervalMs);
  }

  private pageHidden(): boolean {
    return typeof document !== "undefined" && document.visibilityState === "hidden";
  }

  private cycleInFlight = false;

  private schedule(delayMs: number, intervalMs: number): void {
    if (!this.continuous) return;
    this.timer?.stop();
    // backgroundTimeout, not setTimeout: continuous cognition is a
    // heartbeat, and a heartbeat must not be the reason a process refuses
    // to end. Measured: this one self-rescheduling timer kept
    // tests/live-state-integration.test.ts running forever after its last
    // assertion, which in turn stalled every file queued behind it. stop()
    // below is still the real lifecycle — unref only removes that one
    // consequence.
    this.timer = backgroundTimeout(() => {
      // Do not even attempt a cycle while the user is mid-exchange:
      // come back shortly instead, so the conversation is never
      // competing with autonomous work for the same runtime.
      if (AIService.getInstance().isUserTurnActive()) {
        this.schedule(FAST_INTERVAL_MS, intervalMs);
        return;
      }
      // Another tab holds the leadership lock and is doing this work.
      // Nothing is scheduled here: the lock callback starts this tab's
      // cycles if it ever becomes the leader.
      if (!this.leader) return;
      // Nobody is looking: wait, and let visibilitychange bring it back.
      if (this.pageHidden()) {
        this.schedule(HIDDEN_INTERVAL_MS, intervalMs);
        return;
      }
      this.cycleInFlight = true;
      void this.runCycle()
        .finally(() => {
          this.cycleInFlight = false;
        })
        .then((report) => {
          // A cycle that used no provider and no network can follow
          // quickly; one that did should pace itself.
          const next = report.provider ? intervalMs : FAST_INTERVAL_MS;
          this.schedule(next, intervalMs);
        })
        .catch(() => {
          // Cognition never dies on a failed cycle — it takes the next one.
          this.schedule(intervalMs, intervalMs);
        });
    }, delayMs);
  }

  /* ------------------------------- mission -------------------------------- */

  /**
   * The persistent source of cognition. It survives cycles, restarts
   * and an empty buffer — which is precisely why the buffer emptying
   * can never mean cognition is finished.
   */
  public mission(): CognitiveMission {
    const self = this.self.get();
    let projects: CognitiveMission["projects"] = [];
    try {
      projects = ProjectStore.getInstance()
        .list()
        .filter((project) => project.status === "active")
        .map((project) => ({
          id: project.id,
          name: project.name,
          objective: project.objective || project.description || project.originalRequest || "",
        }));
    } catch {
      projects = [];
    }

    return {
      identity: self.identity.summary,
      longTerm: self.longTermObjectives,
      goals: self.goals,
      projects,
      // Her identity alone is a standing mission: understand and improve
      // the system she is. There is no state in which this is empty.
      active: true,
    };
  }

  /* ------------------------------- observe -------------------------------- */

  public async observeState(): Promise<CognitiveState> {
    const entries = this.knowledge.list();
    const counts = this.knowledge.statusCounts();
    const architecture = ArchitectureMap.getInstance();
    const capabilities = CapabilityRegistry.getInstance();

    let memories = 0;
    try {
      memories = (await AIService.getInstance().getMemories(2000)).length;
    } catch {
      memories = 0;
    }

    const access = SourceAccess.getInstance();
    const status = await access.status();

    return {
      observedAt: Date.now(),
      knowledgeEntries: entries.length,
      knowledgeGaps: this.knowledge.gaps().length,
      verified: counts.verified + counts.tested,
      subsystems: architecture.list().length,
      unfinishedSubsystems: architecture
        .list()
        .filter((subsystem) => subsystem.status !== "working")
        .map((subsystem) => subsystem.id),
      lackingCapabilities: capabilities.lacking().map((capability) => capability.id),
      partialCapabilities: capabilities.partial().map((capability) => capability.id),
      sourceAccess: status.reachable ? "development-runtime" : "static-snapshot",
      runtimeReachable: status.reachable,
      memories,
      openObjectives: this.objectives.open().length,
    };
  }

  /* -------------------------------- cycle --------------------------------- */

  /**
   * One complete self-study cycle. Never throws, never returns "done" —
   * the only way this stops producing cycles is `stop()`.
   */
  public async runCycle(): Promise<StudyCycleReport> {
    // USER COMMUNICATION HAS PRIORITY. A user turn in flight owns the
    // conversation, the runtime and the provider slot; an autonomous
    // cycle starting now would compete for all three and its report
    // would surface as a self-update on top of the user's reply. The
    // cycle is deferred, never cancelled — cognition resumes as soon as
    // the exchange settles.
    if (AIService.getInstance().isUserTurnActive()) {
      const deferred = this.lastReport ?? this.emptyReport(this.blankState());
      return {
        ...deferred,
        note: "Deferred: a user turn is active. User communication takes priority; this cycle will run once the exchange settles.",
      };
    }

    if (this.running) {
      // Cycles never overlap. Every step inside a cycle is bounded by
      // `withDeadline`, so `running` cannot latch on a call that never
      // settles — the previous cycle is genuinely still working.
      const busy = this.lastReport ?? this.emptyReport(this.blankState());
      return { ...busy, note: "A cycle was already in progress; this request returned the previous report." };
    }
    this.running = true;
    this.cycle += 1;
    const startedAt = Date.now();

    try {
      /* 1 — CURRENT STATE ------------------------------------------------ */
      const mission = this.mission();
      const state = await withDeadline(this.observeState(), this.blankState());

      /* 2 — REEVALUATE EXISTING KNOWLEDGE GAPS ---------------------------- */
      const reconciled = this.reconcile();

      /* 2b — A HELD CONCLUSION MAY GO TO GATE 1 ONCE THE LAST ONE IS DECIDED */
      this.promoteHeld();

      /* 3 — SELECT OR GENERATE THE NEXT OBJECTIVE ------------------------- */
      const generatedBefore = this.objectives.open().length;
      const selection = await this.nextObjective(mission, state);
      const generated = this.objectives
        .createdInCycle(this.cycle)
        .map((item) => ({ question: item.question, origin: item.origin }));

      if (!selection) {
        // Structurally unreachable while a mission exists; reported as a
        // real condition rather than silently ending cognition.
        const report = this.emptyReport(state);
        report.note =
          "No objective could be formed this cycle — the mission is empty. Cognition remains running and will regenerate as soon as any mission, project or knowledge state exists.";
        return this.finish(report, startedAt);
      }

      const { objective, source } = selection;
      this.objectives.update(objective.id, {
        status: "investigating",
        attempts: objective.attempts + 1,
      });
      this.recentDomains = [...this.recentDomains, objective.domain].slice(-8);

      /* 4 — RETRIEVE RELEVANT MEMORY -------------------------------------- */
      const memory = await withDeadline(AIService.getInstance().recall(objective.question), []);

      /* 5 + 6 — ROUTE TO AN EXISTING AGENT/TOOL AND INVESTIGATE ----------- */
      AgentEventBus.getInstance().emit({
        type: "task_started",
        taskId: `self-study-${this.cycle}`,
        label: `Self-study: ${objective.question}`,
      });
      const investigation = await withDeadline<Investigation>(this.router.investigate(objective), {
        ok: false,
        agentId: null,
        agentName: this.router.agentFor(objective.domain)?.name ?? "LÉLU (direct)",
        tool: objective.domain,
        origin: "none",
        evidence: [],
        leads: [],
        summary: "The investigation did not finish within its time budget.",
        error: "step-deadline-exceeded",
      });

      /* 7 — CONCLUDE ------------------------------------------------------ *
       * A study ends in a conclusion: what was learned, its evidence, how
       * it applies to her, and whether anything should change. The
       * evidence alone decides when the conclusion is deterministic; a
       * model is consulted at most once per study, only where judgement
       * adds something, and within SYNTHESIS_PER_HOUR. */
      const fingerprint = evidenceFingerprint(investigation.evidence);
      const subject = this.subjectOf(objective);
      const fallbackConclusion = this.deterministic(objective, investigation, subject, fingerprint);
      const evaluation = await withDeadline(this.conclude(objective, investigation, memory, subject, fingerprint), {
        conclusion: fallbackConclusion,
        text: this.renderConclusion(fallbackConclusion, investigation),
        provider: null,
        fallback: true,
      });
      let conclusion: StudyConclusion = evaluation.conclusion;
      const concluded = conclusion.verdict !== "insufficient";

      /* 8 — INCORPORATE INTO SHORT-TERM COGNITIVE STATE ------------------- */
      const learned = this.incorporate(objective, investigation, evaluation.text, conclusion);

      /* 9 — CONSOLIDATE DURABLE LEARNING INTO LONG-TERM MEMORY ------------ */
      const memoryConsolidated = concluded
        ? await withDeadline(this.consolidate(objective, investigation, evaluation.text), false)
        : false;

      /* 9b — A CONCLUSION THAT SAYS "CHANGE" GOES TO GATE 1 --------------- */
      if (concluded && !evaluation.reused) {
        conclusion = this.propose(objective, conclusion, investigation.tool);
      }

      /* 10 — DERIVE THE NEW QUESTIONS THIS LEARNING CREATED ---------------- */
      const derivation = this.derive(
        objective,
        investigation,
        evaluation.text,
        evaluation.provider !== null,
      );
      const derived = derivation.questions;

      // Close out this objective honestly. It is answered only when it
      // concluded; evidence that settled nothing leaves it open.
      //
      // The same evidence on a retry is not progress: an objective whose
      // second attempt returns exactly what the first did is unresolved
      // now, rather than spending a third identical attempt.
      const repeatedEvidence = objective.lastFingerprint === fingerprint;
      if (concluded) {
        this.objectives.update(objective.id, {
          status: "answered",
          lastEvidence: investigation.summary,
          lastFingerprint: fingerprint,
          conclusion,
        });
      } else if (objective.attempts + 1 >= MAX_ATTEMPTS || repeatedEvidence) {
        this.objectives.update(objective.id, {
          status: "unresolved",
          lastEvidence: investigation.error ?? investigation.summary,
          lastFingerprint: fingerprint,
          conclusion,
        });
        // An unresolved question is itself something to understand.
        //
        // The parent goes through quotableQuestion() first. Without it this
        // line nested one question inside another EVERY time it ran —
        // a parent question always ends in "?", so the nesting was
        // guaranteed, not occasional. Observed in a real self-study
        // run, and caught by self-study-loop.test.ts:
        //
        //   Why can I not answer “What do I actually know about
        //   Procedural environment generation, and is it true?” with
        //   the tools I have?
        //
        // That is how a continuous loop degenerates into quoting
        // itself. The model-derived path has been guarded against it
        // all along (see isSelfReferential, which rejects anything
        // with more than one question mark); the line the engine
        // writes itself was not.
        this.enqueue({
          question: `Why can I not answer “${quotableQuestion(objective.question)}” with the tools I have?`,
          detail: `${objective.attempts + 1} attempt(s) through ${investigation.tool} produced no usable evidence: ${
            investigation.error ?? investigation.summary
          }`,
          origin: "unresolved",
          domain: "capability",
          priority: 70,
          createdInCycle: this.cycle,
          parentId: objective.id,
        });
      } else {
        // Left open for another attempt. Priority is not decremented
        // here — `prioritize()` already accounts for attempts, from the
        // base, so the penalty is applied once rather than compounding.
        this.objectives.update(objective.id, {
          status: "open",
          lastEvidence: investigation.error ?? investigation.summary,
          lastFingerprint: fingerprint,
        });
      }

      /* 11 — RECORD A FIELD STUDY, AND KEEP THE NEXT LESSON WAITING ------- */
      if (investigation.session) this.recordFieldStudy(objective, investigation.session, memoryConsolidated);
      this.keepFieldStudy();

      /* Re-prioritize what remains, from the state we now have. */
      this.prioritize(state);

      AgentEventBus.getInstance().emit({
        type: "task_completed",
        taskId: `self-study-${this.cycle}`,
        label: `Self-study: ${objective.question}`,
      });

      const report: StudyCycleReport = {
        cycle: this.cycle,
        startedAt,
        finishedAt: Date.now(),
        objective,
        objectiveSource: source,
        generated,
        agent: investigation.agentName,
        tool: investigation.tool,
        evidenceOrigin: investigation.origin,
        evidence: investigation.evidence,
        evaluation: evaluation.text,
        learned,
        memoryRetrieved: memory.length,
        memoryConsolidated,
        derived,
        derivedFrom: derivation.causes,
        provider: evaluation.provider,
        providerFallback: evaluation.fallback,
        conclusion,
        state: { ...state, openObjectives: this.objectives.open().length },
        bufferRemaining: this.objectives.open().length,
        note:
          reconciled.length > 0
            ? `Reevaluated ${reconciled.length} existing gap(s): ${reconciled.slice(0, 3).join("; ")}`
            : generatedBefore === 0
              ? "Buffer was empty at the start of this cycle — objectives were regenerated from the mission and current state."
              : undefined,
      };
      return this.finish(report, startedAt);
    } catch (error) {
      // A failed cycle is a fact, not a stop condition.
      const report = this.emptyReport(await this.observeState().catch(() => this.blankState()));
      report.note = `Cycle failed and was contained: ${error instanceof Error ? error.message : String(error)}. Cognition continues with the next cycle.`;
      return this.finish(report, startedAt);
    } finally {
      this.running = false;
    }
  }

  private finish(report: StudyCycleReport, startedAt: number): StudyCycleReport {
    report.startedAt = startedAt;
    report.finishedAt = Date.now();
    this.lastReport = report;
    this.history = [...this.history, report].slice(-120);
    this.persistTrace(report);
    for (const listener of this.listeners) {
      try {
        listener(report);
      } catch {
        /* a broken listener never stops cognition */
      }
    }
    return report;
  }

  /** Write the durable trace so the state can be READ without a cycle. */
  private persistTrace(report: StudyCycleReport): void {
    const trace: PersistedCognitiveTrace = {
      cycle: report.cycle,
      finishedAt: report.finishedAt,
      objectiveId: report.objective?.id ?? null,
      question: report.objective?.question ?? null,
      origin: report.objective?.origin ?? null,
      domain: report.objective?.domain ?? null,
      target: report.objective?.target,
      createdInCycle: report.objective?.createdInCycle ?? null,
      objectiveSource: report.objectiveSource,
      agent: report.agent,
      tool: report.tool,
      evidenceOrigin: report.evidenceOrigin,
      evidenceCount: report.evidence.length,
      evaluation: report.evaluation,
      provider: report.provider,
      providerFallback: report.providerFallback,
      learned: report.learned,
      memoryConsolidated: report.memoryConsolidated,
      derived: report.derived,
      conclusion: report.conclusion,
      state: report.state,
      note: report.note,
    };
    try {
      KvStore.getInstance().set(TRACE_KEY, trace);
    } catch {
      // Durability is best-effort; the live report is still available.
    }
  }

  private readTrace(): PersistedCognitiveTrace | null {
    try {
      return KvStore.getInstance().get<PersistedCognitiveTrace>(TRACE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  /* --------------------------- READING THE STATE --------------------------- */

  /**
   * Read LÉLU's current cognitive state.
   *
   * THIS IS A PURE READ. It never runs a cycle, never starts the loop,
   * never calls a provider and never mutates anything. The chat route
   * and the UI both use it, so asking her what she is thinking about
   * REPORTS cognition rather than causing it — and the answer is the
   * same whether or not a user has recently sent a message.
   *
   * It prefers the live in-process report and falls back to the durable
   * trace, so the state is still readable immediately after a reload,
   * before the reloaded loop has completed its first cycle.
   */
  public getCognitiveState(): CognitiveStateView {
    const live = this.lastReport;
    const trace = this.readTrace();
    const open = this.objectives.open();
    const mission = this.mission();

    const source: CognitiveStateView["source"] = live ? "live" : trace ? "persisted" : "none";

    const question = live?.objective?.question ?? trace?.question ?? null;
    const origin = live?.objective?.origin ?? trace?.origin ?? null;
    const domain = live?.objective?.domain ?? trace?.domain ?? null;
    const target = live?.objective?.target ?? trace?.target;
    const createdInCycle = live?.objective?.createdInCycle ?? trace?.createdInCycle ?? null;

    const focus =
      question && origin && domain
        ? {
            question,
            origin,
            domain,
            target,
            createdInCycle,
            whySelected: this.explainSelection(origin, domain, createdInCycle, live?.objectiveSource ?? trace?.objectiveSource),
          }
        : null;

    const investigation =
      live || trace
        ? {
            agent: live?.agent ?? trace?.agent ?? "—",
            tool: live?.tool ?? trace?.tool ?? "—",
            evidenceOrigin: live?.evidenceOrigin ?? trace?.evidenceOrigin ?? "none",
            evidenceCount: live?.evidence.length ?? trace?.evidenceCount ?? 0,
            provider: live?.provider ?? trace?.provider ?? null,
            providerFallback: live?.providerFallback ?? trace?.providerFallback ?? false,
            learned: live?.learned ?? trace?.learned ?? false,
            memoryConsolidated: live?.memoryConsolidated ?? trace?.memoryConsolidated ?? false,
            conclusion: this.answerLine(live?.evaluation ?? trace?.evaluation ?? ""),
          }
        : null;

    // Discoveries: what recent cycles actually established, from the
    // knowledge library entries self-study itself wrote.
    const discoveries = this.knowledge
      .list()
      .filter((entry) => (entry.source ?? "").startsWith("self-study:") || (entry.source ?? "").startsWith("source:"))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 6)
      .map((entry) => `${entry.title} [${entry.status}] — ${this.answerLine(entry.detail)}`);

    // Unresolved: questions she is carrying that are not settled.
    const unresolved = [
      ...this.objectives
        .list()
        .filter((item) => item.status === "unresolved")
        .map((item) => `${item.question} (unresolved: ${item.lastEvidence ?? "no usable evidence"})`),
      ...open
        .filter((item) => item.attempts > 0)
        .map((item) => `${item.question} (attempted ${item.attempts}×, still open)`),
      ...this.knowledge.gaps().map((gap) => `${gap.title} (knowledge status: ${gap.status})`),
    ].slice(0, 8);

    const next = open.find((item) => item.id !== (live?.objective?.id ?? trace?.objectiveId));
    const state = live?.state ?? trace?.state ?? this.blankState();

    return {
      running: this.continuous,
      cycle: this.cycle,
      persistedCycle: trace?.cycle ?? 0,
      lastCycleAt: live?.finishedAt ?? trace?.finishedAt ?? null,
      source,
      focus,
      investigation,
      discoveries,
      unresolved,
      understanding: {
        mission: [
          ...mission.longTerm,
          ...mission.goals,
          ...mission.projects.map((project) => `${project.name}: ${project.objective}`),
        ].filter((item) => item.trim().length > 0),
        knowledgeEntries: state.knowledgeEntries,
        verified: state.verified,
        openGaps: state.knowledgeGaps,
        sourceAccess: state.sourceAccess,
        runtimeReachable: state.runtimeReachable,
        agents: this.agentsInPlay(),
      },
      nextIntended: next
        ? {
            question: next.question,
            origin: next.origin,
            domain: next.domain,
            whySelected: this.explainSelection(next.origin, next.domain, next.createdInCycle, "buffer"),
          }
        : null,
      carried: open.length,
      ...this.conclusionView(),
    };
  }

  /** Plain-language reason a question was chosen — from its provenance. */
  private explainSelection(
    origin: string,
    domain: string,
    createdInCycle: number | null,
    objectiveSource?: string,
  ): string {
    const provenance: Record<string, string> = {
      "knowledge-gap": "an entry in my knowledge library is still untrusted, so I cannot rely on it",
      mission: "it is something my standing mission depends on that I do not yet understand",
      "self-model": "my own model of myself records this as unfinished or hypothetical",
      architecture: "a subsystem or capability is incomplete and I cannot describe it from evidence",
      discovery: "a previous investigation surfaced it",
      contradiction: "evidence contradicted what I believed, and a failure outranks curiosity",
      unresolved: "an earlier attempt produced no usable evidence",
      revalidation: "it is the belief that has gone longest without being re-checked",
      "field-study": "it is the next thing due in a field I study so I can use it for other people",
    };
    const why = provenance[origin] ?? "it was the highest-priority open question";
    const from =
      createdInCycle && createdInCycle > 0 ? ` It was raised in cycle ${createdInCycle}.` : "";
    const how =
      objectiveSource === "generated"
        ? " The buffer was empty, so it was generated from my mission and current state rather than taken from a queue."
        : "";
    return `Selected because ${why} (${domain} question).${from}${how}`;
  }

  /** The ANSWER line of an evaluation, without exposing raw reasoning. */
  private answerLine(evaluation: string): string {
    const line = evaluation.split("\n").find((item) => /^ANSWER\s*:/i.test(item.trim()));
    const text = (line ? line.replace(/^ANSWER\s*:/i, "") : evaluation.split("\n")[0] ?? "").trim();
    return text.length > 400 ? `${text.slice(0, 399)}…` : text;
  }

  /** Agents that actually took part in recent cycles. */
  private agentsInPlay(): string[] {
    const names = new Set<string>();
    for (const report of this.history.slice(-12)) {
      if (report.agent && report.agent !== "—") names.add(`${report.agent} (${report.tool})`);
    }
    if (names.size === 0) {
      const trace = this.readTrace();
      if (trace?.agent && trace.agent !== "—") names.add(`${trace.agent} (${trace.tool})`);
    }
    return [...names];
  }

  /* ------------------------------ reconcile ------------------------------- */

  /**
   * Reevaluate existing knowledge gaps against what is now known. This
   * is the step whose absence made the old loop re-research the same
   * top gap forever: an investigated gap that produced evidence is
   * promoted out of "gap" status, and a verified belief whose evidence
   * has gone stale is pulled back for revalidation.
   */
  private reconcile(): string[] {
    const changes: string[] = [];
    const answered = this.objectives
      .resolved()
      .filter((item) => item.status === "answered" && item.knowledgeId);

    for (const objective of answered) {
      const entry = this.knowledge.get(objective.knowledgeId as string);
      if (!entry) continue;
      if (!GAP_STATUSES.includes(entry.status)) continue;
      // Investigated, evidence recorded → it is no longer an open gap.
      this.knowledge.update(entry.id, {
        status: "learned",
        detail: `${entry.detail}\n\nInvestigated (cycle ${objective.createdInCycle}): ${objective.lastEvidence ?? "evidence recorded"}`,
        source: `self-study:${objective.id}`,
      });
      changes.push(`“${entry.title}” unverified → learned`);
    }

    return changes;
  }

  /* --------------------------- objective supply --------------------------- */

  /**
   * The anti-termination core. Take from the buffer; when the buffer is
   * empty, GENERATE from the mission and the current state and take from
   * that. The buffer emptying is a refill trigger, never a stop.
   */
  private async nextObjective(
    mission: CognitiveMission,
    state: CognitiveState,
  ): Promise<{ objective: StudyObjective; source: "buffer" | "generated" } | null> {
    const buffered = this.objectives.open();
    if (buffered.length > 0) {
      // Still top up in the background so the buffer is never the limit.
      if (buffered.length < 3) {
        this.generate(mission, state);
      }
      return { objective: buffered[0], source: "buffer" };
    }

    this.generate(mission, state);
    const refilled = this.objectives.open();
    if (refilled.length > 0) {
      return { objective: refilled[0], source: "generated" };
    }
    return null;
  }

  /**
   * Generate the next objectives from REAL sources, in priority order.
   * Every branch is grounded in actual state; the final branch is
   * renewable by construction, so this never returns nothing while
   * LÉLU has any knowledge, code, capability or mission at all.
   */
  public generate(mission: CognitiveMission, state: CognitiveState): StudyObjective[] {
    const created: StudyObjective[] = [];
    const add = (input: StudyObjectiveInput): void => {
      const objective = this.enqueue(input);
      if (objective) created.push(objective);
    };

    /* a. Untrusted knowledge — the classic gap. */
    for (const gap of this.knowledge.gaps().slice(0, 4)) {
      const route = this.routeForKnowledge(gap);
      add({
        question: `What do I actually know about ${gap.title}, and is it true?`,
        detail: `KnowledgeLibrary entry “${gap.title}” (${gap.domain}) is ${gap.status}: ${gap.detail}`,
        origin: "knowledge-gap",
        domain: route.domain,
        priority: 80,
        createdInCycle: this.cycle,
        knowledgeId: gap.id,
        target: route.target,
      });
    }

    /* b. Environmental access — she cannot study what she cannot read. */
    if (!state.runtimeReachable) {
      add({
        question: "Why is the development runtime unreachable, and what can I still verify from the build-time snapshot?",
        detail:
          "Source reads are falling back to the STATIC SNAPSHOT. Establish exactly which self-inspection is still trustworthy and which conclusions must be marked build-time only.",
        origin: "self-model",
        domain: "runtime",
        priority: 90,
        createdInCycle: this.cycle,
        target: "engineering-runtime",
      });
    }

    /* c. Her own model of herself: what she has marked unfinished.
       Entries that are themselves records of an unanswered question are
       skipped — re-asking a question by quoting it is self-reference,
       and the "unresolved" objective raised at the end of a failed cycle
       already covers that case properly. */
    const self = this.self.get();
    const selfItems = [...self.unfinished, ...self.hypotheses].filter(
      (item) => !item.startsWith("Unresolved:") && !item.includes("?"),
    );
    for (const item of selfItems.slice(0, 3)) {
      add({
        question: `What is the current state of “${item}”?`,
        detail: "Taken from my own self-model — recorded as unfinished or hypothetical, so it is not yet knowledge.",
        origin: "self-model",
        domain: "architecture",
        priority: 65,
        createdInCycle: this.cycle,
        target: item,
      });
    }

    /* d. Subsystems she cannot yet describe from evidence. */
    for (const subsystemId of state.unfinishedSubsystems.slice(0, 3)) {
      const subsystem = ArchitectureMap.getInstance().get(subsystemId);
      if (!subsystem) continue;
      add({
        question: `What exactly is incomplete in the ${subsystem.name} subsystem?`,
        detail: `ArchitectureMap reports ${subsystem.id} as “${subsystem.status}” across ${subsystem.files.length} file(s). Establish what is missing from the real source.`,
        origin: "architecture",
        domain: "architecture",
        priority: 60,
        createdInCycle: this.cycle,
        target: subsystem.id,
      });
    }

    /* e. Capabilities she does not have, or only partly has. */
    for (const capabilityId of [...state.lackingCapabilities, ...state.partialCapabilities].slice(0, 3)) {
      const capability = CapabilityRegistry.getInstance().get(capabilityId);
      if (!capability) continue;
      add({
        question: `What is genuinely missing before “${capability.name}” works?`,
        detail: `CapabilityRegistry status: ${capability.status}. Limitations: ${capability.limitations.join("; ") || "none recorded"}.`,
        origin: "architecture",
        domain: "capability",
        priority: 55,
        createdInCycle: this.cycle,
        target: capability.id,
      });
    }

    /* e2. Her own self-test suite — a standing check, once per 6-hour window.
       Running her tests is the one way to find real breakage without
       spending a model call: a FAILING test is evidence a deterministic
       conclusion can turn into a proposal. Before this, a cycle only ran
       the suite if a lead happened to mention "test" (0 of 40 cycles did). */
    const window = new Date(Math.floor(Date.now() / SELF_TEST_WINDOW_MS) * SELF_TEST_WINDOW_MS).toISOString().slice(0, 13);
    add({
      question: "Do my own self-tests still pass?",
      detail: "Standing check: run the self-test suite and treat any failure as evidence about my own code.",
      origin: "revalidation",
      domain: "testing",
      priority: 58,
      createdInCycle: this.cycle,
      target: `self-tests@${window}`,
    });

    /* f. The mission itself — the persistent generator. */
    const missionItems = [
      ...mission.longTerm,
      ...mission.goals,
      ...mission.projects.map((project) => `${project.name}: ${project.objective}`),
    ].filter((item) => item.trim().length > 0);

    for (const item of missionItems.slice(0, 3)) {
      add({
        question: `What do I still not understand that “${item}” depends on?`,
        detail: "Derived from the persistent mission — the standing source of cognitive objectives.",
        origin: "mission",
        domain: "architecture",
        priority: 50,
        createdInCycle: this.cycle,
        target: item,
      });
    }

    /* g. Source she has never actually read. */
    if (created.length === 0) {
      const unread = this.nextUnreadSource();
      if (unread) {
        add({
          question: `What does ${unread} actually do?`,
          detail: "A real source file in my own codebase that I have no recorded reading of.",
          origin: "architecture",
          domain: "source",
          priority: 45,
          createdInCycle: this.cycle,
          target: unread,
        });
      }
    }

    /* h. THE FLOOR — renewable by construction.
       Everything verified means the oldest verified belief is the one
       most likely to have drifted from the code. Re-checking it is real
       cognitive work, it produces real evidence, and it can never run
       out. This is why the buffer emptying is not an end state. */
    if (created.length === 0) {
      const oldest = this.oldestCheckedEntry();
      if (oldest) {
        const route = this.routeForKnowledge(oldest);
        add({
          question: `Is what I believe about ${oldest.title} still true?`,
          detail: `Last checked ${new Date(oldest.updatedAt).toISOString()} (status ${oldest.status}). Beliefs about a codebase that keeps changing decay; re-verify against current state.`,
          origin: "revalidation",
          domain: route.domain,
          priority: 35,
          createdInCycle: this.cycle,
          knowledgeId: oldest.id,
          target: route.target,
        });
      } else {
        // No knowledge at all yet: begin from her own architecture.
        add({
          question: "What is this system made of?",
          detail: "No knowledge is recorded yet — start from the architecture map and the real source.",
          origin: "mission",
          domain: "architecture",
          priority: 40,
          createdInCycle: this.cycle,
        });
      }
    }

    return created;
  }

  /**
   * Astrology is a field she studies for the people she talks to, so one lesson always waits in the buffer
   * while one is due: a subject she has not studied, or one whose rule is ready to be tested again. It
   * competes on priority like every other question and never holds more than one place.
   */
  private keepFieldStudy(): void {
    if (this.objectives.open().some((item) => item.domain === "astrology")) return;
    const due = nextLesson();
    if (!due) return;
    this.enqueue({
      question: due.again ? `${due.lesson.title}: do the rules I settled on still hold on new cases?` : due.lesson.question,
      detail: due.lesson.why,
      origin: "field-study",
      domain: "astrology",
      priority: 64,
      createdInCycle: this.cycle,
      // One sitting per hour and subject: the hour makes a later test of the same subject a new objective.
      target: `${lessonSubject(due.lesson.id)}@${new Date().toISOString().slice(0, 13)}`,
    });
  }

  /** What the session proved goes to the same ledgers her other learning uses. */
  private recordFieldStudy(objective: StudyObjective, session: NonNullable<Investigation["session"]>, durable: boolean): void {
    const lesson = lessonFromTarget(objective.target);
    const missed = session.check.asked - session.check.right - session.check.heldBack;
    const title = `astrology ${lesson?.title.toLowerCase() ?? session.lessonId}`;
    LearningLedger.getInstance().record(missed > 0 ? "study-check-missed" : "study-check-held", {
      subject: lessonSubject(session.lessonId),
      detail: `${title}: ${session.check.right} of ${session.check.asked} right, ${missed} wrong`,
    });
    if (session.ruleAfter === session.ruleBefore) return;
    ObjectiveLearning.getInstance().recordStudied({
      topic: title,
      lesson: `In astrology, do not go by “${session.ruleBefore}” It failed ${missed} of ${session.check.asked} tests. Go by: ${session.ruleAfter}`,
      objectiveId: objective.id,
      persistedDurably: durable,
    });
  }

  private enqueue(input: StudyObjectiveInput): StudyObjective | null {
    // Every study states its purpose before it runs.
    return this.objectives.add({
      ...input,
      purpose: input.purpose ?? purposeFor(input.origin, input.domain, input.target),
    });
  }

  /**
   * Which investigation actually answers this knowledge entry, and what
   * it should be pointed at. The target is only ever a real handle the
   * chosen tool can use — a file path for source reads, a subsystem or
   * capability id for inspection, a query for research. Handing a
   * source read a prose title would guarantee a failed investigation and
   * leave the gap open forever, which is precisely the bug this
   * replaces.
   */
  private routeForKnowledge(entry: KnowledgeEntry): { domain: StudyDomain; target?: string } {
    // A lesson is checked by practising it again, never by a web search.
    if (entry.domain === "astrology") {
      return { domain: "astrology", target: lessonFromTarget(entry.subject) ? entry.subject : lessonSubject("applied") };
    }

    // An entry recorded FROM a file is re-verified against that file.
    if (entry.source?.startsWith("source:")) {
      return { domain: "source", target: entry.source.slice("source:".length) };
    }

    if (entry.domain === "selfdev" || entry.domain === "software" || entry.domain === "computing") {
      // Something about her own system: answer it from her own system.
      const subsystem = ArchitectureMap.getInstance()
        .list()
        .find(
          (item) =>
            entry.title.toLowerCase().includes(item.name.toLowerCase()) ||
            entry.detail.toLowerCase().includes(item.id.toLowerCase()),
        );
      if (subsystem) return { domain: "architecture", target: subsystem.id };

      const capability = CapabilityRegistry.getInstance()
        .list()
        .find((item) => entry.title.toLowerCase().includes(item.name.toLowerCase()));
      if (capability) return { domain: "capability", target: capability.id };

      // No specific handle — inspect the architecture as a whole.
      return { domain: "architecture" };
    }

    // Everything else is a question about the world: research it, using
    // the entry's own text as the query.
    return { domain: "research", target: `${entry.title} ${entry.detail}`.slice(0, 200) };
  }

  /** A real source path with no recorded reading, if there is one. */
  private nextUnreadSource(): string | null {
    const read = new Set(
      this.knowledge
        .list()
        .map((entry) => entry.source ?? "")
        .filter((source) => source.startsWith("source:"))
        .map((source) => source.slice("source:".length)),
    );
    const candidates = SourceAccess.getInstance()
      .snapshotPaths("/src/core/")
      .map((path) => path.replace(/^\//, ""));
    for (const path of candidates) {
      if (!read.has(path)) return path;
    }
    return null;
  }

  /** The belief that has gone longest without being checked. */
  private oldestCheckedEntry(): KnowledgeEntry | null {
    const entries = this.knowledge.list();
    if (entries.length === 0) return null;
    return entries.reduce((oldest, entry) => (entry.updatedAt < oldest.updatedAt ? entry : oldest));
  }

  /* ------------------------------- evaluate ------------------------------- */

  /**
   * Weigh the evidence. The provider chain is a cognitive RESOURCE: when
   * it answers, its reading is used; when every provider fails, the
   * deterministic evaluation below is used and the cycle carries on with
   * its state intact. Cognition is never the provider.
   */
  /* ------------------------------- conclude ------------------------------- */

  /** The real handle a study is about. */
  private subjectOf(objective: StudyObjective): string {
    // A windowed target ("self-tests@2026-11-16T18") is one subject across windows.
    const target = objective.target?.trim().replace(/@\d{4}-\d{2}-\d{2}T\d{2}$/, "");
    if (target && (isSourcePath(target) || /^[\w@./~-]{2,80}$/.test(target))) return target;
    if (objective.knowledgeId) return `knowledge:${objective.knowledgeId}`;
    if (target) return target.slice(0, 100);
    return `question:${objective.question.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80)}`;
  }

  private deterministic(
    objective: StudyObjective,
    investigation: Investigation,
    subject: string,
    fingerprint: string,
  ): StudyConclusion {
    return {
      ...deterministicConclusion({ subject, domain: objective.domain, question: objective.question }, investigation),
      subject,
      category: categoryFor(objective.domain, subject),
      synthesizedBy: "deterministic",
      evidenceFingerprint: fingerprint,
      cycle: this.cycle,
      concludedAt: Date.now(),
    };
  }

  private synthesisBudgetLeft(now = Date.now()): boolean {
    this.synthesisTimes = this.synthesisTimes.filter((at) => now - at < 60 * 60_000);
    return this.synthesisTimes.length < SYNTHESIS_PER_HOUR;
  }

  /** Self-study model syntheses spent in the last hour (for reporting and tests). */
  public synthesesThisHour(): number {
    this.synthesisBudgetLeft();
    return this.synthesisTimes.length;
  }

  /**
   * Finish a study. Order of preference, cheapest first:
   *   1. insufficient evidence → say so; no model call
   *   2. same subject, same evidence as an earlier conclusion → reuse it
   *   3. a follow-up read or a re-check, or the hourly budget spent →
   *      conclude from the structured evidence
   *   4. otherwise one bounded model synthesis, grounded or downgraded
   */
  private async conclude(
    objective: StudyObjective,
    investigation: Investigation,
    memory: { prompt: string; response: string; confidence: number }[],
    subject: string,
    fingerprint: string,
  ): Promise<{ conclusion: StudyConclusion; text: string; provider: string | null; fallback: boolean; reused?: boolean }> {
    const deterministic = this.deterministic(objective, investigation, subject, fingerprint);
    const plain = (conclusion: StudyConclusion, fallback = false) => ({
      conclusion,
      text: this.renderConclusion(conclusion, investigation),
      provider: null,
      fallback,
    });

    if (deterministic.verdict === "insufficient") return plain(deterministic);

    const previous = this.objectives.latestConclusionFor(subject);
    if (previous && previous.verdict !== "insufficient" && previous.evidenceFingerprint === fingerprint) {
      const reused: StudyConclusion = {
        ...previous,
        cycle: this.cycle,
        concludedAt: Date.now(),
        held: undefined,
        note: `Same evidence as the study concluded in cycle ${previous.cycle}; nothing new to conclude.`,
      };
      return { ...plain(reused), reused: true };
    }

    if (!JUDGEMENT_ORIGINS.has(objective.origin) || !this.synthesisBudgetLeft()) {
      return plain(deterministic);
    }

    const purpose = objective.purpose ?? purposeFor(objective.origin, objective.domain, objective.target);
    // Ask the gate first: when the background allowance cannot spend a call
    // now, do not build the prompt or spend a slot of the hourly cap.
    const allowance = UsageBudgetGate.getInstance().backgroundAllowance();
    if (allowance.blockedBy) {
      // The need still counts: when the next call becomes available,
      // self-study's claim on it is known.
      UsageBudgetGate.getInstance().noteDemand("self-study");
      return plain({
        ...deterministic,
        note: `Background budget ${allowance.blockedBy === "cap" ? `used (${allowance.usedToday}/${allowance.cap} today)` : allowance.blockedBy === "paused" ? `paused: ${allowance.paused?.reason}` : `pacing (${allowance.remaining} of ${allowance.cap} left today)`}; concluded from the evidence alone.`,
      });
    }
    this.synthesisTimes.push(Date.now());
    // A conclusion can wait; the person's next words cannot (one local model, one set of cores).
    const quiet = untilPersonTalks();
    try {
      const response = await AIService.getInstance().reason(
        synthesisPrompt(objective.question, purpose, subject, investigation, memory.map((item) => item.response)),
        {
          system:
            "You are LÉLU concluding a study of your own system. Use only the evidence given. Never invent files, APIs or results. Propose a change only when the evidence shows something incomplete or broken, and name exactly where.",
          temperature: 0.2,
          maxTokens: 600,
          operation: "self-study",
          signal: quiet.signal,
        },
      ).finally(quiet.done);
      const succeeded =
        response.metadata?.success !== false && response.provider !== "offline" && response.text.trim().length > 0;
      if (!succeeded) {
        const refused = response.metadata?.budgetExhausted as { reason?: string } | undefined;
        return plain(
          {
            ...deterministic,
            note: refused
              ? `Not sent — ${refused.reason ?? "background budget"} Concluded from the evidence alone.`
              : "No AI provider was reachable; concluded from the evidence alone.",
          },
          true,
        );
      }

      const parsed = parseConclusion(response.text);
      if (!parsed.verdict || !parsed.learned) {
        return {
          ...plain({ ...deterministic, note: "The model's reply had no usable conclusion; concluded from the evidence alone." }, true),
          provider: response.provider,
        };
      }

      let conclusion: StudyConclusion = {
        ...deterministic,
        verdict: parsed.verdict,
        learned: parsed.learned,
        relevance: parsed.relevance ?? deterministic.relevance,
        change: undefined,
        expectedBenefit: undefined,
        risks: undefined,
        verification: undefined,
        synthesizedBy: `provider:${response.provider}`,
      };
      if (parsed.verdict === "change") {
        if (parsed.change && isGroundedChange(parsed.change, subject, investigation.evidence)) {
          conclusion = {
            ...conclusion,
            change: parsed.change,
            expectedBenefit: parsed.benefit ?? "Not stated.",
            risks: parsed.risks ?? "Not stated.",
            verification: parsed.verify ?? "Not stated.",
          };
        } else {
          conclusion = {
            ...conclusion,
            verdict: "no-change",
            note: `A change was suggested but it does not name anything the evidence touched, so it was not proposed: ${(parsed.change ?? "(none given)").slice(0, 200)}`,
          };
        }
      }
      const text = [
        this.renderConclusion(conclusion, investigation),
        ...(parsed.next ? [`NEXT: ${parsed.next}`] : []),
      ].join("\n");
      return { conclusion, text, provider: response.provider, fallback: false };
    } catch {
      return plain(
        { ...deterministic, note: "The provider chain raised an error; concluded from the evidence alone." },
        true,
      );
    }
  }

  /** The conclusion as labelled lines. ANSWER stays first: readers of the trace parse it. */
  private renderConclusion(conclusion: StudyConclusion, investigation: Investigation): string {
    const confidence =
      conclusion.verdict === "insufficient"
        ? `unverified — ${investigation.error ?? "the evidence did not settle the question"}`
        : investigation.origin === "development-runtime"
          ? "tested — verified against the real development runtime"
          : investigation.origin === "static-snapshot"
            ? "learned — read from the build-time snapshot"
            : "learned — read from internal runtime state";
    return [
      `ANSWER: ${conclusion.learned}`,
      `CONFIDENCE: ${confidence}.`,
      `VERDICT: ${conclusion.verdict}`,
      `RELEVANCE: ${conclusion.relevance}`,
      ...(conclusion.change ? [`CHANGE: ${conclusion.change}`] : []),
      ...(conclusion.expectedBenefit ? [`BENEFIT: ${conclusion.expectedBenefit}`] : []),
      ...(conclusion.risks ? [`RISKS: ${conclusion.risks}`] : []),
      ...(conclusion.verification ? [`VERIFY: ${conclusion.verification}`] : []),
      ...(conclusion.note ? [`NOTE: ${conclusion.note}`] : []),
    ].join("\n");
  }

  /* --------------------------- Gate 1 hand-off --------------------------- */

  private selfStudyProposals() {
    return ImprovementQueue.getInstance()
      .list()
      .filter((proposal) => proposal.origin?.kind === "self-study");
  }

  /**
   * The self-study proposal the owner has not finished with: awaiting
   * approval, being implemented, implemented but not yet accepted, or
   * returned with feedback. While one exists, no other is proposed — LÉLU
   * advances to the next improvement only after the owner accepts (or
   * rejects) this one.
   */
  public pendingProposal() {
    return this.selfStudyProposals().find((proposal) => !isSettledByOwner(proposal)) ?? null;
  }

  /**
   * A "change" conclusion becomes ONE proposal in the existing improvement
   * queue, at status Proposed. Only one self-study proposal waits for a
   * decision at a time; later ones are held, and promoted in order once it
   * is decided. Nothing here approves, develops or applies anything.
   */
  private propose(objective: StudyObjective, conclusion: StudyConclusion, tool: string): StudyConclusion {
    if (conclusion.verdict !== "change" || !conclusion.change) return conclusion;
    const own = this.selfStudyProposals().filter((proposal) => {
      const origin = proposal.origin;
      return isSelfStudyOrigin(origin) && origin.subject === conclusion.subject;
    });

    const open = own.find((proposal) => !CLOSED_PROPOSAL_STATUSES.includes(proposal.status));
    if (open) return { ...conclusion, proposalId: open.id, held: undefined };

    const rejected = own.find(
      (proposal) => {
        const origin = proposal.origin;
        return proposal.status === "Rejected" && isSelfStudyOrigin(origin) && origin.fingerprint === conclusion.evidenceFingerprint;
      },
    );
    if (rejected) {
      return {
        ...conclusion,
        held: undefined,
        note: `You rejected this proposal (${rejected.id}); it is not raised again until the evidence about ${conclusion.subject} changes.`,
      };
    }

    if (this.pendingProposal()) return { ...conclusion, held: HELD_FOR_DECISION };

    const queue = ImprovementQueue.getInstance();
    const title = `Self-study: ${conclusion.change.replace(/\s+/g, " ").slice(0, 90)}`;
    const proposal = queue.add({
      title,
      problem: conclusion.learned,
      observation: `Concluded by self-study in cycle ${this.cycle}, studying: ${objective.question}${
        objective.purpose ? ` (gap: ${objective.purpose.gap})` : ""
      }`,
      evidence: conclusion.evidence.join("\n"),
      proposedSolution: conclusion.change,
      expectedBenefit: conclusion.expectedBenefit ?? "Not stated.",
      dependencies: [],
      risk: conclusion.risks ?? "Not stated.",
      requiredTools: [tool],
      requiredAgents: [],
      complexity: "low",
      kind: /^(FAILING|ERROR)\s/m.test(conclusion.evidence.join("\n")) ? "Bug" : "Limitation",
      ...(CapabilityRegistry.getInstance().get(conclusion.subject) ? { capabilityId: conclusion.subject } : {}),
      version: "1.0",
      testPlan: conclusion.verification ?? "Not stated.",
      status: "Proposed",
      origin: {
        kind: "self-study",
        objectiveId: objective.id,
        subject: conclusion.subject,
        cycle: this.cycle,
        fingerprint: conclusion.evidenceFingerprint,
      },
    });
    AgentEventBus.getInstance().emit({
      type: "task_completed",
      taskId: `self-study-proposal-${proposal.id.slice(0, 8)}`,
      label: `Self-study proposed for your approval: ${title}`,
    });
    return { ...conclusion, proposalId: proposal.id, held: undefined };
  }

  /**
   * Once no self-study proposal awaits a decision, the most important held
   * conclusion is proposed: failures first, then the study's own priority,
   * then the oldest.
   */
  private promoteHeld(): void {
    if (this.pendingProposal()) return;
    const held = this.objectives
      .conclusions()
      .filter((item) => item.conclusion?.held === HELD_FOR_DECISION && !item.conclusion.proposalId);
    if (held.length === 0) return;
    const failure = (item: StudyObjective): number =>
      /^(FAILING|ERROR)\s/m.test(item.conclusion?.evidence.join("\n") ?? "") ? 1 : 0;
    held.sort(
      (a, b) =>
        failure(b) - failure(a) ||
        (b.basePriority ?? 0) - (a.basePriority ?? 0) ||
        (a.conclusion?.concludedAt ?? 0) - (b.conclusion?.concludedAt ?? 0),
    );
    const next = held[0];
    const conclusion = this.propose(next, { ...(next.conclusion as StudyConclusion), held: undefined }, "self-study");
    this.objectives.update(next.id, { conclusion });
    // Any other held conclusion about the same subject is now covered.
    for (const other of held.slice(1)) {
      if (other.conclusion?.subject === conclusion.subject && conclusion.proposalId) {
        this.objectives.update(other.id, { conclusion: { ...other.conclusion, proposalId: conclusion.proposalId, held: undefined } });
      }
    }
  }

  /** Conclusions and the pending proposal, as the cognitive-state view shows them. */
  private conclusionView(): Pick<CognitiveStateView, "conclusions" | "pendingProposal"> {
    const queue = ImprovementQueue.getInstance();
    const conclusions = this.objectives
      .conclusions()
      .map((item) => item.conclusion as StudyConclusion)
      .filter((conclusion) => conclusion.verdict !== "insufficient")
      .slice(0, 6)
      .map((conclusion) => ({
        subject: conclusion.subject,
        category: conclusion.category,
        verdict: conclusion.verdict,
        learned: conclusion.learned.length > 300 ? `${conclusion.learned.slice(0, 299)}…` : conclusion.learned,
        ...(conclusion.change ? { change: conclusion.change } : {}),
        cycle: conclusion.cycle,
        synthesizedBy: conclusion.synthesizedBy,
        ...(conclusion.proposalId
          ? { proposalId: conclusion.proposalId, proposalStatus: queue.get(conclusion.proposalId)?.status }
          : {}),
        ...(conclusion.held ? { held: conclusion.held } : {}),
      }));
    const pending = this.pendingProposal();
    return {
      conclusions,
      pendingProposal: pending
        ? {
            id: pending.id,
            title: pending.title,
            status: pending.status,
            subject: isSelfStudyOrigin(pending.origin) ? pending.origin.subject : "",
          }
        : null,
    };
  }

  /* ------------------------ incorporate + consolidate ---------------------- */

  /** Update the short-term cognitive state: knowledge + self-model. */
  private incorporate(
    objective: StudyObjective,
    investigation: Investigation,
    evaluation: string,
    conclusion: StudyConclusion,
  ): boolean {
    if (conclusion.verdict === "insufficient" || !investigation.ok || investigation.evidence.length === 0) {
      this.self.addUnfinished(`Unresolved: ${objective.question}`);
      return false;
    }

    const status =
      investigation.origin === "development-runtime"
        ? "tested"
        : investigation.origin === "static-snapshot"
          ? "learned"
          : "inferred";

    if (objective.knowledgeId && this.knowledge.get(objective.knowledgeId)) {
      // Settle the entry that raised the question, rather than piling a
      // parallel entry beside it and leaving the gap open forever.
      const existing = this.knowledge.get(objective.knowledgeId) as KnowledgeEntry;
      this.knowledge.update(existing.id, {
        status,
        detail: `${evaluation}\n\nEvidence (${investigation.tool}, ${investigation.origin}):\n${investigation.evidence.slice(0, 6).join("\n")}`,
        source: objective.target && investigation.tool === "source-read" ? `source:${objective.target}` : `self-study:${investigation.tool}`,
        category: conclusion.category,
      });
    } else {
      // Written by SUBJECT: a second study of the same file, subsystem or
      // capability updates its entry instead of adding a parallel one.
      this.knowledge.upsertBySubject(conclusion.subject, {
        domain: objective.domain === "astrology" ? "astrology" : objective.domain === "research" ? "ai" : "selfdev",
        title: lessonFromTarget(objective.domain === "astrology" ? conclusion.subject : undefined)?.title ?? (isSourcePath(conclusion.subject) || !conclusion.subject.includes(":")
          ? conclusion.subject
          : objective.question.replace(/\?$/, "")),
        detail: `${evaluation}\n\nEvidence (${investigation.tool}, ${investigation.origin}):\n${investigation.evidence.slice(0, 6).join("\n")}`,
        status,
        category: conclusion.category,
        source:
          objective.target && investigation.tool === "source-read"
            ? `source:${objective.target}`
            : `self-study:${investigation.tool}`,
      });
    }

    this.self.addLearning(
      `Cycle ${this.cycle} — ${objective.question} → ${investigation.summary} (${investigation.agentName}/${investigation.tool}, ${investigation.origin})`,
    );
    if (investigation.origin === "development-runtime") {
      this.self.recordDiscovery(`${objective.question} — ${investigation.summary}`);
    }
    return true;
  }

  /**
   * Write the durable learning into long-term memory through the EXISTING
   * Brain, so the next cycle's recall can find it. No second memory system.
   */
  private async consolidate(
    objective: StudyObjective,
    investigation: Investigation,
    evaluation: string,
  ): Promise<boolean> {
    if (!investigation.ok || investigation.evidence.length === 0) {
      return false;
    }
    const kind = objective.domain === "research" || objective.domain === "astrology" ? "knowledge" : "system";
    const summary = [
      `Self-study cycle ${this.cycle}: ${objective.question}`,
      evaluation.split("\n").slice(0, 3).join(" "),
      `(via ${investigation.agentName} / ${investigation.tool}, evidence ${investigation.origin})`,
    ].join(" ");
    const keywords = [
      objective.domain,
      objective.origin,
      investigation.tool,
      ...(objective.target ? [objective.target] : []),
      ...objective.question.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 4).slice(0, 6),
    ];
    return AIService.getInstance().consolidate(kind, summary, keywords);
  }

  /* -------------------------------- derive -------------------------------- */

  /**
   * The questions this learning created. This is what makes cycle 12
   * exist because of cycle 11 rather than because something pre-queued it.
   */
  private derive(
    objective: StudyObjective,
    investigation: Investigation,
    evaluation: string,
    providerEvaluated: boolean,
  ): { questions: string[]; causes: { question: string; cause: string; evidence?: string }[] } {
    const derived: string[] = [];
    const causes: { question: string; cause: string; evidence?: string }[] = [];
    const push = (input: StudyObjectiveInput, cause: string, evidence?: string): void => {
      // A question that quotes the question that produced it is not a
      // new question — it is the loop talking to itself. Reject it.
      if (this.isSelfReferential(input.question, objective.question)) return;
      const created = this.enqueue(input);
      if (created) {
        derived.push(created.question);
        causes.push({ question: created.question, cause, evidence });
      }
    };

    /* The model's own NEXT line — but only when a PROVIDER actually
       produced it. The deterministic fallback's NEXT is a placeholder
       phrased from the question itself; promoting that to an objective
       would manufacture questions instead of discovering them. */
    if (providerEvaluated) {
      const nextLine = evaluation.split("\n").find((line) => /^NEXT\s*:/i.test(line.trim()));
      const question = nextLine?.replace(/^NEXT\s*:/i, "").trim() ?? "";
      // A model's follow-up is only adopted when it is a WELL-FORMED
      // question. Models splice recalled memories, evaluation fragments
      // and whole sentences into their NEXT line; adopting that verbatim
      // produces objectives like "What role does Your name is Lélu. play
      // here?" — noise that then consumes real cycles.
      if (this.isAdoptableQuestion(question)) {
        push({
          question: question.endsWith("?") ? question : `${question}?`,
          detail: `Raised by the evaluation of “${objective.question}” in cycle ${this.cycle}.`,
          origin: "discovery",
          domain: objective.domain,
          priority: 75,
          createdInCycle: this.cycle,
          parentId: objective.id,
        }, "provider-next", nextLine?.trim());
      }
    }

    /* Concrete leads the tool itself surfaced — files, subsystems, findings.
       These are the reliable source of genuinely new questions: they name
       something real that the investigation touched. */
    // Only leads that name something real in LÉLU become studies. Titles of
    // papers and articles from research tools are not parts of her.
    const knownId = (id: string): boolean =>
      Boolean(ArchitectureMap.getInstance().get(id) ?? CapabilityRegistry.getInstance().get(id));
    const relevantLeads = investigation.leads.filter((lead) => isRelevantLead(lead, investigation.tool, knownId));
    for (const lead of relevantLeads.slice(0, 2)) {
      const isPath = lead.includes("/");
      push({
        question: isPath
          ? `What does ${lead} contribute to ${objective.target ?? "this subsystem"}?`
          : `What is the state of ${lead}?`,
        detail: `Surfaced while investigating “${objective.question}” with ${investigation.tool} in cycle ${this.cycle}.`,
        origin: "discovery",
        domain: isPath ? "source" : this.domainForLead(lead),
        priority: 62,
        createdInCycle: this.cycle,
        parentId: objective.id,
        target: lead,
      }, "lead", `${investigation.tool} surfaced ${lead}`);
    }

    /* Evidence of a failure. Keyed by the FAILURE ITSELF, not by the
       question that surfaced it: the same broken thing found again is
       the same question, so it dedupes instead of nesting. */
    // A wrong answer in a practice session is learning, not a broken part of her.
    const failureLine = objective.domain === "astrology" ? undefined : investigation.evidence.find((line) =>
      /\b(fail|failed|failing|error|unreachable|missing|not implemented|cannot)\b/i.test(line),
    );
    if (failureLine) {
      const signature = this.failureSignature(failureLine);
      push({
        question: `What is causing this failure: ${signature}?`,
        detail: `Observed while investigating “${objective.question}” with ${investigation.tool}: ${failureLine.slice(0, 240)}`,
        origin: "contradiction",
        domain: objective.domain === "research" ? "runtime" : objective.domain,
        priority: 85,
        createdInCycle: this.cycle,
        parentId: objective.id,
        // The signature is the identity of this failure — the same
        // failure never becomes a second objective.
        target: signature,
      }, "failure", failureLine.slice(0, 200));
    }

    /* A snapshot-only answer is genuinely weaker — say so and plan to
       redo it, keyed to the thing read rather than to the question. */
    // Only when the target is a real handle: "the snapshot for
    // <a failure sentence>" is not a question anything can answer.
    if (investigation.origin === "static-snapshot" && this.isReferenceableTarget(objective.target)) {
      push({
        question: `Does the live workspace still match the build-time snapshot for ${objective.target}?`,
        detail:
          "This answer came from the STATIC SNAPSHOT, not the development runtime, so it may be behind the working tree. Re-verify when the runtime is reachable.",
        origin: "revalidation",
        domain: objective.domain,
        priority: 40,
        createdInCycle: this.cycle,
        parentId: objective.id,
        target: objective.target,
      }, "snapshot-revalidation", `read of ${objective.target} came from the build-time snapshot`);
    }

    return { questions: derived, causes };
  }

  /**
   * Would this "new" question just be restating the one that produced
   * it? Nested self-quotation is the failure mode that turns a
   * continuous loop into an echo chamber, so it is rejected outright.
   */
  /**
   * Is a model-proposed follow-up worth carrying as an objective?
   *
   * Guards against the ways a NEXT line goes wrong in practice: a
   * spliced sentence or recalled memory ("What role does Your name is
   * Lélu. play here?"), internal scaffolding leaking through, a bare
   * statement, or something too long to be a question at all. A
   * malformed follow-up is not a discovery — it is noise that would
   * consume real cycles.
   */
  private isAdoptableQuestion(candidate: string): boolean {
    const text = candidate.trim();
    if (text.length < 12 || text.length > 160) return false;

    // Internal scaffolding must never become a question.
    if (/(ANSWER|CONFIDENCE|NEXT|EVIDENCE|QUESTION I AM INVESTIGATING)\s*:/i.test(text)) return false;
    if (/(self-study cycle|recall \(|recent \[|\bcycle \d+:)/i.test(text)) return false;

    // A whole sentence spliced into the middle: ". " or ": " followed by
    // more prose, or an embedded assertion like "X is Y."
    if (/[.!]\s+\S/.test(text.slice(0, -1))) return false;
    if (/:\s/.test(text)) return false;

    // It has to actually be a question.
    if (!/^(what|which|why|how|where|who|when|does|do|is|are|can|could|should|would|will|has|have)\b/i.test(text)) {
      return false;
    }
    return true;
  }

  private isSelfReferential(candidate: string, parent: string): boolean {
    const normalize = (text: string): string =>
      text.toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
    const child = normalize(candidate);
    const source = normalize(parent);
    if (child.includes(source) || source.includes(child)) return true;
    // Also catch a chain that has already nested: quoted text inside a
    // question that is itself a question.
    return (candidate.match(/\?/g) ?? []).length > 1;
  }

  /**
   * A stable identity for an observed failure, independent of wording.
   *
   * Reduced to a SINGLE clause: evidence lines are often several
   * sentences, and splicing all of them into "What is causing this
   * failure: …?" produces a question with whole sentences buried in the
   * middle. The first clause identifies the failure; the rest is
   * preserved as the objective's detail, not its title.
   */
  private failureSignature(line: string): string {
    const normalized = line
      .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, "")
      .replace(/\b\d+\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
    // First sentence/clause only, and never trailing punctuation that
    // would read as a spliced statement.
    const firstClause = normalized.split(/[.!?](?:\s|$)/)[0] ?? normalized;
    return firstClause.replace(/[\s.:;,—-]+$/, "").slice(0, 100).trim();
  }

  /**
   * Can this target be named inside a follow-up question? Only a real
   * handle — a path or an identifier — reads correctly and can actually
   * be re-investigated. A failure signature or a prose title cannot.
   */
  private isReferenceableTarget(target: string | undefined): target is string {
    if (!target) return false;
    const t = target.trim();
    return t.length > 2 && t.length < 80 && !/[.!?]\s/.test(t) && !/:\s/.test(t) && /^[\w@./~-]+$/.test(t);
  }

  private domainForLead(lead: string): StudyDomain {
    if (/provider|runtime|network/i.test(lead)) return "runtime";
    if (/test/i.test(lead)) return "testing";
    if (/memory/i.test(lead)) return "memory";
    if (CapabilityRegistry.getInstance().get(lead)) return "capability";
    if (ArchitectureMap.getInstance().get(lead)) return "architecture";
    return "architecture";
  }

  /* ------------------------------ prioritize ------------------------------ */

  /**
   * Recompute priority from current state, so what matters next follows
   * from what is actually true now rather than from insertion order.
   */
  private prioritize(state: CognitiveState): void {
    // How many of the last few cycles already worked each domain. A
    // permanently-true condition (an unreachable runtime, say) would
    // otherwise keep re-winning the priority contest forever and starve
    // every other question — thinking in a circle rather than moving.
    const recentDomains = this.recentDomains.slice(-4);

    // Collected, then applied in one write. Writing per objective
    // persisted the whole array once per objective — see
    // StudyObjectives.applyPriorities.
    const rescored = new Map<string, number>();

    for (const objective of this.objectives.open()) {
      // The attempts penalty, the age nudge, the fatigue penalty and the
      // clamp all live in computePriority now, with the numbers this
      // method has always used. What stays here is the part that is
      // genuinely about STUDY objectives: which conditions matter and
      // by how much.
      //
      // Starting from basePriority is computePriority's contract, not a
      // choice made here: adjustments must never compound, or a question
      // that lost the contest once would sink forever.
      const adjustments: PriorityAdjustment[] = [];
      // A blocked environment blocks everything downstream of it.
      if (objective.domain === "runtime" && !state.runtimeReachable) {
        adjustments.push({ reason: "runtime unreachable", delta: 20 });
      }
      // Contradictions and failures outrank curiosity.
      if (objective.origin === "contradiction") {
        adjustments.push({ reason: "contradiction", delta: 15 });
      }
      // Questions created by real discoveries beat pre-seeded ones.
      if (objective.origin === "discovery") {
        adjustments.push({ reason: "from a real discovery", delta: 8 });
      }
      // Snapshot-only re-verification waits until the runtime is back.
      if (objective.origin === "revalidation" && !state.runtimeReachable) {
        adjustments.push({ reason: "revalidation needs the runtime", delta: -15 });
      }

      const clamped = computePriority({
        basePriority: objective.basePriority ?? objective.priority,
        adjustments,
        attempts: objective.attempts,
        createdAt: objective.createdAt,
        recentSameKind: recentDomains.filter((domain) => domain === objective.domain).length,
      });
      if (clamped !== objective.priority) {
        rescored.set(objective.id, clamped);
      }
    }

    this.objectives.applyPriorities(rescored);
  }

  /* -------------------------------- helpers ------------------------------- */

  private blankState(): CognitiveState {
    return {
      observedAt: Date.now(),
      knowledgeEntries: 0,
      knowledgeGaps: 0,
      verified: 0,
      subsystems: 0,
      unfinishedSubsystems: [],
      lackingCapabilities: [],
      partialCapabilities: [],
      sourceAccess: "static-snapshot",
      runtimeReachable: false,
      memories: 0,
      openObjectives: 0,
    };
  }

  private emptyReport(state: CognitiveState): StudyCycleReport {
    return {
      cycle: this.cycle,
      startedAt: Date.now(),
      finishedAt: Date.now(),
      objective: null,
      objectiveSource: "none",
      generated: [],
      agent: "—",
      tool: "—",
      evidenceOrigin: "none",
      evidence: [],
      evaluation: "",
      learned: false,
      memoryRetrieved: 0,
      memoryConsolidated: false,
      derived: [],
      derivedFrom: [],
      provider: null,
      providerFallback: false,
      conclusion: null,
      state,
      bufferRemaining: this.objectives.open().length,
    };
  }
}
