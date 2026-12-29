/**
 * WP05 — observe → diagnose → repair → verify loop.
 *
 * A bounded, testable loop over a real visual probe. The probe supplies an
 * observation function (DOM/screenshot/runtime evidence), an optional repair
 * function, and a verification observation. The loop never retries forever,
 * never reports success without a post-repair observation, and records the
 * before/after evidence for each attempt.
 */

export type VisualLoopState = "verified" | "repaired" | "failed" | "blocked";

export interface VisualObservation {
  ok: boolean;
  /** Human-readable evidence from the running app (DOM text, rect, screenshot path). */
  evidence: string;
  /** Optional structured values for diagnosis. */
  data?: Record<string, unknown>;
}

export interface VisualProbe {
  id: string;
  description: string;
  expected: string;
  observe: () => Promise<VisualObservation>;
  /** Repair action. May be omitted when the probe is observe-only. */
  repair?: () => Promise<void>;
  /** Optional explicit verification; defaults to observe(). */
  verify?: () => Promise<VisualObservation>;
}

export interface VisualLoopAttempt {
  attempt: number;
  before: VisualObservation;
  diagnosis: string;
  repaired: boolean;
  after: VisualObservation | null;
}

export interface VisualLoopReport {
  probeId: string;
  description: string;
  expected: string;
  state: VisualLoopState;
  attempts: VisualLoopAttempt[];
  final: VisualObservation | null;
  startedAt: number;
  finishedAt: number;
  summary: string;
}

export interface VisualLoopOptions {
  /** Maximum repair attempts (default 2). Prevents infinite retry loops. */
  maxAttempts?: number;
  /** Optional clock for deterministic tests. */
  now?: () => number;
  /** Optional observer for each step. */
  onStep?: (step: string, detail: unknown) => void;
}

function diagnose(probe: VisualProbe, observation: VisualObservation): string {
  if (observation.ok) return "observed state matches expected";
  const data = observation.data ? ` data=${JSON.stringify(observation.data)}` : "";
  return `expected "${probe.expected}" but observed "${observation.evidence}"${data}`;
}

export async function runVisualRepairLoop(probe: VisualProbe, options: VisualLoopOptions = {}): Promise<VisualLoopReport> {
  const maxAttempts = Math.max(1, Math.min(5, options.maxAttempts ?? 2));
  const now = options.now ?? Date.now;
  const startedAt = now();
  const attempts: VisualLoopAttempt[] = [];
  let final: VisualObservation | null = null;
  let state: VisualLoopState = "failed";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    options.onStep?.("observe", { probeId: probe.id, attempt });
    const before = await probe.observe();
    const diagnosis = diagnose(probe, before);
    options.onStep?.("diagnose", { probeId: probe.id, attempt, diagnosis, ok: before.ok });
    if (before.ok) {
      final = before;
      state = attempt === 1 ? "verified" : "repaired";
      attempts.push({ attempt, before, diagnosis, repaired: false, after: before });
      break;
    }
    if (!probe.repair) {
      attempts.push({ attempt, before, diagnosis, repaired: false, after: null });
      final = before;
      state = "blocked";
      break;
    }
    options.onStep?.("repair", { probeId: probe.id, attempt });
    let repairError = "";
    try {
      await probe.repair();
    } catch (error) {
      repairError = error instanceof Error ? error.message : String(error);
    }
    const after = repairError ? { ok: false, evidence: `repair threw: ${repairError}` } : await (probe.verify ?? probe.observe)();
    options.onStep?.("verify", { probeId: probe.id, attempt, ok: after.ok, evidence: after.evidence });
    attempts.push({ attempt, before, diagnosis, repaired: !repairError, after });
    final = after;
    if (after.ok) {
      state = "repaired";
      break;
    }
    if (repairError) {
      state = "blocked";
      break;
    }
  }

  if (state === "failed" && final?.ok) state = "repaired";
  const finishedAt = now();
  const summary =
    state === "verified"
      ? `verified on first observation: ${probe.expected}`
      : state === "repaired"
        ? `repaired after ${attempts.length} attempt(s): ${probe.expected}`
        : state === "blocked"
          ? `blocked: ${attempts.at(-1)?.diagnosis ?? "no repair path"}`
          : `failed after ${attempts.length} attempt(s): ${attempts.at(-1)?.diagnosis ?? "no observation"}`;

  return {
    probeId: probe.id,
    description: probe.description,
    expected: probe.expected,
    state,
    attempts,
    final,
    startedAt,
    finishedAt,
    summary,
  };
}

/** Run several probes in order and return a compact acceptance summary. */
export async function runVisualProbeSuite(
  probes: readonly VisualProbe[],
  options: VisualLoopOptions = {},
): Promise<{ reports: VisualLoopReport[]; passed: number; failed: number; blocked: number }> {
  const reports: VisualLoopReport[] = [];
  for (const probe of probes) reports.push(await runVisualRepairLoop(probe, options));
  return {
    reports,
    passed: reports.filter((r) => r.state === "verified" || r.state === "repaired").length,
    failed: reports.filter((r) => r.state === "failed").length,
    blocked: reports.filter((r) => r.state === "blocked").length,
  };
}
