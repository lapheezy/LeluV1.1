/**
 * ==========================================================
 * LÉLU
 * HEADLESS PORTS — where the real filesystem is installed
 *
 * `SourceAccess` reaches her source through the engineering API. In a
 * process with no server (a cognition run, a verification script) that
 * API is unreachable, and the old behaviour was to fall back to the
 * build-time snapshot — which is EMPTY outside Vite. Her inspection then
 * read zero files and reported "no findings", which was a detector
 * failure wearing the costume of a clean bill of health.
 *
 * This module is the seam that fixes that without teaching the browser
 * anything about `node:fs`:
 *
 *   • it holds, at most, one repository port and one runtime port;
 *   • it imports NOTHING but types, so it is safe in the app bundle and
 *     in a test process alike;
 *   • `WorkspaceRepository`/`WorkspaceRuntime` are registered here by a
 *     headless entry point only (`installWorkspace()`), exactly as
 *     `installHeadlessMemory()` registers the file memory authority.
 *
 * The browser therefore keeps its single served-runtime path: nothing
 * registers a headless port there, so `headlessRepository()` is null and
 * `SourceAccessRepository` behaves exactly as it did.
 * ==========================================================
 */

import type { EngineeringRepositoryPort, EngineeringRuntimePort } from "./EngineeringCognitionTypes";

let repository: EngineeringRepositoryPort | null = null;
let runtime: EngineeringRuntimePort | null = null;

/** Install the port a headless process reads her source through. */
export function installHeadlessRepository(port: EngineeringRepositoryPort | null): void {
  repository = port;
}

export function headlessRepository(): EngineeringRepositoryPort | null {
  return repository;
}

/** Install the port a headless process runs her whitelisted commands through. */
export function installHeadlessRuntime(port: EngineeringRuntimePort | null): void {
  runtime = port;
}

export function headlessRuntime(): EngineeringRuntimePort | null {
  return runtime;
}

/** Detach both ports. Used by tests so one case cannot leak into the next. */
export function resetHeadlessPorts(): void {
  repository = null;
  runtime = null;
}
