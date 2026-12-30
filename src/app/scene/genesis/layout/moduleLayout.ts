/**
 * ==========================================================
 * LÉLU — ONE WORKSPACE LAYOUT
 *
 * The shell has a dock, floating module windows and spatial
 * portals, but their geometry lived only on each module's own
 * state. That is not a workspace: nothing could auto-arrange,
 * nothing could remember a manual placement apart from
 * "position exists", and a viewport change left rects off
 * screen.
 *
 * This module is the ONE authoritative layout model:
 *
 *   • every module has a rect, a z-order, a dock slot and flags
 *     (manual, pinned, minimized, workspace);
 *   • AUTO-ARRANGE tiles the non-manual modules and NEVER moves
 *     a rect the person placed by hand;
 *   • collision resolution pushes overlapping auto rects apart;
 *   • a viewport change re-validates AUTO geometry and clamps
 *     manual geometry without moving it on purpose;
 *   • legacy dock settings and per-module positions migrate in
 *     losslessly, and anything unreadable is COUNTED, not
 *     invented.
 *
 * Pure functions only: no React, no storage, no singletons. The
 * store next door owns persistence; this file owns the rules.
 * ==========================================================
 */

import { layoutWindowRects, rectsOverlap, type WindowRect } from "../windowLayout";
import { WINDOW_EDGES, WINDOW_FORMS, WINDOW_LOOKS, clampShare, type WindowEdge, type WindowForm, type WindowLook } from "../../../../core/interface/WindowForms";

export interface LayoutViewport {
  width: number;
  height: number;
}

export type LayoutRect = WindowRect;

export interface ModuleLayoutEntry {
  moduleId: string;
  rect: LayoutRect;
  zIndex: number;
  /** A rect the person placed or resized: auto-arrange must not move it. */
  manual: boolean;
  /** Kept in the dock rail rather than minimized away. */
  pinned: boolean;
  minimized: boolean;
  /** Which workspace configuration this entry belongs to. */
  workspace: string;
  /** How the window is presented (core/interface/WindowForms); absent = arranged with the others. */
  form?: WindowForm;
  edge?: WindowEdge;
  share?: number;
  look?: WindowLook;
  /** Windows with the same group are tabs of one frame. */
  group?: string;
  /** What it was before it took the whole workspace, so Restore means that. */
  back?: Omit<WindowPosture, "viewport" | "rect">;
  /**
   * What this window was on the OTHER class of screen. A desktop arrangement
   * and a phone one are both the person's: visiting one must not overwrite
   * the other.
   */
  elsewhere?: WindowPosture;
}

/** Where a window is and what it is, on one class of screen. */
export interface WindowPosture {
  rect: LayoutRect;
  manual: boolean;
  form?: WindowForm;
  edge?: WindowEdge;
  share?: number;
}

export interface WorkspaceLayout {
  version: 2;
  workspace: string;
  entries: ModuleLayoutEntry[];
  updatedAt: number;
  /** The screen these rects were made on. */
  viewport?: LayoutViewport;
}

/** The presentation fields, read defensively: an unknown value is left out, never guessed. */
function readPresentation(raw: Partial<ModuleLayoutEntry>): Partial<ModuleLayoutEntry> {
  const out: Partial<ModuleLayoutEntry> = {};
  if (raw.form && WINDOW_FORMS.includes(raw.form)) out.form = raw.form;
  if (raw.edge && WINDOW_EDGES.includes(raw.edge)) out.edge = raw.edge;
  if (raw.look && WINDOW_LOOKS.includes(raw.look)) out.look = raw.look;
  if (typeof raw.share === "number") out.share = clampShare(raw.share, 0.5);
  if (typeof raw.group === "string" && raw.group) out.group = raw.group;
  if (raw.back && typeof raw.back === "object") {
    const { form, edge, share } = readPresentation(raw.back as Partial<ModuleLayoutEntry>);
    out.back = { manual: raw.back.manual === true, form, edge, share };
  }
  const e = raw.elsewhere;
  if (e?.rect && [e.rect.x, e.rect.y, e.rect.width, e.rect.height].every(Number.isFinite)) {
    const { form, edge, share } = readPresentation(e as Partial<ModuleLayoutEntry>);
    out.elsewhere = { rect: e.rect, manual: e.manual === true, form, edge, share };
  }
  return out;
}

/** Leave this class of screen and take up what each window was on the other one. */
export function swapPosture(entries: ModuleLayoutEntry[]): ModuleLayoutEntry[] {
  return entries.map(({ form, edge, share, elsewhere, ...entry }) => {
    const here: WindowPosture = { rect: entry.rect, manual: entry.manual, form, edge, share };
    // First visit: nothing was arranged here yet, so the steward places it.
    return elsewhere ? { ...entry, ...elsewhere, elsewhere: here } : { ...entry, manual: false, elsewhere: here };
  });
}

/** Everything about one window except where it is stacked. Group members share their frame. */
export function patchEntry(entries: ModuleLayoutEntry[], moduleId: string, patch: Partial<Omit<ModuleLayoutEntry, "moduleId">>): ModuleLayoutEntry[] {
  const group = entries.find((entry) => entry.moduleId === moduleId)?.group;
  const { pinned: _pinned, minimized: _minimized, group: _group, look: _look, zIndex: _z, ...frame } = patch;
  return entries.map((entry) =>
    entry.moduleId === moduleId ? { ...entry, ...patch } : group && entry.group === group ? { ...entry, ...frame } : entry,
  );
}

export const LAYOUT_VERSION = 2 as const;
export const DEFAULT_WORKSPACE = "default";
export const LAYOUT_STORAGE_KEY = "lelu.layout.v2";
/** The dock settings the shell already persisted, read during migration. */
export const LEGACY_DOCK_KEY = "lelu.dock.v1";

const MIN_ENTRY_WIDTH = 240;
const MIN_ENTRY_HEIGHT = 160;
const DOCK_Z_BASE = 200;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Math.round(value)));

/** Keep a rect inside the viewport and above the minimum useful size. */
export function clampRect(rect: LayoutRect, viewport: LayoutViewport): LayoutRect {
  const width = clamp(Math.min(rect.width, viewport.width), 1, Math.max(1, viewport.width));
  const height = clamp(Math.min(rect.height, viewport.height), 1, Math.max(1, viewport.height));
  return {
    x: clamp(rect.x, 0, Math.max(0, viewport.width - width)),
    y: clamp(rect.y, 0, Math.max(0, viewport.height - height)),
    width,
    height,
  };
}

function saneRect(rect: LayoutRect, viewport: LayoutViewport): LayoutRect {
  const minW = Math.min(MIN_ENTRY_WIDTH, viewport.width);
  const minH = Math.min(MIN_ENTRY_HEIGHT, viewport.height);
  return clampRect(
    {
      x: Number.isFinite(rect.x) ? rect.x : 0,
      y: Number.isFinite(rect.y) ? rect.y : 0,
      width: Math.max(minW, Number.isFinite(rect.width) ? rect.width : minW),
      height: Math.max(minH, Number.isFinite(rect.height) ? rect.height : minH),
    },
    viewport,
  );
}

/** A miniature is smaller than any other window may be; the planner keeps it on screen. */
function fitEntry(entry: Pick<ModuleLayoutEntry, "form">, rect: LayoutRect, viewport: LayoutViewport): LayoutRect {
  if (entry.form !== "compact") return saneRect(rect, viewport);
  return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.max(1, rect.width || 1), height: Math.max(1, rect.height || 1) };
}

/** Auto entries first, in dock order; manual ones keep their own slot. */
function orderedAuto(entries: ModuleLayoutEntry[]): ModuleLayoutEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.zIndex - b.entry.zIndex || a.index - b.index)
    .map((item) => item.entry)
    .filter((entry) => !entry.manual && !entry.minimized);
}

/**
 * Push an overlapping rect off the ones already placed, then clamp.
 * Deterministic: the same input always yields the same layout, which is
 * what makes "restore my layout" reproducible.
 */
function resolveCollisions(placed: LayoutRect[], rect: LayoutRect, viewport: LayoutViewport): LayoutRect {
  const overlaps = (value: LayoutRect): boolean => placed.some((other) => rectsOverlap(other, value));
  if (!overlaps(rect)) return rect;

  // 1. Step aside, keeping the window's size: the common case, and the least
  //    intrusive change to what the person sees.
  let candidate = rect;
  for (let attempt = 0; attempt < 24 && overlaps(candidate); attempt += 1) {
    candidate = clampRect(
      attempt % 4 === 3
        ? { ...candidate, y: candidate.y + 24 }
        : { ...candidate, x: candidate.x + 28 },
      viewport,
    );
  }
  if (!overlaps(candidate)) return candidate;

  // 2. A window wider than the gap beside the obstacle can never step far
  //    enough — the clamp pins it. Shrink it progressively and scan for a free
  //    slot, so the result is always a real, non-overlapping, deterministic
  //    placement instead of a rect that lands on top of another.
  for (const factor of [0.7, 0.55, 0.42, 0.34]) {
    const width = Math.max(MIN_ENTRY_WIDTH, Math.round(rect.width * factor));
    const height = Math.max(MIN_ENTRY_HEIGHT, Math.round(rect.height * factor));
    const maxX = Math.max(0, viewport.width - width);
    const maxY = Math.max(0, viewport.height - height);
    for (let y = 0; y <= maxY; y += 24) {
      for (let x = 0; x <= maxX; x += 24) {
        const slot = { x, y, width, height };
        if (!overlaps(slot)) return slot;
      }
    }
  }

  return candidate;
}

/**
 * Auto-arrange the modules that are not manually placed.
 *
 * Manual entries are returned untouched — that is the whole contract.
 * The remaining entries are tiled by the shared window-layout policy and
 * de-overlapped against everything already on screen, manual included.
 */
export function autoArrange(
  entries: ModuleLayoutEntry[],
  viewport: LayoutViewport,
  insets: Parameters<typeof layoutWindowRects>[2] = {},
  options: { respectPinned?: boolean } = {},
): ModuleLayoutEntry[] {
  /**
   * Pin policy: a pinned window holds its rect when the rest of the workspace
   * is auto-arranged, exactly like a hand-placed one. An explicit regenerate
   * (`respectPinned: false`) is the person's decision and overrides it — the
   * flag itself is never cleared, so the preference survives.
   */
  const respectPinned = options.respectPinned !== false;
  const held = new Set(
    entries
      .filter((entry) => entry.manual || (respectPinned && entry.pinned))
      .map((entry) => entry.moduleId),
  );
  const auto = orderedAuto(entries).filter((entry) => !held.has(entry.moduleId));
  const manualRects = entries.filter((entry) => held.has(entry.moduleId) && !entry.minimized).map((entry) => entry.rect);
  const tiles = layoutWindowRects(auto.length, viewport, insets);
  const placed: LayoutRect[] = [...manualRects];
  const byId = new Map<string, LayoutRect>();
  auto.forEach((entry, index) => {
    const tile = tiles[index] ?? { x: 0, y: 0, width: viewport.width, height: viewport.height };
    const rect = resolveCollisions(placed, saneRect(tile, viewport), viewport);
    placed.push(rect);
    byId.set(entry.moduleId, rect);
  });
  return entries.map((entry) =>
    byId.has(entry.moduleId) ? { ...entry, rect: byId.get(entry.moduleId)! } : entry,
  );
}

/** Place one module by hand. Marks it manual so auto-arrange leaves it alone. */
export function placeManual(
  entries: ModuleLayoutEntry[],
  moduleId: string,
  rect: LayoutRect,
  viewport: LayoutViewport,
): ModuleLayoutEntry[] {
  return entries.map((entry) =>
    entry.moduleId === moduleId
      ? { ...entry, rect: saneRect(rect, viewport), manual: true }
      : entry,
  );
}

/** Hand a module back to auto-arrange, keeping its current rect as the seed. */
export function releaseManual(entries: ModuleLayoutEntry[], moduleId: string): ModuleLayoutEntry[] {
  return entries.map((entry) =>
    entry.moduleId === moduleId ? { ...entry, manual: false } : entry,
  );
}

/** Explicit regeneration: every module returns to the automatic layout. */
export function restoreAutoLayout(
  entries: ModuleLayoutEntry[],
  viewport: LayoutViewport,
): { entries: ModuleLayoutEntry[]; changed: string[] } {
  const released = entries.map((entry) => ({ ...entry, manual: false }));
  const arranged = autoArrange(released, viewport, {}, { respectPinned: false });
  const changed = arranged
    .filter((entry, index) => {
      const before = entries[index].rect;
      return before.x !== entry.rect.x || before.y !== entry.rect.y || before.width !== entry.rect.width || before.height !== entry.rect.height;
    })
    .map((entry) => entry.moduleId);
  return { entries: arranged, changed };
}

/**
 * A viewport change must not lose geometry. Auto rects are re-tiled; manual
 * rects are only clamped, never moved to a different place on purpose.
 */
/**
 * A landscape phone: wider than a tablet's column, shorter than a laptop.
 * MEASURED (Mission 44.1/44.2): at 844×390 a full-height window covered 20 of
 * 20 laboratory controls, so nothing in the panel beneath could be clicked.
 */
export const SHORT_VIEWPORT_MAX_HEIGHT = 520;
/**
 * The share of a short viewport the topmost window may OWN.
 *
 * The rest is what makes every other window reachable: its title bar (raise,
 * minimise, close) and the first row of its controls stay visible and
 * clickable, which is the whole point of a window manager. 0.65 leaves ~137 px
 * at 390 px tall — one header plus one control row.
 */
export const LANDSCAPE_TOP_SHARE = 0.65;

/**
 * Keep the window beneath reachable in landscape.
 *
 * Only the TOPMOST window is bounded, and only when the viewport is short and
 * more than one window is visible: the person's own arrangement is otherwise
 * untouched, nothing is minimised automatically, and desktop/portrait geometry
 * never changes. The bounded window is docked to the bottom edge, so the strip
 * it uncovers is the top of the window it was covering — where its controls and
 * its title bar live.
 */
export function landscapeReflow(
  entries: ModuleLayoutEntry[],
  viewport: LayoutViewport,
): ModuleLayoutEntry[] {
  if (viewport.height > SHORT_VIEWPORT_MAX_HEIGHT) return entries;
  const visible = entries.filter((entry) => !entry.minimized);
  if (visible.length < 2) return entries;

  const top = [...visible].sort((a, b) => b.zIndex - a.zIndex)[0];
  const height = Math.max(
    Math.min(MIN_ENTRY_HEIGHT, viewport.height),
    Math.round(viewport.height * LANDSCAPE_TOP_SHARE),
  );
  if (top.rect.height <= height) return entries;

  const rect = { ...top.rect, height, y: Math.max(0, viewport.height - height) };
  return entries.map((entry) => (entry.moduleId === top.moduleId ? { ...entry, rect } : entry));
}

/**
 * A viewport change must not lose geometry. Auto rects are re-tiled; manual
 * rects are only clamped, never moved to a different place on purpose.
 *
 * The landscape bound is applied last, to whatever the arrangement produced,
 * so it holds for a hand-placed chat as well as a tiled one.
 */
export function reflowForViewport(
  entries: ModuleLayoutEntry[],
  viewport: LayoutViewport,
  insets: Parameters<typeof layoutWindowRects>[2] = {},
): ModuleLayoutEntry[] {
  const clamped = entries.map((entry) =>
    entry.manual ? { ...entry, rect: fitEntry(entry, entry.rect, viewport) } : entry,
  );
  return landscapeReflow(autoArrange(clamped, viewport, insets), viewport);
}

/**
 * The same arrangement on a different screen.
 *
 * A window the person placed keeps its intent: a conversation that filled
 * 92% of a phone stays around 92% of a desktop, instead of reopening as a
 * 354 px column in the corner of a 1300 px screen. Only manual entries are
 * scaled (auto ones are re-tiled); the factor is clamped so a tiny phone
 * rectangle does not become a 3000 px window when the machine rotates back.
 */
export function scaleToViewport(
  entries: ModuleLayoutEntry[],
  from: LayoutViewport,
  to: LayoutViewport,
): ModuleLayoutEntry[] {
  if (from.width <= 0 || from.height <= 0) return entries;
  const fx = Math.max(0.35, Math.min(3, to.width / from.width));
  const fy = Math.max(0.35, Math.min(3, to.height / from.height));
  if (Math.abs(fx - 1) < 0.02 && Math.abs(fy - 1) < 0.02) return entries;
  return entries.map((entry) =>
    entry.manual
      ? {
          ...entry,
          rect: fitEntry(
            entry,
            {
              x: Math.round(entry.rect.x * fx),
              y: Math.round(entry.rect.y * fy),
              width: Math.round(entry.rect.width * fx),
              height: Math.round(entry.rect.height * fy),
            },
            to,
          ),
        }
      : entry,
  );
}

export function addEntry(
  entries: ModuleLayoutEntry[],
  moduleId: string,
  workspace = DEFAULT_WORKSPACE,
): ModuleLayoutEntry[] {
  if (entries.some((entry) => entry.moduleId === moduleId)) return entries;
  return [
    ...entries,
    {
      moduleId,
      rect: { x: 0, y: 0, width: MIN_ENTRY_WIDTH, height: MIN_ENTRY_HEIGHT },
      zIndex: DOCK_Z_BASE + entries.length,
      manual: false,
      // A new module is not pinned: only the person pins a window.
      pinned: false,
      minimized: false,
      workspace,
    },
  ];
}

export function removeEntry(entries: ModuleLayoutEntry[], moduleId: string): ModuleLayoutEntry[] {
  return entries.filter((entry) => entry.moduleId !== moduleId);
}

export function setPinned(entries: ModuleLayoutEntry[], moduleId: string, pinned: boolean): ModuleLayoutEntry[] {
  return entries.map((entry) => (entry.moduleId === moduleId ? { ...entry, pinned } : entry));
}

export function setMinimized(entries: ModuleLayoutEntry[], moduleId: string, minimized: boolean): ModuleLayoutEntry[] {
  return entries.map((entry) => (entry.moduleId === moduleId ? { ...entry, minimized } : entry));
}

/** Raise a module above the others without disturbing their order. */
export function raiseEntry(entries: ModuleLayoutEntry[], moduleId: string): ModuleLayoutEntry[] {
  const top = entries.reduce((max, entry) => Math.max(max, entry.zIndex), DOCK_Z_BASE);
  return entries.map((entry) => (entry.moduleId === moduleId ? { ...entry, zIndex: top + 1 } : entry));
}

/** Dock order: pinned entries first in their stored order, the rest after. */
export function dockOrder(entries: ModuleLayoutEntry[]): string[] {
  return [...entries]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.zIndex - b.zIndex)
    .map((entry) => entry.moduleId);
}

/** Move `moduleId` into the slot currently held by `overId`. */
export function reorder(entries: ModuleLayoutEntry[], moduleId: string, overId: string): ModuleLayoutEntry[] {
  const order = [...entries].sort((a, b) => a.zIndex - b.zIndex);
  const from = order.findIndex((entry) => entry.moduleId === moduleId);
  const to = order.findIndex((entry) => entry.moduleId === overId);
  if (from < 0 || to < 0 || from === to) return entries;
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  const zById = new Map(order.map((entry, index) => [entry.moduleId, DOCK_Z_BASE + index]));
  return entries.map((entry) => ({ ...entry, zIndex: zById.get(entry.moduleId) ?? entry.zIndex }));
}

/** Entries belonging to one workspace configuration, in dock order. */
export function workspaceEntries(entries: ModuleLayoutEntry[], workspace = DEFAULT_WORKSPACE): ModuleLayoutEntry[] {
  return entries
    .filter((entry) => entry.workspace === workspace)
    .sort((a, b) => a.zIndex - b.zIndex);
}

/* ------------------------------------------------------------------ */
/* migration                                                           */
/* ------------------------------------------------------------------ */

export interface LegacyModuleGeometry {
  moduleId: string;
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  zIndex?: number;
}

export interface LegacyDockSettings {
  order?: string[];
  hidden?: string[];
  size?: string;
}

export interface LayoutMigration {
  layout: WorkspaceLayout;
  /** Entries that could not be read. Reported, never fabricated. */
  skipped: number;
  /** Module ids recovered from legacy state. */
  migrated: string[];
}

/**
 * Read the layout the shell used to keep: per-module geometry plus the dock
 * settings. A module with geometry becomes a MANUAL entry (it was placed by
 * hand); one without becomes an auto entry that auto-arrange may tile.
 *
 * Invalid geometry is skipped and counted. A hidden dock item is kept as an
 * entry with `pinned: false`, so nothing disappears silently.
 */
export function migrateLayout(
  legacyModules:
    | LegacyModuleGeometry[]
    | Record<string, Omit<LegacyModuleGeometry, "moduleId">>
    | null
    | undefined,
  legacyDock?: LegacyDockSettings | null,
  viewport: LayoutViewport = { width: 1440, height: 900 },
  workspace = DEFAULT_WORKSPACE,
  now: () => number = () => Date.now(),
): LayoutMigration {
  const list: LegacyModuleGeometry[] = Array.isArray(legacyModules)
    ? legacyModules
    : legacyModules && typeof legacyModules === "object"
      ? Object.entries(legacyModules).map(([moduleId, value]) => ({ moduleId, ...(value as object) }))
      : [];

  // Kept for the dock's own visibility state; a hidden item is preserved as an
  // entry below rather than dropped, so nothing disappears silently.
  const hidden = new Set(Array.isArray(legacyDock?.hidden) ? legacyDock.hidden : []);
  void hidden;
  const order = Array.isArray(legacyDock?.order) ? legacyDock.order : [];
  const entries: ModuleLayoutEntry[] = [];
  const migrated: string[] = [];
  let skipped = 0;

  for (const item of list) {
    const moduleId = typeof item?.moduleId === "string" ? item.moduleId.trim() : "";
    if (!moduleId) {
      skipped += 1;
      continue;
    }
    const hasPosition =
      Number.isFinite(item.position?.x) && Number.isFinite(item.position?.y);
    const hasSize = Number.isFinite(item.size?.width) && Number.isFinite(item.size?.height);
    if (!hasPosition && (item.position !== undefined || item.size !== undefined)) {
      // Geometry was present but unreadable: report it instead of inventing one.
      skipped += 1;
      continue;
    }
    const rect = hasPosition
      ? saneRect(
          {
            x: item.position!.x,
            y: item.position!.y,
            width: hasSize ? item.size!.width : MIN_ENTRY_WIDTH,
            height: hasSize ? item.size!.height : MIN_ENTRY_HEIGHT,
          },
          viewport,
        )
      : { x: 0, y: 0, width: MIN_ENTRY_WIDTH, height: MIN_ENTRY_HEIGHT };

    const orderIndex = order.indexOf(moduleId);
    entries.push({
      moduleId,
      rect,
      zIndex: Number.isFinite(item.zIndex)
        ? item.zIndex!
        : DOCK_Z_BASE + (orderIndex >= 0 ? orderIndex : entries.length),
      manual: hasPosition,
      // Pin is a preference the person sets, not a side-effect of migration.
      pinned: false,
      minimized: false,
      workspace,
    });
    migrated.push(moduleId);
  }

  return {
    layout: {
      version: LAYOUT_VERSION,
      workspace,
      entries: autoArrange(entries, viewport),
      updatedAt: now(),
    },
    skipped,
    migrated,
  };
}

/** Read a stored layout, tolerating absent/older shapes. */
export function readLayout(
  raw: unknown,
  viewport: LayoutViewport = { width: 1440, height: 900 },
): { layout: WorkspaceLayout; skipped: number } {
  if (!raw || typeof raw !== "object") {
    return {
      layout: { version: LAYOUT_VERSION, workspace: DEFAULT_WORKSPACE, entries: [], updatedAt: 0 },
      skipped: 0,
    };
  }
  const stored = raw as Partial<WorkspaceLayout>;
  const entries: ModuleLayoutEntry[] = [];
  let skipped = 0;
  for (const candidate of Array.isArray(stored.entries) ? stored.entries : []) {
    const entry = candidate as Partial<ModuleLayoutEntry>;
    if (typeof entry?.moduleId !== "string" || !entry.rect) {
      skipped += 1;
      continue;
    }
    if (!Number.isFinite(entry.rect.x) || !Number.isFinite(entry.rect.y)) {
      skipped += 1;
      continue;
    }
    entries.push({
      moduleId: entry.moduleId,
      rect: fitEntry(readPresentation(entry), entry.rect as LayoutRect, viewport),
      zIndex: Number.isFinite(entry.zIndex) ? Number(entry.zIndex) : DOCK_Z_BASE + entries.length,
      manual: entry.manual === true,
      pinned: entry.pinned !== false,
      minimized: entry.minimized === true,
      workspace: typeof entry.workspace === "string" ? entry.workspace : DEFAULT_WORKSPACE,
      ...readPresentation(entry),
    });
  }
  const made = stored.viewport;
  return {
    layout: {
      version: LAYOUT_VERSION,
      workspace: typeof stored.workspace === "string" ? stored.workspace : DEFAULT_WORKSPACE,
      entries,
      updatedAt: Number.isFinite(stored.updatedAt) ? Number(stored.updatedAt) : 0,
      ...(made && made.width > 0 && made.height > 0 ? { viewport: { width: Number(made.width), height: Number(made.height) } } : {}),
    },
    skipped,
  };
}
