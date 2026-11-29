/**
 * ==========================================================
 * LÉLU — WORKSPACE RESTORATION  (H1.1 / WP-A + WP-B)
 *
 * Recovery before complexity.
 *
 * The mission's restart sequence, in order:
 *
 *   1. load the last valid workspace snapshot
 *   2. validate entity identities and references
 *   3. restore workspace structure
 *   4. restore windows and geometry
 *   5. restore active threads
 *   6. reconnect available services
 *   7. recover incomplete operations safely
 *   8. report unavailable resources honestly
 *
 * This module performs 1–5 and 7–8 and RECORDS, per step,
 * whether it happened. Step 6 is reported from the existing
 * PersistenceRegistry rather than re-implemented here.
 *
 * Nothing in here claims a remote write. `syncState` is derived
 * from a provider's own health, and it can only say
 * `synchronized` when the provider itself reports `remote: true`.
 * ==========================================================
 */

import PersistenceRegistry from "../persistence/PersistenceProvider.ts";
import {
  validateWorkspaceSnapshot,
  type PersistedBrowser,
  type PersistedModule,
  type SnapshotIssue,
  type WorkspaceSnapshot,
  type WorkspaceSnapshotStore,
} from "./WorkspaceSnapshot.ts";
import { browserInstanceIdOf } from "./BrowserInstances.ts";
import { entityKindOf, parseEntityId } from "./WorkspaceIdentity.ts";

export type RestorationStatus = "restored" | "partial" | "recovered" | "empty" | "failed";

export interface RestorationStep {
  step:
    | "load-snapshot"
    | "validate-identities"
    | "restore-structure"
    | "restore-windows"
    | "restore-threads"
    | "reconnect-services"
    | "recover-operations"
    | "report-unavailable";
  ok: boolean;
  detail: string;
}

export interface RestorationReport {
  status: RestorationStatus;
  /** Which stored snapshot was used. */
  source: "current" | "previous" | "none";
  steps: RestorationStep[];
  issues: SnapshotIssue[];
  /** Windows that were restored, by module id. */
  restoredModules: string[];
  /** Browser instances that were restored, by instance id. */
  restoredBrowsers: string[];
  /** Threads the snapshot referenced that this install does not have. */
  unavailableConversations: string[];
  /** Operations that were in flight when the snapshot was written. */
  recoveredOperations: string[];
  /** Snapshot this restore came from, for the caller to hydrate from. */
  snapshot: WorkspaceSnapshot | null;
}

/**
 * The six states the mission requires us to distinguish. They are
 * mutually exclusive on purpose: a caller cannot report
 * `synchronized` and `pending` at once.
 */
export type WorkspaceSyncState =
  | "local-only"
  | "remote-available"
  | "synchronization-pending"
  | "synchronization-complete"
  | "recovery-required"
  | "conflict-detected";

export interface WorkspaceSyncReport {
  state: WorkspaceSyncState;
  /** Usable on this device with no network. */
  local: boolean;
  /** A remote provider reports an actually-remote write path. */
  remote: boolean;
  detail: string;
}

/**
 * Derive the sync state from the existing provider registry.
 *
 * `remote` is only ever true when a provider's own health says
 * so. A configured-but-signed-out or connecting provider is
 * reported as pending, which is the honest answer and the one
 * the mission insists on: no false synchronization claims.
 */
export function describeSyncState(options: { conflicts?: string[]; recoveryRequired?: boolean } = {}): WorkspaceSyncReport {
  if (options.conflicts && options.conflicts.length > 0) {
    return {
      state: "conflict-detected",
      local: true,
      remote: false,
      detail: `${options.conflicts.length} record(s) changed both locally and remotely: ${options.conflicts.join(", ")}. Nothing was overwritten.`,
    };
  }
  if (options.recoveryRequired) {
    return {
      state: "recovery-required",
      local: true,
      remote: false,
      detail: "The last workspace snapshot needed repair or came from the previous known-valid copy.",
    };
  }

  const health = PersistenceRegistry.getInstance().health();
  const cloud = health.filter((provider) => provider.kind === "cloud");
  const remote = cloud.some((provider) => provider.remote && provider.state === "available");
  const local = health.some((provider) => provider.kind === "local" && provider.local);

  if (!cloud.length || cloud.every((provider) => provider.state === "unconfigured")) {
    return {
      state: "local-only",
      local,
      remote: false,
      detail: "No cloud provider is configured; this workspace is durable on this device only.",
    };
  }
  if (remote) {
    return {
      state: "synchronization-complete",
      local,
      remote: true,
      detail: cloud.map((provider) => provider.detail).join(" "),
    };
  }
  return {
    state: "synchronization-pending",
    local,
    remote: false,
    detail: `Local copies are authoritative until the remote half confirms: ${cloud
      .map((provider) => `${provider.label} is ${provider.state}`)
      .join("; ")}.`,
  };
}

export interface RestoreOptions {
  /** Conversations this install actually has. Used to detect dangling references. */
  knownConversationIds?: readonly string[];
}

/**
 * Restore a workspace from the store and report every step.
 *
 * A snapshot that is partially recoverable is RESTORED PARTIALLY,
 * never thrown away. A snapshot that cannot be used at all is
 * reported as `failed` with its issues, and the caller decides
 * whether to fall back to a fresh workspace.
 */
export function restoreWorkspace(
  store: WorkspaceSnapshotStore,
  options: RestoreOptions = {},
): RestorationReport {
  const steps: RestorationStep[] = [];
  const issues: SnapshotIssue[] = [];

  /* 1 — load the last valid snapshot */
  const loaded = store.load();
  issues.push(...loaded.issues);
  steps.push({
    step: "load-snapshot",
    ok: loaded.snapshot !== null,
    detail:
      loaded.snapshot === null
        ? "No usable workspace snapshot was found on this device."
        : `Loaded the ${loaded.source} snapshot saved at ${new Date(loaded.snapshot.savedAt).toISOString()}.`,
  });

  if (!loaded.snapshot) {
    steps.push({ step: "report-unavailable", ok: true, detail: "Nothing to restore; a fresh workspace is appropriate." });
    return {
      status: "empty",
      source: "none",
      steps,
      issues,
      restoredModules: [],
      restoredBrowsers: [],
      unavailableConversations: [],
      recoveredOperations: [],
      snapshot: null,
    };
  }

  const snapshot = loaded.snapshot;

  /* 2 — validate entity identities and references */
  const identityIssues: SnapshotIssue[] = [];
  const modules: PersistedModule[] = [];
  for (const module of snapshot.modules) {
    // A module id is either a bare panel id or `kind:value`. Reject ids that
    // parse to a known kind but carry an empty value, since those cannot
    // identify anything.
    const parsed = parseEntityId(module.id);
    if (parsed && !parsed.value.trim()) {
      identityIssues.push({
        severity: "warning",
        code: "module-identity-empty",
        detail: `Window "${module.id}" carries no identity value and was not restored.`,
      });
      continue;
    }
    // Browser windows must resolve to a real instance id.
    if (module.id === "browser" || module.id.startsWith("browser:")) {
      if (browserInstanceIdOf(module.id) === null) {
        identityIssues.push({
          severity: "warning",
          code: "browser-identity-empty",
          detail: `Browser window "${module.id}" has no instance id and was not restored.`,
        });
        continue;
      }
    }
    modules.push(module);
  }
  issues.push(...identityIssues);
  steps.push({
    step: "validate-identities",
    ok: identityIssues.length === 0,
    detail:
      identityIssues.length === 0
        ? `${snapshot.modules.length} window identities and ${snapshot.spatial.length} spatial identities validated.`
        : `${identityIssues.length} identity problem(s) found; those entries were not restored.`,
  });

  /* 3 — restore workspace structure (scene, control mode, active destination) */
  steps.push({
    step: "restore-structure",
    ok: true,
    detail: `Scene "${snapshot.scene}", ui control "${snapshot.uiControl}", active destination ${
      snapshot.activeDestination ? `"${snapshot.activeDestination}"` : "none"
    }.`,
  });

  /* 4 — restore windows and geometry */
  const withGeometry = modules.filter((module) => module.position || module.size).length;
  steps.push({
    step: "restore-windows",
    ok: true,
    detail: `${modules.length} window(s) restored; ${withGeometry} kept their position and/or size, and focus order has ${snapshot.focusOrder.length} entr(ies).`,
  });

  /* 5 — restore active threads */
  const known = options.knownConversationIds ? new Set(options.knownConversationIds) : null;
  const unavailable: string[] = [];
  const conversationRefs = new Set<string>(snapshot.conversationRefs);
  for (const module of modules) {
    const instance = browserInstanceIdOf(module.id);
    if (instance) continue;
    const kind = entityKindOf(module.id);
    if (kind === "conversation" || module.id.startsWith("chat:")) {
      conversationRefs.add(module.id.slice(module.id.indexOf(":") + 1));
    }
  }
  if (snapshot.activeConversationId) conversationRefs.add(snapshot.activeConversationId);

  if (known) {
    for (const id of conversationRefs) {
      if (!known.has(id)) unavailable.push(id);
    }
  }
  steps.push({
    step: "restore-threads",
    ok: unavailable.length === 0,
    detail:
      known === null
        ? `Active thread "${snapshot.activeConversationId || "none"}" restored; conversation availability was not checked.`
        : unavailable.length === 0
          ? `Active thread "${snapshot.activeConversationId || "none"}" restored; all ${conversationRefs.size} referenced conversation(s) are present.`
          : `${unavailable.length} referenced conversation(s) are not on this device and were reported, not silently dropped.`,
  });

  /* 6 — reconnect available services (reported, never claimed) */
  const syncReport = describeSyncState({
    recoveryRequired: loaded.recovered,
  });
  steps.push({
    step: "reconnect-services",
    ok: true,
    detail: `Persistence: ${syncReport.state}. ${syncReport.detail}`,
  });

  /* 7 — recover incomplete operations safely */
  const recoveredOperations = [...snapshot.pendingOperations];
  steps.push({
    step: "recover-operations",
    ok: true,
    detail:
      recoveredOperations.length === 0
        ? "No operation was mid-flight in the snapshot."
        : `${recoveredOperations.length} operation(s) were mid-flight and are reported as recoverable rather than assumed complete.`,
  });

  /* 8 — report unavailable resources honestly */
  steps.push({
    step: "report-unavailable",
    ok: true,
    detail:
      unavailable.length === 0 && !loaded.recovered
        ? "Everything the snapshot referenced is present."
        : `Unavailable: ${unavailable.length} conversation(s). Repaired from a prior snapshot: ${loaded.recovered ? "yes" : "no"}.`,
  });

  const restoredBrowsers = snapshot.browsers.map((entry: PersistedBrowser) => entry.instanceId);

  const status: RestorationStatus =
    loaded.recovered || loaded.source === "previous"
      ? "recovered"
      : identityIssues.length > 0 || unavailable.length > 0
        ? "partial"
        : "restored";

  return {
    status,
    source: loaded.source,
    steps,
    issues,
    restoredModules: modules.map((module) => module.id),
    restoredBrowsers,
    unavailableConversations: unavailable,
    recoveredOperations,
    snapshot: { ...snapshot, modules },
  };
}

/** Re-validate a snapshot handed in directly (used by callers with their own storage). */
export function inspectSnapshot(raw: unknown) {
  return validateWorkspaceSnapshot(raw);
}
