/**
 * ==========================================================
 * H1.10 — SESSION STATE AND RECONCILIATION
 *
 * The H1.7 run was a single synchronous process: kill it and the
 * work is gone. This is the durable shell around her engineering
 * so an actual SIGKILL is survivable:
 *
 *   STAGE MARKER   written before a stage starts and completed
 *                  after it ends, with the artifact it produced.
 *   REPO WITNESS   the real files' hashes at stage boundaries, so
 *                  "started" can be told apart from "applied".
 *   RECONCILE      on restart, a stage that never finished is
 *                  compared with the actual filesystem: a fully
 *                  applied change is recognised, a partially
 *                  applied one is reported file by file, and the
 *                  decision (continue / rollback) is recorded with
 *                  the evidence that produced it.
 *
 * Nothing here trusts the checkpoint. The checkpoint says what she
 * believed; the filesystem says what is true.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export type StageId =
  | "discover"
  | "select"
  | "plan"
  | "authorize"
  | "implement"
  | "apply"
  | "tests"
  | "verify";

export const STAGE_ORDER: readonly StageId[] = Object.freeze([
  "discover",
  "select",
  "plan",
  "authorize",
  "implement",
  "apply",
  "tests",
  "verify",
]);

export interface StageRecord {
  id: StageId;
  status: "running" | "done" | "failed";
  startedAt: string;
  finishedAt: string | null;
  pid: number;
  artifact?: string;
  detail?: string;
}

export interface SessionState {
  mission: string;
  objective: Record<string, unknown> | null;
  plan: Record<string, unknown> | null;
  runId: string | null;
  stages: StageRecord[];
  reconciliations: Array<Record<string, unknown>>;
  updatedAt: string;
}

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function readSession(file: string): SessionState {
  if (!existsSync(file)) {
    return {
      mission: "H1.10",
      objective: null,
      plan: null,
      runId: null,
      stages: [],
      reconciliations: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return JSON.parse(readFileSync(file, "utf8")) as SessionState;
}

export function writeSession(file: string, state: SessionState): void {
  mkdirSync(path.dirname(file), { recursive: true });
  state.updatedAt = new Date().toISOString();
  writeFileSync(file, JSON.stringify(state, null, 1));
}

export function beginStage(file: string, state: SessionState, id: StageId): void {
  state.stages = state.stages.filter((stage) => stage.id !== id);
  state.stages.push({
    id,
    status: "running",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    pid: process.pid,
  });
  writeSession(file, state);
}

export function finishStage(
  file: string,
  state: SessionState,
  id: StageId,
  detail: string,
  artifact?: string,
): void {
  const stage = state.stages.find((entry) => entry.id === id);
  if (stage) {
    stage.status = "done";
    stage.finishedAt = new Date().toISOString();
    stage.detail = detail;
    if (artifact) stage.artifact = artifact;
  }
  writeSession(file, state);
}

export function stageStatus(state: SessionState, id: StageId): StageRecord["status"] | "absent" {
  return state.stages.find((stage) => stage.id === id)?.status ?? "absent";
}

/** Real hashes of named files, or null when a file does not exist. */
export function witnessFiles(root: string, paths: readonly string[]): Record<string, string | null> {
  const witness: Record<string, string | null> = {};
  for (const relative of paths) {
    const full = path.join(root, relative);
    witness[relative] = existsSync(full) ? sha256(readFileSync(full, "utf8")) : null;
  }
  return witness;
}

export function gitSnapshot(root: string): { head: string | null; dirty: string[] } {
  const run = (args: string[]): string =>
    spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout?.trim() ?? "";
  const status = run(["status", "--porcelain"]);
  return {
    head: run(["rev-parse", "HEAD"]) || null,
    dirty: status ? status.split("\n").map((line) => line.trim()) : [],
  };
}

export interface RunArtifact {
  runId: string;
  status: string;
  filesChanged: string[];
  baseHashes?: Record<string, string>;
  diff?: Array<{ path: string; status: string; replacement?: string; preview?: string }>;
}

/**
 * Compare what the interrupted stage claimed with what the disk holds.
 *
 * `claimed` maps a target path to the hash it had before the change and,
 * optionally, to the hash the run says it wrote. The result names each file
 * as untouched, applied, or partial, and the caller decides.
 */
export function reconcileTargets(
  root: string,
  claimed: Record<string, { before?: string | null; after?: string | null }>,
): {
  untouched: string[];
  applied: string[];
  partial: string[];
  unknown: string[];
} {
  const untouched: string[] = [];
  const applied: string[] = [];
  const partial: string[] = [];
  const unknown: string[] = [];
  const now = witnessFiles(root, Object.keys(claimed));
  for (const [file, expectation] of Object.entries(claimed)) {
    const current = now[file];
    if (expectation.after && current === expectation.after) {
      applied.push(file);
      continue;
    }
    if (current !== undefined && current === (expectation.before ?? null)) {
      untouched.push(file);
      continue;
    }
    if (current === null || current === undefined) {
      partial.push(`${file} (missing)`);
      continue;
    }
    if (expectation.after || expectation.before) {
      partial.push(`${file} (content matches neither the recorded before nor the recorded after)`);
      continue;
    }
    unknown.push(file);
  }
  return { untouched, applied, partial, unknown };
}
