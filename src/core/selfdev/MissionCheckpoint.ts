/**
 * ==========================================================
 * LÉLU — MISSION CHECKPOINT STORE
 *
 * H1.12 proved that a durable stage record survives a SIGKILL
 * for ONE mission, in ONE harness. It did not give her a way to
 * hold that record herself: the state file was the script's, and
 * a fresh process could only reconcile what that script had
 * written.
 *
 * This is the same idea as a capability of hers rather than of a
 * harness. Every active engineering objective gets a checkpoint
 * that says where it actually is:
 *
 *   objective ID · status · current stage · last completed action
 *   last VERIFIED checkpoint · evidence · outstanding dependencies
 *   recovery instructions · whether the next step is privileged
 *
 * The checkpoint never claims more than it knows. `resume()`
 * returns what can be resumed WITHOUT a new authorization and
 * separately what cannot, because resuming into an apply step on
 * the strength of a stale record would launder an approval nobody
 * just gave.
 *
 * DURABILITY IS INHERITED, NOT ASSUMED
 *
 * It persists through `MediatedStore`, so it is as durable as the
 * process's local authority — which is the point of H1.19's
 * persistence work: one durable provider makes the journal, the
 * engineering memory, the capability ledger and these checkpoints
 * survive together. `durability()` reports which provider is
 * actually serving it, so a memory-only process says so instead of
 * implying continuity it does not have.
 * ==========================================================
 */

import MediatedStore from "../persistence/MediatedStore";
import { persistenceProviderHealth } from "../persistence/defaultProviders";

/** The same ten stages the objective cycle runs, in order. */
export const MISSION_STAGES = Object.freeze([
  "observe",
  "identify",
  "investigate",
  "hypothesize",
  "prioritize",
  "plan",
  "authorize",
  "execute",
  "verify",
  "learn",
] as const);

export type MissionStage = (typeof MISSION_STAGES)[number];

export type MissionStatus =
  | "active"
  | "awaiting-authorization"
  | "blocked"
  | "suspended"
  | "failed"
  | "complete";

/** Stages that change the real repository and must never auto-resume. */
const PRIVILEGED_STAGES: MissionStage[] = ["authorize", "execute"];

export interface CheckpointEvidence {
  id: string;
  /** Where it came from: a check name, a file, a receipt, an observation. */
  source: string;
  detail: string;
  at: number;
  /** True only when a named check measured it. */
  verified: boolean;
}

export interface MissionCheckpoint {
  objectiveId: string;
  objective: string;
  status: MissionStatus;
  stage: MissionStage;
  stageIndex: number;
  lastCompletedAction: string | null;
  /** The last checkpoint a check confirmed, not merely the last one written. */
  lastVerifiedCheckpoint: string | null;
  evidence: CheckpointEvidence[];
  outstandingDependencies: string[];
  /** True when the next stage needs a live authorization before it may run. */
  privilegedNextStep: boolean;
  recoveryInstructions: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
}

export interface ResumeDecision {
  objectiveId: string;
  resumable: boolean;
  status: MissionStatus;
  /** The stage a recovered session should start from. */
  nextStage: MissionStage | null;
  /** Stages already completed, for audit. */
  completedStages: MissionStage[];
  requiresAuthorization: boolean;
  /** What the checkpoint says to do, and what must be re-verified first. */
  instructions: string;
  /** Checks that must be re-run before trusting the checkpoint. */
  reconciliation: string[];
  /** Why it is not resumable, when it is not. */
  refusal: string | null;
}

export interface NewCheckpoint {
  objective: string;
  stage?: MissionStage;
  status?: MissionStatus;
  recoveryInstructions?: string;
  outstandingDependencies?: string[];
}

const KEY = "lelu.selfdev.mission-checkpoints.v1";
const MAX_CHECKPOINTS = 60;

function indexOfStage(stage: MissionStage): number {
  return MISSION_STAGES.indexOf(stage);
}

export default class MissionCheckpointStore {
  private static instance: MissionCheckpointStore | null = null;
  private records: MissionCheckpoint[];

  private constructor() {
    this.records = MediatedStore.getInstance().get<MissionCheckpoint[]>(KEY) ?? [];
  }

  public static getInstance(): MissionCheckpointStore {
    if (!MissionCheckpointStore.instance) MissionCheckpointStore.instance = new MissionCheckpointStore();
    return MissionCheckpointStore.instance;
  }

  /** Test seam: drop the singleton and its in-memory copy. */
  public static reset(): void {
    MissionCheckpointStore.instance = null;
  }

  /** Which provider is serving these checkpoints, and whether it is durable. */
  public durability(): { providerId: string; mediated: boolean; durable: boolean; detail: string } {
    const store = MediatedStore.getInstance();
    let detail = "The persistence registry reported no local provider.";
    let durable = false;
    try {
      const local = persistenceProviderHealth().filter((provider) => provider.kind === "local");
      const serving = local.find((provider) => provider.id === store.providerId()) ?? local[0];
      if (serving) {
        detail = serving.detail;
        // The provider answers the durability question itself; guessing from
        // its id or from `state` is what H1.18 did and got wrong.
        durable = serving.durable === true;
      }
    } catch {
      /* health is diagnostic; a failure here must not break a checkpoint */
    }
    return { providerId: store.providerId(), mediated: store.mediated(), durable, detail };
  }

  private persist(): boolean {
    try {
      return MediatedStore.getInstance().set(KEY, this.records);
    } catch {
      return false;
    }
  }

  /**
   * Hand out a COPY, never the stored object.
   *
   * `advance()` used to return the live record, so a caller holding the result
   * of `create()` saw every later mutation of the same object — including the
   * revision number that is supposed to prove an update happened. A checkpoint
   * is a durable record; a caller that can mutate it in place is a caller that
   * can corrupt it.
   */
  private clone(record: MissionCheckpoint): MissionCheckpoint {
    return {
      ...record,
      evidence: record.evidence.map((entry) => ({ ...entry })),
      outstandingDependencies: [...record.outstandingDependencies],
    };
  }

  /** The stored object, for mutation by update() only. */
  private stored(objectiveId: string): MissionCheckpoint | null {
    return this.records.find((record) => record.objectiveId === objectiveId) ?? null;
  }

  public create(input: NewCheckpoint): MissionCheckpoint {
    const now = Date.now();
    const stage = input.stage ?? "observe";
    const record: MissionCheckpoint = {
      objectiveId: crypto.randomUUID(),
      objective: input.objective,
      status: input.status ?? "active",
      stage,
      stageIndex: indexOfStage(stage),
      lastCompletedAction: null,
      lastVerifiedCheckpoint: null,
      evidence: [],
      outstandingDependencies: input.outstandingDependencies ?? [],
      privilegedNextStep: PRIVILEGED_STAGES.includes(stage),
      recoveryInstructions:
        input.recoveryInstructions ??
        `Resume at "${stage}": re-read the evidence below, then continue from the last completed action.`,
      revision: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.records = [record, ...this.records].slice(0, MAX_CHECKPOINTS);
    this.persist();
    return this.clone(record);
  }

  public load(objectiveId: string): MissionCheckpoint | null {
    const record = this.stored(objectiveId);
    return record ? this.clone(record) : null;
  }

  public list(): MissionCheckpoint[] {
    return [...this.records].sort((a, b) => b.updatedAt - a.updatedAt).map((record) => this.clone(record));
  }

  /** Everything not finished: what a fresh session has to account for. */
  public outstanding(): MissionCheckpoint[] {
    return this.list().filter((record) => record.status !== "complete");
  }

  private update(objectiveId: string, change: (record: MissionCheckpoint) => void): MissionCheckpoint | null {
    const record = this.stored(objectiveId);
    if (!record) return null;
    change(record);
    record.revision += 1;
    record.updatedAt = Date.now();
    this.persist();
    return this.clone(record);
  }

  /**
   * Move to a stage and record what was just completed.
   *
   * `verified` is not a label the caller may choose freely: an evidence entry
   * is only verified when a named check produced it, and
   * `lastVerifiedCheckpoint` only advances on such an entry.
   */
  public advance(
    objectiveId: string,
    stage: MissionStage,
    action: string,
    evidence: Array<{ source: string; detail: string; verified: boolean }> = [],
  ): MissionCheckpoint | null {
    return this.update(objectiveId, (record) => {
      record.stage = stage;
      record.stageIndex = indexOfStage(stage);
      record.lastCompletedAction = action;
      record.privilegedNextStep = PRIVILEGED_STAGES.includes(stage);
      record.status = record.status === "complete" ? "complete" : "active";
      for (const entry of evidence) {
        const checkpointEvidence: CheckpointEvidence = {
          id: crypto.randomUUID(),
          source: entry.source,
          detail: entry.detail,
          at: Date.now(),
          verified: entry.verified,
        };
        record.evidence = [checkpointEvidence, ...record.evidence].slice(0, 50);
        if (entry.verified) {
          record.lastVerifiedCheckpoint = `${entry.source}: ${entry.detail}`.slice(0, 240);
        }
      }
    });
  }

  public suspend(objectiveId: string, reason: string): MissionCheckpoint | null {
    return this.update(objectiveId, (record) => {
      record.status = "suspended";
      record.outstandingDependencies = [...new Set([...record.outstandingDependencies, reason])].slice(0, 20);
      record.recoveryInstructions =
        `Suspended: ${reason}. Resume at "${record.stage}" from "${record.lastCompletedAction ?? "(nothing yet)"}"; ` +
        "re-verify the last checkpoint before continuing.";
    });
  }

  public markStatus(objectiveId: string, status: MissionStatus, detail: string): MissionCheckpoint | null {
    return this.update(objectiveId, (record) => {
      record.status = status;
      if (detail) record.recoveryInstructions = detail.slice(0, 600);
    });
  }

  public complete(objectiveId: string, summary: string): MissionCheckpoint | null {
    return this.update(objectiveId, (record) => {
      record.status = "complete";
      record.stage = "learn";
      record.stageIndex = indexOfStage("learn");
      record.privilegedNextStep = false;
      record.lastCompletedAction = summary;
      record.evidence = [
        { id: crypto.randomUUID(), source: "completion", detail: summary.slice(0, 240), at: Date.now(), verified: false },
        ...record.evidence,
      ].slice(0, 50);
      record.recoveryInstructions = `Complete: ${summary.slice(0, 400)}`;
    });
  }

  /**
   * What a fresh process may do with this mission.
   *
   * The rule that matters: a stage that changes the real repository is NEVER
   * auto-resumed. The checkpoint can say "this was the next step"; only a live
   * authorization can say "take it now".
   */
  public resume(objectiveId: string): ResumeDecision {
    const record = this.load(objectiveId);
    if (!record) {
      return {
        objectiveId,
        resumable: false,
        status: "failed",
        nextStage: null,
        completedStages: [],
        requiresAuthorization: false,
        instructions: "",
        reconciliation: [],
        refusal: `No checkpoint exists for ${objectiveId}. A fresh session must not reconstruct it from memory.`,
      };
    }

    const completedStages = MISSION_STAGES.slice(0, record.stageIndex);
    const nextStage = record.status === "complete" ? null : record.stage;
    const requiresAuthorization = nextStage !== null && PRIVILEGED_STAGES.includes(nextStage);
    const reconciliation: string[] = [];
    if (record.lastVerifiedCheckpoint) {
      reconciliation.push(`Re-run the check behind "${record.lastVerifiedCheckpoint}" before trusting it.`);
    }
    if (record.evidence.length === 0) {
      reconciliation.push("The checkpoint holds no evidence: treat its stage as a claim, not a fact.");
    }
    reconciliation.push("Compare the repository's current HEAD with the revision the checkpoint was taken at.");

    if (record.status === "complete") {
      return {
        objectiveId,
        resumable: false,
        status: record.status,
        nextStage: null,
        completedStages,
        requiresAuthorization: false,
        instructions: record.recoveryInstructions,
        reconciliation,
        refusal: "The mission is complete; there is nothing to resume.",
      };
    }

    if (requiresAuthorization) {
      return {
        objectiveId,
        resumable: false,
        status: record.status,
        nextStage,
        completedStages,
        requiresAuthorization: true,
        instructions: record.recoveryInstructions,
        reconciliation,
        refusal:
          `The next stage is "${nextStage}", which changes the real repository. A checkpoint is not an ` +
          "authorization: this needs a live approval before it may run.",
      };
    }

    return {
      objectiveId,
      resumable: true,
      status: record.status,
      nextStage,
      completedStages,
      requiresAuthorization: false,
      instructions: record.recoveryInstructions,
      reconciliation,
      refusal: null,
    };
  }

  /** Test seam: forget everything, including the persisted copy. */
  public clear(): void {
    this.records = [];
    this.persist();
  }
}
