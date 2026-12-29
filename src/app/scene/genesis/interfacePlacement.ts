/**
 * ==========================================================
 * LÉLU — WHERE A FLOATING THING MAY SIT (H1.21F, WP03)
 *
 * One placement rule for floating interface elements: the restore
 * offer, and anything else marked `data-lelu-floating`.
 *
 * WHY IT EXISTS
 *
 * H1.21E's offer was pinned with `bottom: 150px; right: 12px`. That is a
 * guess about the interface: it cleared the composer on one desktop, and
 * on a 390 px phone it sat on her presence and beside the sign-in card.
 * A number cannot know what else is on the screen. This module reads the
 * regions that are actually there, generates the edge slots that fit the
 * viewport, and takes the first slot that covers nothing — the same
 * geometry her ONCE planner uses, so the two cannot disagree about what
 * "free" means.
 *
 * WHAT IT IS NOT
 *
 * It is not a layout engine and it never moves the user's interface. It
 * decides one box. When no slot is free it says so (`fits: false`) and
 * returns the least covering slot, rather than hiding the element: an
 * offer the person cannot see is worse than a tight one.
 * ==========================================================
 */

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Box {
  width: number;
  height: number;
}

export interface PlacementInput {
  box: Box;
  viewport: { width: number; height: number };
  safe?: Insets;
  obstacles: ReadonlyArray<Rect>;
  /** Pixels kept between the placed box and any obstacle. */
  margin?: number;
  /** Where the person would expect it. A free slot wins over the default. */
  preferred?: "bottom-right" | "top-right" | "bottom-left" | "top-left";
}

export interface Placement {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Which slot was used, for evidence. */
  anchor: string;
  reason: string;
  /** True when no obstacle is covered. */
  fits: boolean;
  /** Pixels of interactive area it still covers. Zero when it fits. */
  overlapArea: number;
}

export const EDGE_GAP = 8;

/** Do two boxes overlap once each is grown by `margin`? */
export function overlaps(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.left < b.left + b.width + margin &&
    a.left + a.width + margin > b.left &&
    a.top < b.top + b.height + margin &&
    a.top + a.height + margin > b.top
  );
}

/** The area shared by two boxes. */
export function overlapArea(a: Rect, b: Rect): number {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

export function totalOverlap(box: Rect, obstacles: ReadonlyArray<Rect>): number {
  return obstacles.reduce((sum, obstacle) => sum + overlapArea(box, obstacle), 0);
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** How far outside the usable viewport this box is. */
export function outOfViewport(box: Rect, viewport: { width: number; height: number }, safe: Insets): number {
  const left = safe.left;
  const top = safe.top;
  const right = viewport.width - safe.right;
  const bottom = viewport.height - safe.bottom;
  let out = 0;
  if (box.left < left) out += left - box.left;
  if (box.top < top) out += top - box.top;
  if (box.left + box.width > right) out += box.left + box.width - right;
  if (box.top + box.height > bottom) out += box.top + box.height - bottom;
  return out;
}

/** Slots along an edge, in the order the preferred corner expects. */
const VERTICAL_SLOTS = [
  { f: 1, name: "bottom" },
  { f: 0.66, name: "lower" },
  { f: 0.5, name: "middle" },
  { f: 0.33, name: "upper" },
  { f: 0, name: "top" },
] as const;

/**
 * Choose a slot. Candidates are the four edges at several heights, ordered
 * by distance from the preferred corner, then scored by what they cover.
 * A slot that covers nothing wins even when it is not the preferred one.
 */
export function placeFloating(input: PlacementInput): Placement {
  const { box, viewport, obstacles } = input;
  const safe = input.safe ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const preferred = input.preferred ?? "bottom-right";
  const width = Math.max(120, Math.min(box.width, viewport.width - safe.left - safe.right - EDGE_GAP * 2));
  const height = Math.max(60, Math.min(box.height, viewport.height - safe.top - safe.bottom - EDGE_GAP * 2));
  const usableLeft = safe.left + EDGE_GAP;
  const usableRight = viewport.width - safe.right - width - EDGE_GAP;
  const usableTop = safe.top + EDGE_GAP;
  const usableBottom = viewport.height - safe.bottom - height - EDGE_GAP;

  const sides: Array<{ side: "left" | "right"; anchorPrefix: string; left: number }> = [
    { side: "right", anchorPrefix: "right", left: clamp(usableRight, usableLeft, usableRight) },
    { side: "left", anchorPrefix: "left", left: usableLeft },
  ];
  // The preferred side first, so ties resolve the way a person expects.
  if (preferred.endsWith("left")) sides.reverse();

  const candidates: Array<{ rect: Rect; anchor: string; preference: number }> = [];
  const verticals = preferred.startsWith("top") ? [...VERTICAL_SLOTS].reverse() : [...VERTICAL_SLOTS];
  for (const [sideIndex, side] of sides.entries()) {
    for (const [step, slot] of verticals.entries()) {
      const top = clamp(usableTop + (usableBottom - usableTop) * slot.f, usableTop, usableBottom);
      candidates.push({
        rect: { left: side.left, top, width, height },
        anchor: `${side.anchorPrefix}-${slot.name}`,
        // Preferred corner first, then the rest of the preferred side, then the other side.
        preference: sideIndex * 100 + step,
      });
    }
  }

  let best: Placement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  let bestFits = false;
  for (const candidate of candidates) {
    const covered = totalOverlap(candidate.rect, obstacles);
    const outside = outOfViewport(candidate.rect, viewport, safe);
    // Covering something is far worse than being off the preferred corner;
    // being clipped by the viewport is worse still.
    const score = covered + outside * 1000 + candidate.preference;
    const fits = covered === 0 && outside === 0;
    const better = fits && !bestFits ? true : fits === bestFits && score < bestScore;
    if (!best || better) {
      best = {
        left: Math.round(candidate.rect.left),
        top: Math.round(candidate.rect.top),
        width: Math.round(width),
        height: Math.round(height),
        anchor: candidate.anchor,
        reason: fits
          ? `free ${candidate.anchor} slot (covers nothing, ${width}×${height} px)`
          : `least covering ${candidate.anchor} slot (${Math.round(covered)} px² still covered)`,
        fits,
        overlapArea: Math.round(covered),
      };
      bestScore = score;
      bestFits = fits;
    }
  }

  return best!;
}

/* ------------------------------------------------------------------ *
 * READING THE INTERFACE
 * ------------------------------------------------------------------ */

/**
 * Regions a floating element must not cover, with the reason each one is
 * here. Every selector is a marker the interface already publishes, except
 * the three H1.21F adds — and those are added next to the element, not in a
 * second layout system.
 */
export const AVOID_REGIONS: ReadonlyArray<{ selector: string; what: string }> = [
  { selector: "[data-lelu-composer]", what: "the chat composer" },
  { selector: "[data-lelu-signin]", what: "the sign-in card" },
  // The whole window, not only its title bar. Measured at 1024×768 with a
  // conversation window open: the offer cleared the header and landed on the
  // transcript underneath it. A window's content is what the person is
  // reading, so its whole box is occupied.
  { selector: "[data-lelu-module-window]", what: "an open window" },
  { selector: "[data-spatial-groups]", what: "the navigation dial" },
  { selector: "[data-spatial-control]", what: "a primary control" },
  { selector: "[data-h121f-offer]", what: "another restore offer" },
  { selector: "[data-lelu-floating]", what: "another floating panel" },
  { selector: "[data-testid=previous-work-restore]", what: "the restore offer" },
];

export interface DomRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A rect for an element, or null when it is not laid out. */
export function rectOf(element: Element | null): Rect | null {
  if (!element) return null;
  const r = element.getBoundingClientRect();
  return r.width > 0.5 && r.height > 0.5 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

/**
 * Every region currently on screen that a floating box must not cover.
 * `exclude` drops the element being placed (it is in the DOM, and would
 * otherwise avoid itself).
 */
export function measureAvoidRegions(doc: Document, exclude?: Element | null): Rect[] {
  const seen = new Set<string>();
  const regions: Rect[] = [];
  for (const { selector } of AVOID_REGIONS) {
    for (const element of Array.from(doc.querySelectorAll(selector))) {
      if (exclude && (element === exclude || element.contains(exclude) || exclude.contains(element))) continue;
      const rect = rectOf(element);
      if (!rect) continue;
      const key = `${Math.round(rect.left)}:${Math.round(rect.top)}:${Math.round(rect.width)}:${Math.round(rect.height)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      regions.push(rect);
    }
  }
  return regions;
}

/** Safe-area insets, read from the document's own CSS environment values. */
export function readSafeInsets(doc: Document): Insets {
  const style = doc.defaultView?.getComputedStyle(doc.documentElement);
  const read = (name: string): number => {
    const value = style?.getPropertyValue(name).trim() ?? "";
    const number = Number.parseFloat(value);
    return Number.isFinite(number) ? number : 0;
  };
  return {
    top: read("--lelu-safe-top"),
    right: read("--lelu-safe-right"),
    bottom: read("--lelu-safe-bottom"),
    left: read("--lelu-safe-left"),
  };
}

/** The visual viewport (a phone keyboard shrinks it; innerHeight does not). */
export function viewportSize(win: Window): { width: number; height: number } {
  const vv = win.visualViewport;
  return { width: vv?.width ?? win.innerWidth, height: vv?.height ?? win.innerHeight };
}

/** Every pair of interactive boxes that overlap — the verification read. */
export function collisionReport(
  entries: ReadonlyArray<{ id: string; rect: Rect | null }>,
): Array<{ a: string; b: string; area: number }> {
  const collisions: Array<{ a: string; b: string; area: number }> = [];
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const first = entries[i]!;
      const second = entries[j]!;
      if (!first.rect || !second.rect) continue;
      const area = overlapArea(first.rect, second.rect);
      if (area > 0) collisions.push({ a: first.id, b: second.id, area: Math.round(area) });
    }
  }
  return collisions;
}
