/**
 * ==========================================================
 * LÉLU
 * IMPROVEMENT QUEUE — the persistent self-improvement pipeline
 *
 * Every proposal carries the full engineering record: problem,
 * observation, evidence, proposed solution, expected benefit,
 * dependencies, risk, required tools/agents, complexity, test
 * plan — and a status that moves through an explicit workflow:
 *
 *   Detected → Analyzing → Proposed → Approved → In Development
 *   → Testing → Evaluation → Ready → Integrated
 *   → Rejected | Rolled Back
 *
 * Proposals are created by the opportunity detector (from real
 * diagnostics and state) and by the user. Nothing here modifies
 * production — implementation happens in the sandbox first.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import {
  isActiveLifecycle,
  lifecycleFromStatus,
  sameTopic,
  type ImprovementLifecycle,
  type LifecycleEvent,
} from "./ImprovementLifecycle";

export type OpportunityKind =
  | "Bug"
  | "Limitation"
  | "Optimization"
  | "New Capability"
  | "Experiment"
  | "Opportunity";

export type ImprovementStatus =
  | "Detected"
  | "Analyzing"
  | "Proposed"
  | "Approved"
  | "In Development"
  | "Testing"
  | "Evaluation"
  | "Ready"
  | "Applying"
  | "Integrated"
  | "Recorded"
  | "Failed"
  | "Blocked"
  | "Rejected"
  /** No longer true: the capability changed after it was proposed (the reason is kept in `superseded`). */
  | "Superseded"
  | "Rolled Back";

/**
 * What each status means to the owner. The stored values stay as they were
 * (proposals already persisted keep working); these are the names shown.
 *
 *   Detected / Analyzing / Proposed → pending approval
 *   Approved      → queued: approved, development not yet started
 *   In Development / Testing → developing: code being generated / checked
 *   Ready         → ready for review: a generated, verified diff exists
 *   Applying      → the reviewed diff is being written to the real project
 *   Integrated    → APPLIED to the real project and verified there
 *   Recorded      → the result was recorded; the real project was NOT changed
 *   Failed        → a run ended without a usable change (the reason is kept)
 *   Blocked       → a permission or prerequisite stopped the run (see blocked)
 *   Rolled Back   → applied, failed verification, and was restored
 */
export const IMPROVEMENT_STATUS_LABELS: Record<ImprovementStatus, string> = {
  Detected: "Pending approval",
  Analyzing: "Pending approval",
  Proposed: "Pending approval",
  Approved: "Approved — queued",
  "In Development": "Developing",
  Testing: "Developing — checks running",
  Evaluation: "Developing — evaluating",
  Ready: "Ready for review",
  Applying: "Applying",
  Integrated: "Integrated (applied)",
  Recorded: "Recorded (not applied)",
  Failed: "Failed",
  Blocked: "Blocked",
  Rejected: "Rejected",
  Superseded: "No longer needed",
  "Rolled Back": "Rolled back",
};

/** Statuses in which approval may start (or restart) development. */
export const PENDING_APPROVAL_STATUSES: ImprovementStatus[] = ["Detected", "Analyzing", "Proposed"];
/** Statuses that mean a run is in flight right now. */
export const RUNNING_STATUSES: ImprovementStatus[] = ["In Development", "Testing", "Evaluation", "Applying"];

/**
 * Runs execute inside the page that started them, so when stored state is
 * loaded nothing can be running yet. A proposal saved mid-run (the page was
 * closed or reloaded) would otherwise show "Developing" / "Applying" forever.
 * It becomes Failed with the reason, and can be developed again.
 */
export function recoverInterrupted(proposals: ImprovementProposal[], now = Date.now()): ImprovementProposal[] {
  if (!proposals.some((proposal) => RUNNING_STATUSES.includes(proposal.status))) return proposals;
  return proposals.map((proposal) => {
    if (!RUNNING_STATUSES.includes(proposal.status)) return proposal;
    const error = `Interrupted: the ${proposal.status === "Applying" ? "apply" : "development run"} stopped when the page that ran it closed. Nothing is running now.`;
    const lastExecution = proposal.lastExecution
      ? { ...proposal.lastExecution, finished: proposal.lastExecution.finished ?? now, outcome: "Failed" as const, error }
      : undefined;
    return { ...proposal, status: "Failed", updated: now, ...(lastExecution ? { lastExecution } : {}) };
  });
}

/** Why a proposal is Blocked, and what unblocks it. */
export interface ProposalBlock {
  reason: string;
  /** Autonomy level the blocked action needs, when that is the cause. */
  requiredAutonomy?: number;
  /** The concrete action that unblocks it. */
  unblock: string;
  /** Which action was blocked, so a retry repeats the right one. */
  action: "develop" | "apply";
  at: number;
}

/** One real development or apply run, as measured. */
export interface ProposalExecution {
  executionId: string;
  kind: "develop" | "apply";
  started: number;
  finished?: number;
  /** Provider and model that generated the change (from the response, not assumed). */
  agent?: string;
  plan?: string;
  filesInspected: string[];
  filesChanged: string[];
  /** Unified diff of the generated change, from the workspace copy. */
  diff?: string;
  /** Isolated workspace copy the change was staged in. */
  workspaceId?: string;
  checks: Array<{ name: string; ok: boolean | null; detail: string }>;
  /** The relevant test files this change is checked with (copy, then project). */
  tests?: string[];
  outcome?: ImprovementStatus;
  rollback?: { ok: boolean; restored: string[]; error?: string };
  error?: string;
}

export const IMPROVEMENT_STATUSES: ImprovementStatus[] = [
  "Detected",
  "Analyzing",
  "Proposed",
  "Approved",
  "In Development",
  "Testing",
  "Evaluation",
  "Ready",
  "Applying",
  "Integrated",
  "Recorded",
  "Failed",
  "Blocked",
  "Rejected",
  "Superseded",
  "Rolled Back",
];

export type ProposalOrigin =
  | { kind: "self-study"; objectiveId: string; subject: string; cycle: number; fingerprint?: string }
  | {
      kind: "engineering-cognition";
      findingId: string;
      runId: string;
      treeDigest: string;
      confidence: "verified" | "observed" | "speculative";
    };

export type SelfStudyOrigin = Extract<ProposalOrigin, { kind: "self-study" }>;

/** Narrow a proposal origin without asserting: self-study fields only exist there. */
export function isSelfStudyOrigin(origin: ProposalOrigin | undefined): origin is SelfStudyOrigin {
  return origin?.kind === "self-study";
}

/**
 * What an implemented proposal actually did.
 *
 * A proposal that only says "Integrated" cannot be checked later: the
 * evidence lived in a report, and the report drifted from the code. This
 * record keeps the measured before/after, the files and their hashes, the
 * checks that ran and their exit codes on the proposal itself, so the
 * claim and its measurement travel together.
 */
export interface ImplementationRecord {
  findingId: string;
  /** The delivery commit, once one exists. */
  commit?: string;
  files: Array<{ path: string; beforeSha256: string | null; afterSha256: string }>;
  detector: { metric: string; before: number; after: number };
  criteria: Array<{ metric: string; before: number; after: number; target: number; met: boolean }>;
  checks: Array<{ name: string; command: string; exitCode: number; expectation: string; met: boolean }>;
  tests: Array<{ file: string; total: number; passed: number; failed: number }>;
  behavior: Record<string, boolean | number | string>;
  evidence: string[];
  note?: string;
  at: number;
}

export interface ImprovementProposal {
  id: string;
  title: string;
  problem: string;
  observation: string;
  evidence: string;
  proposedSolution: string;
  expectedBenefit: string;
  dependencies: string[];
  risk: string;
  requiredTools: string[];
  requiredAgents: string[];
  complexity: "low" | "medium" | "high";
  kind: OpportunityKind;
  status: ImprovementStatus;
  /** Which capability id this proposal targets, if any. */
  capabilityId?: string;
  version: string;
  testPlan: string;
  created: number;
  updated: number;
  /** Why it was closed as no longer true, and when (status Superseded). */
  superseded?: { reason: string; at: number };
  /** Version-history id of the candidate snapshot, once developed. */
  candidateSnapshotId?: string;
  /** Rollback point (sandbox snapshot id) if this was rolled back. */
  rollbackSnapshotId?: string;
  /** Set while Blocked: why, and what unblocks it. */
  blocked?: ProposalBlock;
  /** The latest real development or apply run, with its evidence. */
  lastExecution?: ProposalExecution;
  /** Earlier runs, newest last (bounded). */
  executions?: ProposalExecution[];
  /**
   * The reconciled lifecycle — orthogonal to the workflow status. It answers
   * "does this still describe the system?", which the status alone never
   * could: an Integrated proposal and a limitation that has since been
   * removed both had to sit in the active list.
   */
  lifecycle?: ImprovementLifecycle;
  lifecycleReason?: string;
  /** Set when another proposal supersedes this one (a duplicate, or done). */
  supersededBy?: string;
  /** When a run's own checks verified the improvement. */
  verifiedAt?: number;
  /** Every lifecycle transition, oldest first (bounded, append-only). */
  history?: LifecycleEvent[];
  /**
   * Where the proposal came from, when it was not the opportunity detector
   * or the user. A self-study conclusion carries the objective it concluded;
   * an engineering-cognition finding carries the run, the finding id and the
   * digest of the code it was measured from, so the chain
   * inspection → finding → proposal can be followed back.
   */
  origin?: ProposalOrigin;
  /** Measured results, once the change has been implemented and checked. */
  implementation?: ImplementationRecord;
  /**
   * Gate 2: the owner's decision after seeing the implemented change.
   * "returned" means: address the feedback before anything else advances.
   */
  ownerDecision?: OwnerDecision;
  /**
   * Earlier Gate 2 returns, oldest first. When a returned proposal is
   * developed again its decision moves here, so the new implementation is
   * judged afresh and the engineering agent is given the feedback to address.
   */
  ownerFeedbackHistory?: OwnerDecision[];
}

export interface OwnerDecision {
  decision: "accepted" | "returned";
  at: number;
  note?: string;
}

/** Statuses where an implementation exists for the owner to accept or return. */
export const AWAITING_ACCEPTANCE_STATUSES: ImprovementStatus[] = ["Ready", "Integrated", "Recorded"];

/**
 * Is this proposal finished from the owner's point of view? Only a rejection,
 * a rollback, or the owner's acceptance ends one. Anything else — awaiting
 * approval, in development, failed or blocked (both need a decision),
 * implemented but not yet accepted, or returned with feedback — is still open
 * and holds the next self-study proposal back.
 */
export function isSettledByOwner(proposal: ImprovementProposal): boolean {
  if (proposal.status === "Rejected" || proposal.status === "Rolled Back") return true;
  return proposal.ownerDecision?.decision === "accepted";
}

const KEY = "lelu.improvements.v1";

/** Seed proposals from the actual audit — real observations, not fiction. */
function seedProposals(): ImprovementProposal[] {
  const now = Date.now();
  const base = {
    observation: "Observed during the architecture audit.",
    evidence: "Architecture map + capability registry audit",
    status: "Proposed" as ImprovementStatus,
    version: "1.0",
    created: now,
    updated: now,
  };
  return [
    {
      ...base,
      id: "improve-shared-assets",
      title: "Unify sketch/render asset handling",
      kind: "Optimization",
      problem: "Sketch and Render manage assets with separate stores and formats.",
      proposedSolution: "Introduce a shared asset pipeline (common metadata, import/export, project attachment).",
      expectedBenefit: "One asset model; agents and workflows reuse the same tools.",
      dependencies: ["creative", "projects"],
      risk: "Migration of existing sketch/render records.",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "medium",
      capabilityId: "creative-tools",
      testPlan: "Create a sketch and a render, attach both through the shared pipeline, verify project context lists both.",
    },
    {
      ...base,
      id: "improve-video-editing",
      title: "Add a video editing layer",
      kind: "Limitation",
      problem: "The video pipeline stops at projects/scenes/assets — there is no editing layer.",
      proposedSolution: "Add a timeline/sequence model (clip in/out points, ordering, transitions) on top of VideoProject.",
      expectedBenefit: "LÉLU can assemble sequences even before cloud generation exists.",
      dependencies: ["creative"],
      risk: "None (additive model).",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "medium",
      capabilityId: "video",
      testPlan: "Create a project, add shots, build a timeline sequence, verify order and durations.",
    },
    {
      ...base,
      id: "improve-reusable-workflows",
      title: "Add reusable agent workflows",
      kind: "New Capability",
      problem: "Agents run one-off prompts; there is no saved, reusable sequence of steps.",
      proposedSolution: "A workflow model (ordered steps with tool calls + inputs) that any agent can run.",
      expectedBenefit: "Recurring pipelines become one click instead of repeated prompts.",
      dependencies: ["agents"],
      risk: "Workflow/tool contract design.",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "high",
      capabilityId: "workflows",
      testPlan: "Define a 3-step workflow, run it through an agent, verify step order and result capture.",
    },
    {
      ...base,
      id: "experiment-memory-ranking",
      title: "Experiment: project-aware memory ranking",
      kind: "Experiment",
      problem: "Memory retrieval is global — it does not rank by the active project.",
      proposedSolution: "Bias memory retrieval by project relevance when project context exists.",
      expectedBenefit: "More relevant recalls during project work.",
      dependencies: ["memory", "projects"],
      risk: "May reduce general recall quality.",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "medium",
      capabilityId: "memory",
      testPlan: "Seed memories for two projects, retrieve under each context, measure overlap.",
    },
    {
      ...base,
      id: "improve-regression-tests",
      title: "Automated regression testing for self-development",
      kind: "Opportunity",
      problem: "Self-tests exist but are only run on demand.",
      proposedSolution: "Run the self-test suite automatically after every improvement cycle and record results.",
      expectedBenefit: "Candidates can't be marked Ready on compiles alone.",
      dependencies: ["self-development"],
      risk: "None.",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "low",
      capabilityId: "self-development",
      testPlan: "Trigger a fake cycle, verify the suite runs and results are recorded with the version.",
    },
    {
      ...base,
      id: "improve-avatar-cognition",
      title: "Connect avatar presence to cognition",
      kind: "Opportunity",
      problem: "Avatar presence states (listening/thinking/speaking/idle) are configured but not driven by live cognition.",
      proposedSolution: "Feed dialogue/thinking/speaking state into the avatar presence config automatically.",
      expectedBenefit: "The avatar feels alive and consistent with LÉLU's actual state.",
      dependencies: ["avatar", "cognition"],
      risk: "None (additive read).",
      requiredTools: ["sandbox"],
      requiredAgents: ["Engineering Agent"],
      complexity: "low",
      capabilityId: "avatar",
      testPlan: "Trigger thinking, verify the avatar presence state updates from the live signal.",
    },
  ];
}

export default class ImprovementQueue {
  private static instance: ImprovementQueue | null = null;
  private proposals: ImprovementProposal[];
  private readonly listeners = new Set<(proposals: ImprovementProposal[]) => void>();

  private constructor() {
    const stored = KvStore.getInstance().get<ImprovementProposal[]>(KEY);
    this.proposals = stored && stored.length > 0 ? recoverInterrupted(stored) : seedProposals();
    if (!stored || stored.length === 0 || this.proposals !== stored) {
      this.persist();
    }
  }

  public static getInstance(): ImprovementQueue {
    if (!ImprovementQueue.instance) {
      ImprovementQueue.instance = new ImprovementQueue();
    }
    return ImprovementQueue.instance;
  }

  private persist(): void {
    try {
      KvStore.getInstance().set(KEY, this.proposals);
    } catch {
      // best-effort
    }
    for (const listener of this.listeners) {
      try { listener(this.list()); } catch { /* contained */ }
    }
  }

  public subscribe(listener: (proposals: ImprovementProposal[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.list());
    return () => this.listeners.delete(listener);
  }

  public list(): ImprovementProposal[] {
    return [...this.proposals].sort((a, b) => b.updated - a.updated);
  }

  public get(id: string): ImprovementProposal | undefined {
    return this.proposals.find((proposal) => proposal.id === id);
  }

  public add(input: Omit<ImprovementProposal, "id" | "created" | "updated" | "status"> & { status?: ImprovementStatus }): ImprovementProposal {
    const created: ImprovementProposal = {
      ...input,
      id: crypto.randomUUID(),
      status: input.status ?? "Detected",
      created: Date.now(),
      updated: Date.now(),
    };
    this.proposals = [created, ...this.proposals];
    this.persist();
    return created;
  }

  /** Merge remote proposals without overwriting newer local state. */
  public mergeRemote(proposals: ImprovementProposal[]): void {
    let changed = false;
    const byId = new Map(this.proposals.map((proposal) => [proposal.id, proposal]));
    for (const remote of proposals) {
      const local = byId.get(remote.id);
      if (!local || remote.updated > local.updated) {
        byId.set(remote.id, remote);
        changed = true;
      }
    }
    if (changed) {
      this.proposals = [...byId.values()];
      this.persist();
    }
  }

  /** Close a proposal that is no longer true (the capability it targeted changed), keeping the reason. */
  public supersede(id: string, reason: string): void {
    this.update(id, { status: "Superseded", superseded: { reason, at: Date.now() } });
  }

  public update(id: string, patch: Partial<ImprovementProposal>): void {
    this.proposals = this.proposals.map((proposal) =>
      proposal.id === id ? { ...proposal, ...patch, updated: Date.now() } : proposal,
    );
    this.persist();
  }

  /**
   * Record the owner's Gate 2 decision. Only an implemented proposal can be
   * accepted or returned; anything else is refused (returns false).
   */
  public recordOwnerDecision(id: string, decision: OwnerDecision["decision"], note?: string): boolean {
    const proposal = this.get(id);
    if (!proposal || !AWAITING_ACCEPTANCE_STATUSES.includes(proposal.status)) return false;
    // A decision replacing an earlier "returned" keeps that feedback on record.
    const history = proposal.ownerDecision?.decision === "returned"
      ? { ownerFeedbackHistory: [...(proposal.ownerFeedbackHistory ?? []), proposal.ownerDecision].slice(-8) }
      : {};
    this.update(id, { ...history, ownerDecision: { decision, at: Date.now(), ...(note?.trim() ? { note: note.trim().slice(0, 1000) } : {}) } });
    return true;
  }

  /**
   * May this proposal be developed (again) without a new owner decision?
   * An implementation the owner ACCEPTED at Gate 2 is finished: replacing it
   * would put an unreviewed diff under the owner's acceptance.
   */
  public canRedevelop(id: string): { ok: true } | { ok: false; reason: string } {
    const proposal = this.get(id);
    if (!proposal) return { ok: false, reason: "Proposal not found." };
    if (proposal.ownerDecision?.decision === "accepted") {
      return { ok: false, reason: "You accepted this implementation at Gate 2; it is not developed again. Propose a new change instead." };
    }
    if (proposal.status === "Rejected" || proposal.status === "Rolled Back") {
      return { ok: false, reason: `This proposal is ${proposal.status}; it is not developed again.` };
    }
    return { ok: true };
  }

  /**
   * A returned proposal is being developed again: its Gate 2 decision moves
   * to the feedback history (so the new implementation awaits acceptance
   * afresh) and the feedback notes are returned for the engineering agent.
   */
  public beginRedevelopment(id: string): string[] {
    const proposal = this.get(id);
    if (!proposal) return [];
    const history = [...(proposal.ownerFeedbackHistory ?? [])];
    if (proposal.ownerDecision?.decision === "returned") {
      history.push(proposal.ownerDecision);
      this.update(id, { ownerDecision: undefined, ownerFeedbackHistory: history.slice(-8) });
    }
    return history.map((decision) => decision.note ?? "").filter(Boolean);
  }

  public setStatus(id: string, status: ImprovementStatus): void {
    this.update(id, { status });
  }

  /**
   * Close the loop on a proposal with the results that were measured.
   *
   * Refuses when the proposal is not in the queue: an implementation record
   * that is attached to nothing would read as done while the queue still
   * shows it pending.
   */
  public recordImplementation(
    id: string,
    implementation: ImplementationRecord,
    status: ImprovementStatus = "Integrated",
  ): boolean {
    const proposal = this.get(id);
    if (!proposal) return false;
    const event: LifecycleEvent = {
      at: implementation.at,
      from: lifecycleFromStatus(proposal.status),
      to: lifecycleFromStatus(status),
      reason: `Implemented and measured: ${implementation.criteria.filter((criterion) => criterion.met).length}/${implementation.criteria.length} criteria met.`,
      evidence: implementation.evidence.join(" · ").slice(0, 1000),
    };
    this.update(id, {
      implementation,
      status,
      history: [...(proposal.history ?? []), event].slice(-16),
    });
    return true;
  }

  public remove(id: string): void {
    this.proposals = this.proposals.filter((proposal) => proposal.id !== id);
    this.persist();
  }

  public byStatus(status: ImprovementStatus): ImprovementProposal[] {
    return this.proposals.filter((proposal) => proposal.status === status);
  }

  /**
   * Open work: still describes the system, not already finished, and not
   * retired as a superseded recommendation or a historical record.
   */
  public open(): ImprovementProposal[] {
    return this.proposals.filter((proposal) => {
      if (!isActiveLifecycle(proposal.lifecycle)) return false;
      /* Reopened work is actionable again even though its last recorded
         workflow status is still the one it was completed with. */
      if (proposal.lifecycle === "Reopened") return true;
      return !["Integrated", "Recorded", "Rejected", "Rolled Back"].includes(proposal.status);
    });
  }

  /** The same set as `open()`, named for what it is. */
  public active(): ImprovementProposal[] {
    return this.open();
  }

  /**
   * Whether an active proposal already covers the same work. Compared by
   * topic, not by a prefix: "Add reusable agent workflows" and "Build
   * reusable workflows for agents" are one recommendation, not two.
   */
  public hasOpenSimilar(title: string): boolean {
    return this.open().some((proposal) => sameTopic(proposal.title, title));
  }

  /** Apply a reconciled lifecycle patch, preserving its history. */
  public applyLifecycle(id: string, patch: Partial<ImprovementProposal>): void {
    this.update(id, patch);
  }

  /** Historical records, retired but never deleted. */
  public archived(): ImprovementProposal[] {
    return this.proposals.filter((proposal) => !this.open().includes(proposal));
  }

  public lifecycleCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const proposal of this.proposals) {
      const key = proposal.lifecycle ?? "Unreconciled";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }

  public statusCounts(): Record<ImprovementStatus, number> {
    const counts = Object.fromEntries(IMPROVEMENT_STATUSES.map((status) => [status, 0])) as Record<
      ImprovementStatus,
      number
    >;
    for (const proposal of this.proposals) {
      counts[proposal.status] += 1;
    }
    return counts;
  }
}
