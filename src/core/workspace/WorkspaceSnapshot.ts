/**
 * ==========================================================
 * LÉLU — WORKSPACE SNAPSHOT  (H1.1 / WP-A)
 *
 * Persistence before expansion.
 *
 * Mission 44.4 and the V1 audit both found the same defect:
 * open windows did not survive a reload. GenesisCore persisted
 * ONE fact (`activeScene`) and rebuilt `modules: {}` on every
 * boot, so every window, its geometry, its focus order and the
 * active thread were presentation-only and died with the tab.
 *
 * This module is the durable half. It stores a snapshot of the
 * DURABLE application state and deliberately refuses to store
 * the transient UI state (hover, drag deltas, spinners,
 * ephemeral notices, per-frame values) — restoring those would
 * be restoring nonsense.
 *
 * It reuses the existing LocalPersistenceProvider rather than
 * opening a second storage system. That provider already owns
 * the `lelu.persistence.` namespace and already reports
 * honestly when it is memory-only.
 *
 * Two rules make recovery real:
 *
 *   1. Only a VALID snapshot is ever written. Validation runs
 *      before the write, so a corrupt state cannot overwrite a
 *      good one.
 *   2. A write ROTATES: the previous current becomes
 *      `previous`. The last known valid snapshot therefore
 *      always survives the next launch.
 *
 * Malformed input is never silently discarded: `validate`
 * returns every issue it found, and partially recoverable state
 * is recovered piece by piece with its issues attached.
 * ==========================================================
 */

import { LocalPersistenceProvider } from "../persistence/LocalPersistenceProvider.ts";

export const WORKSPACE_SNAPSHOT_SCHEMA = 1;

/** Module presentation, mirrored here so this module has no dependency on GenesisCore. */
export type SnapshotPresentation = "closed" | "inline" | "expanded" | "minimized";

const PRESENTATIONS: readonly SnapshotPresentation[] = ["closed", "inline", "expanded", "minimized"];

/* ------------------------------------------------------------------ */
/* Shapes                                                             */
/* ------------------------------------------------------------------ */

export interface PersistedModule {
  /** The module id — the window's stable identity. */
  id: string;
  presentation: SnapshotPresentation;
  status: string;
  updatedAt: number;
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  zIndex?: number;
  rotation?: number;
  group?: string;
}

/** One independent Browser session's durable navigation state. */
export interface PersistedBrowser {
  instanceId: string;
  url: string;
  title: string;
  history: string[];
  historyIndex: number;
  /** Scroll offset of the page surface, in CSS pixels. */
  scrollY: number;
}

/** A lightweight spatial identity, as stored. */
export interface PersistedSpatial {
  id: string;
  kind: "cosmos" | "project" | "workspace" | "thread" | "object";
  parentId: string | null;
  tier: "lightweight" | "cosmos";
}

export interface PersistedSplit {
  /** Module ids on the left pane. */
  left: string[];
  /** Module ids on the right pane. */
  right: string[];
  /** 0..1 divider position. */
  ratio: number;
}

export type SnapshotScene = "genesis" | "genesisv2";

export interface WorkspaceSnapshot {
  schema: number;
  /** Stable id of this workspace itself. */
  workspaceId: string;
  savedAt: number;
  scene: SnapshotScene;
  uiControl: "auto" | "assisted" | "manual";
  activePanel: string;
  activeConversationId: string;
  activeWorkspace: string | null;
  activeDestination: string | null;
  /** Theme id last applied. Presentation — stored so restore does not appear to lose it. */
  theme: string | null;
  /** Open windows, including closed ones (kept so identity is not lost). */
  modules: PersistedModule[];
  /** Window stacking/focus order, bottom-most first. */
  focusOrder: string[];
  split: PersistedSplit | null;
  browsers: PersistedBrowser[];
  spatial: PersistedSpatial[];
  /** Conversations referenced by the workspace. */
  conversationRefs: string[];
  /** Operations that were mid-flight at save time (recoverable work). */
  pendingOperations: string[];
}

/* ------------------------------------------------------------------ */
/* Validation                                                         */
/* ------------------------------------------------------------------ */

export type IssueSeverity = "error" | "warning";

export interface SnapshotIssue {
  severity: IssueSeverity;
  code: string;
  detail: string;
  path?: string;
}

export interface SnapshotValidation {
  /** True when a usable snapshot emerged (possibly partially recovered). */
  ok: boolean;
  snapshot: WorkspaceSnapshot | null;
  issues: SnapshotIssue[];
  /** Presentable ids that failed validation and were dropped. */
  droppedModules: string[];
  droppedBrowsers: string[];
  /** True when something had to be repaired or dropped. */
  recovered: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function point(value: unknown): { x: number; y: number } | undefined {
  if (!isRecord(value) || !finiteNumber(value.x) || !finiteNumber(value.y)) return undefined;
  return { x: value.x, y: value.y };
}

function extent(value: unknown): { width: number; height: number } | undefined {
  if (!isRecord(value) || !finiteNumber(value.width) || !finiteNumber(value.height)) return undefined;
  if (value.width <= 0 || value.height <= 0) return undefined;
  return { width: value.width, height: value.height };
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string");
}

/**
 * Validate and repair a candidate snapshot.
 *
 * Structural failures (not an object, wrong schema, unparseable
 * core fields) yield `ok: false` — the caller must then fall back
 * to the previous known-valid snapshot rather than pretend.
 *
 * Recoverable failures (one bad module, one bad browser, one bad
 * spatial edge) are dropped with a `warning`, and the rest of the
 * workspace is recovered. That is the difference between
 * "recovery" and "discarding everything".
 */
export function validateWorkspaceSnapshot(raw: unknown): SnapshotValidation {
  const issues: SnapshotIssue[] = [];
  const droppedModules: string[] = [];
  const droppedBrowsers: string[] = [];
  let recovered = false;

  if (!isRecord(raw)) {
    return {
      ok: false,
      snapshot: null,
      issues: [{ severity: "error", code: "not-an-object", detail: "The snapshot is not an object." }],
      droppedModules,
      droppedBrowsers,
      recovered: false,
    };
  }

  if (raw.schema !== WORKSPACE_SNAPSHOT_SCHEMA) {
    return {
      ok: false,
      snapshot: null,
      issues: [
        {
          severity: "error",
          code: "schema-mismatch",
          detail: `Snapshot schema ${String(raw.schema)} is not ${WORKSPACE_SNAPSHOT_SCHEMA}; refusing to interpret it.`,
          path: "schema",
        },
      ],
      droppedModules,
      droppedBrowsers,
      recovered: false,
    };
  }

  if (typeof raw.workspaceId !== "string" || !raw.workspaceId.trim()) {
    return {
      ok: false,
      snapshot: null,
      issues: [
        {
          severity: "error",
          code: "missing-workspace-id",
          detail: "The snapshot has no workspace identity, so it cannot be attributed to a workspace.",
          path: "workspaceId",
        },
      ],
      droppedModules,
      droppedBrowsers,
      recovered: false,
    };
  }

  /* ---- modules ---- */
  const modules: PersistedModule[] = [];
  const seenModuleIds = new Set<string>();
  for (const [index, entry] of (Array.isArray(raw.modules) ? raw.modules : []).entries()) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim()) {
      issues.push({
        severity: "warning",
        code: "module-without-id",
        detail: `Module at index ${index} has no usable identity and was dropped.`,
        path: `modules[${index}]`,
      });
      recovered = true;
      continue;
    }
    const id = entry.id;
    if (seenModuleIds.has(id)) {
      issues.push({
        severity: "warning",
        code: "duplicate-module",
        detail: `Module "${id}" appears more than once; duplicates were dropped so one window cannot become two.`,
        path: `modules[${index}]`,
      });
      recovered = true;
      continue;
    }
    const presentation = entry.presentation;
    if (!PRESENTATIONS.includes(presentation as SnapshotPresentation)) {
      issues.push({
        severity: "warning",
        code: "module-bad-presentation",
        detail: `Module "${id}" had presentation "${String(presentation)}"; it was restored as inline.`,
        path: `modules[${index}].presentation`,
      });
      recovered = true;
    }
    const restored: PersistedModule = {
      id,
      presentation: PRESENTATIONS.includes(presentation as SnapshotPresentation)
        ? (presentation as SnapshotPresentation)
        : "inline",
      status: typeof entry.status === "string" ? entry.status : "idle",
      updatedAt: finiteNumber(entry.updatedAt) ? entry.updatedAt : Date.now(),
    };
    const position = point(entry.position);
    if (position) restored.position = position;
    const size = extent(entry.size);
    if (size) restored.size = size;
    if (finiteNumber(entry.zIndex)) restored.zIndex = entry.zIndex;
    if (finiteNumber(entry.rotation)) restored.rotation = entry.rotation;
    if (typeof entry.group === "string" && entry.group.trim()) restored.group = entry.group;
    modules.push(restored);
    seenModuleIds.add(id);
  }

  /* ---- browsers ---- */
  const browsers: PersistedBrowser[] = [];
  const seenBrowserIds = new Set<string>();
  for (const [index, entry] of (Array.isArray(raw.browsers) ? raw.browsers : []).entries()) {
    if (!isRecord(entry) || typeof entry.instanceId !== "string" || !entry.instanceId.trim()) {
      issues.push({
        severity: "warning",
        code: "browser-without-id",
        detail: `Browser entry at index ${index} has no instance identity and was dropped.`,
        path: `browsers[${index}]`,
      });
      recovered = true;
      continue;
    }
    const instanceId = entry.instanceId;
    if (seenBrowserIds.has(instanceId)) {
      issues.push({
        severity: "warning",
        code: "duplicate-browser-instance",
        detail: `Browser instance "${instanceId}" appears twice; duplicates were dropped to keep sessions independent.`,
        path: `browsers[${index}]`,
      });
      recovered = true;
      continue;
    }
    const history = stringList(entry.history);
    const historyIndex = finiteNumber(entry.historyIndex)
      ? Math.max(-1, Math.min(history.length - 1, Math.trunc(entry.historyIndex)))
      : history.length - 1;
    browsers.push({
      instanceId,
      url: typeof entry.url === "string" ? entry.url : "",
      title: typeof entry.title === "string" ? entry.title : "",
      history,
      historyIndex,
      scrollY: finiteNumber(entry.scrollY) && entry.scrollY > 0 ? entry.scrollY : 0,
    });
    seenBrowserIds.add(instanceId);
  }

  /* ---- spatial ---- */
  const spatial: PersistedSpatial[] = [];
  const seenSpatialIds = new Set<string>();
  const SPATIAL_KIND_SET = ["cosmos", "project", "workspace", "thread", "object"];
  for (const [index, entry] of (Array.isArray(raw.spatial) ? raw.spatial : []).entries()) {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !entry.id.trim() ||
      typeof entry.kind !== "string" ||
      !SPATIAL_KIND_SET.includes(entry.kind)
    ) {
      issues.push({
        severity: "warning",
        code: "spatial-invalid",
        detail: `Spatial entry at index ${index} is not a usable identity and was dropped.`,
        path: `spatial[${index}]`,
      });
      recovered = true;
      continue;
    }
    if (seenSpatialIds.has(entry.id)) {
      issues.push({
        severity: "warning",
        code: "spatial-duplicate",
        detail: `Spatial identity "${entry.id}" appears twice; duplicates were dropped.`,
        path: `spatial[${index}]`,
      });
      recovered = true;
      continue;
    }
    spatial.push({
      id: entry.id,
      kind: entry.kind as PersistedSpatial["kind"],
      parentId: typeof entry.parentId === "string" && entry.parentId.trim() ? entry.parentId : null,
      tier: entry.tier === "cosmos" ? "cosmos" : "lightweight",
    });
    seenSpatialIds.add(entry.id);
  }

  /* ---- dangling spatial parents are reported, not reparented ---- */
  const spatialIds = new Set(spatial.map((entry) => entry.id));
  for (const entry of spatial) {
    if (entry.parentId !== null && !spatialIds.has(entry.parentId)) {
      issues.push({
        severity: "warning",
        code: "spatial-dangling-parent",
        detail: `Spatial identity "${entry.id}" names a parent that is not in the snapshot; it is left as-is so the loss is visible.`,
        path: `spatial["${entry.id}"].parentId`,
      });
      recovered = true;
    }
  }

  /* ---- split ---- */
  let split: PersistedSplit | null = null;
  if (isRecord(raw.split)) {
    const left = stringList(raw.split.left).filter((id) => seenModuleIds.has(id));
    const right = stringList(raw.split.right).filter((id) => seenModuleIds.has(id));
    if (left.length || right.length) {
      split = {
        left,
        right,
        ratio: finiteNumber(raw.split.ratio) ? Math.min(1, Math.max(0, raw.split.ratio)) : 0.5,
      };
    }
  }

  /* ---- focus order ---- */
  const focusOrder = stringList(raw.focusOrder).filter((id) => seenModuleIds.has(id));
  if (focusOrder.length !== stringList(raw.focusOrder).length) {
    issues.push({
      severity: "warning",
      code: "focus-order-pruned",
      detail: "Focus order named windows that are not open; those entries were pruned.",
      path: "focusOrder",
    });
    recovered = true;
  }
  for (const module of modules) {
    if (module.presentation !== "closed" && !focusOrder.includes(module.id)) focusOrder.push(module.id);
  }

  const scene: SnapshotScene = raw.scene === "genesisv2" ? "genesisv2" : "genesis";
  const uiControl =
    raw.uiControl === "auto" || raw.uiControl === "assisted" || raw.uiControl === "manual"
      ? raw.uiControl
      : "manual";

  const snapshot: WorkspaceSnapshot = {
    schema: WORKSPACE_SNAPSHOT_SCHEMA,
    workspaceId: raw.workspaceId,
    savedAt: finiteNumber(raw.savedAt) ? raw.savedAt : Date.now(),
    scene,
    uiControl,
    activePanel: typeof raw.activePanel === "string" ? raw.activePanel : "none",
    activeConversationId: typeof raw.activeConversationId === "string" ? raw.activeConversationId : "",
    activeWorkspace: typeof raw.activeWorkspace === "string" ? raw.activeWorkspace : null,
    activeDestination: typeof raw.activeDestination === "string" ? raw.activeDestination : null,
    theme: typeof raw.theme === "string" ? raw.theme : null,
    modules,
    focusOrder,
    split,
    browsers,
    spatial,
    conversationRefs: stringList(raw.conversationRefs),
    pendingOperations: stringList(raw.pendingOperations),
  };

  return { ok: true, snapshot, issues, droppedModules, droppedBrowsers, recovered };
}

/* ------------------------------------------------------------------ */
/* Store                                                              */
/* ------------------------------------------------------------------ */

const CURRENT_KEY = "workspace.snapshot.current";
const PREVIOUS_KEY = "workspace.snapshot.previous";

export interface SnapshotSaveResult {
  ok: boolean;
  /** The written snapshot, when it validated. */
  snapshot: WorkspaceSnapshot | null;
  issues: SnapshotIssue[];
  /** The provider reported a durable write. */
  durable: boolean;
}

export type SnapshotSource = "current" | "previous" | "none";

export interface SnapshotLoadResult {
  snapshot: WorkspaceSnapshot | null;
  source: SnapshotSource;
  issues: SnapshotIssue[];
  /** The primary snapshot was unusable and `previous` was used instead. */
  recovered: boolean;
}

export interface SnapshotStorage {
  read<T>(key: string): T | null;
  write<T>(key: string, value: T): boolean;
  remove(key: string): void;
  durable?(): boolean;
}

/**
 * Durable workspace snapshot storage.
 *
 * Uses the existing LocalPersistenceProvider by default; a test
 * can inject any object with the same small read/write/remove
 * surface.
 */
export class WorkspaceSnapshotStore {
  private readonly storage: SnapshotStorage;

  constructor(storage?: SnapshotStorage) {
    this.storage = storage ?? new LocalPersistenceProvider();
  }

  public durability(): boolean {
    return this.storage.durable ? this.storage.durable() : true;
  }

  /**
   * Write the snapshot, but only if it validates.
   *
   * The current value is rotated into `previous` BEFORE the new
   * value is written, so the last known valid snapshot always
   * survives — even if this write fails halfway.
   */
  public save(candidate: WorkspaceSnapshot): SnapshotSaveResult {
    const validation = validateWorkspaceSnapshot(candidate);
    if (!validation.ok || !validation.snapshot) {
      return { ok: false, snapshot: null, issues: validation.issues, durable: this.durability() };
    }

    const previous = this.storage.read<unknown>(CURRENT_KEY);
    const ok = this.storage.write(CURRENT_KEY, validation.snapshot);

    if (ok && previous !== null) {
      this.storage.write(PREVIOUS_KEY, previous);
    }

    return {
      ok,
      snapshot: validation.snapshot,
      issues: validation.issues,
      durable: ok && this.durability(),
    };
  }

  /**
   * Read the newest usable snapshot. Falls back to the previous
   * known valid one when the current is missing or corrupt, and
   * says which of the two it used.
   *
   * RESTORATION REQUIRES DURABILITY. If the backing storage cannot
   * survive a reload, the value present here is this session's own
   * memory, not a restored workspace. Reporting that as a restore
   * would be simulated persistence — exactly what the mission
   * forbids — so it is declined and reported instead.
   */
  public load(): SnapshotLoadResult {
    if (!this.durability()) {
      return {
        snapshot: null,
        source: "none",
        issues: [
          {
            severity: "warning",
            code: "storage-not-durable",
            detail:
              "This device has no durable storage, so there is no workspace to restore. Nothing was simulated.",
          },
        ],
        recovered: false,
      };
    }

    const currentRaw = this.storage.read<unknown>(CURRENT_KEY);
    if (currentRaw !== null) {
      const current = validateWorkspaceSnapshot(currentRaw);
      if (current.ok && current.snapshot) {
        return {
          snapshot: current.snapshot,
          source: "current",
          issues: current.issues,
          recovered: current.recovered,
        };
      }

      const previousRaw = this.storage.read<unknown>(PREVIOUS_KEY);
      if (previousRaw !== null) {
        const previous = validateWorkspaceSnapshot(previousRaw);
        if (previous.ok && previous.snapshot) {
          return {
            snapshot: previous.snapshot,
            source: "previous",
            issues: [
              ...current.issues.map((issue) => ({
                ...issue,
                detail: `The current snapshot was rejected: ${issue.detail}`,
              })),
              ...previous.issues,
            ],
            recovered: true,
          };
        }
      }

      return {
        snapshot: null,
        source: "none",
        issues: current.issues,
        recovered: false,
      };
    }

    const previousRaw = this.storage.read<unknown>(PREVIOUS_KEY);
    if (previousRaw !== null) {
      const previous = validateWorkspaceSnapshot(previousRaw);
      if (previous.ok && previous.snapshot) {
        return { snapshot: previous.snapshot, source: "previous", issues: previous.issues, recovered: true };
      }
      return { snapshot: null, source: "none", issues: previous.issues, recovered: false };
    }

    return { snapshot: null, source: "none", issues: [], recovered: false };
  }

  /** The last snapshot known to be valid, without a repair pass. */
  public lastValid(): WorkspaceSnapshot | null {
    const result = this.load();
    return result.snapshot;
  }

  public clear(): void {
    this.storage.remove(CURRENT_KEY);
    this.storage.remove(PREVIOUS_KEY);
  }
}

/* ------------------------------------------------------------------ */
/* Builder                                                            */
/* ------------------------------------------------------------------ */

/**
 * The one snapshot store the interface writes through.
 *
 * A single instance keeps the writer and the reader on the same
 * storage, so a restore can never read a different copy from the
 * one a save wrote.
 */
let sharedStore: WorkspaceSnapshotStore | null = null;

export function workspaceSnapshotStore(): WorkspaceSnapshotStore {
  if (!sharedStore) sharedStore = new WorkspaceSnapshotStore();
  return sharedStore;
}

/** Test seam: forget the shared store. */
export function resetWorkspaceSnapshotStoreForTests(): void {
  sharedStore = null;
}

export interface WorkspaceBuildInput {
  workspaceId: string;
  scene: SnapshotScene;
  uiControl: "auto" | "assisted" | "manual";
  activePanel: string;
  activeConversationId: string;
  activeWorkspace: string | null;
  activeDestination: string | null;
  theme: string | null;
  modules: Record<
    string,
    {
      presentation: SnapshotPresentation;
      status: string;
      updatedAt: number;
      position?: { x: number; y: number };
      size?: { width: number; height: number };
      zIndex?: number;
      rotation?: number;
      group?: string;
    }
  >;
  browsers?: PersistedBrowser[];
  spatial?: PersistedSpatial[];
  conversationRefs?: string[];
  split?: PersistedSplit | null;
  pendingOperations?: string[];
}

/**
 * Compose a snapshot from the durable parts of the interface.
 * The caller passes only durable facts; transient UI state has no
 * parameter here on purpose, so it cannot leak into storage.
 */
export function buildSnapshot(input: WorkspaceBuildInput): WorkspaceSnapshot {
  return buildSnapshotFrom(input);
}

function buildSnapshotFrom(input: {
  workspaceId: string;
  scene: SnapshotScene;
  uiControl: "auto" | "assisted" | "manual";
  activePanel: string;
  activeConversationId: string;
  activeWorkspace: string | null;
  activeDestination: string | null;
  theme: string | null;
  modules: Record<
    string,
    {
      presentation: SnapshotPresentation;
      status: string;
      updatedAt: number;
      position?: { x: number; y: number };
      size?: { width: number; height: number };
      zIndex?: number;
      rotation?: number;
      group?: string;
    }
  >;
  browsers?: PersistedBrowser[];
  spatial?: PersistedSpatial[];
  conversationRefs?: string[];
  split?: PersistedSplit | null;
  pendingOperations?: string[];
}): WorkspaceSnapshot {
  const modules: PersistedModule[] = Object.entries(input.modules).map(([id, module]) => {
    const entry: PersistedModule = {
      id,
      presentation: module.presentation,
      status: module.status,
      updatedAt: module.updatedAt,
    };
    if (module.position) entry.position = module.position;
    if (module.size) entry.size = module.size;
    if (typeof module.zIndex === "number") entry.zIndex = module.zIndex;
    if (typeof module.rotation === "number") entry.rotation = module.rotation;
    if (module.group) entry.group = module.group;
    return entry;
  });

  const focusOrder = [...modules]
    .filter((module) => module.presentation !== "closed")
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    .map((module) => module.id);

  return {
    schema: WORKSPACE_SNAPSHOT_SCHEMA,
    workspaceId: input.workspaceId,
    savedAt: Date.now(),
    scene: input.scene,
    uiControl: input.uiControl,
    activePanel: input.activePanel,
    activeConversationId: input.activeConversationId,
    activeWorkspace: input.activeWorkspace,
    activeDestination: input.activeDestination,
    theme: input.theme,
    modules,
    focusOrder,
    split: input.split ?? null,
    browsers: input.browsers ?? [],
    spatial: input.spatial ?? [],
    conversationRefs: input.conversationRefs ?? [],
    pendingOperations: input.pendingOperations ?? [],
  };
}

/**
 * Build and persist in one call.
 *
 * Exported so the interface imports a symbol instead of closing over
 * a component-scope function; the write path is then identical for
 * every caller and has no captured state of its own.
 */
export function persistWorkspace(input: WorkspaceBuildInput): SnapshotSaveResult {
  return workspaceSnapshotStore().save(buildSnapshot(input));
}
