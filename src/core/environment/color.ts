/**
 * Colour maths for environments: OKLab (so a blend between two worlds never passes through grey mud) and
 * contrast repair (so a palette read from a photo is still readable). Pure; no three.js, no DOM.
 */
import { contrastRatio, hexToRgb, luminance } from "../interface/DesignTokens";

export type Lab = [number, number, number];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = toLinear(r / 255), G = toLinear(g / 255), B = toLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function labToHex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((c) => Math.round(clamp01(toGamma(clamp01(c))) * 255).toString(16).padStart(2, "0")).join("")}`;
}
export const hexToLab = (hex: string): Lab => rgbToLab(...hexToRgb(hex));
export const chroma = ([, a, b]: Lab): number => Math.hypot(a, b);
export const hueOf = ([, a, b]: Lab): number => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
export const lch = (L: number, C: number, h: number): string => labToHex([L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)]);

/** Perceptual blend of two hex colours. */
export function mixHex(a: string, b: string, t: number): string {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const x = hexToLab(a), y = hexToLab(b);
  return labToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}
/** Same hue and (as far as sRGB allows) chroma, a new lightness 0..1. */
export function withLightness(hex: string, L: number, chromaScale = 1): string {
  const [, a, b] = hexToLab(hex);
  return labToHex([clamp01(L), a * chromaScale, b * chromaScale]);
}

/**
 * The nearest colour to `fg` (same hue) that reaches `min` contrast on every background given. Moves toward
 * whichever end (light or dark) the first background needs; falls back to pure black/white.
 */
export function readableOn(fg: string, backgrounds: string[], min = 4.5): string {
  const worst = (c: string) => Math.min(...backgrounds.map((b) => contrastRatio(c, b)));
  if (worst(fg) >= min) return fg;
  const up = luminance(backgrounds[0]) < 0.18;
  const start = hexToLab(fg)[0];
  for (let i = 1; i <= 40; i++) {
    const L = up ? start + (1 - start) * (i / 40) : start * (1 - i / 40);
    const c = withLightness(fg, L, 1 - i / 50);
    if (worst(c) >= min) return c;
  }
  return worst("#ffffff") > worst("#000000") ? "#ffffff" : "#000000";
}
