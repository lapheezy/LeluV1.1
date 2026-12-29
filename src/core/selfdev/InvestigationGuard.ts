/**
 * ==========================================================
 * LÉLU — INVESTIGATION GUARD
 *
 * H1.18's investigation loop did not fail because the model was
 * small. It failed because the loop had no notion of PROGRESS:
 * an action was counted as a step whether or not it returned
 * anything the investigation did not already have. Four runs,
 * twenty steps each, and zero notes — the loop was busy, not
 * working.
 *
 * This module is the missing accounting. It sits between the
 * investigation and whatever executes each action, and it answers
 * three questions before the action is worth taking:
 *
 *   is this the same action again?        → repeat
 *   has anything new arrived lately?      → no-progress
 *   is there budget left?                 → budget-exhausted
 *
 * and one afterwards:
 *
 *   did that action add evidence?         → progress or not
 *
 * A repeated action is NEVER counted as progress, and the guard
 * never silently allows it: it returns the verdict with concrete
 * alternative strategies, because "you are stuck" without a way
 * out is just another loop.
 *
 * WHAT THIS IS NOT
 *
 * It does not decide what to investigate, does not choose a tool,
 * and does not read files. It is a pure accountant over actions
 * and evidence, so it behaves identically in the browser, in Node
 * and in a test.
 *
 * EVIDENCE IDENTITY
 *
 * "New evidence" means the result is not byte-identical to a
 * result already seen in this investigation. Identity is a
 * length + prefix + FNV-1a fingerprint rather than a cryptographic
 * digest: this module must not depend on node:crypto (it runs in
 * the browser program too) and the threat here is accidental
 * duplication, not an adversary. A collision would at worst
 * suppress one genuine finding, and the prefix comparison makes
 * that vanishingly unlikely for real tool output.
 * ==========================================================
 */

export type GuardVerdict = "proceed" | "repeat" | "no-progress" | "budget-exhausted" | "stalled" | "complete";

export interface InvestigationAction {
  tool: string;
  args: Record<string, unknown>;
}

/** Where a piece of evidence came from. Provenance, not decoration. */
export interface EvidenceRecord {
  /** What kind of evidence: a file, a listing, a search hit, a command, a receipt. */
  kind: "file" | "listing" | "search" | "command" | "receipt" | "note";
  /** The tool that produced it. */
  tool: string;
  /** Repository-relative path, when the evidence is about a file. */
  path?: string;
  /** Repository revision (commit or HEAD sha) the evidence was taken at. */
  revision?: string;
  /** 1-based inclusive line range, when the evidence is a slice of a file. */
  lineRange?: { start: number; end: number };
  /** When it was retrieved. */
  retrievedAt: number;
  /** A stable reference into the content (the fingerprint, usually). */
  reference: string;
}

export interface GuardDecision {
  allowed: boolean;
  verdict: GuardVerdict;
  fingerprint: string;
  /** How many times this exact action has already been executed. */
  previousExecutions: number;
  actionsUsed: number;
  budget: number;
  evidenceCount: number;
  reason: string;
  /**
   * Strategies that are actually different from the one being refused.
   * Empty unless the guard is refusing.
   */
  alternatives: string[];
}

export interface GuardOptions {
  /** Total actions allowed for the whole investigation. */
  maxActions?: number;
  /** How many times one identical action may run before it is refused. */
  maxRepeatsPerAction?: number;
  /** Consecutive actions allowed with no new evidence before escalating. */
  maxActionsWithoutProgress?: number;
  /** Evidence the investigation must hold before `complete()` is accepted. */
  requiredEvidence?: number;
  /**
   * Refusals allowed before the investigation is declared stalled.
   *
   * Measured in H1.19: a small model that keeps choosing the same missing file
   * produced refusal after refusal. Refusals do not spend the action budget —
   * correctly, since nothing ran — so without this the loop could ask forever
   * at full budget. Three refusals is the point where the STRATEGY has failed,
   * not the model's luck.
   */
  maxRefusals?: number;
}

export interface GuardStatus {
  actions: number;
  budget: number;
  evidence: number;
  distinctEvidence: number;
  repeatsSuppressed: number;
  refusals: number;
  noProgressStreak: number;
  stalled: boolean;
  escalation: string | null;
  complete: boolean;
  completionReason: string | null;
}

export interface GuardRecordResult {
  /** True only when this result was not already in the evidence set. */
  newEvidence: boolean;
  fingerprint: string;
  digest: string;
  actionsUsed: number;
  noProgressStreak: number;
  evidenceCount: number;
}

const DEFAULTS: Required<GuardOptions> = {
  maxActions: 24,
  maxRepeatsPerAction: 2,
  maxActionsWithoutProgress: 6,
  requiredEvidence: 1,
  maxRefusals: 3,
};

/** Deterministic key order, so the same arguments always fingerprint the same. */
function stableValue(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return `[${value.map(stableValue).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableValue(entry)}`).join(",")}}`;
}

/** FNV-1a, 32-bit. Used only to keep the identity short. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Evidence identity: length + prefix + fingerprint.
 *
 * Two different tool results of the same length that also share their first
 * 240 characters and their FNV fingerprint are treated as the same evidence.
 * For real file contents and search results that is a safe approximation, and
 * it is the property the loop needs: re-reading an unchanged file must not
 * look like work.
 */
export function evidenceDigest(text: string): string {
  const prefix = text.slice(0, 240);
  return `${text.length}:${prefix.length}:${fnv1a(text)}:${prefix}`;
}

/** Alternatives that are genuinely a different move, not the same one reworded. */
function alternativesFor(tool: string): string[] {
  const name = tool.toLowerCase();
  if (name.includes("read") || name.includes("cat")) {
    return [
      "list the directory that should contain the file, to learn its real name",
      "search the repository for a symbol or string from inside it instead of its path",
      "read the manifest (package.json, README) to learn where this code actually lives",
    ];
  }
  if (name.includes("grep") || name.includes("search")) {
    return [
      "widen the pattern (drop the path filter, search from the repository root)",
      "search for a caller instead of a definition",
      "list the directory to see what is actually present before searching again",
    ];
  }
  if (name.includes("list") || name.includes("ls") || name.includes("tree")) {
    return [
      "read the manifest to learn the layout instead of listing more directories",
      "search for the name you are looking for rather than enumerating",
    ];
  }
  if (name.includes("git") || name.includes("log") || name.includes("diff")) {
    return [
      "read the file at the revision you already have instead of asking for history again",
      "ask for one commit's diff rather than the whole log",
    ];
  }
  return [
    "change the tool, the scope, or the question being asked",
    "record the limitation explicitly and stop, rather than repeating the same attempt",
  ];
}

export class InvestigationGuard {
  private readonly options: Required<GuardOptions>;

  /** Executions per action fingerprint. */
  private readonly executions = new Map<string, number>();
  /** Evidence identities already held. */
  private readonly digests = new Set<string>();
  private readonly records: EvidenceRecord[] = [];

  private actions = 0;
  private noProgressStreak = 0;
  private repeatsSuppressed = 0;
  private refusals = 0;
  private lastTool = "";
  private closed = false;
  private completionReason: string | null = null;
  private escalation: string | null = null;

  constructor(options: GuardOptions = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  /** The identity of an action: tool plus its arguments, order-independent. */
  public fingerprint(action: InvestigationAction): string {
    return `${action.tool.toLowerCase()}::${stableValue(action.args)}`;
  }

  /**
   * Ask before acting.
   *
   * A refusal does NOT consume budget: the action was never taken, so charging
   * for it would make the guard's own advice expensive. `record()` is what
   * spends the budget, and it is only called for actions that ran.
   */
  public before(action: InvestigationAction): GuardDecision {
    const fingerprint = this.fingerprint(action);
    const previousExecutions = this.executions.get(fingerprint) ?? 0;
    const base = {
      fingerprint,
      previousExecutions,
      actionsUsed: this.actions,
      budget: this.options.maxActions,
      evidenceCount: this.digests.size,
    };

    if (this.closed) {
      return {
        ...base,
        allowed: false,
        verdict: "complete",
        reason: `The investigation is closed: ${this.completionReason ?? "it reported completion"}.`,
        alternatives: [],
      };
    }

    if (this.refusals >= this.options.maxRefusals) {
      return {
        ...base,
        allowed: false,
        verdict: "stalled",
        reason:
          `${this.refusals} proposed actions were refused without any of them running. ` +
          "The strategy has failed, not the individual attempt: the investigation must stop and " +
          "report the limitation instead of proposing again.",
        alternatives: alternativesFor(action.tool),
      };
    }

    if (previousExecutions >= this.options.maxRepeatsPerAction) {
      this.repeatsSuppressed += 1;
      this.refusals += 1;
      return {
        ...base,
        allowed: false,
        verdict: "repeat",
        reason:
          `This exact action has already run ${previousExecutions} time(s) and is not new work. ` +
          "Repeating it cannot produce evidence this investigation does not already have.",
        alternatives: alternativesFor(action.tool),
      };
    }

    if (this.actions >= this.options.maxActions) {
      this.refusals += 1;
      return {
        ...base,
        allowed: false,
        verdict: "budget-exhausted",
        reason:
          `The action budget (${this.options.maxActions}) is spent. ` +
          `${this.digests.size} distinct piece(s) of evidence were collected.`,
        alternatives: alternativesFor(action.tool),
      };
    }

    if (this.noProgressStreak >= this.options.maxActionsWithoutProgress) {
      this.refusals += 1;
      return {
        ...base,
        allowed: false,
        verdict: "no-progress",
        reason:
          `${this.noProgressStreak} consecutive actions added no new evidence. ` +
          "Continuing the same way is not investigation; the strategy has to change or the limitation has to be reported.",
        alternatives: alternativesFor(action.tool),
      };
    }

    return { ...base, allowed: true, verdict: "proceed", reason: "New action; budget and progress are within bounds.", alternatives: [] };
  }

  /**
   * Record an action that actually ran, with whatever it returned.
   *
   * `result` is the tool's output text. Passing an empty or unchanged result is
   * legitimate — it simply does not count as progress, which is the whole point.
   * Optional provenance records are kept so a later reader can see WHERE each
   * fact came from instead of trusting a summary.
   */
  public record(action: InvestigationAction, result: string, provenance: Array<Omit<EvidenceRecord, "retrievedAt" | "tool" | "reference">> = []): GuardRecordResult {
    const fingerprint = this.fingerprint(action);
    const digest = evidenceDigest(result);
    const newEvidence = !this.digests.has(digest);

    this.executions.set(fingerprint, (this.executions.get(fingerprint) ?? 0) + 1);
    this.actions += 1;
    this.lastTool = action.tool;

    if (newEvidence) {
      this.digests.add(digest);
      this.noProgressStreak = 0;
      for (const entry of provenance) {
        this.records.push({ ...entry, tool: action.tool, retrievedAt: Date.now(), reference: digest });
      }
    } else {
      this.noProgressStreak += 1;
    }

    return {
      newEvidence,
      fingerprint,
      digest,
      actionsUsed: this.actions,
      noProgressStreak: this.noProgressStreak,
      evidenceCount: this.digests.size,
    };
  }

  /**
   * Record evidence that arrived without a tool call (an operator's answer, a
   * test receipt). It resets the no-progress streak because it is, by
   * definition, new information.
   */
  public note(record: EvidenceRecord): void {
    this.records.push(record);
    this.digests.add(`${record.kind}:${record.reference}`);
    this.noProgressStreak = 0;
  }

  /**
   * Close the investigation.
   *
   * A completion is refused while the guard holds no evidence: "done" with
   * nothing found is the failure H1.18 ended in, and it must not be recorded as
   * success. The caller gets the refusal and can keep working or escalate.
   */
  public complete(reason: string): { accepted: boolean; reason: string } {
    if (this.digests.size < this.options.requiredEvidence) {
      return {
        accepted: false,
        reason:
          `Completion refused: ${this.digests.size} distinct piece(s) of evidence were collected, ` +
          `and this investigation requires at least ${this.options.requiredEvidence}. ` +
          "Report the limitation instead of claiming a result.",
      };
    }
    this.closed = true;
    this.completionReason = reason;
    return { accepted: true, reason };
  }

  /** Give up honestly: records WHY, so the next session need not rediscover it. */
  public escalate(reason: string): string {
    this.escalation =
      `${reason} Actions used: ${this.actions}/${this.options.maxActions}; ` +
      `distinct evidence: ${this.digests.size}; repeats suppressed: ${this.repeatsSuppressed}; ` +
      `refusals: ${this.refusals}/${this.options.maxRefusals}. ` +
      `Last tool: ${this.lastTool || "(none)"}. Suggested next move: ${alternativesFor(this.lastTool).join("; ")}.`;
    return this.escalation;
  }

  public status(): GuardStatus {
    return {
      actions: this.actions,
      budget: this.options.maxActions,
      evidence: this.records.length,
      distinctEvidence: this.digests.size,
      repeatsSuppressed: this.repeatsSuppressed,
      refusals: this.refusals,
      noProgressStreak: this.noProgressStreak,
      stalled: this.refusals >= this.options.maxRefusals || (this.actions > 0 && this.digests.size === 0),
      escalation: this.escalation,
      complete: this.closed,
      completionReason: this.completionReason,
    };
  }

  /** Provenance for every fact gathered, in the order it arrived. */
  public evidence(): EvidenceRecord[] {
    return [...this.records];
  }
}

export default InvestigationGuard;
