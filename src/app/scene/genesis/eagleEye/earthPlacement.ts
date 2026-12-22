/**
 * ==========================================================
 * EAGLE EYE EARTH — SECONDARY PLACEMENT BESIDE THE CORE
 *
 * The transforming LÉLU Core is the main object of the
 * Genesis v1 screen. Eagle Eye Earth is a smaller globe that
 * sits beside it inside the same architecture rings: below
 * and to the right on a portrait screen, to the right on a
 * wide screen. These values are pure so the placement and the
 * Earth-vs-size proof can be checked without a browser.
 * ==========================================================
 */

/** The core body radius in the Genesis world (materials/GenesisCore.tsx). */
export const CORE_RADIUS = 0.9;
/** The core group position in the Genesis world (GenesisRenderer). */
export const CORE_CENTER: [number, number, number] = [0, 1.15, 0];

/** The sphere radius inside the TestPlanet rotating group. */
export const EARTH_LOCAL_RADIUS = 2.0;
/**
 * The scale applied to the secondary Earth. With the planet lifecycle
 * scale ~1.05 the visible radius is ~0.42 world units — smaller than
 * half the core radius, so the core stays clearly primary.
 */
export const EARTH_SCALE = 0.2;

/** World radius at the settled lifecycle scale (2.0 * 1.05 * 0.2). */
export const EARTH_WORLD_RADIUS = EARTH_LOCAL_RADIUS * 1.05 * EARTH_SCALE;

/**
 * Local centre of the Earth inside the GenesisWorld group.
 * Portrait (phones): below-right of the core, inside the innermost
 * architecture ring, clear of the core body and the composer.
 * Landscape/desktop: to the right of the core, clear of the core
 * body and the composer input.
 */
export function earthLocalCenter(aspect: number): [number, number, number] {
  if (aspect >= 1.1) return [2.15, 0.75, -0.4];
  return [0.78, -0.5, -0.3];
}

/** True when the secondary Earth is the wider (landscape) placement. */
export function isWideEarth(aspect: number): boolean {
  return aspect >= 1.1;
}

/** Screen rectangle (px) the whole secondary Earth disc must stay inside. */
export interface EarthSafeRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * The free on-screen band for the secondary Earth: below the readout and the
 * Earth caption, above the "Your workspace" pill and the composer, and inside
 * the viewport so the globe is never clipped or covered by fixed UI.
 */
export function earthSafeRect(input: {
  width: number;
  height: number;
  readoutBottom: number;
  captionBottom?: number;
  pillTop?: number;
  inputTop?: number;
}): EarthSafeRect {
  const top = Math.max(56, input.readoutBottom, input.captionBottom ?? 0) + 8;
  const bottoms: number[] = [];
  if (input.pillTop !== undefined) bottoms.push(input.pillTop);
  if (input.inputTop !== undefined) bottoms.push(input.inputTop);
  const bottom = (bottoms.length ? Math.min(...bottoms) : input.height) - 8;
  return {
    left: 14,
    top,
    right: Math.max(14, input.width - 14),
    bottom: Math.min(bottom, input.height - 8),
  };
}

/**
 * Clamp a disc centre so the whole disc stays inside `rect`. When the disc is
 * larger than the rect, centre it on the rect instead (partial fit).
 */
export function clampDiscIntoRect(x: number, y: number, r: number, rect: EarthSafeRect): [number, number] {
  const midX = (rect.left + rect.right) / 2;
  const midY = (rect.top + rect.bottom) / 2;
  const minX = rect.left + r;
  const maxX = rect.right - r;
  const minY = rect.top + r;
  const maxY = rect.bottom - r;
  return [
    minX > maxX ? midX : Math.min(maxX, Math.max(minX, x)),
    minY > maxY ? midY : Math.min(maxY, Math.max(minY, y)),
  ];
}

/**
 * Direction (world space) from the Earth centre toward the camera for the
 * zoom flight. Fixed per layout, never taken from the current camera: the
 * ambient camera roams, and an approach from the far side puts the core
 * between the camera and the Earth. Portrait approaches from the viewer's
 * right-front; wide screens from the viewer's front-right.
 */
export function earthApproachDir(aspect: number): [number, number, number] {
  const raw: [number, number, number] = aspect >= 1.1 ? [-0.25, 0.31, 0.91] : [0.7, 0.4, 0.58];
  const len = Math.hypot(raw[0], raw[1], raw[2]);
  return [raw[0] / len, raw[1] / len, raw[2] / len];
}

/**
 * Where the secondary Earth's disc centre should sit on screen.
 *
 * - Zoomed in (`zoomed`): the centre of the free band (between the caption and
 *   the dock) so the whole globe is framed clear of fixed UI.
 * - World view: beside the core to its lower right, kept inside the band and
 *   clear of the core disc; when the core fills the band (phone world view)
 *   the Earth tucks into the lower-right corner, as far from the core as the
 *   band allows.
 */
export function placeEarthDisc(
  x: number,
  y: number,
  r: number,
  band: EarthSafeRect,
  core?: { x: number; y: number; r: number },
  zoomed = false,
): [number, number] {
  const midX = (band.left + band.right) / 2;
  const midY = (band.top + band.bottom) / 2;
  if (zoomed) return clampDiscIntoRect(midX, midY, r, band);
  if (!core) return clampDiscIntoRect(x, y, r, band);
  const coreR = core.r * 1.08;
  const fits = (px: number, py: number, clearance: number): [number, number] | null => {
    const [qx, qy] = clampDiscIntoRect(px, py, r, band);
    if (Math.hypot(qx - core.x, qy - core.y) < coreR + r + clearance) return null;
    return [qx, qy];
  };
  // Preferred: right of the core, a little below its centre.
  const beside = fits(core.x + coreR + r + 10, core.y + coreR * 0.45, 4);
  if (beside) return beside;
  // Arcs around the core, right-hand side first, then lower-right.
  for (const clearance of [6, -r * 0.45]) {
    for (const a of [0.15, 0.35, 0.55, 0.75, 0.95, 1.15, -0.15, 1.35, 1.55]) {
      const dist = coreR + r + clearance;
      const hit = fits(core.x + Math.cos(a) * dist, core.y + Math.sin(a) * dist, 0);
      if (hit) return hit;
    }
  }
  // The core fills most of the band: choose the corner the disc fits in that
  // is farthest from the core (lower-right wins ties).
  const corners: Array<[number, number]> = [
    [band.right - r, band.bottom - r],
    [band.left + r, band.bottom - r],
    [band.right - r, band.top + r],
    [band.left + r, band.top + r],
  ];
  const [cx, cy] = clampDiscIntoRect(x, y, r, band);
  if (Math.hypot(cx - core.x, cy - core.y) >= coreR + r * 0.45) return [cx, cy];
  let best = corners[0];
  let bestD = -1;
  for (const c of corners) {
    const d = Math.hypot(c[0] - core.x, c[1] - core.y);
    if (d > bestD + 0.5) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
