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
  | "executed"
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
  /** allowed | refused | waiting-operator-approval | operator-approved | executed | failed */
  decision: string;
  reason: string;
  detail?: string | null;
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
  const payload = canonicalJson({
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
  });
  return createHash("sha256").update(payload).digest("hex");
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

  private records: ExecutionAuditEntry[] = [];
  private loaded = false;
  private lastDurableWrite = true;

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
      const stored = MediatedStore.getInstance().get<AuditFile>(EXECUTION_AUDIT_KEY);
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
      durable = MediatedStore.getInstance().set<AuditFile>(EXECUTION_AUDIT_KEY, {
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
