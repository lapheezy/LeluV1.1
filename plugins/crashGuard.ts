/**
 * LÉLU — CRASH GUARD for the server process.
 *
 * Node ends the whole process on one unhandled rejection: one careless request
 * would take the app, her voice and every agent down with it. This guard keeps
 * that failure to itself, watches the signs that come before a real crash
 * (memory climbing, the event loop not answering), and if the process really is
 * broken (many uncaught errors in a minute) it closes in order so the
 * supervisor starts a fresh one, instead of limping on.
 */

import { monitorEventLoopDelay, type IntervalHistogram } from "node:perf_hooks";
import { getHeapStatistics } from "node:v8";

export const FAULT_WINDOW_MS = 60_000;
/** This many uncaught faults in one window means the process state cannot be trusted. */
export const FAULT_LIMIT = 10;
export const HEAP_STRAINED = 0.75;
export const HEAP_CRITICAL = 0.9;
export const LAG_STRAINED_MS = 1_000;

export type ServerLevel = "calm" | "strained" | "critical";

export interface ServerCrashState {
  level: ServerLevel;
  signs: string[];
  faultsLastMinute: number;
  faultsTotal: number;
  lastFault: string | null;
  heapShare: number;
  loopLagMs: number;
  relieved: number;
}

export interface CrashGuardHost {
  now(): number;
  heapShare(): number;
  /** Worst event-loop delay since the last call, in ms. */
  loopLagMs(): number;
  log(line: string): void;
  /** Close in order and end, so the supervisor starts a fresh process. */
  restart(reason: string): void;
}

export class CrashGuard {
  private faults: number[] = [];
  private total = 0;
  private lastFault: string | null = null;
  private restarting = false;
  private relieved = 0;
  private level: ServerLevel = "calm";
  private signs: string[] = [];
  private heap = 0;
  private lag = 0;
  private readonly reliefs: Array<() => void> = [];

  private readonly host: CrashGuardHost;

  constructor(host: CrashGuardHost) {
    this.host = host;
  }

  onRelief(release: () => void): void {
    this.reliefs.push(release);
  }

  /** An error nobody caught. True when the process may keep running. */
  fault(kind: string, error: unknown): boolean {
    const now = this.host.now();
    this.faults = this.faults.filter((at) => now - at < FAULT_WINDOW_MS);
    this.faults.push(now);
    this.total += 1;
    const text = error instanceof Error ? (error.stack ?? error.message) : String(error);
    this.lastFault = `${kind}: ${text.split("\n")[0].slice(0, 200)}`;
    this.host.log(`[LÉLU crash guard] ${kind} contained (${this.faults.length} in the last minute): ${text}`);
    if (this.faults.length < FAULT_LIMIT) return true;
    if (!this.restarting) {
      this.restarting = true;
      this.host.restart(`${this.faults.length} uncaught errors in one minute`);
    }
    return false;
  }

  tick(): ServerLevel {
    const now = this.host.now();
    this.faults = this.faults.filter((at) => now - at < FAULT_WINDOW_MS);
    this.heap = this.host.heapShare();
    this.lag = this.host.loopLagMs();
    const signs: string[] = [];
    if (this.heap >= HEAP_STRAINED) signs.push(`memory ${Math.round(this.heap * 100)}% of its limit`);
    if (this.lag >= LAG_STRAINED_MS) signs.push(`did not answer for ${Math.round(this.lag)} ms`);
    if (this.faults.length) signs.push(`${this.faults.length} contained error(s) in the last minute`);
    const level: ServerLevel = this.heap >= HEAP_CRITICAL ? "critical" : signs.length ? "strained" : "calm";
    if (level !== this.level) this.host.log(`[LÉLU crash guard] ${this.level} → ${level}${signs.length ? `: ${signs.join("; ")}` : ""}`);
    if (this.heap >= HEAP_STRAINED) {
      for (const release of this.reliefs) {
        try {
          release();
          this.relieved += 1;
        } catch (error) {
          this.host.log(`[LÉLU crash guard] a relief failed: ${(error as Error).message}`);
        }
      }
    }
    this.level = level;
    this.signs = signs;
    return level;
  }

  state(): ServerCrashState {
    return {
      level: this.level,
      signs: this.signs,
      faultsLastMinute: this.faults.length,
      faultsTotal: this.total,
      lastFault: this.lastFault,
      heapShare: Math.round(this.heap * 1000) / 1000,
      loopLagMs: Math.round(this.lag),
      relieved: this.relieved,
    };
  }
}

/** Attach the guard to this process. `restart` is the server's own ordinary shutdown. */
export function installCrashGuard(restart: (reason: string) => void, everyMs = 5_000): CrashGuard {
  let delay: IntervalHistogram | null = null;
  try {
    delay = monitorEventLoopDelay({ resolution: 50 });
    delay.enable();
  } catch {
    /* a runtime without the histogram still gets the fault and memory guards */
  }
  const guard = new CrashGuard({
    now: () => Date.now(),
    heapShare: () => process.memoryUsage().heapUsed / Math.max(1, getHeapStatistics().heap_size_limit),
    loopLagMs: () => {
      if (!delay) return 0;
      const worst = delay.max / 1e6;
      delay.reset();
      return Number.isFinite(worst) ? worst : 0;
    },
    log: (line) => console.error(line),
    restart,
  });
  process.on("unhandledRejection", (reason) => void guard.fault("unhandled rejection", reason));
  process.on("uncaughtException", (error) => void guard.fault("uncaught exception", error));
  setInterval(() => guard.tick(), everyMs).unref();
  return guard;
}
