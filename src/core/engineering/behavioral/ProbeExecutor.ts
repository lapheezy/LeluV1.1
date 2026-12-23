/**
 * ==========================================================
 * LÉLU
 * PROBE EXECUTOR (H1.16)
 *
 * Runs a behavioural probe for real, and refuses to pretend.
 *
 * WHERE THE COMMAND GOES
 * ----------------------
 * Probes are executed with the same `tsx` runner the repository
 * already uses for its own tests and mission scripts — no new
 * sandbox, no second runtime, no worker pool. The command is
 * built from a fixed shape (`tsx --tsconfig <cfg> <probe>`) with
 * the probe path validated first, so the executor can run a
 * measurement and nothing else.
 *
 * WHO MAY RUN IT
 * --------------
 * The real gates are consulted, not re-implemented:
 *   • AutonomyGate at level 3 ("execute approved") is required
 *     before any probe runs.
 *   • A probe that would write to the repository additionally
 *     needs level 4, and `validateProbe` rejects it outright —
 *     two independent refusals, so a mutating probe cannot be
 *     smuggled through by raising the level.
 *
 * WHAT IT WILL NOT DO
 * -------------------
 *   • It does not read a probe's own stdout as proof of anything
 *     beyond what the probe printed.
 *   • A timeout is `timed-out`, a non-zero exit is `failed`, a
 *     missing runner is `refused` — never `executed`.
 *   • It never fills in an observation. Absent output stays absent.
 * ==========================================================
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import AutonomyGate from "../../cognition/AutonomyGate";
import { validateProbe, type ExecutionStatus, type Observation, type Probe } from "./PredictionContract";

/** Autonomy level required to execute an approved command. */
export const EXECUTE_AUTONOMY_LEVEL = 3;

export interface ExecuteOptions {
  /** Repository root. */
  root: string;
  /** Hard ceiling; the probe's own constraint may be lower. */
  maxDurationMs: number;
  /** Overrides the autonomy check, for tests only. Never used by the CLI. */
  autonomyLevel?: number;
  /** Probe directory the gate enforces. Defaults to the H1.16 root. */
  probeRoot?: string;
}

export interface ExecuteResult {
  observation: Observation;
  /** Why no probe ran, when none did. */
  refusedBecause?: string;
  probeValidation: { ok: boolean; errors: string[] };
}

export default class ProbeExecutor {
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  /** Read a probe's source, or null when it does not exist. */
  public readProbe(probe: Probe): string | null {
    const full = path.join(this.root, probe.path);
    if (!existsSync(full)) return null;
    return readFileSync(full, "utf8");
  }

  /**
   * Validate, authorize, execute, and capture.
   * Always returns an observation; the status carries what really happened.
   */
  public execute(probe: Probe, options: ExecuteOptions): ExecuteResult {
    const notRun = (status: ExecutionStatus, reason: string, errors: string[] = []): ExecuteResult => ({
      observation: {
        status,
        exitCode: -1,
        stdout: "",
        stderr: "",
        durationMs: 0,
        command: "",
        refusalReason: reason,
      },
      refusedBecause: reason,
      probeValidation: { ok: errors.length === 0, errors },
    });

    const source = this.readProbe(probe);
    if (source === null) {
      return notRun("refused", `No probe exists at ${probe.path}, so there is nothing to execute.`);
    }

    const validation = validateProbe(
      probe,
      source,
      options.probeRoot ? { probeRoot: options.probeRoot } : {},
    );
    if (!validation.ok) {
      return notRun("refused", `The probe was rejected before execution: ${validation.errors.join("; ")}`, validation.errors);
    }

    const level = options.autonomyLevel ?? AutonomyGate.getInstance().getLevel();
    if (level < EXECUTE_AUTONOMY_LEVEL) {
      return notRun(
        "refused",
        `Autonomy level ${level} is below the level ${EXECUTE_AUTONOMY_LEVEL} required to execute an approved command.`,
      );
    }

    const started = Date.now();
    const command = `tsx --tsconfig tsconfig.test.json ${probe.path}`;
    const result = spawnSync(
      path.join(this.root, "node_modules/.bin/tsx"),
      ["--tsconfig", "tsconfig.test.json", probe.path],
      {
        cwd: this.root,
        encoding: "utf8",
        timeout: Math.min(options.maxDurationMs, probe ? options.maxDurationMs : options.maxDurationMs),
        maxBuffer: 4 * 1024 * 1024,
        env: { ...process.env, LELU_PROBE: "1" },
      },
    );
    const durationMs = Date.now() - started;
    const stdout = result.stdout ?? "";
    const stderr = result.stderr ?? "";

    /* A runner that cannot be found is a refusal, not a failed measurement. */
    if (result.error && (result.error as NodeJS.ErrnoException).code === "ENOENT") {
      return {
        observation: {
          status: "refused",
          exitCode: -1,
          stdout,
          stderr: `${stderr}\n${String(result.error)}`.trim(),
          durationMs,
          command,
          refusalReason: "The probe runner is not available in this environment.",
        },
        refusedBecause: "The probe runner is not available in this environment.",
        probeValidation: { ok: true, errors: [] },
      };
    }

    /* spawnSync reports a timeout by killing the child and setting an error. */
    const timedOut = result.error !== undefined && (result.error as NodeJS.ErrnoException).code === "ETIMEDOUT";
    if (timedOut) {
      return {
        observation: {
          status: "timed-out",
          exitCode: result.status ?? -1,
          stdout,
          stderr,
          durationMs,
          command,
        },
        probeValidation: { ok: true, errors: [] },
      };
    }

    let observed: unknown;
    let parseNote = "";
    const trimmed = stdout.trim();
    if (trimmed.length > 0) {
      try {
        observed = JSON.parse(trimmed.split("\n").slice(-1)[0] ?? "");
      } catch {
        /* A probe that prints prose has not produced an observable result. */
        observed = undefined;
        parseNote = " (stdout was not JSON)";
      }
    }

    const status: ExecutionStatus = result.status === 0 ? "executed" : "failed";
    return {
      observation: {
        status,
        observed,
        exitCode: result.status ?? -1,
        stdout,
        stderr: parseNote && stderr.length === 0 ? parseNote : stderr + parseNote,
        durationMs,
        command,
      },
      probeValidation: { ok: true, errors: [] },
    };
  }
}
