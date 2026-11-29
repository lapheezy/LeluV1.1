/**
 * ==========================================================
 * LÉLU — WORKSPACE IDENTITY CONTRACT  (H1.1 / WP-A)
 *
 * Identity before presentation.
 *
 * This file is a CONTRACT, not a registry. LÉLU already has
 * exactly one authority for each thing it can be:
 *
 *   conversation / thread  -> MultiChatStore      (chat ids)
 *   window                 -> GenesisCore.modules (module ids)
 *   project / artifact     -> StudioStore / AtelierStore
 *   environment / theme    -> WorldStore / ThemeVars
 *   spatial object         -> the Cosmos spatial id below
 *
 * Minting a second registry here would be the one thing the
 * mission forbids. So this module only:
 *
 *   1. names the kinds that exist,
 *   2. reads and writes ids in ONE parseable form,
 *   3. proves an id carries no presentation,
 *   4. describes the lightweight spatial identity.
 *
 * An id is minted once, at creation, from the entity's own
 * creation fact. It is never derived from a theme, a scene, a
 * position or a z-index, which is why changing any of those
 * cannot change who an entity is.
 * ==========================================================
 */

/** Every kind that can hold a durable identity in the workspace. */
export type WorkspaceEntityKind =
  | "conversation"
  | "thread"
  | "project"
  | "workspace"
  | "cosmos"
  | "window"
  | "browser"
  | "spatial"
  | "config";

const KINDS: readonly WorkspaceEntityKind[] = [
  "conversation",
  "thread",
  "project",
  "workspace",
  "cosmos",
  "window",
  "browser",
  "spatial",
  "config",
];

const SEPARATOR = ":";

/**
 * Tokens that describe PRESENTATION. An identity value that
 * contains one of these was derived from how something looks,
 * not from what it is, and would change under a theme switch or
 * a scene move. `stableEntityId` refuses them.
 */
const PRESENTATION_TOKENS = [
  "theme",
  "family",
  "palette",
  "scene",
  "genesisv2",
  "cosmoslight",
  "depth",
  "tilt",
  "glass",
];

export interface WorkspaceEntityRef {
  kind: WorkspaceEntityKind;
  value: string;
}

export function isWorkspaceEntityKind(value: unknown): value is WorkspaceEntityKind {
  return typeof value === "string" && (KINDS as readonly string[]).includes(value);
}

/**
 * Compose the one id form: `kind:value`.
 *
 * `value` must already exist and be non-empty. This does not
 * create an entity — it labels one the owning authority has.
 */
export function entityId(kind: WorkspaceEntityKind, value: string): string {
  if (!isWorkspaceEntityKind(kind)) throw new Error(`Unknown workspace entity kind: ${String(kind)}`);
  const trimmed = String(value ?? "").trim();
  if (!trimmed) throw new Error(`A ${kind} identity needs a non-empty value.`);
  if (trimmed.includes(SEPARATOR)) return trimmed; // already composed
  return `${kind}${SEPARATOR}${trimmed}`;
}

/**
 * Parse `kind:value`. Returns null for anything that is not a
 * well-formed identity, so a malformed id can never silently
 * become a valid one.
 */
export function parseEntityId(id: string): WorkspaceEntityRef | null {
  if (typeof id !== "string") return null;
  const at = id.indexOf(SEPARATOR);
  if (at <= 0) return null;
  const kind = id.slice(0, at);
  const value = id.slice(at + 1);
  if (!isWorkspaceEntityKind(kind)) return null;
  if (!value.trim()) return null;
  return { kind: kind as WorkspaceEntityKind, value };
}

export function entityKindOf(id: string): WorkspaceEntityKind | null {
  return parseEntityId(id)?.kind ?? null;
}

export function isEntityId(id: string): boolean {
  return parseEntityId(id) !== null;
}

/** True when a value embeds no presentation token (case-insensitive). */
export function isPresentationIndependent(value: string): boolean {
  const lower = String(value ?? "").toLowerCase();
  return !PRESENTATION_TOKENS.some((token) => lower.includes(token));
}

/**
 * Mint an identity that is guaranteed to survive a theme change,
 * a move and a re-render. Refuses presentation-derived values
 * instead of quietly accepting one.
 */
export function stableEntityId(kind: WorkspaceEntityKind, basis: string): string {
  if (!isPresentationIndependent(basis)) {
    throw new Error(
      `Refusing to mint a ${kind} identity from a presentation value ("${basis}"). ` +
        `Identity must come from the entity's creation, not from how it looks.`,
    );
  }
  return entityId(kind, basis);
}

/** A monotonic, collision-resistant basis for genuinely new entities. */
export function creationBasis(now: number = Date.now()): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${now.toString(36)}-${random}`;
}

/* ------------------------------------------------------------------ */
/* Lightweight spatial identity                                        */
/* ------------------------------------------------------------------ */

/**
 * How much Cosmos an environment has consented to.
 *
 * `lightweight` is the default: an identity, a parent and a place
 * in the tree, with no scene graph, no meshes and no render loop.
 * `full` is only ever entered by explicit workspace consent.
 */
export type SpatialTier = "lightweight" | "cosmos";

export interface SpatialIdentity {
  /** Stable `spatial:<...>` id. */
  id: string;
  kind: "cosmos" | "project" | "workspace" | "thread" | "object";
  /** Parent environment, or null for a root. */
  parentId: string | null;
  tier: SpatialTier;
}

export const SPATIAL_KINDS: readonly SpatialIdentity["kind"][] = [
  "cosmos",
  "project",
  "workspace",
  "thread",
  "object",
];

export function isSpatialKind(value: unknown): value is SpatialIdentity["kind"] {
  return typeof value === "string" && (SPATIAL_KINDS as readonly string[]).includes(value);
}

/**
 * Mint a lightweight spatial identity. Cheap by construction:
 * three strings and a tier, with no scene work of any kind.
 */
export function makeSpatialIdentity(
  kind: SpatialIdentity["kind"],
  basis: string,
  parentId: string | null = null,
  tier: SpatialTier = "lightweight",
): SpatialIdentity {
  if (!isSpatialKind(kind)) throw new Error(`Unknown spatial kind: ${String(kind)}`);
  return {
    id: stableEntityId("spatial", `${kind}.${basis}`),
    kind,
    parentId: parentId === null ? null : String(parentId),
    tier,
  };
}

export interface SpatialTree {
  roots: SpatialIdentity[];
  /** Parent id -> its direct children. */
  childrenOf: Map<string, SpatialIdentity[]>;
  /** Entries whose parentId is not present in the set. */
  orphans: SpatialIdentity[];
  /** Ids that are their own ancestor (a malformed cycle). */
  cycles: string[];
}

/**
 * Build the parent-child view without rendering anything.
 * Orphans and cycles are REPORTED, never silently reparented.
 */
export function buildSpatialTree(entries: readonly SpatialIdentity[]): SpatialTree {
  const byId = new Map<string, SpatialIdentity>();
  for (const entry of entries) byId.set(entry.id, entry);

  const roots: SpatialIdentity[] = [];
  const orphans: SpatialIdentity[] = [];
  const childrenOf = new Map<string, SpatialIdentity[]>();
  const cycles: string[] = [];

  for (const entry of entries) {
    if (entry.parentId === null) {
      roots.push(entry);
      continue;
    }
    if (!byId.has(entry.parentId)) {
      orphans.push(entry);
      continue;
    }
    const list = childrenOf.get(entry.parentId) ?? [];
    list.push(entry);
    childrenOf.set(entry.parentId, list);
  }

  for (const entry of entries) {
    const seen = new Set<string>();
    let cursor: string | null = entry.parentId;
    while (cursor !== null) {
      if (cursor === entry.id || seen.has(cursor)) {
        cycles.push(entry.id);
        break;
      }
      seen.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }

  return { roots, childrenOf, orphans, cycles };
}

/** Every descendant of an environment, depth-first, cycle-safe. */
export function descendantsOf(tree: SpatialTree, id: string): SpatialIdentity[] {
  const out: SpatialIdentity[] = [];
  const seen = new Set<string>([id]);
  const walk = (parent: string) => {
    for (const child of tree.childrenOf.get(parent) ?? []) {
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      out.push(child);
      walk(child.id);
    }
  };
  walk(id);
  return out;
}
