/**
 * ==========================================================
 * LÉLU — DURABLE WRITER
 *
 * One write policy for state that changes faster than it should be
 * serialized. It exists because the previous policy had a hole big enough
 * to lose a person's message:
 *
 *   flush() cleared `dirty` FIRST and then called the store,
 *   ignoring whether the write succeeded.
 *
 * A quota error, a blocked storage or a sandboxed iframe therefore lost
 * the change permanently — the in-memory state said "clean", so nothing
 * ever retried, and the next reload started without the message. The data
 * was reported saved by every surface that could see it.
 *
 * The rule here is the opposite one:
 *
 *   dirty is cleared ONLY by a write that reported success.
 *
 * Guarantees, and how they are met:
 *
 *   durable acknowledgment   commit() writes synchronously and returns the
 *                            result; a caller may present "saved" only
 *                            when that result says committed.
 *   pending-write tracking   status()/pending() count changes not yet
 *                            written, at all times.
 *   idempotent retries       the payload is a full snapshot, not a delta,
 *                            so replaying any write is safe; revisions
 *                            make a replay visible instead of silent.
 *   no unbounded spinning    a failed write retries on a bounded backoff,
 *                            and then waits for the next change or an
 *                            explicit flush. It never busy-loops.
 *   no false durability      a failed write is `degraded`, never `durable`,
 *                            and the last durable timestamp is not advanced.
 *
 * The coalescing window is kept because streaming assistant text arrives
 * at token rate: writing per token was measured at 384 writes and 670KB
 * for one short turn (see MultiChatStore). Durability comes from WHERE the
 * write happens, not from how often: a new message commits immediately,
 * and only growth of an existing message is coalesced.
 * ==========================================================
 */

export type DurabilityState = "durable" | "pending" | "degraded" | "unavailable";

export interface WriteOutcome {
  ok: boolean;
  revision: number;
  error?: string | null;
}

export interface WriteReceipt {
  /** True only for a write the store confirmed. */
  durable: boolean;
  state: DurabilityState;
  revision: number;
  /** Changes still not written after this call. */
  pending: number;
  error: string | null;
}

export interface DurabilityStatus {
  state: DurabilityState;
  pendingWrites: number;
  lastDurableAt: number | null;
  lastAttemptAt: number | null;
  lastError: string | null;
  failedWrites: number;
  successfulWrites: number;
  revision: number;
}

export interface DurableWriterOptions<T> {
  /** The actual write. Must report success honestly; no fire-and-forget. */
  write: (payload: T) => WriteOutcome;
  /** Coalescing window for changes observed through mark(). */
  delayMs: number;
  /** First retry delay after a failed write; doubles up to maxRetryDelayMs. */
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
  /** Retries before waiting for the next change. Never infinite. */
  maxRetries?: number;
  now?: () => number;
  /** Test seam: replace the timer so tests need not wait in real time. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  onStatusChange?: (status: DurabilityStatus) => void;
}

function unref(handle: unknown): void {
  (handle as { unref?: () => void } | null)?.unref?.();
}

export class DurableWriter<T> {
  private readonly options: DurableWriterOptions<T>;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  private timer: unknown = null;
  private value: T | null = null;
  private dirty = false;
  private retries = 0;

  private revision = 0;
  private lastDurableAt: number | null = null;
  private lastAttemptAt: number | null = null;
  private lastError: string | null = null;
  private failedWrites = 0;
  private successfulWrites = 0;
  private unavailable = false;

  constructor(options: DurableWriterOptions<T>) {
    this.options = options;
    this.now = options.now ?? (() => Date.now());
    this.setTimer =
      options.setTimer ??
      ((fn, ms) => {
        const handle = setTimeout(fn, ms);
        unref(handle);
        return handle;
      });
    this.clearTimer =
      options.clearTimer ??
      ((handle) => {
        clearTimeout(handle as ReturnType<typeof setTimeout>);
      });
  }

  /** Record a change and let it coalesce. Returns nothing: nothing is durable yet. */
  public mark(value: T): void {
    this.value = value;
    this.dirty = true;
    this.schedule(this.options.delayMs);
  }

  /**
   * Record a change WITHOUT scheduling a write.
   *
   * For state that is already durable somewhere else and should not pay a
   * whole-workspace commit while someone is typing: streamed assistant text
   * lives in the conversation cache and the message itself is in the journal.
   * The next flush() (turn end, pagehide, journal overflow) persists it.
   */
  public touch(value: T): void {
    this.value = value;
    this.dirty = true;
    this.emit();
  }

  /** Write now, synchronously, and report whether it is durable. */
  public commit(value: T): WriteReceipt {
    this.value = value;
    this.dirty = true;
    return this.flush();
  }

  /** Write the pending value, if any. Safe to call at any time. */
  public flush(): WriteReceipt {
    this.cancelTimer();
    if (!this.dirty || this.value === null) {
      return this.receipt(true, this.lastError);
    }
    const payload = this.value;
    this.lastAttemptAt = this.now();
    let outcome: WriteOutcome;
    try {
      outcome = this.options.write(payload);
    } catch (error) {
      outcome = {
        ok: false,
        revision: this.revision,
        error: error instanceof Error ? error.message : String(error),
      };
    }

    if (outcome.ok) {
      // Only now is the change no longer pending.
      this.dirty = false;
      this.retries = 0;
      this.unavailable = false;
      this.lastError = null;
      this.lastDurableAt = this.now();
      this.successfulWrites += 1;
      this.revision = Math.max(this.revision, outcome.revision);
      this.emit();
      return this.receipt(true, null);
    }

    this.failedWrites += 1;
    this.lastError = outcome.error ?? "The write was refused by the store.";
    this.revision = Math.max(this.revision, outcome.revision);
    // dirty stays true: the value is still pending, and a later flush retries it.
    this.scheduleRetry();
    this.emit();
    return this.receipt(false, this.lastError);
  }

  /** Is there a change the store has not confirmed? */
  public pending(): boolean {
    return this.dirty;
  }

  public status(): DurabilityStatus {
    return {
      state: this.state(),
      pendingWrites: this.dirty ? 1 : 0,
      lastDurableAt: this.lastDurableAt,
      lastAttemptAt: this.lastAttemptAt,
      lastError: this.lastError,
      failedWrites: this.failedWrites,
      successfulWrites: this.successfulWrites,
      revision: this.revision,
    };
  }

  /** Resolve when the pending change is durable, or after a bounded wait. */
  public whenDurable(timeoutMs = 2_000): Promise<boolean> {
    if (!this.dirty) return Promise.resolve(true);
    return new Promise((resolve) => {
      const deadline = this.now() + Math.max(0, timeoutMs);
      const tick = (): void => {
        if (!this.dirty) {
          resolve(true);
          return;
        }
        if (this.now() >= deadline) {
          resolve(false);
          return;
        }
        this.flush();
        if (!this.dirty) {
          resolve(true);
          return;
        }
        this.setTimer(tick, Math.min(this.options.delayMs, 50));
      };
      tick();
    });
  }

  /** Stop timers. Pending state is NOT discarded: call flush() first if it matters. */
  public dispose(): void {
    this.cancelTimer();
  }

  private state(): DurabilityState {
    if (this.unavailable) return "unavailable";
    if (this.dirty) return this.failedWrites > 0 ? "degraded" : "pending";
    return "durable";
  }

  private receipt(durable: boolean, error: string | null): WriteReceipt {
    return {
      durable,
      state: durable ? "durable" : this.state(),
      revision: this.revision,
      pending: this.dirty ? 1 : 0,
      error,
    };
  }

  private schedule(ms: number): void {
    if (this.timer !== null) return;
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.flush();
    }, ms);
    unref(this.timer);
  }

  private scheduleRetry(): void {
    const maxRetries = this.options.maxRetries ?? 5;
    const base = this.options.retryDelayMs ?? this.options.delayMs;
    const cap = this.options.maxRetryDelayMs ?? Math.max(base, 2_000);
    this.retries += 1;
    if (this.retries > maxRetries) {
      // Stop spinning. The value is still pending and the next mark()/flush()
      // retries it; the status says degraded so no surface can claim success.
      this.unavailable = true;
      this.emit();
      return;
    }
    this.schedule(Math.min(cap, base * 2 ** (this.retries - 1)));
  }

  private cancelTimer(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }

  private emit(): void {
    try {
      this.options.onStatusChange?.(this.status());
    } catch {
      /* a status listener must not break persistence */
    }
  }
}
