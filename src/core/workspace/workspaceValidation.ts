/**
 * ==========================================================
 * LÉLU — WORKSPACE VALIDATION
 *
 * Mission 44.6 recorded two failures of the same kind:
 *
 *   - `WorkspaceStewardStore.setStage()` accepted ANY string at runtime.
 *     The TypeScript union is erased, so a caller (a model-driven UI
 *     action, a stale build, a crafted payload) could write
 *     `stage: "cinema"` and it was stored.
 *   - `load()` then filtered unknown stages out with
 *     `filter(([, s]) => STAGE_MODES.includes(...))`. The value was
 *     dropped in silence: no error, no record, no way to tell "the
 *     person never chose a stage" from "their choice was thrown away".
 *
 * The fix belongs at the boundary, not at the reader:
 *
 *   WRITE   refuse a value that is not a stage, and say why.
 *   READ    accept what is valid, MIGRATE what is old, QUARANTINE what is
 *           invalid with its reason, and report all three.
 *
 * The stage list is not duplicated here. `STAGE_MODES` and
 * `STEWARD_MODES` are imported from the one module that defines them, so a
 * stage added there is immediately valid here and nowhere needs editing.
 *
 * FORWARD COMPATIBILITY
 *
 * Unknown top-level fields are carried through untouched (`extras`). A
 * newer build's field must survive an older build editing the same
 * snapshot — dropping it would be this mission's bug in the other
 * direction. An unknown VERSION, which cannot be interpreted safely, is
 * refused and preserved rather than guessed at.
 * ==========================================================
 */

import { STAGE_MODES, STEWARD_MODES, type StageMode, type StewardMode } from "../interface/WorkspaceSteward";
import KvStore from "../storage/KvStore";

export const WORKSPACE_SCHEMA_VERSION = 2;

/** Where rejected workspace values are kept so they can be inspected later. */
export const WORKSPACE_QUARANTINE_KEY = "lelu.workspace.quarantine.v1";

interface QuarantineEntry {
  at: number;
  source: string;
  path: string;
  code: WorkspaceIssueCode;
  detail: string;
  value: unknown;
}

/**
 * Persist rejected values with their reason.
 *
 * A quarantine is the difference between "we refused this" and "it is gone".
 * Best-effort by design: if storage is blocked the rejection is still reported
 * to the caller, and quarantine must never break the boot that is trying to
 * recover from it.
 */
export function quarantineWorkspaceValues(
  source: string,
  issues: WorkspaceIssue[],
  values: unknown[],
  limit = 20,
): boolean {
  if (values.length === 0) return true;
  try {
    const store = KvStore.getInstance();
    const existing = store.get<QuarantineEntry[]>(WORKSPACE_QUARANTINE_KEY) ?? [];
    const entries: QuarantineEntry[] = values.map((value, index) => {
      const issue = issues[Math.min(index, Math.max(0, issues.length - 1))];
      return {
        at: Date.now(),
        source,
        path: issue?.path ?? "",
        code: issue?.code ?? "invalid-shape",
        detail: issue?.detail ?? "A stored value was rejected.",
        value,
      };
    });
    return store.set(WORKSPACE_QUARANTINE_KEY, [...existing, ...entries].slice(-limit));
  } catch {
    return false;
  }
}

/**
 * Cosmos objects quarantined for their geometry that today's rules accept.
 *
 * They were refused by a rule that was wrong, so they are given back. The
 * latest copy of each id wins, and an object that is still broken stays put.
 */
export function wronglyQuarantinedCosmosObjects<T extends object>(source: "cosmos.objects" | "cosmos.trash", present: ReadonlySet<string>): T[] {
  const found = new Map<string, T>();
  for (const entry of KvStore.getInstance().get<QuarantineEntry[]>(WORKSPACE_QUARANTINE_KEY) ?? []) {
    if (entry.source !== source || entry.code !== "invalid-geometry" || !isRecord(entry.value)) continue;
    const id = entry.value.id;
    if (typeof id !== "string" || present.has(id)) continue;
    // Validated as a copy: checking one object alone would clear its parent link.
    if (validateCosmosObjects([{ ...entry.value }]).valid.length === 1) found.set(id, entry.value as T);
  }
  return [...found.values()];
}

/** Take objects out of quarantine, once they are safely stored where they belong. */
export function releaseCosmosObjects(ids: ReadonlySet<string>): void {
  const store = KvStore.getInstance();
  const existing = store.get<QuarantineEntry[]>(WORKSPACE_QUARANTINE_KEY) ?? [];
  store.set(
    WORKSPACE_QUARANTINE_KEY,
    existing.filter((entry) => !(entry.source.startsWith("cosmos.") && entry.code === "invalid-geometry" && isRecord(entry.value) && ids.has(String(entry.value.id)))),
  );
}

export type WorkspaceIssueCode =
  | "invalid-shape"
  | "unsupported-version"
  | "migrated"
  | "invalid-mode"
  | "invalid-focus"
  | "unknown-stage"
  | "invalid-stage-key"
  | "invalid-need"
  | "invalid-object"
  | "invalid-geometry"
  | "dangling-parent"
  | "parent-cycle"
  | "duplicate-id";

export interface WorkspaceIssue {
  /** Where in the stored value the problem is, e.g. `stages.conv-3`. */
  path: string;
  code: WorkspaceIssueCode;
  detail: string;
}

export interface WorkspaceValidationResult<T> {
  status: "valid" | "migrated" | "repaired" | "rejected";
  data: T | null;
  issues: WorkspaceIssue[];
  /** Values that were not usable. The caller is expected to persist these. */
  quarantined: unknown[];
}

export interface ValidatedStewardSnapshot {
  version: number;
  mode: StewardMode;
  focusId: string | null;
  focusIds: string[];
  stages: Record<string, StageMode>;
  needs: Record<string, number>;
  /** Fields this build does not know, preserved for a build that does. */
  extras: Record<string, unknown>;
  issues: WorkspaceIssue[];
}

const STEWARD_KEYS = new Set(["version", "mode", "focusId", "focusIds", "stages", "needs"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Is this exactly a stage this build can render? */
export function isValidStage(value: unknown): value is StageMode {
  return typeof value === "string" && (STAGE_MODES as readonly string[]).includes(value);
}

export function isValidStewardMode(value: unknown): value is StewardMode {
  return typeof value === "string" && (STEWARD_MODES as readonly string[]).includes(value);
}

/**
 * Validate a stage selection before it is written.
 *
 * Returns the reason on refusal so the caller can tell the person (or the
 * model) what was wrong, instead of silently keeping the old stage.
 */
export function validateStageSelection(stage: unknown): { ok: true; stage: StageMode } | { ok: false; reason: string } {
  if (isValidStage(stage)) return { ok: true, stage };
  const shown = typeof stage === "string" ? `"${stage.slice(0, 40)}"` : typeof stage;
  return {
    ok: false,
    reason: `${shown} is not a workspace stage. Valid stages: ${STAGE_MODES.join(", ")}.`,
  };
}

/**
 * Validate and repair a stored steward snapshot.
 *
 * A repair is not a silent edit: every changed field produces an issue, and
 * every rejected value is returned in `quarantined`.
 */
export function validateStewardSnapshot(raw: unknown): WorkspaceValidationResult<ValidatedStewardSnapshot> {
  if (!isRecord(raw)) {
    return {
      status: "rejected",
      data: null,
      issues: [{ path: "", code: "invalid-shape", detail: "The stored workspace state is not an object." }],
      quarantined: raw === null || raw === undefined ? [] : [raw],
    };
  }

  const issues: WorkspaceIssue[] = [];
  const quarantined: unknown[] = [];
  const declared = typeof raw.version === "number" ? raw.version : 1;

  if (typeof raw.version === "number" && raw.version > WORKSPACE_SCHEMA_VERSION) {
    return {
      status: "rejected",
      data: null,
      issues: [
        {
          path: "version",
          code: "unsupported-version",
          detail: `Stored workspace version ${raw.version} is newer than this build supports (${WORKSPACE_SCHEMA_VERSION}). It was preserved, not rewritten.`,
        },
      ],
      quarantined: [raw],
    };
  }

  if (declared < WORKSPACE_SCHEMA_VERSION) {
    issues.push({
      path: "version",
      code: "migrated",
      detail: `Migrated the workspace state from version ${declared} to ${WORKSPACE_SCHEMA_VERSION}.`,
    });
  }

  let mode: StewardMode = "auto";
  if (raw.mode !== undefined) {
    if (isValidStewardMode(raw.mode)) {
      mode = raw.mode;
    } else {
      issues.push({
        path: "mode",
        code: "invalid-mode",
        detail: `Unknown steward mode ${JSON.stringify(raw.mode)}; using "auto".`,
      });
      quarantined.push({ mode: raw.mode });
    }
  }

  let focusId: string | null = null;
  if (raw.focusId !== undefined && raw.focusId !== null) {
    if (typeof raw.focusId === "string" && raw.focusId.trim()) {
      focusId = raw.focusId;
    } else {
      issues.push({
        path: "focusId",
        code: "invalid-focus",
        detail: "The focused window id was not a non-empty string; it was cleared.",
      });
      quarantined.push({ focusId: raw.focusId });
    }
  }

  const focusIds: string[] = [];
  if (raw.focusIds !== undefined) {
    if (Array.isArray(raw.focusIds)) {
      for (const [index, id] of raw.focusIds.entries()) {
        if (typeof id === "string" && id.trim()) {
          if (!focusIds.includes(id)) focusIds.push(id);
        } else {
          issues.push({
            path: `focusIds.${index}`,
            code: "invalid-focus",
            detail: "A focused window id was not a non-empty string; it was dropped.",
          });
          quarantined.push({ focusIds: id });
        }
      }
      if (focusIds.length > 6) {
        issues.push({ path: "focusIds", code: "invalid-focus", detail: "More than six focused windows; extra entries were dropped." });
        quarantined.push({ focusIds: focusIds.slice(6) });
        focusIds.length = 6;
      }
    } else {
      issues.push({ path: "focusIds", code: "invalid-focus", detail: "focusIds was not an array; it was treated as empty." });
      quarantined.push({ focusIds: raw.focusIds });
    }
  }

  const stages: Record<string, StageMode> = {};
  if (raw.stages !== undefined) {
    if (isRecord(raw.stages)) {
      for (const [conversationId, stage] of Object.entries(raw.stages)) {
        if (!conversationId.trim()) {
          issues.push({
            path: `stages.${conversationId}`,
            code: "invalid-stage-key",
            detail: "A stage was stored for an empty conversation id; it was dropped.",
          });
          quarantined.push({ [conversationId]: stage });
          continue;
        }
        if (isValidStage(stage)) {
          stages[conversationId] = stage;
          continue;
        }
        // This is the 44.6 failure: a stored stage no build can render. It is
        // not applied, and it is not lost either — the exact value is returned
        // for quarantine and the reason is reported.
        issues.push({
          path: `stages.${conversationId}`,
          code: "unknown-stage",
          detail: `Unknown stage ${JSON.stringify(stage)} for conversation ${conversationId}; the conversation keeps its default stage.`,
        });
        quarantined.push({ conversationId, stage });
      }
    } else {
      issues.push({ path: "stages", code: "invalid-shape", detail: "stages was not an object; it was treated as empty." });
      quarantined.push({ stages: raw.stages });
    }
  }

  const needs: Record<string, number> = {};
  if (raw.needs !== undefined) {
    if (isRecord(raw.needs)) {
      for (const [moduleId, width] of Object.entries(raw.needs)) {
        if (typeof width === "number" && Number.isFinite(width) && width > 0) {
          needs[moduleId] = width;
        } else {
          issues.push({
            path: `needs.${moduleId}`,
            code: "invalid-need",
            detail: `A measured width for ${moduleId} was not a finite positive number; it was dropped.`,
          });
          quarantined.push({ moduleId, width });
        }
      }
    } else {
      issues.push({ path: "needs", code: "invalid-shape", detail: "needs was not an object; it was treated as empty." });
    }
  }

  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!STEWARD_KEYS.has(key)) extras[key] = value;
  }

  const repaired = issues.some((issue) => issue.code !== "migrated");
  return {
    status: issues.some((issue) => issue.code === "migrated") ? "migrated" : repaired ? "repaired" : "valid",
    data: { version: WORKSPACE_SCHEMA_VERSION, mode, focusId, focusIds, stages, needs, extras, issues },
    issues,
    quarantined,
  };
}

/* ------------------------------ Cosmos objects ----------------------------- */

export interface CosmosValidationResult<T> {
  /** Objects safe to restore. */
  valid: T[];
  /** Objects that could not be trusted, with why. Bytes are preserved by the caller. */
  rejected: Array<{ object: unknown; reason: string }>;
  issues: WorkspaceIssue[];
  /** Parent links cleared because the parent was missing or cyclic. */
  repairedParents: number;
}

function finiteVector(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((component) => typeof component === "number" && Number.isFinite(component))
  );
}

/**
 * Validate cosmos objects before they enter the live scene.
 *
 * The old loader did `if (!object?.id || !object.scene?.objects) continue;`
 * — a silently dropped object, and no check at all on geometry or on the
 * parent it names. An object whose parent was deleted (or which names
 * itself, directly or through a chain) is unreachable in the scene graph and
 * can hang a traversal.
 *
 * Rejected objects are returned WITH their bytes so the caller can keep them
 * recoverable; a dangling or cyclic parent is repaired (link cleared) and
 * counted, because the object itself is still good.
 */
export function validateCosmosObjects<T extends object>(raw: unknown): CosmosValidationResult<T> {
  const issues: WorkspaceIssue[] = [];
  const rejected: Array<{ object: unknown; reason: string }> = [];
  if (!Array.isArray(raw)) {
    return {
      valid: [],
      rejected: [],
      issues: [{ path: "objects", code: "invalid-shape", detail: "The object list was not an array." }],
      repairedParents: 0,
    };
  }

  const candidates = new Map<string, T>();
  for (const [index, value] of raw.entries()) {
    if (!isRecord(value)) {
      rejected.push({ object: value, reason: `Object at index ${index} is not an object.` });
      issues.push({ path: `objects.${index}`, code: "invalid-object", detail: "Not an object; quarantined." });
      continue;
    }
    const id = value.id;
    if (typeof id !== "string" || !id.trim()) {
      rejected.push({ object: value, reason: `Object at index ${index} has no usable id.` });
      issues.push({ path: `objects.${index}`, code: "invalid-object", detail: "No usable id; quarantined." });
      continue;
    }
    if (candidates.has(id)) {
      rejected.push({ object: value, reason: `Duplicate object id ${id}.` });
      issues.push({ path: `objects.${index}`, code: "duplicate-id", detail: `Duplicate id ${id}; the later copy was quarantined.` });
      continue;
    }
    const scene = value.scene;
    if (!isRecord(scene) || !Array.isArray(scene.objects)) {
      rejected.push({ object: value, reason: `Object ${id} has no scene parts.` });
      issues.push({ path: `objects.${index}`, code: "invalid-object", detail: `Object ${id} has no scene; quarantined.` });
      continue;
    }
    const frame = isRecord(value.frame) ? value.frame : null;
    const geometryOk =
      (!frame || (finiteVector(frame.position) && finiteVector(frame.rotation))) &&
      scene.objects.every((part) => {
        if (!isRecord(part)) return false;
        // A size is named by its shape: a box has width/height/depth, a sphere a
        // radius. This used to demand x/y/z, which almost no part has, so nearly
        // every object made in the Cosmos was quarantined on the next reload.
        // What matters is that no dimension is broken (JSON stores NaN as null).
        const sizeOk =
          !isRecord(part.size) ||
          Object.values(part.size).every((value) => value !== null && (typeof value !== "number" || Number.isFinite(value)));
        return sizeOk && (!("position" in part) || finiteVector(part.position));
      });
    if (!geometryOk) {
      rejected.push({ object: value, reason: `Object ${id} has non-finite geometry.` });
      issues.push({
        path: `objects.${index}`,
        code: "invalid-geometry",
        detail: `Object ${id} has non-finite geometry; quarantined rather than placed at NaN.`,
      });
      continue;
    }
    candidates.set(id, value as T);
  }

  // Parent links: a parent must exist, and following the chain must terminate.
  let repairedParents = 0;
  const fields = (value: T): Record<string, unknown> => value as unknown as Record<string, unknown>;
  for (const [id, object] of candidates) {
    const record = fields(object);
    const parent = record.parent;
    if (typeof parent === "string" && parent.length > 0 && !candidates.has(parent)) {
      record.parent = null;
      repairedParents += 1;
      issues.push({
        path: `objects.${id}.parent`,
        code: "dangling-parent",
        detail: `Object ${id} named a missing parent ${parent}; the link was cleared and the object kept.`,
      });
    }
    const seen = new Set<string>([id]);
    let cursor: unknown = record.parent;
    while (typeof cursor === "string" && cursor.length > 0) {
      if (seen.has(cursor)) {
        record.parent = null;
        repairedParents += 1;
        issues.push({
          path: `objects.${id}.parent`,
          code: "parent-cycle",
          detail: `Object ${id} was part of a parent cycle; its parent link was cleared.`,
        });
        break;
      }
      seen.add(cursor);
      const next = candidates.get(cursor);
      cursor = next ? fields(next).parent : null;
    }
  }

  return { valid: [...candidates.values()], rejected, issues, repairedParents };
}
