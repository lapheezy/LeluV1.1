/**
 * ==========================================================
 * LÉLU — EXECUTION AUDIT LOG (H1.5, server side)
 *
 * Authority is short-lived and process-bound on purpose. The
 * RECORD of what was done with it must be neither.
 *
 * This log is append-only, durable, and chained:
 *
 *   • every entry carries a sequence number and the hash of the
 *     entry before it;
 *   • the hash covers the entry's own content, so editing a past
 *     entry breaks every hash after it and `verify()` says where;
 *   • it lives in the `development-records` persistence domain
 *     (`missions.` namespace) through `MediatedStore`, so it is
 *     written by the same provider contract as the rest of LÉLU
 *     and survives a restart in the runtime file store;
 *   • a failed write is REPORTED (`durable: false`), never
 *     swallowed. An execution that cannot be recorded is not
 *     silently reported as audited.
 *
 * It records refusals as well as actions. A log that only held
 * successes would be a highlight reel, and the question this
 * mission has to answer — "did anything happen without
 * authority?" — is answered by the refusals.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import MediatedStore from "../persistence/MediatedStore.ts";
import type { ExecutionPhase } from "../access/ExecutionAuthority.ts";

const SCHEMA = "lelu.execution-audit.v1";
/**
 * `development-records` owns the `missions` namespace (H1.3 inventory), so the
 * audit lives with the development record rather than in a store of its own.
 */
export const EXECUTION_AUDIT_KEY = "missions.autonomy.execution.v1";

export type ExecutionAuditKind =
  | "lease-issued"
  | "plan-composed"
  | "decision"
  | "intent"
  | "executed"
  | "result"
  | "interrupted"
  | "failed"
  | "plan-stopped";

export interface ExecutionAuditInput {
  kind: ExecutionAuditKind;
  phase?: ExecutionPhase | null;
  agentId?: string | null;
  executive?: string | null;
  leaseId?: string | null;
  operationId?: string | null;
  capability?: string | null;
  /** allowed | refused | waiting-operator-approval | operator-approved | executed | failed | verified | interrupted */
  decision: string;
  reason: string;
  detail?: string | null;
  /**
   * Deterministic key of the exact act this entry belongs to
   * (`planId:stepId:sha256(arguments)`). The intent and the verified result
   * share it, which is what makes duplicate execution and crash recovery
   * decidable rather than guessed. Absent on entries that are not part of an
   * intent/result pair — including every entry written before H1.5.1.
   */
  intentKey?: string | null;
  /** The hash of the resource state a verified result observed. */
  stateHash?: string | null;
}

export interface ExecutionAuditEntry extends ExecutionAuditInput {
  seq: number;
  at: number;
  prevHash: string;
  hash: string;
}

interface AuditFile {
  schema: typeof SCHEMA;
  entries: ExecutionAuditEntry[];
}

export interface AuditAppendResult {
  entry: ExecutionAuditEntry;
  /** False when the entry is only in memory — the write did not reach the store. */
  durable: boolean;
}

/** The only part of MediatedStore this log needs; overridable so durability can be tested. */
export interface AuditStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): boolean;
}

export type AuditRequirement =
  | { ok: true; entry: ExecutionAuditEntry }
  | { ok: false; reason: string };

export type OperationJournalState = "none" | "intent" | "result" | "interrupted";

export interface InterruptedOperation {
  intentKey: string;
  operationId: string | null;
  agentId: string | null;
  leaseId: string | null;
  at: number | null;
}

export interface RecoveryResult {
  ok: boolean;
  /** Operations this call marked interrupted. Empty on a repeat call. */
  recovered: InterruptedOperation[];
  /** Intents that already carried a terminal record (verified or interrupted). */
  alreadyTerminal: number;
  reason: string;
}

/** A stable digest of an operation's arguments, for approval binding. */
export function digestArguments(args: unknown): string {
  return createHash("sha256").update(canonicalJson(args)).digest("hex");
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

function hashEntry(entry: Omit<ExecutionAuditEntry, "hash">): string {
  const payload: Record<string, unknown> = {
    seq: entry.seq,
    at: entry.at,
    kind: entry.kind,
    phase: entry.phase ?? null,
    agentId: entry.agentId ?? null,
    executive: entry.executive ?? null,
    leaseId: entry.leaseId ?? null,
    operationId: entry.operationId ?? null,
    capability: entry.capability ?? null,
    decision: entry.decision,
    reason: entry.reason,
    detail: entry.detail ?? null,
    prevHash: entry.prevHash,
  };
  // Included ONLY when present, so every entry written before H1.5.1 keeps the
  // exact hash it was written with and the chain stays verifiable across the
  // upgrade. An absent field is not a null field here.
  if (entry.intentKey != null) payload.intentKey = entry.intentKey;
  if (entry.stateHash != null) payload.stateHash = entry.stateHash;
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}

export interface AuditVerification {
  ok: boolean;
  entries: number;
  lastSequence: number;
  lastHash: string | null;
  /** The sequence number of the first entry whose chain is broken. */
  brokenAt: number | null;
  reason: string;
}

export default class ExecutionAuditLog {
  private static instance: ExecutionAuditLog | null = null;

  private readonly storeOverride: AuditStore | null;
  private records: ExecutionAuditEntry[] = [];
  private loaded = false;
  private lastDurableWrite = true;

  constructor(options: { store?: AuditStore } = {}) {
    this.storeOverride = options.store ?? null;
  }

  private store(): AuditStore {
    return this.storeOverride ?? MediatedStore.getInstance();
  }

  public static getInstance(): ExecutionAuditLog {
    if (!ExecutionAuditLog.instance) ExecutionAuditLog.instance = new ExecutionAuditLog();
    return ExecutionAuditLog.instance;
  }

  /** Test seam: drop the singleton so stored state is observed afresh. */
  public static resetForTests(): void {
    ExecutionAuditLog.instance = null;
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const stored = this.store().get<AuditFile>(EXECUTION_AUDIT_KEY);
      if (stored && stored.schema === SCHEMA && Array.isArray(stored.entries)) {
        this.records = stored.entries.filter(
          (entry) => typeof entry?.seq === "number" && typeof entry?.hash === "string",
        );
      }
    } catch {
      // A store that cannot be read is reported by verify(); it is not a reason
      // to refuse to record what happens next.
      this.records = [];
    }
  }

  /** Append one entry. The sequence continues from whatever is durable. */
  public append(input: ExecutionAuditInput, now = Date.now()): AuditAppendResult {
    this.load();
    const previous = this.records[this.records.length - 1];
    const entry: ExecutionAuditEntry = {
      ...input,
      seq: (previous?.seq ?? 0) + 1,
      at: now,
      prevHash: previous?.hash ?? "",
      hash: "",
    };
    entry.hash = hashEntry(entry);
    this.records.push(entry);

    let durable = false;
    try {
      durable = this.store().set<AuditFile>(EXECUTION_AUDIT_KEY, {
        schema: SCHEMA,
        entries: this.records,
      });
    } catch {
      durable = false;
    }
    this.lastDurableWrite = durable;
    return { entry, durable };
  }

  public entries(): readonly ExecutionAuditEntry[] {
    this.load();
    return [...this.records];
  }

  public last(): ExecutionAuditEntry | null {
    this.load();
    return this.records[this.records.length - 1] ?? null;
  }

  public lastSequence(): number {
    return this.last()?.seq ?? 0;
  }

  /** Was the most recent append actually written through to the store? */
  public lastWriteDurable(): boolean {
    return this.lastDurableWrite;
  }

  /**
   * Is the record intact enough to protect an act with?
   *
   * A protected execution may not proceed on top of a chain that has been
   * edited, reordered or truncated: the accountability it is supposed to leave
   * behind cannot be trusted, and the honest response is to refuse until a
   * person repairs the record. Read-only decisions keep being recorded.
   */
  public executionReady(): { ok: boolean; reason: string } {
    const chain = this.verify();
    if (!chain.ok) {
      return {
        ok: false,
        reason:
          `The execution audit chain is not intact (${chain.reason}${
            chain.brokenAt === null ? "" : ` at sequence ${chain.brokenAt}`
          }). Protected execution is refused until the record is repaired.`,
      };
    }
    return { ok: true, reason: chain.reason };
  }

  /** What the journal knows about one exact act. */
  public operationState(intentKey: string): OperationJournalState {
    this.load();
    let state: OperationJournalState = "none";
    for (const entry of this.records) {
      if (entry.intentKey !== intentKey) continue;
      if (entry.kind === "intent" && state === "none") state = "intent";
      if (entry.kind === "result") state = "result";
      if (entry.kind === "interrupted") state = "interrupted";
    }
    return state;
  }

  /**
   * Record the intent to act, BEFORE the act.
   *
   * It fails closed: a broken chain, a key that already has a record, or a
   * write that does not reach the store all mean the caller may not proceed.
   * The intent is the crash marker as well as the duplicate guard — if the
   * process dies after this point, recovery finds it and refuses to run it
   * again.
   */
  public beginOperation(
    input: Omit<ExecutionAuditInput, "kind"> & { intentKey: string },
    now = Date.now(),
  ): AuditRequirement {
    const ready = this.executionReady();
    if (!ready.ok) return { ok: false, reason: ready.reason };
    if (typeof input.intentKey !== "string" || input.intentKey.trim() === "") {
      return { ok: false, reason: "An execution intent needs a deterministic key." };
    }
    const state = this.operationState(input.intentKey);
    if (state !== "none") {
      return {
        ok: false,
        reason:
          state === "result"
            ? `This exact act was already executed and verified (intent ${input.intentKey}); it is not run twice.`
            : state === "interrupted"
              ? `This exact act was interrupted and has not been reconciled (intent ${input.intentKey}); it must not be replayed. An operator has to decide what to do with a mutation that may or may not have happened.`
              : `This exact act is already in flight (intent ${input.intentKey}).`,
      };
    }
    const appended = this.append({ ...input, kind: "intent" }, now);
    if (!appended.durable) {
      return {
        ok: false,
        reason:
          "The execution intent could not be written durably, so nothing was executed. A mutation " +
          "that cannot be recorded before it happens is not permitted here.",
      };
    }
    const after = this.executionReady();
    if (!after.ok) return { ok: false, reason: after.reason };
    return { ok: true, entry: appended.entry };
  }

  /**
   * Record the VERIFIED outcome after the act.
   *
   * A result that cannot be written durably is not success: the caller must
   * report the operation as unverified and the plan must not complete, even if
   * the underlying mutation landed. That is the crash window made explicit
   * rather than papered over.
   */
  public completeOperation(
    intentKey: string,
    input: Omit<ExecutionAuditInput, "kind" | "intentKey"> & { stateHash?: string | null },
    now = Date.now(),
  ): AuditRequirement {
    if (this.operationState(intentKey) !== "intent") {
      return {
        ok: false,
        reason:
          `No live intent "${intentKey}" is held, so this result cannot be attached to it. The ` +
          "operation is UNVERIFIED.",
      };
    }
    const appended = this.append({ ...input, kind: "result", intentKey }, now);
    if (!appended.durable) {
      return {
        ok: false,
        reason:
          "The verified result could not be written durably. The operation may have changed state " +
          "but it is UNVERIFIED and must not be reported as successful.",
      };
    }
    const after = this.executionReady();
    if (!after.ok) return { ok: false, reason: after.reason };
    return { ok: true, entry: appended.entry };
  }

  /**
   * Deterministic recovery for operations interrupted between intent and
   * result. It NEVER re-executes anything: each unmatched intent gets exactly
   * one `interrupted` record and is quarantined for a person. Running recovery
   * twice records nothing new.
   */
  public recoverInterrupted(now = Date.now()): RecoveryResult {
    this.load();
    const ready = this.executionReady();
    if (!ready.ok) {
      return { ok: false, recovered: [], alreadyTerminal: 0, reason: ready.reason };
    }
    const intents = new Map<string, ExecutionAuditEntry>();
    const terminal = new Set<string>();
    for (const entry of this.records) {
      if (!entry.intentKey) continue;
      if (entry.kind === "intent" && !intents.has(entry.intentKey)) intents.set(entry.intentKey, entry);
      if (entry.kind === "result" || entry.kind === "interrupted") terminal.add(entry.intentKey);
    }
    const pending = [...intents.entries()].filter(([key]) => !terminal.has(key));
    const alreadyTerminal = [...intents.keys()].filter((key) => terminal.has(key)).length;
    const recovered: InterruptedOperation[] = [];
    for (const [index, [intentKey, intent]] of pending.entries()) {
      const appended = this.append(
        {
          kind: "interrupted",
          intentKey,
          phase: intent.phase ?? null,
          agentId: intent.agentId ?? null,
          executive: intent.executive ?? null,
          leaseId: intent.leaseId ?? null,
          operationId: intent.operationId ?? null,
          capability: intent.capability ?? null,
          decision: "interrupted",
          reason:
            "The runtime stopped after recording intent and before recording a verified result. " +
            "The operation is NOT re-executed; an operator must reconcile a mutation that may or may " +
            "not have happened.",
        },
        now + index,
      );
      if (!appended.durable) {
        return {
          ok: false,
          recovered,
          alreadyTerminal,
          reason:
            "Recovery could not durably record an interrupted operation. It will be attempted again " +
            "on the next start; nothing was re-executed.",
        };
      }
      recovered.push({
        intentKey,
        operationId: intent.operationId ?? null,
        agentId: intent.agentId ?? null,
        leaseId: intent.leaseId ?? null,
        at: intent.at ?? null,
      });
    }
    return {
      ok: true,
      recovered,
      alreadyTerminal,
      reason:
        recovered.length > 0
          ? `Marked ${recovered.length} interrupted operation(s); none was re-executed.`
          : "Every recorded intent has a terminal record; nothing to recover.",
    };
  }

  /**
   * Recompute every hash and every link. No cached answer: a chain that was
   * edited after the fact must fail here.
   */
  public verify(): AuditVerification {
    this.load();
    let previousHash = "";
    let expectedSeq = 1;
    for (const entry of this.records) {
      if (entry.seq !== expectedSeq) {
        return {
          ok: false,
          entries: this.records.length,
          lastSequence: this.records[this.records.length - 1]?.seq ?? 0,
          lastHash: this.records[this.records.length - 1]?.hash ?? null,
          brokenAt: entry.seq,
          reason: `Sequence gap: expected ${expectedSeq}, found ${entry.seq}.`,
        };
      }
      if (entry.prevHash !== previousHash) {
        return {
          ok: false,
          entries: this.records.length,
          lastSequence: this.records[this.records.length - 1]?.seq ?? 0,
          lastHash: this.records[this.records.length - 1]?.hash ?? null,
          brokenAt: entry.seq,
          reason: "The entry does not link to its predecessor (prevHash mismatch).",
        };
      }
      const recomputed = hashEntry(entry);
      if (recomputed !== entry.hash) {
        return {
          ok: false,
          entries: this.records.length,
          lastSequence: this.records[this.records.length - 1]?.seq ?? 0,
          lastHash: this.records[this.records.length - 1]?.hash ?? null,
          brokenAt: entry.seq,
          reason: "The entry's content does not match its hash; it was altered.",
        };
      }
      previousHash = entry.hash;
      expectedSeq += 1;
    }
    return {
      ok: true,
      entries: this.records.length,
      lastSequence: this.records.length,
      lastHash: previousHash || null,
      brokenAt: null,
      reason: this.records.length > 0 ? "The audit chain is intact." : "The audit log is empty.",
    };
  }

  /** Entries for one agent, for isolation checks and status surfaces. */
  public forAgent(agentId: string): ExecutionAuditEntry[] {
    return this.entries().filter((entry) => entry.agentId === agentId);
  }
}
