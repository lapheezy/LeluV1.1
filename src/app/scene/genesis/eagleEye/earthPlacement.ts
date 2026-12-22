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
