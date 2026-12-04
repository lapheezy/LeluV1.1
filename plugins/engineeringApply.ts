/**
 * ==========================================================
 * LÉLU — WORKSPACE → APPLY HANDOFF (H1.6)
 *
 * The step that did not exist. A verified run produced a diff
 * in an isolated copy, and the only thing that could write the
 * real project was an engineering workspace. This module is
 * the bridge, and it is deliberately the only one:
 *
 *   verified run ──► workspace copy ──► immutable change set
 *                                            │
 *                       owner approves exactly that digest
 *                                            │
 *                    grant (user + digest, single use)
 *                                            │
 *              verify against the files NOW ──► apply ──► read back
 *                                            │              │
 *                                       post-apply typecheck
 *                                            │
 *                                   record, or roll back
 *
 * WHAT IT REFUSES, BY NAME
 *
 *   • a run that is not `awaiting-approval`, or has no files;
 *   • a change set whose digest no longer matches its workspace
 *     (edited after approval);
 *   • a change set presented from a different workspace;
 *   • a file that changed in the real project after the copy;
 *   • a grant that names a different change set;
 *   • a write that does not read back as the approved content.
 *
 * A failure is never reported as success: a failed read-back or
 * a failed post-apply typecheck rolls the files back from the
 * adapter's own backup and records the failure.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import {
  buildChangeSet,
  verifyChangeSet,
  type ChangeSet,
  type ChangeSetFile,
} from "../src/core/engineering/ChangeSet.ts";
import type { InternalRunResult } from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { EngineerAdapter, EngineerDiffEntry } from "./engineerApi.ts";
import { ENGINEER_OPERATIONS } from "./engineerApi.ts";

export type AdoptResult =
  | { ok: true; changeSet: ChangeSet; patch: string; workspaceId: string; adopted: boolean }
  | { ok: false; code: "run-not-found" | "run-not-verified" | "no-files" | "copy-unreadable" | "workspace-failed"; error: string };

export type ApplyResult =
  | {
      ok: true;
      applicationId: string;
      changeSetId: string;
      applied: string[];
      appliedBy: string;
      postApply: { ok: boolean; exitCode: number };
      record: string;
    }
  | {
      ok: false;
      code:
        | "unknown-change-set"
        | "not-in-workspace"
        | "altered"
        | "foreign-workspace"
        | "stale"
        | "empty-change-set"
        | "write-failed"
        | "verification-failed"
        | "post-apply-failed";
      error: string;
      applied?: string[];
      rolledBack?: boolean;
      record?: string;
    };

export interface EngineeringApplyDeps {
  adapter: EngineerAdapter;
  /** Defaults to <workspaceRoot>/.lelu-runtime/changesets. */
  changesetRoot?: string;
  now?: () => number;
  /** The command used to verify the REAL project after a write. */
  typecheckCommand?: string;
  typecheckTimeoutMs?: number;
}

const sha256 = (content: string): string => createHash("sha256").update(content, "utf8").digest("hex");

function readOrNull(absolute: string): string | null {
  try {
    return existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
  } catch {
    return null;
  }
}

export function createEngineeringApply(deps: EngineeringApplyDeps) {
  const { adapter } = deps;
  const now = deps.now ?? Date.now;
  const root = path.resolve(deps.changesetRoot ?? path.join(adapter.workspaceRoot, ".lelu-runtime", "changesets"));
  const typecheckCommand = deps.typecheckCommand ?? ENGINEER_OPERATIONS.typecheck;
  const typecheckTimeoutMs = deps.typecheckTimeoutMs ?? 240_000;

  const dirs = {
    sets: path.join(root, "sets"),
    applications: path.join(root, "applications"),
    runs: path.join(root, "runs"),
    audit: path.join(root, "apply-audit.jsonl"),
  };

  function ensureDirs(): void {
    for (const dir of [dirs.sets, dirs.applications, dirs.runs, root]) mkdirSync(dir, { recursive: true });
  }

  function record(event: Record<string, unknown>): void {
    ensureDirs();
    appendFileSync(dirs.audit, `${JSON.stringify({ at: now(), ...event })}\n`);
  }

  function workspaceExists(workspaceId: string): boolean {
    return adapter.listWorkspaces().some((workspace) => workspace.id === workspaceId);
  }

  function workspaceIdFor(runId: string): string {
    return `h16-${runId.replace(/^internal-/, "")}`.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 64);
  }

  /**
   * Content through the adapter (the one abstraction that knows where files
   * live), not a second filesystem assumption: a missing file is null, never
   * an empty string, so "created" and "emptied" stay distinguishable.
   */
  async function textAt(absolute: string): Promise<string | null> {
    try {
      const value = await adapter.readFile(absolute);
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  }

  async function realContent(relative: string): Promise<string | null> {
    try {
      return await textAt(adapter.resolve(relative));
    } catch {
      return null;
    }
  }

  async function workspaceContent(workspaceId: string, relative: string): Promise<string | null> {
    try {
      return await textAt(adapter.resolveInWorkspace(workspaceId, relative));
    } catch {
      return null;
    }
  }

  /** Recompute the change set's inputs from the files as they are now. */
  async function observe(workspaceId: string, changes: EngineerDiffEntry[]): Promise<{
    files: ChangeSetFile[];
    patch: string;
    patchSha256: string;
    realChangedSince: string[];
  }> {
    const files: ChangeSetFile[] = [];
    for (const change of changes) {
      const before = change.status === "added" ? null : await realContent(change.path);
      const after = change.status === "deleted" ? null : await workspaceContent(workspaceId, change.path);
      files.push({
        path: change.path,
        status: change.status,
        beforeSha256: before === null ? null : sha256(before),
        afterSha256: after === null ? null : sha256(after),
        addedLines: change.addedLines,
        removedLines: change.removedLines,
      });
    }
    const patch = changes.map((change) => change.patch ?? "").join("\n");
    return {
      files,
      patch,
      patchSha256: sha256(patch),
      realChangedSince: changes.filter((change) => change.realChangedSince).map((change) => change.path),
    };
  }

  function store(changeSet: ChangeSet, patch: string): string {
    ensureDirs();
    const file = path.join(dirs.sets, `${changeSet.id}.json`);
    writeFileSync(file, JSON.stringify({ ...changeSet, patch }, null, 1));
    return file;
  }

  /**
   * Materialise a verified run into a workspace copy and freeze the result as
   * an immutable change set. Idempotent: adopting the same run again rebuilds
   * the same workspace and yields the same digest when the files are identical.
   */
  async function adoptRun(runId: string, runFile?: string): Promise<AdoptResult> {
    const file = runFile ?? path.join(adapter.workspaceRoot, ".lelu-runtime", "self-engineering", "runs", `${runId}.json`);
    let run: InternalRunResult;
    try {
      run = JSON.parse(readFileSync(file, "utf8")) as InternalRunResult;
    } catch {
      return { ok: false, code: "run-not-found", error: `No run record for ${runId}.` };
    }
    if (run.status !== "awaiting-approval") {
      return {
        ok: false,
        code: "run-not-verified",
        error: `Run ${runId} is ${run.status}; only a run that passed every check and stopped for approval can become a change set.`,
      };
    }
    const changed = Array.isArray(run.filesChanged) ? run.filesChanged : [];
    if (changed.length === 0) {
      return { ok: false, code: "no-files", error: `Run ${runId} changed no files.` };
    }
    if (!run.workspace?.root) {
      return { ok: false, code: "copy-unreadable", error: `Run ${runId} does not name the copy it was verified in.` };
    }

    const workspaceId = workspaceIdFor(runId);
    const already = workspaceExists(workspaceId);
    if (!already) {
      try {
        await adapter.createWorkspace(workspaceId);
      } catch (error) {
        return {
          ok: false,
          code: "workspace-failed",
          error: `Could not create workspace ${workspaceId}: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }

    const copyRoot = path.resolve(run.workspace.root);
    for (const relative of changed) {
      const source = path.resolve(copyRoot, relative);
      if (source !== copyRoot && !source.startsWith(copyRoot + path.sep)) {
        return { ok: false, code: "copy-unreadable", error: `${relative} escapes the copy it came from.` };
      }
      const content = readOrNull(source);
      const target = adapter.resolveInWorkspace(workspaceId, relative);
      if (content === null) {
        adapter.deleteFile(target);
        continue;
      }
      await adapter.writeFile(target, content);
    }

    const changes = await adapter.diffWorkspace(workspaceId, true);
    if (changes.length === 0) {
      return { ok: false, code: "no-files", error: `Workspace ${workspaceId} matches the real project; the run's change is not present.` };
    }
    const observed = await observe(workspaceId, changes);
    const changeSet = buildChangeSet({
      runId,
      workspaceId,
      files: observed.files,
      patch: observed.patch,
      now: now(),
      sha256,
    });
    store(changeSet, observed.patch);
    record({
      event: "change-set.build",
      changeSetId: changeSet.id,
      digest: changeSet.digest,
      runId,
      workspaceId,
      files: changeSet.files.map((entry) => entry.path),
      applied: false,
    });
    return { ok: true, changeSet, patch: observed.patch, workspaceId, adopted: !already };
  }

  function readChangeSet(changeSetId: string): (ChangeSet & { patch: string }) | null {
    const safe = String(changeSetId ?? "").trim();
    if (!/^cs-[a-f0-9]{20}$/.test(safe)) return null;
    const file = path.join(dirs.sets, `${safe}.json`);
    if (!existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, "utf8")) as ChangeSet & { patch: string };
    } catch {
      return null;
    }
  }

  /** Re-verify a stored change set against its workspace, without writing. */
  async function verify(changeSet: ChangeSet): Promise<{ ok: true } | { ok: false; code: string; error: string }> {
    if (!workspaceExists(changeSet.workspaceId)) {
      return { ok: false, code: "not-in-workspace", error: `Workspace ${changeSet.workspaceId} no longer exists.` };
    }
    const changes = await adapter.diffWorkspace(changeSet.workspaceId, true);
    const observed = await observe(changeSet.workspaceId, changes);
    const verdict = verifyChangeSet(
      changeSet,
      {
        workspaceId: changeSet.workspaceId,
        files: observed.files,
        patchSha256: observed.patchSha256,
        realChangedSince: observed.realChangedSince,
      },
      sha256,
    );
    return verdict.ok ? { ok: true } : { ok: false, code: verdict.code, error: verdict.reason };
  }

  /**
   * Write the change set to the real project.
   *
   * The caller has already established WHO is applying (verified owner, or a
   * spent operator approval bound to this digest). This function establishes
   * only WHAT is written, and refuses if it is not exactly the approved set.
   */
  async function execute(changeSet: ChangeSet, appliedBy: string): Promise<ApplyResult> {
    const verdict = await verify(changeSet);
    if (!verdict.ok) {
      record({ event: "apply.refused", changeSetId: changeSet.id, code: verdict.code, error: verdict.error, appliedBy });
      return { ok: false, code: verdict.code as ApplyResultCode, error: verdict.error };
    }

    const paths = changeSet.files.map((file) => file.path);
    let applied: string[];
    try {
      applied = await adapter.applyWorkspace(changeSet.workspaceId, paths);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      record({ event: "apply.failed", changeSetId: changeSet.id, error: message, appliedBy });
      return { ok: false, code: "write-failed", error: message };
    }

    // Read the real project back and compare to what was approved.
    const wrong: ChangeSetFile[] = [];
    for (const file of changeSet.files) {
      const actual = await realContent(file.path);
      const digest = actual === null ? null : sha256(actual);
      if (digest !== file.afterSha256) wrong.push(file);
    }
    if (wrong.length > 0) {
      const rolledBack = await rollback(changeSet.workspaceId);
      const message =
        `Wrote ${applied.length} file(s), but ${wrong.map((file) => file.path).join(", ")} does not read back as the approved content. ` +
        (rolledBack ? "The write was rolled back." : "ROLLBACK FAILED — the real project needs attention.");
      const application = saveApplication({
        changeSet,
        appliedBy,
        applied,
        postApply: { ok: false, exitCode: -1 },
        ok: false,
        error: message,
        rolledBack,
      });
      return { ok: false, code: "verification-failed", error: message, applied, rolledBack, record: application };
    }

    const typecheck = await adapter.runCommand(typecheckCommand, typecheckTimeoutMs, adapter.workspaceRoot);
    const postApply = { ok: typecheck.ok, exitCode: typecheck.status };
    if (!postApply.ok) {
      const rolledBack = await rollback(changeSet.workspaceId);
      const message =
        `Applied ${applied.length} file(s), but the REAL project failed its typecheck (exit ${typecheck.status}). ` +
        (rolledBack ? "The write was rolled back." : "ROLLBACK FAILED — the real project needs attention.");
      const application = saveApplication({ changeSet, appliedBy, applied, postApply, ok: false, error: message, rolledBack });
      return { ok: false, code: "post-apply-failed", error: message, applied, rolledBack, record: application };
    }

    const application = saveApplication({ changeSet, appliedBy, applied, postApply, ok: true });
    record({
      event: "apply.completed",
      changeSetId: changeSet.id,
      digest: changeSet.digest,
      applied,
      appliedBy,
      postApply,
    });
    return {
      ok: true,
      applicationId: `apply-${changeSet.digest.slice(0, 16)}`,
      changeSetId: changeSet.id,
      applied,
      appliedBy,
      postApply,
      record: application,
    };
  }

  async function rollback(workspaceId: string): Promise<boolean> {
    if (typeof adapter.rollbackApply !== "function") return false;
    try {
      await adapter.rollbackApply(workspaceId);
      return true;
    } catch {
      return false;
    }
  }

  function saveApplication(input: {
    changeSet: ChangeSet;
    appliedBy: string;
    applied: string[];
    postApply: { ok: boolean; exitCode: number };
    ok: boolean;
    error?: string;
    rolledBack?: boolean;
  }): string {
    ensureDirs();
    const file = path.join(dirs.applications, `${input.changeSet.id}.json`);
    writeFileSync(
      file,
      JSON.stringify(
        {
          changeSetId: input.changeSet.id,
          digest: input.changeSet.digest,
          runId: input.changeSet.runId,
          workspaceId: input.changeSet.workspaceId,
          applied: input.applied,
          appliedBy: input.appliedBy,
          postApply: input.postApply,
          ok: input.ok,
          ...(input.error ? { error: input.error } : {}),
          ...(input.rolledBack !== undefined ? { rolledBack: input.rolledBack } : {}),
          at: now(),
        },
        null,
        1,
      ),
    );
    record({
      event: input.ok ? "apply.recorded" : "apply.failed",
      changeSetId: input.changeSet.id,
      ok: input.ok,
      ...(input.error ? { error: input.error } : {}),
    });
    return file;
  }

  return { adoptRun, verify, execute, readChangeSet, dirs, workspaceIdFor };
}

type ApplyResultCode =
  | "unknown-change-set"
  | "not-in-workspace"
  | "altered"
  | "foreign-workspace"
  | "stale"
  | "empty-change-set"
  | "write-failed"
  | "verification-failed"
  | "post-apply-failed";
