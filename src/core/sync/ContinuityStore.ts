/**
 * LÉLU — CONTINUITY STORE
 *
 * Durable sidecar metadata, outbox and conflict log. It extends the
 * existing KvStore authority; it is not a second database for any
 * project, conversation, knowledge or spatial record.
 */

import KvStore from "../storage/KvStore";
import {
  CONTINUITY_AUTHORITIES,
  type ContinuityAuthority,
  type ContinuityConflict,
  type ContinuityOutboxOperation,
  type ContinuityPersistedState,
  type ContinuityRecordMeta,
  type ContinuitySyncState,
  isContinuityAuthority,
} from "./ContinuityTypes";

const KEY = "continuity.sync.v1";
const MAX_OUTBOX = 2_000;
const MAX_CONFLICTS = 200;

const STATES: ContinuitySyncState[] = [
  "local_only",
  "pending_upload",
  "uploading",
  "synced",
  "pending_download",
  "conflict",
  "retry_required",
  "authentication_required",
  "cloud_unavailable",
  "offline",
  "recovery_required",
  "persistence_failure",
];

function emptyState(): ContinuityPersistedState {
  return {
    version: 1,
    records: [],
    outbox: [],
    conflicts: [],
    lastError: null,
    lastProcessedAt: null,
  };
}

function finite(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function state(value: unknown): ContinuitySyncState {
  return typeof value === "string" && (STATES as string[]).includes(value)
    ? value as ContinuitySyncState
    : "local_only";
}

function sanitizeRecord(value: unknown): ContinuityRecordMeta | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<ContinuityRecordMeta>;
  if (!isContinuityAuthority(String(record.authority)) || !record.id) return null;
  return {
    authority: record.authority as ContinuityAuthority,
    id: String(record.id),
    localRevision: Math.max(0, Math.floor(finite(record.localRevision))),
    lastSyncedRevision: Math.max(0, Math.floor(finite(record.lastSyncedRevision))),
    lastSyncedHash: nullableString(record.lastSyncedHash),
    hash: String(record.hash ?? ""),
    cloudRevision: nullableString(record.cloudRevision),
    state: state(record.state),
    updatedAt: finite(record.updatedAt),
    lastAttemptAt: record.lastAttemptAt == null ? null : finite(record.lastAttemptAt),
    lastError: nullableString(record.lastError),
  };
}

function sanitizeOperation(value: unknown): ContinuityOutboxOperation | null {
  if (!value || typeof value !== "object") return null;
  const operation = value as Partial<ContinuityOutboxOperation>;
  if (!isContinuityAuthority(String(operation.authority)) || !operation.id || !operation.recordId) return null;
  if (!operation.payload || typeof operation.payload !== "object") return null;
  return {
    id: String(operation.id),
    idempotencyKey: String(operation.idempotencyKey ?? operation.id),
    authority: operation.authority as ContinuityAuthority,
    recordId: String(operation.recordId),
    type: operation.type === "delete" ? "delete" : "upsert",
    localRevision: Math.max(0, Math.floor(finite(operation.localRevision))),
    createdAt: finite(operation.createdAt),
    attempts: Math.max(0, Math.floor(finite(operation.attempts))),
    state: state(operation.state),
    payload: operation.payload as ContinuityOutboxOperation["payload"],
    expectedCloudRevision: nullableString(operation.expectedCloudRevision),
    baseRecordHash: nullableString(operation.baseRecordHash),
    lastError: nullableString(operation.lastError),
    nextAttemptAt: operation.nextAttemptAt == null ? null : finite(operation.nextAttemptAt),
  };
}

function sanitizeConflict(value: unknown): ContinuityConflict | null {
  if (!value || typeof value !== "object") return null;
  const conflict = value as Partial<ContinuityConflict>;
  if (!isContinuityAuthority(String(conflict.authority)) || !conflict.id || !conflict.recordId) return null;
  return {
    id: String(conflict.id),
    authority: conflict.authority as ContinuityAuthority,
    recordId: String(conflict.recordId),
    localRevision: Math.max(0, Math.floor(finite(conflict.localRevision))),
    cloudRevision: nullableString(conflict.cloudRevision),
    local: conflict.local && typeof conflict.local === "object"
      ? conflict.local as ContinuityConflict["local"]
      : null,
    cloud: conflict.cloud && typeof conflict.cloud === "object"
      ? conflict.cloud as ContinuityConflict["cloud"]
      : null,
    detectedAt: finite(conflict.detectedAt),
    state: conflict.state === "resolved" ? "resolved" : "open",
    reason: String(conflict.reason ?? "revision mismatch"),
    resolution: conflict.resolution === "keep_local" || conflict.resolution === "keep_cloud" || conflict.resolution === "merge"
      ? conflict.resolution
      : null,
    resolvedAt: conflict.resolvedAt == null ? null : finite(conflict.resolvedAt),
  };
}

function sanitize(raw: unknown): ContinuityPersistedState {
  if (!raw || typeof raw !== "object") return emptyState();
  const value = raw as Partial<ContinuityPersistedState>;
  return {
    version: 1,
    records: Array.isArray(value.records)
      ? value.records.map(sanitizeRecord).filter((item): item is ContinuityRecordMeta => Boolean(item))
      : [],
    outbox: Array.isArray(value.outbox)
      ? value.outbox.map(sanitizeOperation).filter((item): item is ContinuityOutboxOperation => Boolean(item)).slice(-MAX_OUTBOX)
      : [],
    conflicts: Array.isArray(value.conflicts)
      ? value.conflicts.map(sanitizeConflict).filter((item): item is ContinuityConflict => Boolean(item)).slice(-MAX_CONFLICTS)
      : [],
    lastError: nullableString(value.lastError),
    lastProcessedAt: value.lastProcessedAt == null ? null : finite(value.lastProcessedAt),
  };
}

export default class ContinuityStore {
  private static instance: ContinuityStore | null = null;
  private state: ContinuityPersistedState = emptyState();
  private loaded = false;
  /** The stored sidecar existed but could not be used; it was rebuilt. */
  private recovery = false;
  /** The last save could not be written to durable storage. */
  private writeFailed = false;

  public static getInstance(): ContinuityStore {
    if (!ContinuityStore.instance) ContinuityStore.instance = new ContinuityStore();
    return ContinuityStore.instance;
  }

  public static reset(): void {
    ContinuityStore.instance = null;
    try {
      KvStore.getInstance().remove(KEY);
    } catch {
      // storage blocked; the next instance starts empty
    }
  }

  public getState(): ContinuityPersistedState {
    this.load();
    return this.state;
  }

  public save(next: ContinuityPersistedState): void {
    this.state = {
      ...next,
      version: 1,
      outbox: next.outbox.slice(-MAX_OUTBOX),
      conflicts: next.conflicts.slice(-MAX_CONFLICTS),
    };
    try {
      // H1.2 discarded this boolean, so a refused write looked like a save and
      // the outbox silently disappeared on reload. It is reported now.
      this.writeFailed = !KvStore.getInstance().set(KEY, this.state);
    } catch {
      // A storage failure must not break the write that triggered continuity.
      // The in-memory state remains usable for this session, and the failure
      // is surfaced instead of being swallowed.
      this.writeFailed = true;
    }
  }

  /** Was the persisted sidecar unusable and therefore rebuilt? */
  public recoveryRequired(): boolean {
    return this.recovery;
  }

  /** Did the last save fail to reach durable storage? */
  public persistenceFailure(): boolean {
    return this.writeFailed;
  }

  /** Test seam: clear the failure flags without deleting stored data. */
  public clearFailureFlags(): void {
    this.recovery = false;
    this.writeFailed = false;
  }

  public resetInline(): void {
    this.state = emptyState();
    this.loaded = true;
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    let rawText: string | null = null;
    try {
      // Read the TEXT so a corrupt value can be told apart from "nothing was
      // ever stored". `get()` returns null for both, which is how a corrupt
      // sidecar used to look like a clean first boot.
      rawText = KvStore.getInstance().getRaw(KEY);
    } catch {
      rawText = null;
    }
    if (rawText === null) {
      this.state = emptyState();
      return;
    }
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const next = sanitize(parsed);
      const storedRecords = (parsed as { records?: unknown }).records;
      // A sidecar that held records but yielded none was not faithfully
      // loaded. That is recovery, and it must be visible.
      if (Array.isArray(storedRecords) && storedRecords.length > 0 && next.records.length === 0) {
        this.recovery = true;
      }
      this.state = next;
    } catch {
      this.recovery = true;
      this.state = emptyState();
    }
  }
}

/** Exposed for documentation/evidence without exposing storage internals. */
export const CONTINUITY_AUTHORITY_ORDER: readonly ContinuityAuthority[] = CONTINUITY_AUTHORITIES;
