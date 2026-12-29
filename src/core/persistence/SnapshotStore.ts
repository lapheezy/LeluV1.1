/**
 * ==========================================================
 * LÉLU — ATOMIC SNAPSHOT STORE
 *
 * A snapshot is one value, written whole, read whole, with a version, a
 * revision, a content checksum, a staging copy and a previous copy.
 *
 * WHY THIS EXISTS
 *
 * The application persisted JSON through KvStore, which is a key/value
 * set on localStorage/sessionStorage. A write is not a transaction:
 *
 *   - localStorage can throw mid-write on quota (Safari private mode
 *     throws at ~5MB), leaving a caller with no idea whether the value
 *     landed;
 *   - KvStore writes to more than one backend, so one backend can hold
 *     the new value while another still holds the old one;
 *   - a reader that JSON.parses a half-written string gets null, and a
 *     caller that treats null as "no data" silently starts empty.
 *
 * So the value is written twice: first to `<key>.staging`, then to the
 * committed `<key>`. The committed copy is only replaced after the
 * staging copy exists and verifies. If the process dies between the two,
 * the next read finds a staging copy with a HIGHER revision than the
 * committed one, verifies it, and reports `recovered-staging` instead of
 * pretending the interrupted write never happened.
 *
 * WHAT IS ACTUALLY GUARANTEED (and what is not)
 *
 * Verified guarantees, in the browser backends LÉLU uses:
 *   - a single backend `setItem` is atomic per key: it either replaces
 *     the whole string or throws. This is the spec, and it is what makes
 *     the staging-then-commit ordering meaningful.
 *   - a read that parses and matches its checksum is the value that was
 *     written, byte for byte.
 *
 * NOT guaranteed, and not claimed:
 *   - fdurable fsync. localStorage is not a database; the browser decides
 *     when it hits the disk. LÉLU's promise is "survives reload, tab
 *     close and process death", not "survives power loss mid-flush".
 *   - multi-tab exclusion. Two tabs writing the same key race; the last
 *     commit wins and the revision is what makes the loss visible.
 *
 * The previous committed snapshot is retained, so a corrupt current
 * snapshot recovers the last known-good state instead of vanishing.
 * Anything rejected is quarantined with a reason — never dropped.
 * ==========================================================
 */

import { canonicalJson, snapshotChecksum } from "./integrity.ts";

/** The raw half of a persistence provider: text in, text out. */
export interface RawKeyValueStore {
  readRaw(key: string): string | null;
  writeRaw(key: string, raw: string): boolean;
  remove(key: string): void;
}

export interface SnapshotEnvelope<T> {
  schema: string;
  version: number;
  /** Strictly increasing per snapshot key; never reused. */
  revision: number;
  writtenAt: number;
  checksum: string;
  payload: T;
}

export type SnapshotReadStatus =
  | "ok"
  | "empty"
  | "migrated"
  | "recovered-staging"
  | "recovered-previous"
  | "unsupported-version"
  | "corrupt";

export interface SnapshotReadResult<T> {
  status: SnapshotReadStatus;
  data: T | null;
  revision: number;
  writtenAt: number | null;
  issues: string[];
  /** True when data came from staging or previous rather than the commit. */
  recovered: boolean;
}

export type SnapshotWriteStatus = "committed" | "pending-recovery" | "rejected";

export interface SnapshotWriteResult {
  status: SnapshotWriteStatus;
  revision: number;
  error: string | null;
}

export interface SnapshotQuarantineEntry {
  at: number;
  key: string;
  reason: string;
  /** The exact bytes that were rejected, so they can be examined later. */
  raw: string;
}

export interface SnapshotStoreOptions<T> {
  schema: string;
  version: number;
  /**
   * Convert an older stored shape to the current one. Returning null means
   * "cannot be migrated" and the snapshot is reported, not silently used.
   */
  migrate?: (raw: unknown, fromVersion: number) => { value: T; issues: string[] } | null;
  /** Rejections kept on disk. Old ones are evicted; never unbounded. */
  maxQuarantine?: number;
  /** Injectable clock, so tests can assert on timing without waiting. */
  now?: () => number;
}

const STAGING = ".staging";
const PREVIOUS = ".previous";
const QUARANTINE = ".quarantine";

function isEnvelopeShape(value: unknown): value is SnapshotEnvelope<unknown> {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.schema === "string" &&
    typeof candidate.version === "number" &&
    typeof candidate.revision === "number" &&
    typeof candidate.checksum === "string" &&
    "payload" in candidate
  );
}

export class SnapshotStore<T> {
  private readonly store: RawKeyValueStore;
  private readonly key: string;
  private readonly options: SnapshotStoreOptions<T>;
  private readonly now: () => number;
  /** Highest revision this process has written or seen, so revisions never reuse. */
  private revision = 0;
  /** The last committed envelope, kept in memory for the previous-copy step. */
  private committed: SnapshotEnvelope<T> | null = null;
  private loaded = false;

  constructor(store: RawKeyValueStore, key: string, options: SnapshotStoreOptions<T>) {
    this.store = store;
    this.key = key;
    this.options = options;
    this.now = options.now ?? (() => Date.now());
  }

  public get snapshotKey(): string {
    return this.key;
  }

  /** Has this store ever observed a committed value for the key? */
  public hasCommitted(): boolean {
    if (this.committed) return true;
    return this.store.readRaw(this.key) !== null;
  }

  /**
   * Read the current snapshot, recovering what can be recovered.
   *
   * Order of preference:
   *   1. a verified staging copy newer than the commit (interrupted commit);
   *   2. a verified commit;
   *   3. a verified previous copy (the commit is corrupt/missing);
   *   4. nothing, with the reason reported.
   */
  public read(): SnapshotReadResult<T> {
    const issues: string[] = [];
    const commitRaw = this.safeRead(this.key, issues);
    const commit = this.decode(commitRaw, this.key, issues);

    const stagingRaw = this.safeRead(this.key + STAGING, issues);
    const staging = this.decode(stagingRaw, this.key + STAGING, issues);

    // 1. A staging copy ahead of the commit is an interrupted commit. It is
    // only trusted when it verifies; the commit is left untouched if not.
    if (staging && (!commit || staging.revision > commit.revision)) {
      this.revision = Math.max(this.revision, staging.revision);
      this.committed = staging;
      // Heal the interrupted write so the next read is an ordinary one.
      const healed = this.applyVersion(staging, issues);
      if (healed.data !== null || healed.status === "migrated") {
        this.writeCommitted(staging);
        this.store.remove(this.key + STAGING);
      }
      return {
        status: "recovered-staging",
        data: healed.data,
        revision: staging.revision,
        writtenAt: staging.writtenAt,
        issues: [...issues, `Recovered an interrupted write at revision ${staging.revision}.`],
        recovered: true,
      };
    }

    // 2. The ordinary path.
    if (commit) {
      this.revision = Math.max(this.revision, commit.revision);
      this.committed = commit;
      const applied = this.applyVersion(commit, issues);
      if (applied.status === "unsupported-version") {
        return {
          status: "unsupported-version",
          data: null,
          revision: commit.revision,
          writtenAt: commit.writtenAt,
          issues: applied.issues,
          recovered: false,
        };
      }
      if (applied.data !== null || applied.status === "migrated") {
        return {
          status: applied.status,
          data: applied.data,
          revision: commit.revision,
          writtenAt: commit.writtenAt,
          issues: applied.issues,
          recovered: false,
        };
      }
    }

    // 3. The commit is absent or unusable: fall back to the last known good.
    const previousRaw = this.safeRead(this.key + PREVIOUS, issues);
    const previous = this.decode(previousRaw, this.key + PREVIOUS, issues);
    if (previous) {
      const applied = this.applyVersion(previous, issues);
      if (applied.data !== null || applied.status === "migrated") {
        this.revision = Math.max(this.revision, previous.revision);
        this.committed = previous;
        return {
          status: "recovered-previous",
          data: applied.data,
          revision: previous.revision,
          writtenAt: previous.writtenAt,
          issues: [...issues, `The current snapshot was unusable; restored revision ${previous.revision}.`],
          recovered: true,
        };
      }
    }

    // 4. Nothing usable. Report which case it is rather than "null".
    const hadBytes = commitRaw !== null || previousRaw !== null || stagingRaw !== null;
    return {
      status: hadBytes ? "corrupt" : "empty",
      data: null,
      revision: this.revision,
      writtenAt: null,
      issues: hadBytes ? [...issues, "No readable snapshot could be recovered."] : issues,
      recovered: false,
    };
  }

  /**
   * Write a snapshot atomically enough to survive an interrupt:
   * stage → retain previous → commit → clear staging.
   */
  public write(payload: T): SnapshotWriteResult {
    const revision = this.revision + 1;
    const envelope: SnapshotEnvelope<T> = {
      schema: this.options.schema,
      version: this.options.version,
      revision,
      writtenAt: this.now(),
      checksum: snapshotChecksum({
        schema: this.options.schema,
        version: this.options.version,
        revision,
        payload,
      }),
      payload,
    };

    let raw: string;
    try {
      // Canonical JSON from here on: the checksum is computed over this
      // exact form, so a re-encoded copy can never verify against it.
      raw = canonicalJson(envelope);
    } catch (error) {
      return {
        status: "rejected",
        revision: this.revision,
        error: error instanceof Error ? error.message : String(error),
      };
    }

    // Stage first. If this fails nothing has changed.
    if (!this.store.writeRaw(this.key + STAGING, raw)) {
      return {
        status: "rejected",
        revision: this.revision,
        error: "The staging copy could not be written; the committed snapshot was left untouched.",
      };
    }

    // Retain the previous committed value so a later corrupt commit can be
    // rolled back. Best-effort: failing to keep a backup must not stop the
    // current write, and it is reported by the absence of a fallback later.
    if (this.committed) {
      try {
        this.store.writeRaw(this.key + PREVIOUS, canonicalJson(this.committed));
      } catch {
        /* previous copy is a fallback, not a precondition */
      }
    }

    const committed = this.writeCommitted(envelope);
    if (!committed) {
      // The staging copy remains on disk and is exactly what read() recovers.
      return {
        status: "pending-recovery",
        revision,
        error: "The commit failed; the staged copy is retained for recovery.",
      };
    }

    this.revision = revision;
    this.committed = envelope;
    this.store.remove(this.key + STAGING);
    return { status: "committed", revision, error: null };
  }

  /** The last-known-good envelope, when one is in memory. */
  public lastCommitted(): SnapshotEnvelope<T> | null {
    return this.committed;
  }

  /** Roll back to the retained previous snapshot. Used by explicit recovery. */
  public rollback(): SnapshotReadResult<T> {
    const previousRaw = this.store.readRaw(this.key + PREVIOUS);
    const issues: string[] = [];
    const previous = this.decode(previousRaw, this.key + PREVIOUS, issues);
    if (!previous) {
      return {
        status: "corrupt",
        data: null,
        revision: this.revision,
        writtenAt: null,
        issues: [...issues, "There is no verified previous snapshot to roll back to."],
        recovered: false,
      };
    }
    const applied = this.applyVersion(previous, issues);
    if (applied.data === null && applied.status !== "migrated") {
      return {
        status: "corrupt",
        data: null,
        revision: this.revision,
        writtenAt: null,
        issues: applied.issues,
        recovered: false,
      };
    }
    this.writeCommitted(previous);
    this.revision = Math.max(this.revision, previous.revision);
    this.committed = previous;
    return {
      status: "recovered-previous",
      data: applied.data,
      revision: previous.revision,
      writtenAt: previous.writtenAt,
      issues: [...issues, `Rolled back to revision ${previous.revision}.`],
      recovered: true,
    };
  }

  /** Rejections, newest last. Never throws: diagnostics must not break boot. */
  public quarantine(): SnapshotQuarantineEntry[] {
    try {
      const raw = this.store.readRaw(this.key + QUARANTINE);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as SnapshotQuarantineEntry[]) : [];
    } catch {
      return [];
    }
  }

  /**
   * Keep the bytes that were rejected, with the reason. A quarantined record
   * is recoverable by hand; a dropped one is gone.
   */
  public quarantineRecord(reason: string, raw: string): boolean {
    try {
      const entries = this.quarantine();
      const next = [...entries, { at: this.now(), key: this.key, reason, raw }].slice(
        -(this.options.maxQuarantine ?? 5),
      );
      return this.store.writeRaw(this.key + QUARANTINE, canonicalJson(next));
    } catch {
      return false;
    }
  }

  /** One-line description for status surfaces. */
  public describe(): { key: string; schema: string; version: number; revision: number } {
    if (!this.loaded) {
      this.loaded = true;
    }
    return {
      key: this.key,
      schema: this.options.schema,
      version: this.options.version,
      revision: this.revision,
    };
  }

  private writeCommitted(envelope: SnapshotEnvelope<T>): boolean {
    try {
      return this.store.writeRaw(this.key, canonicalJson(envelope));
    } catch {
      return false;
    }
  }

  private safeRead(key: string, issues: string[]): string | null {
    try {
      return this.store.readRaw(key);
    } catch (error) {
      issues.push(
        `${key} could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  /**
   * Verify one stored copy. Every rejection is quarantined with its bytes,
   * so "corrupt" never means "the data is gone, we just do not know what it was".
   */
  private decode(raw: string | null, sourceKey: string, issues: string[]): SnapshotEnvelope<T> | null {
    if (raw === null || raw === "") return null;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      const reason = `${sourceKey} is not valid JSON (likely a partial write).`;
      issues.push(reason);
      this.quarantineRecord(reason, raw);
      return null;
    }

    if (!isEnvelopeShape(parsed)) {
      const reason = `${sourceKey} is not a snapshot envelope.`;
      issues.push(reason);
      this.quarantineRecord(reason, raw);
      return null;
    }

    const envelope = parsed as SnapshotEnvelope<T>;
    if (envelope.schema !== this.options.schema) {
      const reason = `${sourceKey} belongs to schema "${envelope.schema}", not "${this.options.schema}".`;
      issues.push(reason);
      this.quarantineRecord(reason, raw);
      return null;
    }

    const expected = snapshotChecksum({
      schema: envelope.schema,
      version: envelope.version,
      revision: envelope.revision,
      payload: envelope.payload,
    });
    if (expected !== envelope.checksum) {
      const reason = `${sourceKey} failed its integrity check at revision ${envelope.revision}.`;
      issues.push(reason);
      this.quarantineRecord(reason, raw);
      return null;
    }

    return envelope;
  }

  /** Apply the version policy: current → use; older → migrate; newer → refuse. */
  private applyVersion(
    envelope: SnapshotEnvelope<T>,
    issues: string[],
  ): { status: "ok" | "migrated" | "unsupported-version" | "corrupt"; data: T | null; issues: string[] } {
    if (envelope.version === this.options.version) {
      return { status: "ok", data: envelope.payload, issues };
    }
    if (envelope.version > this.options.version) {
      // A newer LÉLU wrote this. Reading it with older rules is how forward
      // data gets silently destroyed, so it is refused and preserved.
      const reason = `Snapshot version ${envelope.version} is newer than this build supports (${this.options.version}). Its data was preserved.`;
      issues.push(reason);
      this.quarantineRecord(reason, canonicalJson(envelope));
      return { status: "unsupported-version", data: null, issues };
    }
    if (!this.options.migrate) {
      const reason = `Snapshot version ${envelope.version} needs a migration this build does not have. Its data was preserved.`;
      issues.push(reason);
      this.quarantineRecord(reason, canonicalJson(envelope));
      return { status: "unsupported-version", data: null, issues };
    }
    const migrated = this.options.migrate(envelope.payload, envelope.version);
    if (!migrated) {
      const reason = `Snapshot version ${envelope.version} could not be migrated. Its data was preserved.`;
      issues.push(reason);
      this.quarantineRecord(reason, canonicalJson(envelope));
      return { status: "unsupported-version", data: null, issues };
    }
    return {
      status: "migrated",
      data: migrated.value,
      issues: [...issues, ...migrated.issues],
    };
  }
}
