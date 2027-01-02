/**
 * ==========================================================
 * LÉLU — TOOL EXECUTOR TABLE
 *
 * The one map from registry id to live executor, plus runtime
 * registration. Kept separate from ToolDispatcher so a module
 * that only registers an executor (NeuralMapSteward, CosmosTools,
 * UsageTools, …) does not pull the whole executor catalogue and
 * its visual/3D modules into the boot graph.
 * ==========================================================
 */

import type { ToolExecutor } from "./ToolDispatcher";
import type { ToolDefinition } from "./ToolRegistry";
import ToolRegistry from "./ToolRegistry";

const BY_ID = new Map<string, ToolExecutor>();
let builtInIds = new Set<string>();

/** Add one executor to the shared table (used while ToolDispatcher builds it). */
export function seedExecutor(executor: ToolExecutor, overwrite = true): void {
  if (overwrite || !BY_ID.has(executor.id)) BY_ID.set(executor.id, executor);
}

/** Freeze the current ids as built-ins so runtime code cannot remove them. */
export function sealBuiltIns(): void {
  builtInIds = new Set(BY_ID.keys());
}

export function executorTable(): Map<string, ToolExecutor> {
  return BY_ID;
}

/**
 * Add a tool at runtime: a new integration, a provider-backed capability,
 * a tool LÉLU wrote and the user approved. The executor joins the same
 * table the static tools live in and the definition joins the registry,
 * so it is offered, gated, approved, recorded and dispatched exactly like
 * a built-in — nothing in cognition is rebuilt or special-cased.
 *
 * Refuses to replace an existing id: silently swapping the executor behind
 * a name the model already trusts is how a tool would change under it.
 */
export function registerExecutor(executor: ToolExecutor, definition: ToolDefinition): { ok: boolean; reason?: string } {
  if (executor.id !== definition.id) return { ok: false, reason: "executor and definition ids differ" };
  if (!/^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)+$/i.test(executor.id)) {
    return { ok: false, reason: `"${executor.id}" is not a dotted tool id (e.g. "service.action")` };
  }
  if (BY_ID.has(executor.id)) return { ok: false, reason: `a tool named "${executor.id}" already exists` };
  BY_ID.set(executor.id, executor);
  ToolRegistry.getInstance().register(definition);
  return { ok: true };
}

/** Remove a tool added with registerExecutor. Built-ins cannot be removed. */
export function unregisterExecutor(id: string): boolean {
  if (builtInIds.has(id) || !BY_ID.has(id)) return false;
  BY_ID.delete(id);
  ToolRegistry.getInstance().unregister(id);
  return true;
}
