/**
 * ==========================================================
 * LÉLU — HEADLESS WORKSPACE BOOTSTRAP
 *
 * One call gives a process without a server the real project:
 * `installWorkspace()` registers a filesystem repository and a
 * typecheck runtime on the headless seam (`HeadlessPorts`), and
 * `SourceAccessRepository`/`SourceAccessRuntime` then select them
 * because the served engineering API is unreachable.
 *
 * Deliberately not imported by application code. This is for headless
 * entry points (a cognition run, a verification script, an engineering
 * cycle) — the same rule `installHeadlessMemory()` follows, and for the
 * same reason: the browser must not carry `node:fs`.
 * ==========================================================
 */

import { installHeadlessRepository, installHeadlessRuntime, resetHeadlessPorts } from "./HeadlessPorts";
import { WorkspaceRepository, WorkspaceRuntime } from "./WorkspaceRepository";

export interface HeadlessWorkspace {
  repository: WorkspaceRepository;
  runtime: WorkspaceRuntime;
  root: string;
}

export function installWorkspace(root: string = process.cwd()): HeadlessWorkspace {
  const repository = new WorkspaceRepository(root);
  const runtime = new WorkspaceRuntime(root);
  installHeadlessRepository(repository);
  installHeadlessRuntime(runtime);
  return { repository, runtime, root: repository.rootPath() };
}

/** Detach the installed ports (tests, or a process that must go back to the snapshot). */
export function uninstallWorkspace(): void {
  resetHeadlessPorts();
}
