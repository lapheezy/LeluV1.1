/**
 * ==========================================================
 * LÉLU — WHERE HER PRESENCE GOES (pure placement rules)
 * Used by LeluCompanion. Pure geometry over the space the existing
 * planner reads (spatialPresence.measureSpace): no state, no React.
 * ==========================================================
 */

import { measureSpace, overlaps, type AvatarAnchor, type Rect, type SpaceLayout } from "./spatialPresence";

const EDGE = 12;
type Box = Rect;

/** Where she is, and why — the attribute tests and evidence read. */
/**
 * "away": a surface that owns the whole screen (marked
 * `data-lelu-covers-screen`, e.g. the standalone Neural Map) is open. No spot
 * on it is free, so she steps out until it closes instead of covering it.
 */
export type PresencePlace = "hero" | "planned" | "placed" | "edge" | "world" | "preview" | "away";


/**
 * The corner she rests in when no planned spot is clear. Kept for the
 * dock geometry tests: beside a floating chat box when it fits, else the
 * right corner above the phone composer / desktop navigation.
 */
export function dockedWindow(viewport: { width: number; height: number }, chat: Box | null, compact: boolean): Box {
  const width = compact ? 120 : 200;
  const height = compact ? 200 : 330;
  const floatingChat = chat && !compact && chat.width < viewport.width * 0.9;
  if (floatingChat) {
    const left = chat.left + chat.width + EDGE;
    if (left + width <= viewport.width - EDGE) {
      const top = Math.max(EDGE, Math.min(chat.top + chat.height - height, viewport.height - height - EDGE));
      return { left, top, width, height };
    }
  }
  return { left: viewport.width - width - EDGE, top: Math.max(EDGE, viewport.height - height - (compact ? 116 : 108)), width, height };
}

/** The controls the current shell adds on top of what measureSpace reads. */
const EXTRA_CONTROLS = [
  "[data-spatial-groups]",
  "[data-spatial-control]",
  "[data-lelu-fullscreen] textarea",
  "[data-lelu-fullscreen] form",
  "[data-lelu-module-window] > header",
  // H1.21F: floating panels and the restore offer are controls too. She
  // used to be placed before the offer existed and never heard about it,
  // so the two could sit on each other. One marker, one rule: any floating
  // element that takes touches is a region she stands clear of.
  "[data-h121f-offer]",
  "[data-lelu-floating]",
  // The "Spatial" tab on the left edge, in the strip she rests in.
  "[data-spatial-nav-tab]",
  "[data-spatial-control]",
  "[data-lelu-signin]",
  "[data-lelu-graph-editor] .lst-toolbar",
  "[data-lelu-drawing-editor] .lst-toolbar",
  ".excalidraw .App-toolbar",
  ".react-flow__controls",
  // The Retro Terminal's command line is its composer.
  "[data-rt-prompt]",
  // Home's own cards and buttons (Mission 3.6): with its hero spot missing she
  // rested on them and took their taps. She stands clear of them, or steps out.
  "[data-lelu-home] :is(button, a[href], [role=button])",
];

/** What you type into or press inside an open window (Settings' sign-in boxes, a form, a toolbar). */
const WINDOW_CONTROLS = "input:not([type=hidden]), textarea, select, button, a[href], [role=button], [contenteditable=true]";

/** The part of `r` that shows inside `frame`: a field scrolled out of its window is not in her way. */
export function visiblePart(r: Rect, frame: Rect): Rect | null {
  const left = Math.max(r.left, frame.left);
  const top = Math.max(r.top, frame.top);
  const width = Math.min(r.left + r.width, frame.left + frame.width) - left;
  const height = Math.min(r.top + r.height, frame.top + frame.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/**
 * The fields and buttons of every open window except conversations, which
 * keep their own rule (she stays off the front one entirely). Without these
 * the planner stood her "beside the conversation" on top of the Settings
 * window tiled next to it, over the email and password boxes.
 */
function windowControls(doc: Document): Rect[] {
  const out: Rect[] = [];
  for (const frame of Array.from(doc.querySelectorAll("[data-lelu-module-window]"))) {
    const bounds = rectOf(frame);
    if (/^chat(:|$)/.test(frame.getAttribute("data-lelu-module-window") ?? "") || frame.closest("[data-lelu-chat-window]") || frame.querySelector("[data-lelu-chat-window]")) {
      // Two conversations side by side are both being read: "beside the front one" may not mean on top of the other.
      const second = !frame.hasAttribute("data-front") && frame.hasAttribute("data-form") && bounds;
      if (second) out.push(bounds);
      continue;
    }
    if (!bounds) continue;
    for (const element of Array.from(frame.querySelectorAll(WINDOW_CONTROLS))) {
      const r = rectOf(element);
      const shown = r && visiblePart(r, bounds);
      if (shown) out.push(shown);
    }
  }
  return out;
}

export function rectOf(element: Element): Rect | null {
  const r = element.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

/** The space planner's reading of the interface, plus the current shell's controls. Never her own box. */
export function readSpace(doc: Document = document): SpaceLayout {
  const space = measureSpace(doc);
  const extra: Rect[] = [];
  for (const selector of EXTRA_CONTROLS) {
    for (const element of Array.from(doc.querySelectorAll(selector))) {
      if (element.closest("[data-testid=lelu-companion]")) continue;
      const r = rectOf(element);
      if (r) extra.push(r);
    }
  }
  return { ...space, controls: [...space.controls, ...extra, ...windowControls(doc)] };
}

/** Does this box cover something you need (the composer, a control)? */
export function blocksSomething(box: Rect, space: SpaceLayout, margin = 4): boolean {
  if (space.composer && overlaps(box, space.composer, margin)) return true;
  return space.controls.some((control) => overlaps(box, control, margin));
}

/**
 * Smallest edge rest that covers nothing — or the least bad one.
 *
 * `current` is where she rests already: she stays there while it covers
 * nothing you need, even if another edge has become slightly emptier. Without
 * it, scrolling a window beside her sent her from edge to edge.
 */
export function edgeRest(space: SpaceLayout, compact: boolean, current: Box | null = null): Box {
  const { width: vw, height: vh } = space.viewport;
  const width = compact ? 76 : 120;
  const height = compact ? 104 : 170;
  const top = space.safe.top + EDGE;
  const bottom = vh - space.safe.bottom - height - EDGE;
  const ys = [0.5, 0.33, 0.66, 0.2, 0.8].map((f) => Math.round(top + (bottom - top) * f));
  const candidates: Box[] = [];
  const sizes = [{ width, height }];
  // The desktop layout leaves a 96px strip beside its windows: a little smaller,
  // she fits in it whole. Last, so she only shrinks when that covers less.
  if (!compact) sizes.push({ width: 90, height: 128 });
  for (const size of sizes) {
    for (const y of ys) {
      candidates.push({ left: vw - space.safe.right - size.width - 2, top: y, ...size });
      candidates.push({ left: space.safe.left + 2, top: y, ...size });
    }
  }
  // Windows sharing the whole width leave no strip at the sides, but the row under them (where the
  // workspace bar and the dial are) still has room: better there than on the words being read.
  if (!compact) {
    const under = vh - space.safe.bottom - 128 - 6;
    for (const left of [space.safe.left + 2, space.safe.left + 200, vw * 0.3, vw * 0.6]) candidates.push({ left: Math.round(left), top: under, width: 90, height: 128 });
  }
  // How much of her would lie on it, so a gutter beside the windows beats standing in one.
  const share = (b: Box, r: Rect) =>
    (Math.max(0, Math.min(b.left + b.width, r.left + r.width) - Math.max(b.left, r.left)) *
      Math.max(0, Math.min(b.top + b.height, r.top + r.height) - Math.max(b.top, r.top))) / (b.width * b.height);
  const covered = (b: Box) =>
    (space.composer && overlaps(b, space.composer) ? 1000 : 0) +
    space.controls.filter((c) => overlaps(b, c)).length * 100 +
    (space.chat ? share(b, space.chat) * 10 : 0) +
    space.panels.reduce((sum, p) => sum + share(b, p), 0);
  const best = candidates.reduce((least, b) => (covered(b) < covered(least) ? b : least), candidates[0]);
  const same = (b: Box) => current !== null && b.left === current.left && b.top === current.top && b.width === current.width && b.height === current.height;
  const onChat = (b: Box) => (space.chat ? share(b, space.chat) : 0);
  const stay = candidates.find(same);
  if (stay && covered(stay) < 100 && onChat(stay) <= onChat(best) + 0.15) return stay;
  return best;
}

/**
 * Where she goes, in order: hidden in a world view (she stands in it); the
 * Avatar panel's preview spot when it is open (she IS the preview — no
 * second renderer);
 * where you put her, unless that now covers something you need; the
 * home's hero spot; the space planner's spot; the least obstructive edge.
 */
export function choosePlace(input: {
  inWorld: boolean;
  placed: Box | null;
  onHome: boolean;
  hero: Rect | null;
  plan: Pick<AvatarAnchor, "hidden" | "rect">;
  space: SpaceLayout;
  compact: boolean;
  /** The Avatar panel's preview spot, when it is on screen. */
  preview?: Rect | null;
  /** A full-screen surface (data-lelu-covers-screen) is open over everything. */
  covered?: boolean;
  /** The edge she is resting at now, if she is. */
  resting?: Box | null;
}): { place: PresencePlace; target: Box } {
  const { inWorld, placed, onHome, hero, plan, space, compact, preview, covered, resting } = input;
  // Before every other rule: on a full-screen surface any spot, the user's own
  // drop and the Home hero included, would sit on its stage or its controls.
  if (covered) return { place: "away", target: edgeRest(space, compact) };
  if (inWorld) return { place: "world", target: placed ?? edgeRest(space, compact) };
  if (preview && preview.width > 40 && preview.height > 60) return { place: "preview", target: preview };
  if (placed && !blocksSomething(placed, space)) return { place: "placed", target: placed };
  if (onHome && hero) return { place: "hero", target: hero };
  if (!plan.hidden) return { place: "planned", target: plan.rect };
  return { place: "edge", target: edgeRest(space, compact, resting) };
}

/**
 * Where you dropped her, moved to the nearest spot that covers nothing you
 * need (searched outward from the drop point). Null when nothing nearby is
 * free — she then keeps her own place rather than sit on a control.
 */
export function nearestFree(drop: Box, space: SpaceLayout): Box | null {
  const { width: vw, height: vh } = space.viewport;
  let best: Box | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let ring = 0; ring <= 12; ring += 1) {
    const step = ring * 24;
    for (let dx = -step; dx <= step; dx += Math.max(24, step)) {
      for (let dy = -step; dy <= step; dy += Math.max(24, step)) {
        const candidate = clampBox({ ...drop, left: drop.left + dx, top: drop.top + dy }, { width: vw, height: vh });
        if (blocksSomething(candidate, space)) continue;
        const distance = Math.hypot(candidate.left - drop.left, candidate.top - drop.top);
        if (distance < bestDistance) { best = candidate; bestDistance = distance; }
      }
    }
    if (best) return best;
  }
  return null;
}

export function clampBox(box: Box, viewport: { width: number; height: number }): Box {
  const width = Math.min(box.width, viewport.width - EDGE * 2);
  const height = Math.min(box.height, viewport.height - EDGE * 2);
  return {
    left: Math.min(Math.max(EDGE, box.left), viewport.width - width - EDGE),
    top: Math.min(Math.max(EDGE, box.top), viewport.height - height - EDGE),
    width,
    height,
  };
}

