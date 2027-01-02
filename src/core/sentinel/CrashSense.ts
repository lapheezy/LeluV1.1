/**
 * ==========================================================
 * LÉLU — CRASH SENSE
 *
 * Heru, 2027-01-02: "she should be able to sense and confront before a crash
 * happens." The guards she had act AFTER something broke (a lost graphics
 * context, an error boundary). This one reads the signs that come first:
 *
 *   memory    the page's memory near its limit, or climbing steadily towards it
 *   frames    the 3D world painting slowly for seconds on end
 *   freeze    the main thread not answering (a tap would do nothing)
 *   calls     server calls failing one after another
 *   errors    uncaught errors arriving in a burst
 *   graphics  a graphics context lost and not back yet
 *
 * and then does four things, in this order: WARN (Sentinel, so her own
 * context has it, and one notification), RELIEVE (drop to the lightweight
 * renderer, empty caches, pause extra work), KEEP RUNNING, and go back to
 * normal once it has been calm for a while.
 *
 * iOS ends a heavy Safari tab without any event. The one trace is that the
 * last session never said goodbye, so a session marker is kept: when the
 * previous one died in front of the person, this one starts light.
 *
 * `judge` is pure. The clock, readings and effects come in through
 * `CrashSenseHost`, so every rule can be proven without a browser.
 * It owns no renderer policy: weight goes through PerformanceMode.
 * ==========================================================
 */

export type CrashSign = "memory" | "frames" | "freeze" | "calls" | "errors" | "graphics";
export type CrashLevel = "calm" | "strained" | "critical";

/** One look at the running app. A value that cannot be measured is null, never a guess. */
export interface CrashReading {
  at: number;
  heapUsed: number | null;
  heapLimit: number | null;
  /** Live GPU textures + geometries: the memory proxy where Safari reports no heap. */
  gpuObjects: number | null;
  domNodes: number | null;
  /** Painted frames per second; null while the world is not painting. */
  fps: number | null;
  /** How late the heartbeat was: the time the main thread could not answer. */
  lagMs: number;
  /** Server calls that finished / failed in the last CALL_WINDOW_MS. */
  calls: number;
  failedCalls: number;
  /** Uncaught errors in the last CALL_WINDOW_MS. */
  errors: number;
  contextLost: boolean;
}

export interface CrashFinding {
  sign: CrashSign;
  level: Exclude<CrashLevel, "calm">;
  /** Plain words with the number that was measured. */
  detail: string;
}

export const TICK_MS = 2_000;
export const CALL_WINDOW_MS = 30_000;
/** Start-up compiles and decodes; a late heartbeat or slow frame then is not a sign. */
export const START_GRACE_MS = 20_000;
/** How long it must be calm before the relief is taken back; four times longer after each relapse. */
export const CALM_MS = 20_000;
export const CALM_MAX_MS = 600_000;
const KEEP = 30;

export const LIMITS = {
  heapStrained: 0.75,
  heapCritical: 0.88,
  /** A steady climb that would reach heapCritical within this time. */
  climbHorizonMs: 60_000,
  gpuObjectsStrained: 2_500,
  gpuObjectsCritical: 5_000,
  domStrained: 15_000,
  domCritical: 40_000,
  fpsStrained: 15,
  fpsSamples: 3,
  lagStrained: 1_500,
  lagCritical: 4_000,
  failedCallsStrained: 5,
  failedCallsShare: 0.6,
  errorsStrained: 4,
  errorsCritical: 12,
} as const;

const mb = (bytes: number): number => Math.round(bytes / 1_048_576);

/** Ms until the heap reaches the critical share, if it has climbed through the whole window. */
export function msToHeapLimit(readings: readonly CrashReading[]): number | null {
  const window = readings.slice(-8);
  if (window.length < 8) return null;
  const first = window[0];
  const last = window[window.length - 1];
  if (first.heapUsed === null || last.heapUsed === null || !last.heapLimit || last.at <= first.at) return null;
  // Garbage collection makes an ordinary heap a sawtooth. A leak does not come back down.
  let falls = 0;
  for (let i = 1; i < window.length; i += 1) if ((window[i].heapUsed ?? 0) < (window[i - 1].heapUsed ?? 0)) falls += 1;
  if (falls > 1) return null;
  const perMs = (last.heapUsed - first.heapUsed) / (last.at - first.at);
  if (perMs <= 0) return null;
  return Math.max(0, (last.heapLimit * LIMITS.heapCritical - last.heapUsed) / perMs);
}

export function judge(readings: readonly CrashReading[], startedAt: number): { level: CrashLevel; findings: CrashFinding[] } {
  const now = readings[readings.length - 1];
  const findings: CrashFinding[] = [];
  if (!now) return { level: "calm", findings };
  const add = (sign: CrashSign, level: CrashFinding["level"], detail: string) => findings.push({ sign, level, detail });
  const settled = now.at - startedAt >= START_GRACE_MS;

  if (now.heapUsed !== null && now.heapLimit) {
    const share = now.heapUsed / now.heapLimit;
    const words = `${mb(now.heapUsed)} MB of ${mb(now.heapLimit)} MB memory in use`;
    const left = msToHeapLimit(readings);
    if (share >= LIMITS.heapCritical) add("memory", "critical", words);
    else if (share >= LIMITS.heapStrained) add("memory", "strained", words);
    else if (left !== null && left < LIMITS.climbHorizonMs) add("memory", "strained", `${words}, climbing: full in about ${Math.round(left / 1000)} s`);
  } else {
    const gpu = now.gpuObjects ?? 0;
    const dom = now.domNodes ?? 0;
    const words = `${gpu} graphics objects and ${dom} page elements alive`;
    if (gpu >= LIMITS.gpuObjectsCritical || dom >= LIMITS.domCritical) add("memory", "critical", words);
    else if (gpu >= LIMITS.gpuObjectsStrained || dom >= LIMITS.domStrained) add("memory", "strained", words);
  }

  if (settled) {
    const last = readings.slice(-LIMITS.fpsSamples);
    if (last.length === LIMITS.fpsSamples && last.every((r) => r.fps !== null && r.fps < LIMITS.fpsStrained)) {
      add("frames", "strained", `${Math.round(now.fps ?? 0)} frames a second for ${Math.round(((LIMITS.fpsSamples - 1) * TICK_MS) / 1000)} s`);
    }
    if (now.lagMs >= LIMITS.lagCritical) add("freeze", "critical", `the screen did not answer for ${(now.lagMs / 1000).toFixed(1)} s`);
    else if (now.lagMs >= LIMITS.lagStrained) add("freeze", "strained", `the screen did not answer for ${(now.lagMs / 1000).toFixed(1)} s`);
  }

  if (now.failedCalls >= LIMITS.failedCallsStrained && now.failedCalls / Math.max(1, now.calls) >= LIMITS.failedCallsShare) {
    add("calls", "strained", `${now.failedCalls} of the last ${now.calls} server calls failed`);
  }
  if (now.errors >= LIMITS.errorsCritical) add("errors", "critical", `${now.errors} errors in ${CALL_WINDOW_MS / 1000} s`);
  else if (now.errors >= LIMITS.errorsStrained) add("errors", "strained", `${now.errors} errors in ${CALL_WINDOW_MS / 1000} s`);
  if (now.contextLost) add("graphics", "critical", "the graphics context was lost");

  const level: CrashLevel = findings.some((f) => f.level === "critical") ? "critical" : findings.length ? "strained" : "calm";
  return { level, findings };
}

/** What happened and what she did about it; kept so a claim can be checked. */
export interface CrashEvent {
  at: number;
  kind: "warned" | "relieved" | "recovered" | "safe-start";
  level: CrashLevel;
  findings: CrashFinding[];
  actions: string[];
}

export interface CrashSessionMarker {
  startedAt: number;
  lastBeat: number;
  /** True once the page was hidden or closed in the ordinary way. */
  clean: boolean;
  level: CrashLevel;
}

export interface CrashSenseHost {
  now(): number;
  visible(): boolean;
  read(lagMs: number): Omit<CrashReading, "at" | "lagMs">;
  loadMarker(): CrashSessionMarker | null;
  saveMarker(marker: CrashSessionMarker): void;
  /** Make the app lighter. Returns what was really done; [] when it already was. */
  goLight(reason: string): string[];
  /** Undo goLight, and only what goLight changed. */
  goBack(): string[];
  warn(title: string, body: string, event: CrashEvent): void;
}

const ADVICE: Record<CrashSign, string> = {
  memory: "I am freeing memory and drawing lighter.",
  frames: "I am drawing lighter so you can keep going.",
  freeze: "I am dropping extra work so the screen answers again.",
  calls: "The server is not answering well. What you write stays here.",
  errors: "I am keeping the rest of me running.",
  graphics: "I show the still sky while the graphics come back.",
};

/** Signs that lighter drawing and empty caches can help with. */
const HEAVY: ReadonlySet<CrashSign> = new Set(["memory", "frames", "freeze", "graphics"]);

export class CrashSense {
  private readings: CrashReading[] = [];
  private events: CrashEvent[] = [];
  private level: CrashLevel = "calm";
  private findings: CrashFinding[] = [];
  private calmSince: number | null = null;
  private relieved = false;
  private reliefCount = 0;
  private warned = new Map<CrashSign, CrashLevel>();
  private expectedAt: number | null = null;
  private readonly startedAt: number;
  private readonly reliefs = new Map<string, () => void>();

  private readonly host: CrashSenseHost;

  constructor(host: CrashSenseHost) {
    this.host = host;
    this.startedAt = host.now();
  }

  /** Anything with a cache it can rebuild registers here; called when memory is short. */
  onRelief(name: string, release: () => void): () => void {
    this.reliefs.set(name, release);
    return () => void this.reliefs.delete(name);
  }

  /** Read the last session's marker once, at the start. */
  begin(): CrashEvent | null {
    const last = this.host.loadMarker();
    this.mark(false);
    if (!last || last.clean) return null;
    const actions = this.host.goLight("the last session ended without closing");
    this.relieved = actions.length > 0;
    return this.record({
      at: this.host.now(),
      kind: "safe-start",
      level: last.level,
      findings: [],
      actions,
    }, "I started light", "Last time I was closed in the middle of something, so I am starting lighter. I go back to normal when it is calm.");
  }

  /** The page was hidden, closed or came back. A hidden tab's timers sleep; that is not a freeze. */
  visibility(visible: boolean): void {
    this.expectedAt = null;
    this.mark(!visible);
  }

  tick(): CrashLevel {
    const at = this.host.now();
    if (!this.host.visible()) {
      this.expectedAt = null;
      return this.level;
    }
    const lagMs = this.expectedAt === null ? 0 : Math.max(0, at - this.expectedAt);
    this.expectedAt = at + TICK_MS;
    this.readings.push({ at, lagMs, ...this.host.read(lagMs) });
    if (this.readings.length > KEEP) this.readings.shift();
    const verdict = judge(this.readings, this.startedAt);
    this.level = verdict.level;
    this.findings = verdict.findings;
    if (verdict.level === "calm") this.settle(at);
    else this.confront(at, verdict);
    this.mark(false);
    return this.level;
  }

  private confront(at: number, verdict: { level: CrashLevel; findings: CrashFinding[] }): void {
    this.calmSince = null;
    // Say each sign once, and again only if it gets worse.
    const fresh = verdict.findings.filter((f) => {
      const said = this.warned.get(f.sign);
      return said === undefined || (said === "strained" && f.level === "critical");
    });
    if (!fresh.length) return;
    for (const f of fresh) this.warned.set(f.sign, f.level);
    const actions: string[] = [];
    if (fresh.some((f) => HEAVY.has(f.sign))) {
      const done = this.host.goLight(fresh.map((f) => f.detail).join("; "));
      if (done.length) {
        this.relieved = true;
        this.reliefCount += 1;
      }
      actions.push(...done);
    }
    if (fresh.some((f) => f.sign === "memory" || f.level === "critical")) {
      for (const [name, release] of this.reliefs) {
        try {
          release();
          actions.push(`freed ${name}`);
        } catch {
          actions.push(`could not free ${name}`);
        }
      }
    }
    const worst = fresh.find((f) => f.level === "critical") ?? fresh[0];
    this.record({ at, kind: actions.length ? "relieved" : "warned", level: verdict.level, findings: fresh, actions },
      worst.level === "critical" ? "I caught a crash coming" : "I feel a strain", `${worst.detail}. ${ADVICE[worst.sign]}`);
  }

  private settle(at: number): void {
    if (!this.warned.size && !this.relieved) return;
    this.calmSince ??= at;
    // A strain that comes back as soon as the weight does must not flicker.
    if (at - this.calmSince < Math.min(CALM_MAX_MS, CALM_MS * 4 ** Math.max(0, this.reliefCount - 1))) return;
    const actions = this.relieved ? this.host.goBack() : [];
    this.relieved = false;
    this.warned.clear();
    this.calmSince = null;
    this.record({ at, kind: "recovered", level: "calm", findings: [], actions }, "I am steady again", "It has been calm for a while and nothing was lost.");
  }

  private record(event: CrashEvent, title: string, body: string): CrashEvent {
    this.events.push(event);
    if (this.events.length > 50) this.events.shift();
    try {
      this.host.warn(title, body, event);
    } catch {
      /* a warning that cannot be shown must not become the crash */
    }
    return event;
  }

  private mark(clean: boolean): void {
    this.host.saveMarker({ startedAt: this.startedAt, lastBeat: this.host.now(), clean, level: this.level });
  }

  snapshot() {
    return {
      level: this.level,
      findings: this.findings,
      relieved: this.relieved,
      last: this.readings[this.readings.length - 1] ?? null,
      events: [...this.events],
    };
  }
}
