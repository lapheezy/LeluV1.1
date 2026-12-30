/**
 * ==========================================================
 * LÉLU — WINDOW FORMS (how one window is presented; pure, no model)
 *
 * The Workspace Steward decides how windows SHARE the screen. A form is what
 * one window IS inside that arrangement, chosen by the person or by LÉLU:
 *
 *   auto        the steward places it with the others
 *   floating    where the hand left it, above the arrangement
 *   docked      holds one edge; the rest of the workspace makes room
 *   split       half the workspace, beside whatever else is open
 *   expanded    the whole work area, the workspace's own bars still visible
 *   focused     a reading column, everything else dimmed behind it
 *   compact     small and always in front (on a phone: a live miniature)
 *   fullscreen  the screen
 *
 * Tabs are not a form: windows with the same `group` share one frame, and
 * whichever was raised last is the one showing in it.
 *
 * `planSpatial` wraps `planWorkspace` (the one solver); it does not replace
 * it. Windows with no form go through the steward exactly as before.
 *
 * Every value lives in ModuleLayoutStore; nothing here keeps state.
 * ==========================================================
 */

import { isCompact, minWidthOf, planWorkspace, type StewardInput, type StewardPlacement, type StewardPlan, type StewardWindow } from "./WorkspaceSteward";
import type { Rect } from "./SpatialModel";

export type WindowForm = "auto" | "floating" | "docked" | "split" | "expanded" | "focused" | "compact" | "fullscreen";
export const WINDOW_FORMS: WindowForm[] = ["auto", "floating", "docked", "split", "expanded", "focused", "compact", "fullscreen"];

export type WindowEdge = "left" | "right" | "top" | "bottom";
export const WINDOW_EDGES: WindowEdge[] = ["left", "right", "top", "bottom"];

/** The surface a window is made of. It never changes a control, only the material. */
export type WindowLook = "solid" | "glass" | "clear" | "ink";
export const WINDOW_LOOKS: WindowLook[] = ["solid", "glass", "clear", "ink"];
/** What a window is made of when nobody chose: nothing behind it reads through. */
export const DEFAULT_LOOK: WindowLook = "solid";

export interface SpatialWindow extends StewardWindow {
  form?: WindowForm;
  edge?: WindowEdge;
  /** Share of the workspace a docked/split window holds (0..1). */
  share?: number;
  /** Windows with the same group are tabs of one frame. */
  group?: string;
}

export interface SpatialInput extends Omit<StewardInput, "windows"> {
  windows: SpatialWindow[];
  /** Ids in the order they were opened: tiles keep their places when one is raised. */
  sequence?: string[];
  /** The device's own insets (notch, home indicator), in pixels. */
  safe?: SafeInsets;
  /** Phone: no workspace bar across the top (one window, or the strip carries its own). */
  barless?: boolean;
}

export interface SafeInsets {
  top: number;
  bottom: number;
}

export interface SpatialDivider {
  id: string;
  edge: WindowEdge;
  /** The line it sits on, and how long that line is. */
  rect: Rect;
  /** The room it divides. */
  area: Rect;
}

export interface SpatialPlan extends StewardPlan {
  forms: Record<string, WindowForm>;
  /** Tab groups with a window on screen: the one showing → every member, in opening order. */
  frames: Record<string, string[]>;
  dividers: SpatialDivider[];
  /** The focused window everything else is dimmed behind. */
  scrim: string | null;
  /** Phone: the part of a divided screen nothing is in yet. */
  vacant?: Rect;
}

export const MIN_SHARE = 0.2;
export const MAX_SHARE = 0.8;
export const DEFAULT_SHARE: Record<"docked" | "split", number> = { docked: 0.36, split: 0.5 };
const GUTTER = 10;
/** Room kept under a free window for the workspace bar and the dial. */
const FLOAT_BOTTOM = 132;
/** Phone: the bar above, the dial below. */
export const PHONE_TOP = 52;
export const PHONE_BOTTOM = 96;
/** Phone miniature: a live window at a third of its size. */
export const MINI = { width: 132, height: 188 };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));
/** Whole pixels, by edges: rounding a size on its own can push it one past the screen. */
const round = (r: Rect): Rect => {
  const x = Math.round(r.x);
  const y = Math.round(r.y);
  return { x, y, width: Math.round(r.x + r.width) - x, height: Math.round(r.y + r.height) - y };
};
export const clampShare = (s: number | undefined, fallback: number) => clamp(typeof s === "number" && Number.isFinite(s) ? s : fallback, MIN_SHARE, MAX_SHARE);

/** The room a free window may use: every edge of it stays on screen and clear of the bars. */
export function floatArea(viewport: { width: number; height: number }, safe: SafeInsets = { top: 0, bottom: 0 }): Rect {
  if (isCompact(viewport)) {
    const y = PHONE_TOP + safe.top;
    return { x: 6, y, width: viewport.width - 12, height: Math.max(1, viewport.height - y - PHONE_BOTTOM - safe.bottom) };
  }
  return { x: 8, y: 8, width: viewport.width - 16, height: Math.max(1, viewport.height - 8 - FLOAT_BOTTOM) };
}

/** Keep a rect whole and reachable inside `area`. */
export function keepInside(rect: Rect, area: Rect, min = { width: 240, height: 160 }): Rect {
  const width = clamp(rect.width, Math.min(min.width, area.width), area.width);
  const height = clamp(rect.height, Math.min(min.height, area.height), area.height);
  return round({ x: clamp(rect.x, area.x, area.x + area.width - width), y: clamp(rect.y, area.y, area.y + area.height - height), width, height });
}

export type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export const RESIZE_EDGES: ResizeEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];

/** Drag one edge or corner: the opposite side never moves. */
export function resizeRect(base: Rect, edge: ResizeEdge, dx: number, dy: number, area: Rect, min = { width: 280, height: 200 }): Rect {
  let { x, y, width, height } = base;
  const right = base.x + base.width;
  const bottom = base.y + base.height;
  const minW = Math.min(min.width, area.width);
  const minH = Math.min(min.height, area.height);
  if (edge.includes("e")) width = clamp(base.width + dx, minW, area.x + area.width - base.x);
  if (edge.includes("s")) height = clamp(base.height + dy, minH, area.y + area.height - base.y);
  if (edge.includes("w")) {
    x = clamp(base.x + dx, area.x, right - minW);
    width = right - x;
  }
  if (edge.includes("n")) {
    y = clamp(base.y + dy, area.y, bottom - minH);
    height = bottom - y;
  }
  return round({ x, y, width, height });
}

/** What letting go here would do. */
export interface SnapTarget {
  form: WindowForm;
  edge?: WindowEdge;
  /** The outline shown while the hand is still down. */
  rect: Rect;
}

const quarter = (a: Rect, right: boolean, low: boolean): Rect => ({
  x: right ? a.x + (a.width + GUTTER) / 2 : a.x,
  y: low ? a.y + (a.height + GUTTER) / 2 : a.y,
  width: (a.width - GUTTER) / 2,
  height: (a.height - GUTTER) / 2,
});

/** Desktop: the pointer near an edge or a corner of the screen. */
export function snapAt(point: { x: number; y: number }, viewport: { width: number; height: number }, area: Rect): SnapTarget | null {
  if (isCompact(viewport)) return null;
  const EDGE = 22;
  const CORNER = 110;
  const left = point.x <= EDGE;
  const right = point.x >= viewport.width - EDGE;
  const top = point.y <= EDGE;
  if (left || right) {
    if (point.y < CORNER) return { form: "floating", rect: round(quarter(area, right, false)) };
    if (point.y > viewport.height - CORNER) return { form: "floating", rect: round(quarter(area, right, true)) };
    const half = { ...area, width: (area.width - GUTTER) / 2 };
    return { form: "split", edge: left ? "left" : "right", rect: round(left ? half : { ...half, x: area.x + (area.width + GUTTER) / 2 }) };
  }
  if (top) return { form: "expanded", rect: round(area) };
  return null;
}

/** Phone: a card carried against the top or the bottom of the screen takes that half. */
export function snapPhone(point: { x: number; y: number }, viewport: { width: number; height: number }, safe: SafeInsets = { top: 0, bottom: 0 }): SnapTarget | null {
  const top = PHONE_TOP + safe.top;
  const half = (viewport.height - top - GUTTER) / 2;
  if (point.y < top + 12) return { form: "docked", edge: "top", rect: round({ x: 0, y: top, width: viewport.width, height: half }) };
  if (point.y > viewport.height - 64 - safe.bottom) return { form: "docked", edge: "bottom", rect: round({ x: 0, y: viewport.height - half, width: viewport.width, height: half }) };
  return null;
}

/** Where a phone sheet comes to rest after its bar is pulled down by `dy` at `vy` px/ms. */
export function sheetRelease(dy: number, vy: number, height: number): "stay" | "half" | "minimize" {
  if (vy > 1.1 && dy > 60) return dy > height * 0.3 ? "minimize" : "half";
  if (dy < height * 0.12) return "stay";
  return dy < height * 0.62 ? "half" : "minimize";
}

/** Where a half sheet comes to rest when its handle is let go at `share`. */
export function dockRelease(share: number, vy: number, edge: "top" | "bottom"): { form: "docked"; share: number } | "sheet" | "minimize" {
  const outward = edge === "bottom" ? -vy : vy;
  if (share > 0.84 || (outward > 1 && share > 0.45)) return "sheet";
  if (share < 0.2 || (outward < -1 && share < 0.55)) return "minimize";
  const stop = [0.38, 0.5, 0.66].find((s) => Math.abs(s - share) < 0.045);
  return { form: "docked", share: clampShare(stop ?? share, 0.5) };
}

function shareOut(a: Rect, edge: WindowEdge, size: number): { held: Rect; rest: Rect } {
  switch (edge) {
    case "left":
      return { held: { ...a, width: size }, rest: { ...a, x: a.x + size + GUTTER, width: a.width - size - GUTTER } };
    case "right":
      return { held: { ...a, x: a.x + a.width - size, width: size }, rest: { ...a, width: a.width - size - GUTTER } };
    case "top":
      return { held: { ...a, height: size }, rest: { ...a, y: a.y + size + GUTTER, height: a.height - size - GUTTER } };
    default:
      return { held: { ...a, y: a.y + a.height - size, height: size }, rest: { ...a, height: a.height - size - GUTTER } };
  }
}

function dividerOf(id: string, edge: WindowEdge, held: Rect, area: Rect): SpatialDivider {
  const line =
    edge === "left" ? { x: held.x + held.width, y: held.y, width: GUTTER, height: held.height }
    : edge === "right" ? { x: held.x - GUTTER, y: held.y, width: GUTTER, height: held.height }
    : edge === "top" ? { x: held.x, y: held.y + held.height, width: held.width, height: GUTTER }
    : { x: held.x, y: held.y - GUTTER, width: held.width, height: GUTTER };
  return { id, edge, rect: round(line), area };
}

/** The share an edge would have if its divider were dragged to `point`. */
export function shareAt(edge: WindowEdge, point: { x: number; y: number }, area: Rect): number {
  const s =
    edge === "left" ? (point.x - area.x) / area.width
    : edge === "right" ? (area.x + area.width - point.x) / area.width
    : edge === "top" ? (point.y - area.y) / area.height
    : (area.y + area.height - point.y) / area.height;
  return clampShare(s, 0.5);
}

/** The area docked windows divide between them and the rest. */
export function workArea(viewport: { width: number; height: number }, insets: StewardInput["insets"] = {}): Rect {
  if (isCompact(viewport)) return { x: 0, y: insets?.top ?? 0, width: viewport.width, height: viewport.height - (insets?.top ?? 0) };
  const top = insets?.top ?? 64;
  const left = insets?.left ?? 16;
  return { x: left, y: top, width: Math.max(1, viewport.width - left - (insets?.right ?? 16)), height: Math.max(1, viewport.height - top - (insets?.bottom ?? 16)) };
}

/** A window's edge on this screen: a phone upright divides top/bottom, everything else left/right. */
export function edgeOn(viewport: { width: number; height: number }, edge: WindowEdge | undefined, form: WindowForm): WindowEdge {
  const upright = isCompact(viewport) && viewport.height >= viewport.width;
  if (upright) return edge === "top" || edge === "left" ? "top" : "bottom";
  if (isCompact(viewport)) return edge === "left" || edge === "top" ? "left" : "right";
  if (form === "split") return edge === "right" || edge === "bottom" ? "right" : "left";
  return edge ?? "right";
}

function formOf(w: SpatialWindow): WindowForm {
  if (w.form && w.form !== "auto") return w.form;
  if (w.presentation === "expanded") return "expanded";
  // Placed by hand before forms existed, or dragged: it stays where it was put.
  return w.manual ? "floating" : "auto";
}

export function planSpatial(input: SpatialInput): SpatialPlan {
  const { viewport } = input;
  const compact = isCompact(viewport);
  const byRecency = [...input.windows].sort((a, b) => b.order - a.order);
  const sequence = input.sequence ?? input.windows.map((w) => w.id);
  const seq = (id: string) => (sequence.indexOf(id) < 0 ? sequence.length : sequence.indexOf(id));
  const rankOf = (id: string) => byRecency.length - 1 - byRecency.findIndex((w) => w.id === id);

  /* Tab groups: the member raised last stands for the frame, the rest wait in it. */
  const frames: Record<string, string[]> = {};
  const hidden: string[] = [];
  const lead = new Map<string, string>();
  for (const w of byRecency) {
    if (!w.group) continue;
    const front = lead.get(w.group);
    if (front) hidden.push(w.id);
    else lead.set(w.group, w.id);
  }
  for (const [group, front] of lead) {
    const members = input.windows.filter((w) => w.group === group).map((w) => w.id).sort((a, b) => seq(a) - seq(b));
    if (members.length > 1) frames[front] = members;
  }
  const shown = byRecency.filter((w) => !hidden.includes(w.id));
  const forms: Record<string, WindowForm> = Object.fromEntries(input.windows.map((w) => [w.id, formOf(w)]));

  /* An explicit fullscreen (a presentation, 3D) owns the workspace: the steward's own rule. */
  if (input.mode === "fullscreen" || !shown.length) {
    const base = planWorkspace({ ...input, windows: shown });
    return { ...base, tabs: [...base.tabs, ...hidden], forms, frames, dividers: [], scrim: null };
  }

  const placements: Record<string, StewardPlacement> = {};
  const dividers: SpatialDivider[] = [];
  const reasons: string[] = [];
  const put = (id: string, rect: Rect, sheet = false, above = 0) => (placements[id] = { id, rect: round(rect), rank: rankOf(id) + above, sheet });
  let area = workArea(viewport, input.insets);
  const free = floatArea(viewport, input.safe);
  // Layers above the arrangement: free cards, then miniatures.
  const layer = shown.length;
  const of = (form: WindowForm) => shown.filter((w) => forms[w.id] === form);

  /* ------------------------------ phone ------------------------------ */
  if (compact) {
    const isSheet = (w: SpatialWindow) => !["floating", "compact", "docked", "split"].includes(forms[w.id]);
    const sheets = shown.filter(isSheet);
    // Two edges at most: the last one put on an edge holds it.
    const held = new Map<WindowEdge, SpatialWindow>();
    for (const w of shown.filter((x) => forms[x.id] === "docked" || forms[x.id] === "split")) {
      const edge = edgeOn(viewport, w.edge, forms[w.id]);
      const other = edge === "top" ? "bottom" : edge === "bottom" ? "top" : edge === "left" ? "right" : "left";
      if (!held.has(edge)) held.set(edge, w);
      else if (!held.has(other)) held.set(other, w);
    }
    const overlay = of("floating").length + of("compact").length + held.size > 0;
    const base = sheets.length
      ? planWorkspace({ ...input, windows: sheets })
      : { compact: true, layout: "free" as const, placements: {}, tabs: [], reasons: [], before: { overlaps: 0, offscreen: 0, narrow: [] } };
    if (!overlay) return { ...base, tabs: [...base.tabs, ...hidden], forms, frames, dividers, scrim: null };

    const both = held.size === 2;
    // A divided screen has one bar across the top; each half keeps its own title.
    if (held.size) {
      const top = (input.barless ? 0 : PHONE_TOP) + (input.safe?.top ?? 0);
      area = { ...area, y: area.y + top, height: area.height - top };
    }
    let rest = area;
    let first = true;
    for (const [edge, w] of held) {
      // Two halves share one line, so the older one simply takes what is left.
      if (both && !first) {
        put(w.id, rest);
        break;
      }
      const vertical = edge === "top" || edge === "bottom";
      const cut = shareOut(area, edge, (vertical ? area.height : area.width) * clampShare(w.share, 0.5));
      put(w.id, cut.held);
      rest = cut.rest;
      dividers.push(dividerOf(w.id, edge, cut.held, area));
      first = false;
    }
    if (sheets.length && !both) {
      const inside = planWorkspace({ ...input, mode: "auto", windows: sheets, insets: { top: 0 } });
      const front = Object.keys(inside.placements)[0];
      if (front) put(front, rest, held.size === 0);
      base.tabs = sheets.filter((w) => w.id !== front).map((w) => w.id);
    } else if (both) base.tabs = sheets.map((w) => w.id);
    const holding = new Set([...held.values()].map((w) => w.id));
    const squeezed = shown.filter((w) => (forms[w.id] === "docked" || forms[w.id] === "split") && !holding.has(w.id)).map((w) => w.id);
    // Later cards step down and across, so each one's title stays in reach.
    [...of("floating")].reverse().forEach((w, i) => {
      const width = Math.min(free.width, Math.round(viewport.width * 0.86));
      const height = Math.round(free.height * 0.5);
      put(w.id, keepInside(w.rect && w.manual ? w.rect : { x: free.x + 12 + (i % 3) * 10, y: free.y + 24 + (i % 4) * 52, width, height }, free), false, layer);
    });
    [...of("compact")].reverse().forEach((w, i) => {
      const at = w.rect && w.manual ? w.rect : { x: free.x + free.width - MINI.width - 4, y: free.y + 12 + (i % 3) * (MINI.height + 10) };
      put(w.id, keepInside({ x: at.x, y: at.y, ...MINI }, free, MINI), false, layer * 2);
    });
    reasons.push(
      `phone: ${Object.keys(placements).length} on screen${held.size ? `, ${held.size} on an edge` : ""}${of("floating").length ? `, ${of("floating").length} floating` : ""}${of("compact").length ? `, ${of("compact").length} in miniature` : ""}`,
    );
    return { compact: true, layout: held.size ? "split" : sheets.length ? "sheet" : "free", placements, tabs: [...base.tabs, ...squeezed, ...hidden], reasons, before: base.before, forms, frames, dividers, scrim: null, ...(held.size === 1 && !sheets.length ? { vacant: round(rest) } : {}) };
  }

  /* ------------------------------ desktop ---------------------------- */
  for (const w of [...of("docked"), ...of("split")].sort((a, b) => seq(a.id) - seq(b.id))) {
    const form = forms[w.id] as "docked" | "split";
    const edge = edgeOn(viewport, w.edge, form);
    const vertical = edge === "top" || edge === "bottom";
    const whole = vertical ? area.height : area.width;
    const size = clamp(whole * clampShare(w.share, DEFAULT_SHARE[form]), vertical ? 180 : 280, whole - (vertical ? 160 : 280));
    const cut = shareOut(area, edge, size);
    if (cut.rest.width < 200 || cut.rest.height < 140) {
      put(w.id, area);
      continue;
    }
    put(w.id, cut.held);
    dividers.push(dividerOf(w.id, edge, cut.held, area));
    area = cut.rest;
  }

  const tiled = of("auto");
  let layout: StewardPlan["layout"] = "free";
  let before: StewardPlan["before"] = { overlaps: 0, offscreen: 0, narrow: [] };
  const tabs: string[] = [];
  if (tiled.length) {
    const insets = { top: area.y, left: area.x, right: viewport.width - area.x - area.width, bottom: viewport.height - area.y - area.height };
    const base = planWorkspace({ ...input, windows: tiled, insets });
    let plan = base;
    // Raising a tile must not reshuffle the others: same tiles, their opening order.
    const placed = tiled.filter((w) => base.placements[w.id]);
    if (input.mode === "auto" && !input.focusIds?.length && placed.length > 1) {
      plan = planWorkspace({ ...input, focusId: null, focusIds: [], insets, windows: placed.map((w) => ({ ...w, order: 1e6 - seq(w.id) })) });
    }
    // The other half of a split fills it instead of sitting centred in it.
    const only = Object.keys(plan.placements).length === 1 ? Object.keys(plan.placements)[0] : null;
    for (const [id, p] of Object.entries(plan.placements)) put(id, only && dividers.length ? area : p.rect);
    layout = plan.layout;
    before = base.before;
    reasons.push(...base.reasons);
    tabs.push(...tiled.filter((w) => !placements[w.id]).map((w) => w.id));
  }

  const full = workArea(viewport, input.insets);
  for (const w of of("expanded")) put(w.id, full);
  let scrim: string | null = null;
  for (const w of of("focused")) {
    const width = Math.min(full.width, Math.max(minWidthOf(w), 860));
    put(w.id, { x: full.x + (full.width - width) / 2, y: full.y, width, height: full.height });
    if (rankOf(w.id) === byRecency.length - 1) scrim = w.id;
  }
  [...of("floating")].reverse().forEach((w, i) => {
    const width = Math.min(minWidthOf(w) + 80, free.width);
    const fallback = { x: full.x + 24 + (i % 6) * 36, y: full.y + 12 + (i % 6) * 36, width, height: Math.min(560, full.height) };
    put(w.id, keepInside(w.rect ?? fallback, free));
  });
  [...of("compact")].reverse().forEach((w, i) => {
    const width = 340;
    const height = 400;
    const at = w.rect && w.manual ? w.rect : { x: free.x + free.width - (width + 12) * ((i % 3) + 1), y: free.y + free.height - height };
    put(w.id, keepInside({ x: at.x, y: at.y, width, height }, free), false, layer);
  });
  for (const w of of("fullscreen")) put(w.id, { x: 0, y: 0, width: viewport.width, height: viewport.height });

  const shaped = shown.filter((w) => forms[w.id] !== "auto");
  if (shaped.length) reasons.push(`${shaped.map((w) => `${w.label}: ${forms[w.id]}`).join(", ")} — kept as chosen`);
  return { compact: false, layout, placements, tabs: [...tabs, ...hidden], reasons, before, forms, frames, dividers, scrim };
}

/* ------------------------------------------------------------------ *
 * One change to one window — the request a button, a gesture and
 * LÉLU's `workspace.window` tool all make.
 * ------------------------------------------------------------------ */

export interface WindowChange {
  form?: WindowForm;
  edge?: WindowEdge;
  share?: number;
  look?: WindowLook;
  /** Free placement; implies floating unless a form is named. */
  rect?: Partial<Rect>;
  pinned?: boolean;
  state?: "open" | "minimized" | "closed" | "raised";
  /** Share a frame, as tabs, with this window; null leaves the frame. */
  tabWith?: string | null;
}

/** Read an untrusted change (a model's arguments): unknown values are named, not guessed. */
export function readWindowChange(raw: Record<string, unknown>): { change: WindowChange; problem?: string } {
  const change: WindowChange = {};
  const pick = <T extends string>(key: string, allowed: T[]): T | undefined | false => {
    const v = raw[key];
    if (v === undefined || v === null || v === "") return undefined;
    return typeof v === "string" && (allowed as string[]).includes(v) ? (v as T) : false;
  };
  const form = pick("form", WINDOW_FORMS);
  if (form === false) return { change, problem: `Unknown form "${String(raw.form)}". Forms: ${WINDOW_FORMS.join(", ")}.` };
  const edge = pick("edge", WINDOW_EDGES);
  if (edge === false) return { change, problem: `Unknown edge "${String(raw.edge)}". Edges: ${WINDOW_EDGES.join(", ")}.` };
  const look = pick("look", WINDOW_LOOKS);
  if (look === false) return { change, problem: `Unknown look "${String(raw.look)}". Looks: ${WINDOW_LOOKS.join(", ")}.` };
  const state = pick("state", ["open", "minimized", "closed", "raised"] as const as unknown as Array<NonNullable<WindowChange["state"]>>);
  if (state === false) return { change, problem: `Unknown state "${String(raw.state)}". States: open, minimized, closed, raised.` };
  if (form) change.form = form;
  if (edge) change.edge = edge;
  if (look) change.look = look;
  if (state) change.state = state;
  if (typeof raw.share === "number" && Number.isFinite(raw.share)) change.share = clampShare(raw.share, 0.5);
  if (typeof raw.pinned === "boolean") change.pinned = raw.pinned;
  if (typeof raw.tabWith === "string" && raw.tabWith.trim()) change.tabWith = raw.tabWith.trim();
  else if (raw.tabWith === null) change.tabWith = null;
  const rect: Partial<Rect> = {};
  for (const key of ["x", "y", "width", "height"] as const) if (typeof raw[key] === "number" && Number.isFinite(raw[key])) rect[key] = raw[key] as number;
  if (Object.keys(rect).length) change.rect = rect;
  return Object.keys(change).length ? { change } : { change, problem: "Nothing to change: name a form, edge, look, state, size, position or tab partner." };
}

export function describeChange(label: string, c: WindowChange): string {
  const parts: string[] = [];
  if (c.form) parts.push(c.form === "auto" ? "back in the arrangement" : c.form);
  if (c.edge && c.form !== "auto") parts.push(`on the ${c.edge}`);
  if (c.look) parts.push(`${c.look} surface`);
  if (c.rect && !c.form) parts.push("moved");
  if (c.pinned !== undefined) parts.push(c.pinned ? "pinned" : "unpinned");
  if (c.state) parts.push(c.state === "raised" ? "brought to the front" : c.state);
  if (c.tabWith) parts.push("sharing a frame as tabs");
  if (c.tabWith === null) parts.push("in its own frame");
  return `${label}: ${parts.join(", ") || "unchanged"}`;
}
