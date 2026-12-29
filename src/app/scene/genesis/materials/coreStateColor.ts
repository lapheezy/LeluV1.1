/**
 * The Core's state colour maths, WITHOUT three.js.
 *
 * The engine bus (always mounted, in the first-paint bundle) derives the Core's colour every
 * tick. It used to do that with three's `Color`, and one `import { Color } from "three"` kept the
 * ENTIRE renderer (every class any chunk uses: ~1 MB) in the boot vendor chunk, because the
 * bundler places a package's module once. `LiteColor` is the same arithmetic on the same linear
 * working space three uses (ColorManagement on: hex is sRGB, stored linear, getStyle() back to
 * sRGB), so `copy()` into a real three Color is exact. Consumers that need a real Color call
 * `.copy(liteColor)`, which only reads r, g, b.
 */
import type { EngineWeights } from "../engines/EngineBus";

const toLinear = (c: number): number => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const toSrgb = (c: number): number => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);

export class LiteColor {
  r = 1;
  g = 1;
  b = 1;
  constructor(value?: string | number, g?: number, b?: number) {
    if (typeof value === "string") this.setHex(parseInt(value.replace("#", ""), 16));
    else if (typeof g === "number" && typeof b === "number" && typeof value === "number") this.setRGB(value, g, b);
    else if (typeof value === "number") this.setHex(value);
  }
  setRGB(r: number, g: number, b: number): this { this.r = r; this.g = g; this.b = b; return this; }
  /** sRGB hex -> linear working space, exactly as three's Color.setHex. */
  setHex(hex: number): this {
    return this.setRGB(toLinear(((hex >> 16) & 255) / 255), toLinear(((hex >> 8) & 255) / 255), toLinear((hex & 255) / 255));
  }
  copy(c: { r: number; g: number; b: number }): this { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone(): LiteColor { return new LiteColor(this.r, this.g, this.b); }
  add(c: { r: number; g: number; b: number }): this { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
  multiplyScalar(s: number): this { this.r *= s; this.g *= s; this.b *= s; return this; }
  lerp(c: { r: number; g: number; b: number }, alpha: number): this {
    this.r += (c.r - this.r) * alpha; this.g += (c.g - this.g) * alpha; this.b += (c.b - this.b) * alpha; return this;
  }
  getStyle(): string {
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    return `rgb(${Math.round(toSrgb(clamp(this.r)) * 255)},${Math.round(toSrgb(clamp(this.g)) * 255)},${Math.round(toSrgb(clamp(this.b)) * 255)})`;
  }
}

/** State palette — one hue per engine state of the Core. */
export const CORE_STATE_PALETTE = {
  ocean: new LiteColor("#29d6c6"),
  plasma: new LiteColor("#ff7a1a"),
  electric: new LiteColor("#59d7ff"),
  crystal: new LiteColor("#bfefff"),
  halo: new LiteColor("#c9b8ff"),
  bio: new LiteColor("#4ade80"),
} as const;

export interface CoreStateWeights {
  ocean: number;
  plasma: number;
  electric: number;
  crystal: number;
  halo: number;
  bio: number;
}

/** Universe inputs used to derive the organic (bio) engine channel. */
export interface CoreStateInputs {
  life: number;
  mutation: number;
  emergence: number;
}

/**
 * ONE authoritative derivation of the Core's engine-state weights.
 *
 * The EngineBus channels (smoothed over time) are the single source of
 * truth for which engine state the Core is in; the bio channel falls
 * back to the same universe derivation until the bus has run. Surface,
 * emission, and atmosphere all read from here, so the ONE Core can
 * never wear two different states at once.
 */
export function deriveCoreStateWeights(
  engineWeights: EngineWeights | undefined,
  inputs: CoreStateInputs,
): CoreStateWeights {
  return {
    ocean: engineWeights?.ocean ?? 0,
    plasma: engineWeights?.plasma ?? 1,
    electric: engineWeights?.electric ?? 0,
    crystal: engineWeights?.crystal ?? 0,
    halo: engineWeights?.halo ?? 1,
    bio:
      engineWeights?.bio ??
      Math.min(
        1,
        inputs.life * 0.45 +
          inputs.mutation * 0.35 +
          inputs.emergence * 0.2,
      ),
  };
}

/**
 * Blend the engine-state palette by the live EngineBus weights into
 * `target`. This is the ONE authoritative Core color — surface, glow,
 * emission particles and arcs all read from it.
 */
export function blendCoreStateColorInto(
  target: LiteColor,
  weights: CoreStateWeights,
): void {
  const total =
    weights.ocean +
    weights.plasma +
    weights.electric +
    weights.crystal +
    weights.halo +
    weights.bio;
  const norm = Math.max(0.0001, total);

  target
    .copy(CORE_STATE_PALETTE.ocean)
    .multiplyScalar(weights.ocean / norm)
    .add(CORE_STATE_PALETTE.plasma.clone().multiplyScalar(weights.plasma / norm))
    .add(CORE_STATE_PALETTE.electric.clone().multiplyScalar(weights.electric / norm))
    .add(CORE_STATE_PALETTE.crystal.clone().multiplyScalar(weights.crystal / norm))
    .add(CORE_STATE_PALETTE.halo.clone().multiplyScalar(weights.halo / norm))
    .add(CORE_STATE_PALETTE.bio.clone().multiplyScalar(weights.bio / norm));
}

