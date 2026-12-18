/**
 * WP07 — Bounded continuous execution loop.
 *
 * LÉLU keeps working through bounded cycles without a new prompt. The loop
 * reuses the existing task/autonomy runtimes as the step executor; it adds
 * only the control rules that make continuous work safe:
 *
 *  - a hard cycle limit (default 6, max 50)
 *  - stop on completion, approval pause, sign-in wall, or refusal
 *  - bounded consecutive failures (default 2)
 *  - durable snapshot after every cycle, resumable from the saved cycle index
 *  - a visible status string for the UI / journal
 */

export type ContinuousStatus =
  | "running"
  | "completed"
  | "paused"
  | "blocked"
  | "failed"
  | "cycle-limit-reached";

export type CycleOutcome =
  | { status: "continue"; detail: string; visibleStatus?: string }
  | { status: "done"; detail: string; visibleStatus?: string }
  | { status: "paused"; detail: string; visibleStatus?: string; reason?: "approval" | "sign-in" }
  | { status: "blocked"; detail: string; visibleStatus?: string }
  | { status: "failed"; detail: string; visibleStatus?: string };

export interface ContinuousLoopContext {
  cycle: number;
  previous?: ContinuousLoopSnapshot;
}

export interface ContinuousLoopSnapshot {
  status: ContinuousStatus;
  cycles: number;
  consecutiveFailures: number;
  visibleStatus: string;
  history: Array<{ cycle: number; status: CycleOutcome["status"]; detail: string }>;
  startedAt: number;
  finishedAt?: number;
  detail: string;
}

export interface ContinuousLoopOptions {
  maxCycles?: number;
  maxConsecutiveFailures?: number;
  now?: () => number;
  /** Execute one bounded work cycle using the existing task/autonomy runtime. */
  runCycle: (context: ContinuousLoopContext) => Promise<CycleOutcome>;
  /** Persist the snapshot (e.g. TaskEngine checkpoint / KvStore). */
  persist?: (snapshot: ContinuousLoopSnapshot) => void | Promise<void>;
  /** Resume from a previously persisted snapshot. */
  resumeFrom?: ContinuousLoopSnapshot;
}

const TERMINAL: ReadonlySet<ContinuousStatus> = new Set([
  "completed",
  "paused",
  "blocked",
  "failed",
  "cycle-limit-reached",
]);

function clone(snapshot: ContinuousLoopSnapshot): ContinuousLoopSnapshot {
  return { ...snapshot, history: snapshot.history.map((h) => ({ ...h })) };
}

export async function runContinuousExecution(options: ContinuousLoopOptions): Promise<ContinuousLoopSnapshot> {
  const maxCycles = Math.max(1, Math.min(50, Math.floor(options.maxCycles ?? 6)));
  const maxFailures = Math.max(1, Math.min(10, Math.floor(options.maxConsecutiveFailures ?? 2)));
  const now = options.now ?? Date.now;

  const previous = options.resumeFrom ? clone(options.resumeFrom) : undefined;
  const resuming = Boolean(previous && !TERMINAL.has(previous.status));
  const snapshot: ContinuousLoopSnapshot = resuming
    ? { ...previous!, status: "running", visibleStatus: "Resuming bounded work" }
    : {
        status: "running",
        cycles: 0,
        consecutiveFailures: 0,
        visibleStatus: "Working in bounded cycles",
        history: [],
        startedAt: now(),
        detail: "started",
      };

  const persist = async () => {
    await options.persist?.(clone(snapshot));
  };
  await persist();

  const limit = resuming ? Math.max(snapshot.cycles + 1, maxCycles) : maxCycles;

  while (snapshot.cycles < limit) {
    const cycle = snapshot.cycles + 1;
    let outcome: CycleOutcome;
    try {
      outcome = await options.runCycle({ cycle, previous: clone(snapshot) });
    } catch (error) {
      outcome = { status: "failed", detail: error instanceof Error ? error.message : String(error) };
    }
    snapshot.cycles = cycle;
    snapshot.history.push({ cycle, status: outcome.status, detail: outcome.detail });
    snapshot.detail = outcome.detail;
    if (outcome.visibleStatus) snapshot.visibleStatus = outcome.visibleStatus;

    if (outcome.status === "continue") {
      snapshot.consecutiveFailures = 0;
      if (snapshot.cycles >= limit) {
        snapshot.status = "cycle-limit-reached";
        snapshot.visibleStatus = outcome.visibleStatus ?? "Paused at the cycle limit";
        snapshot.finishedAt = now();
      }
      await persist();
      continue;
    }

    if (outcome.status === "failed") {
      snapshot.consecutiveFailures += 1;
      if (snapshot.consecutiveFailures >= maxFailures) {
        snapshot.status = "failed";
        snapshot.visibleStatus = outcome.visibleStatus ?? "Stopped after repeated failures";
        snapshot.finishedAt = now();
        await persist();
        break;
      }
      snapshot.status = "running";
      snapshot.visibleStatus = outcome.visibleStatus ?? "Retrying after a failure";
      await persist();
      continue;
    }

    snapshot.consecutiveFailures = 0;
    snapshot.status =
      outcome.status === "done" ? "completed" : outcome.status === "paused" ? "paused" : "blocked";
    snapshot.visibleStatus =
      outcome.visibleStatus ??
      (story(outcome) ?? snapshot.visibleStatus);
    snapshot.finishedAt = now();
    await persist();
    break;
  }

  return clone(snapshot);
}

function story(outcome: CycleOutcome): string | undefined {
  if (outcome.status === "paused") {
    return outcome.reason === "sign-in"
      ? "Paused — sign-in needed"
      : outcome.reason === "approval"
        ? "Paused — waiting for approval"
        : "Paused";
  }
  if (outcome.status === "blocked") return "Blocked — needs authorization";
  if (outcome.status === "done") return "Completed";
  if (outcome.status === "failed") return "Failed";
  return undefined;
}

/** Can this snapshot be resumed without starting over? */
export function isResumable(snapshot: ContinuousLoopSnapshot | null | undefined): boolean {
  return Boolean(snapshot && !TERMINAL.has(snapshot.status));
}

/** Visible status line for the workspace UI / chat status. */
export function describeContinuousStatus(snapshot: ContinuousLoopSnapshot): string {
  return `${snapshot.visibleStatus} · cycle ${snapshot.cycles} · ${snapshot.detail}`;
}
