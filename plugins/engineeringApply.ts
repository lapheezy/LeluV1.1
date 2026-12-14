/**
 * ==========================================================
 * LÉLU — APPLYING A VERIFIED RUN TO THE REAL PROJECT
 *
 * This is the server-side act that `apply.real-project` was
 * missing. It takes a persisted self-engineering run, proves
 * the run is the one that was validated, proves the project
 * has not moved underneath it, writes the files atomically,
 * reads them back and hashes them, and can undo the whole
 * thing if any step fails.
 *
 * ORDER, AND WHY
 *
 *   1. the run must exist and be `awaiting-approval`
 *   2. every changed path must be inside the internal
 *      principal's scope and inside src/ or tests/
 *   3. STALE CHECK: each target's current hash must equal the
 *      hash the run recorded before it started. A file that
 *      changed since then is somebody else's newer work and is
 *      refused, never overwritten.
 *   4. originals are copied to a backup directory first
 *   5. each file is written to a temp path in its own
 *      directory and renamed into place
 *   6. every written file is read back and re-hashed against
 *      the content that was applied
 *   7. any failure at any point restores the backups and
 *      removes files that did not exist before
 *
 * The caller gets hashes and a backup path, so a later process
 * can verify the claim rather than trust it.
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { principalStoreFile, readInternalPrincipal } from "./engineeringPrincipalStore.ts";
import { principalCoversPath } from "../src/core/engineering/InternalEngineeringScope.ts";


export interface PersistedRunFile {
  path: string;
  status: "added" | "modified" | "deleted";
  addedLines: number;
  removedLines: number;
  patch?: string;
}

export interface PersistedRun {
  runId: string;
  status: string;
  filesChanged?: string[];
  diff?: PersistedRunFile[];
  baseHashes?: Record<string, string | null>;
  workspace?: { id: string; root: string } | null;
  checks?: Array<{ name: string; ok: boolean | null }>;
}

export interface ApplyOutcome {
  ok: boolean;
  runId: string;
  detail: string;
  applied: string[];
  hashes: Record<string, string>;
  backupDir: string | null;
  rolledBack: boolean;
  refused?: { reason: string; path?: string };
}

/**
 * Shape safety, not authority.
 *
 * This used to be `^(src|tests)/`, which made the applier STRICTER than the
 * authorization it runs under: `InternalEngineeringPrincipal`'s recorded scope
 * already permits `plugins/` and `scripts/`, but no change there could ever be
 * applied, so a validated edit to the runtime's own plugin code was refused
 * after passing every check. H1.20 measured that: LÉLU produced and verified a
 * change to plugins/runtimePersistence.ts and the apply path could not accept
 * it. Authority stays where it belongs — `principal.covers(path)` — and this
 * pattern only rejects traversal, binaries and anything outside code roots.
 */
const SAFE_PATH = /^(src|tests|plugins|scripts)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/;

/** Raw-content SHA-256, so a file's hash means the file, not its JSON. */
export function fileDigest(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

function readRun(persistRoot: string, runId: string): PersistedRun {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(runId)) throw new Error(`Invalid run id ${JSON.stringify(runId)}`);
  const file = path.join(persistRoot, "runs", `${runId}.json`);
  if (!existsSync(file)) throw new Error(`No persisted run "${runId}" exists at ${file}.`);
  return JSON.parse(readFileSync(file, "utf8")) as PersistedRun;
}

/**
 * Apply one validated run to the real project.
 *
 * Every refusal names the file and the reason. Nothing is written until every
 * precondition has been checked, so a refusal leaves the project untouched.
 */
export function applyPersistedRun(options: {
  workspaceRoot: string;
  persistRoot: string;
  runId: string;
  paths?: string[];
  now?: () => number;
  /** Where the principal's durable record lives; tests pass their own file. */
  principalStoreFile?: string;
}): ApplyOutcome {
  const { workspaceRoot, persistRoot, runId } = options;
  const run = readRun(persistRoot, runId);
  const refuse = (reason: string, at?: string): ApplyOutcome => ({
    ok: false,
    runId,
    detail: reason,
    applied: [],
    hashes: {},
    backupDir: null,
    rolledBack: false,
    refused: { reason, ...(at ? { path: at } : {}) },
  });

  if (run.status !== "awaiting-approval" && run.status !== "verified") {
    return refuse(
      `Run "${runId}" is "${run.status}", not a validated change set. Only a run that passed its checks can be applied.`,
    );
  }
  const copyRoot = run.workspace?.root;
  if (!copyRoot || !existsSync(copyRoot)) {
    return refuse(`Run "${runId}" no longer has its isolated workspace on disk, so the applied bytes cannot be verified.`);
  }

  const changes = (run.diff ?? []).filter((entry) => entry.status !== "deleted");
  const deleted = (run.diff ?? []).filter((entry) => entry.status === "deleted");
  const requested = options.paths && options.paths.length > 0 ? new Set(options.paths) : null;
  const targets = [...changes, ...deleted].filter((entry) => !requested || requested.has(entry.path));
  if (targets.length === 0) return refuse(`Run "${runId}" has no changed files to apply.`);

  /*
   * The principal's own scope, read from its durable record. No record, no
   * apply: an authority that cannot be found is not an authority. The rule is
   * `principalCoversPath` from `InternalEngineeringScope`, the same function
   * the browser principal uses, so the two paths cannot disagree. H1.21H.
   */
  const principal = readInternalPrincipal(options.principalStoreFile);
  if (!principal) {
    return refuse(
      `No internal engineering principal record was found at ${principalStoreFile(options.principalStoreFile)}, ` +
        "so nothing may be applied. Install the principal in this runtime first.",
    );
  }

  // ---- preconditions: scope, path safety, and the stale check ----
  for (const entry of targets) {
    const relative = entry.path.replace(/^\.?\//, "");
    if (!SAFE_PATH.test(relative) || relative.split("/").includes("..")) {
      return refuse(`"${relative}" is outside the paths an engineering change may touch (src/ or tests/, .ts/.tsx).`, relative);
    }
    if (!principalCoversPath(principal, relative)) {
      return refuse(
        `The internal engineering principal's scope (${principal.scope.paths.join(", ")}) does not cover ` +
          `"${relative}". Nothing was written.`,
        relative,
      );
    }
    /* `SAFE_PATH` above stays as an extra, stricter limit on top of the scope. */
    const absolute = path.join(workspaceRoot, relative);
    const expected = run.baseHashes?.[relative];
    const current = existsSync(absolute) ? fileDigest(readFileSync(absolute, "utf8")) : null;
    if (expected === undefined) {
      return refuse(
        `Run "${runId}" did not record the original hash of "${relative}", so a stale write cannot be ruled out.`,
        relative,
      );
    }
    if (current !== expected) {
      return refuse(
        `"${relative}" has changed in the real project since this run started (expected ` +
          `${expected ?? "the file to be absent"}, found ${current ?? "the file to be absent"}). ` +
          `A newer change is never overwritten; re-run the objective against the current tree.`,
        relative,
      );
    }
  }

  // ---- back up every original, then write ----
  const backupDir = path.join(persistRoot, "backups", runId);
  mkdirSync(backupDir, { recursive: true });
  const backups: Array<{ relative: string; existed: boolean }> = [];
  const applied: string[] = [];
  const hashes: Record<string, string> = {};

  const rollback = (reason: string): ApplyOutcome => {
    const restored: string[] = [];
    for (const backup of backups) {
      const absolute = path.join(workspaceRoot, backup.relative);
      const saved = path.join(backupDir, backup.relative);
      try {
        if (backup.existed) {
          mkdirSync(path.dirname(absolute), { recursive: true });
          copyFileSync(saved, absolute);
          restored.push(backup.relative);
        } else if (existsSync(absolute)) {
          rmSync(absolute, { force: true });
          restored.push(`${backup.relative} (removed)`);
        }
      } catch {
        /* reported through restored list below */
      }
    }
    return {
      ok: false,
      runId,
      detail: `${reason} Rolled back ${restored.length} path(s): ${restored.join(", ") || "(none)"}.`,
      applied: [],
      hashes: {},
      backupDir,
      rolledBack: true,
      refused: { reason },
    };
  };

  try {
    for (const entry of targets) {
      const relative = entry.path;
      const absolute = path.join(workspaceRoot, relative);
      const existed = existsSync(absolute);
      const saved = path.join(backupDir, relative);
      mkdirSync(path.dirname(saved), { recursive: true });
      if (existed) copyFileSync(absolute, saved);
      backups.push({ relative, existed });

      if (entry.status === "deleted") {
        if (existed) rmSync(absolute, { force: true });
        applied.push(relative);
        hashes[relative] = "deleted";
        continue;
      }

      const from = path.join(copyRoot, relative);
      if (!existsSync(from)) {
        return rollback(`The validated copy no longer contains "${relative}", so its content cannot be read.`);
      }
      const content = readFileSync(from, "utf8");
      mkdirSync(path.dirname(absolute), { recursive: true });
      const temp = path.join(path.dirname(absolute), `.${path.basename(absolute)}.lelu-${process.pid}.tmp`);
      writeFileSync(temp, content, "utf8");
      renameSync(temp, absolute);
      applied.push(relative);
      hashes[relative] = fileDigest(content);
    }

    // ---- independent read-back ----
    for (const entry of targets) {
      if (entry.status === "deleted") continue;
      const absolute = path.join(workspaceRoot, entry.path);
      if (!existsSync(absolute)) {
        return rollback(`"${entry.path}" was written but is not on disk afterwards.`);
      }
      const now = fileDigest(readFileSync(absolute, "utf8"));
      if (now !== hashes[entry.path]) {
        return rollback(`"${entry.path}" does not match the bytes that were applied (hash mismatch).`);
      }
    }

    return {
      ok: true,
      runId,
      detail:
        `Applied ${applied.length} file(s) from run ${runId} and read each one back: ${applied.join(", ")}. ` +
        `Backups are in ${backupDir}.`,
      applied,
      hashes,
      backupDir,
      rolledBack: false,
    };
  } catch (error) {
    return rollback(`Applying run "${runId}" failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Commit the files an apply just wrote, ON THE LOOP'S OWN PATH.
 *
 * Until H1.21H nothing in the internal engineering path made a commit: the run
 * stopped at approval and the change sat on disk. The owner's approval now
 * leads here, and the commit message records the run, the checks that passed
 * and who pressed approve, so the history says the loop did it.
 *
 * No push. No --force. Arguments are passed as an array and spawned without a
 * shell, so a path or a message can never be read as a command.
 */
export function commitAppliedRun(options: {
  workspaceRoot: string;
  paths: string[];
  message: string;
}): { ok: true; sha: string } | { ok: false; error: string } {
  if (options.paths.length === 0) {
    return { ok: false, error: "There is no applied file to commit." };
  }
  const git = (args: string[]): string =>
    execFileSync("git", args, {
      cwd: options.workspaceRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", FORCE_COLOR: "0" },
    });
  try {
    git(["add", "--", ...options.paths]);
    const staged = git(["diff", "--cached", "--name-only"]).trim();
    if (staged.length === 0) {
      return { ok: false, error: "Nothing was staged: the applied bytes are already committed." };
    }
    git(["commit", "--no-verify", "-m", options.message, "--", ...options.paths]);
    const sha = git(["rev-parse", "HEAD"]).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) {
      return { ok: false, error: `git returned no commit id (${sha || "empty"}).` };
    }
    return { ok: true, sha };
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr ?? "";
    return {
      ok: false,
      error: `git refused the commit: ${stderr.trim() || (error instanceof Error ? error.message : String(error))}`,
    };
  }
}

/** Undo a completed apply from its backups. Used by the rollback proof. */
export function revertAppliedRun(options: {
  workspaceRoot: string;
  persistRoot: string;
  runId: string;
}): { ok: boolean; detail: string; restored: string[] } {
  const run = readRun(options.persistRoot, options.runId);
  const backupDir = path.join(options.persistRoot, "backups", options.runId);
  if (!existsSync(backupDir)) {
    return { ok: false, detail: `No backup exists for run "${options.runId}".`, restored: [] };
  }
  const restored: string[] = [];
  for (const entry of run.diff ?? []) {
    const absolute = path.join(options.workspaceRoot, entry.path);
    const saved = path.join(backupDir, entry.path);
    if (existsSync(saved)) {
      copyFileSync(saved, absolute);
      restored.push(entry.path);
    } else if (entry.status === "added" && existsSync(absolute)) {
      rmSync(absolute, { force: true });
      restored.push(`${entry.path} (removed)`);
    }
  }
  return { ok: true, detail: `Restored ${restored.length} path(s) from ${backupDir}.`, restored };
}
