/**
 * ==========================================================
 * LÉLU — READING A PICTURE (Mission 47.1, directive section 4)
 *
 * What a picture is made of, measured from its pixels on this device: colours and how they relate, contrast,
 * where the light comes from, whether its edges are straight or curved and which way they run, symmetry,
 * grain, where the weight sits. No model, no upload. It cannot say WHAT is in the picture and never claims to.
 * Pure: an RGBA buffer in, numbers out.
 * ==========================================================
 */
import { chroma, hexToLab, hueOf, labToHex, rgbToLab, type Lab } from "./color";
import type { Form } from "./forms";

export interface Pixels { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export interface Swatch { hex: string; share: number; L: number; C: number; h: number }
export interface ImageFeatures {
  palette: Swatch[];
  relation: "monochrome" | "analogous" | "complementary" | "triadic" | "varied";
  /** 0..1 */
  lightness: number; contrast: number; saturation: number; warmth: number;
  /** Top, middle, bottom averages: the picture's own sky-to-ground. */
  bands: [string, string, string];
  edges: { density: number; straight: number; curved: number; axis: number; diagonal: number; horizontal: number; vertical: number };
  symmetry: { mirror: number; radial: number };
  texture: { energy: number; fine: number };
  /** Direction the light comes from (x right, y up) and how strong the gradient is. */
  light: { from: [number, number]; strength: number };
  highlights: number;
  focus: [number, number];
  /** Few flat colours with dark lines (a drawing) … continuous tone (a photo). */
  drawn: number;
  /** How well each structure explains the measurements, best first. */
  forms: Array<{ form: Form; score: number }>;
}

const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));

/** k-means in OKLab with a deterministic farthest-point start, so the same picture always gives the same palette. */
export function dominantColours(labs: Lab[], k = 7): Array<{ lab: Lab; share: number }> {
  const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 * 1.2 + (a[1] - b[1]) ** 2 * 3 + (a[2] - b[2]) ** 2 * 3;
  const mean: Lab = [0, 0, 0];
  for (const l of labs) for (let c = 0; c < 3; c++) mean[c] += l[c] / labs.length;
  const centres: Lab[] = [labs.reduce((b, l) => (d2(l, mean) < d2(b, mean) ? l : b), labs[0])];
  while (centres.length < k) {
    let best = labs[0], far = -1;
    for (let i = 0; i < labs.length; i += 3) { const m = Math.min(...centres.map((c) => d2(labs[i], c))); if (m > far) { far = m; best = labs[i]; } }
    if (far < 0.0009) break;
    centres.push(best);
  }
  let count: number[] = [];
  for (let it = 0; it < 9; it++) {
    const sum = centres.map(() => [0, 0, 0] as Lab);
    count = centres.map(() => 0);
    for (const l of labs) {
      let b = 0, bd = Infinity;
      for (let j = 0; j < centres.length; j++) { const d = d2(l, centres[j]); if (d < bd) { bd = d; b = j; } }
      count[b]++;
      sum[b][0] += l[0]; sum[b][1] += l[1]; sum[b][2] += l[2];
    }
    centres.forEach((_, j) => { if (count[j]) { centres[j] = [sum[j][0] / count[j], sum[j][1] / count[j], sum[j][2] / count[j]]; } });
  }
  return centres.map((lab, j) => ({ lab, share: count[j] / labs.length })).filter((c) => c.share > 0.004).sort((a, b) => b.share - a.share);
}

function relationOf(p: Swatch[]): ImageFeatures["relation"] {
  const hues = p.filter((s) => s.C > 0.035 && s.share > 0.02).map((s) => s.h);
  if (!hues.length) return "monochrome";
  const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const widest = Math.max(0, ...hues.flatMap((a) => hues.map((b) => gap(a, b))));
  if (widest < 22) return "monochrome";
  if (widest < 65) return "analogous";
  if (widest > 145) return hues.some((a) => hues.some((b) => hues.some((c) => gap(a, b) > 80 && gap(b, c) > 80 && gap(a, c) > 80))) ? "triadic" : "complementary";
  return "varied";
}

export function analyseImage(px: Pixels): ImageFeatures {
  const { data, width: W, height: H } = px;
  if (W < 8 || H < 8 || data.length < W * H * 4) throw new Error("the picture is too small to read");
  const n = W * H, Y = new Float32Array(n), labs: Lab[] = [];
  let sat = 0, warm = 0, opaque = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    const l = rgbToLab(r, g, b);
    Y[i] = l[0];
    if (a < 20) continue; // transparent: not part of the picture
    opaque++;
    if (i % Math.max(1, Math.floor(n / 9000)) === 0) labs.push(l);
    sat += chroma(l); warm += l[1] * 0.7 + l[2];
  }
  if (!labs.length) throw new Error("the picture is empty");
  const palette = dominantColours(labs).map(({ lab, share }) => ({ hex: labToHex(lab), share, L: lab[0], C: chroma(lab), h: hueOf(lab) }));
  const sorted = Float32Array.from(Y).sort(), at = (q: number) => sorted[Math.min(n - 1, Math.floor(q * n))];
  const lightness = Y.reduce((s, v) => s + v, 0) / n, contrast = clamp(at(0.95) - at(0.05));

  const bands = [0, 1, 2].map((k) => {
    const s: Lab = [0, 0, 0];
    let c = 0;
    for (let y = Math.floor((k * H) / 3); y < Math.floor(((k + 1) * H) / 3); y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4, l = rgbToLab(data[i], data[i + 1], data[i + 2]); s[0] += l[0]; s[1] += l[1]; s[2] += l[2]; c++; }
    return labToHex([s[0] / c, s[1] / c, s[2] / c]);
  }) as [string, string, string];

  // Edges: a structure tensor per neighbourhood. Coherent = one direction (a straight run); its direction
  // compared a few pixels further along tells a straight edge from a curved one.
  const gx = new Float32Array(n), gy = new Float32Array(n);
  let detail = 0, fine = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    gx[i] = (Y[i + 1] - Y[i - 1]) * 2 + Y[i - W + 1] - Y[i - W - 1] + Y[i + W + 1] - Y[i + W - 1];
    gy[i] = (Y[i + W] - Y[i - W]) * 2 + Y[i + W - 1] - Y[i - W - 1] + Y[i + W + 1] - Y[i - W + 1];
    const lap = Math.abs(4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - W] - Y[i + W]);
    detail += lap;
    if (lap > 0.025 && lap < 0.25) fine++;
  }
  const mag = (i: number) => Math.hypot(gx[i], gy[i]);
  const T = 0.22, angle = new Float32Array(n).fill(-1);
  let edge = 0, coherent = 0, axis = 0, diagonal = 0, horizontal = 0, vertical = 0;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = y * W + x;
    if (mag(i) < T) continue;
    edge++;
    let xx = 0, yy = 0, xy = 0;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = i + v * W + u; xx += gx[j] ** 2; yy += gy[j] ** 2; xy += gx[j] * gy[j]; }
    const coh = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-6);
    if (coh < 0.72) continue;
    coherent++;
    // Direction ALONG the edge, 0..180 (0 = horizontal line).
    const a = (((Math.atan2(2 * xy, xx - yy) / 2) * 180) / Math.PI + 90 + 180) % 180;
    angle[i] = a;
    const off = Math.min(a % 90, 90 - (a % 90));
    if (off < 9) axis++;
    else if (off > 16) diagonal++;
    if (a < 25 || a > 155) horizontal++;
    else if (a > 65 && a < 115) vertical++;
  }
  let turned = 0, straight = 0;
  for (let y = 8; y < H - 8; y++) for (let x = 8; x < W - 8; x++) {
    const a = angle[y * W + x];
    if (a < 0) continue;
    const t = (a * Math.PI) / 180;
    let best = -1;
    for (const s of [6, -6]) for (let o = -2; o <= 2; o++) {
      const X = Math.round(x + Math.cos(t) * s - Math.sin(t) * o), YY = Math.round(y + Math.sin(t) * s + Math.cos(t) * o), b = angle[YY * W + X];
      if (b >= 0) { const d = Math.min(Math.abs(a - b), 180 - Math.abs(a - b)); if (best < 0 || d < best) best = d; }
    }
    if (best < 0) continue;
    if (best > 6 && best < 50) turned++;
    else if (best <= 4) straight++;
  }
  const co = Math.max(1, coherent), runs = Math.max(1, turned + straight);

  const cell = 24, grid = new Float32Array(cell * cell), gc = new Float32Array(cell * cell);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = Math.floor((y / H) * cell) * cell + Math.floor((x / W) * cell); grid[g] += Y[y * W + x]; gc[g]++; }
  for (let i = 0; i < grid.length; i++) grid[i] /= gc[i] || 1;
  const mean = grid.reduce((s, v) => s + v, 0) / grid.length, vari = grid.reduce((s, v) => s + (v - mean) ** 2, 0) / grid.length + 1e-6;
  const corr = (f: (x: number, y: number) => number) => { let s = 0; for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) s += (grid[y * cell + x] - mean) * (grid[f(x, y)] - mean); return clamp(s / grid.length / vari); };
  // A picture with no large-scale variation is trivially "symmetric"; that says nothing about its form.
  const telling = clamp(vari / 0.003);
  const mirror = corr((x, y) => y * cell + (cell - 1 - x)) * telling;
  // Round a centre: how much of the variation is explained by distance from the middle alone. (Comparing with a
  // quarter turn would miss anything with six petals.)
  const rings = Array.from({ length: 12 }, () => [0, 0]), ringOf = (x: number, y: number) => Math.min(11, Math.floor((Math.hypot(x - (cell - 1) / 2, y - (cell - 1) / 2) / cell) * 17));
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const r = rings[ringOf(x, y)]; r[0] += grid[y * cell + x] - mean; r[1]++; }
  const radial = clamp((rings.reduce((s, r) => s + (r[1] ? (r[0] * r[0]) / r[1] : 0), 0) / grid.length / vari) * 1.25) * telling;

  let lx = 0, ly = 0, fx = 0, fy = 0, fw = 0, hi = 0;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { const v = grid[y * cell + x] - mean; lx += v * (x / (cell - 1) - 0.5); ly -= v * (y / (cell - 1) - 0.5); }
  for (let y = 1; y < H - 1; y += 2) for (let x = 1; x < W - 1; x += 2) { const i = y * W + x, w = mag(i) + Math.abs(Y[i] - lightness) * 0.4; fx += (x / W) * w; fy += (y / H) * w; fw += w; if (Y[i] > 0.93) hi++; }
  const lm = Math.hypot(lx, ly), strength = clamp((lm / (cell * cell)) * 28);

  const big = palette.slice(0, 5).reduce((s, p) => s + p.share, 0);
  const flat = 1 - clamp((fine / n) * 3.2), light = palette.filter((p) => p.L > 0.85).reduce((s, p) => s + p.share, 0), darkLine = palette.some((p) => p.L < 0.42 && p.share < 0.24);
  const drawn = clamp((light > 0.45 ? 0.25 : 0) + (darkLine && light > 0.4 ? 0.5 : 0) + (flat > 0.7 ? 0.25 : 0)) * clamp(big + 0.05);

  const edges = { density: clamp((edge / n) * 4), straight: straight / runs, curved: turned / runs, axis: axis / co, diagonal: diagonal / co, horizontal: horizontal / co, vertical: vertical / co };
  const texture = { energy: clamp((detail / n) * 9), fine: clamp((fine / n) * 2.4) };
  const saturation = clamp(sat / opaque / 0.18), warmth = clamp(warm / opaque / 0.18, -1, 1), highlights = clamp((hi / (n / 4)) * 5);
  const cool = clamp(-warmth), seen = clamp(edges.density * 6);
  const green = palette.filter((p) => p.C > 0.03 && p.h > 95 && p.h < 165).reduce((s, p) => s + p.share, 0);
  const pinkish = palette.filter((p) => p.C > 0.05 && (p.h > 320 || p.h < 34)).reduce((s, p) => s + p.share, 0);
  const scores: Array<[Form, number]> = [
    ["circuit", edges.axis * edges.straight * 1.25 * seen],
    ["crystalline", (edges.diagonal * edges.straight * 1.15 + highlights * 0.12 + cool * 0.08) * seen],
    ["petal", (edges.curved * 0.75 + radial * 0.5 + pinkish * 0.25) * clamp(0.35 + radial + pinkish * 0.6)],
    ["fluid", (edges.curved * 0.55 + edges.horizontal * 0.5 + cool * 0.4) * (1 - edges.axis * 0.45) * (1 - texture.energy * 0.2)],
    ["branching", edges.vertical * 0.4 + texture.energy * 0.35 + green * 0.7 - edges.axis * edges.straight * 0.5],
    ["handdrawn", drawn * 0.95],
    ["neutral", 0.16],
  ];
  return { palette, relation: relationOf(palette), lightness, contrast, saturation, warmth, bands, edges, symmetry: { mirror, radial }, texture, light: { from: lm < 1e-4 ? [0, 1] : [lx / lm, ly / lm], strength }, highlights, focus: [fx / fw, fy / fw], drawn, forms: scores.map(([form, s]) => ({ form, score: Math.round(clamp(s) * 1000) / 1000 })).sort((a, b) => b.score - a.score) };
}

/** Plain sentences for the person who chose the picture. */
export function describeFeatures(f: ImageFeatures): string[] {
  const pct = (n: number) => `${Math.round(n * 100)}%`, e = f.edges;
  return [
    `Colours: ${f.palette.length} main ones, ${f.relation}, ${f.warmth > 0.15 ? "warm" : f.warmth < -0.15 ? "cool" : "neutral"}; ${f.lightness > 0.62 ? "light" : f.lightness < 0.4 ? "dark" : "mid-toned"}, contrast ${pct(f.contrast)}`,
    `Shapes: edges ${e.curved > 0.45 ? "mostly curved" : e.axis > 0.6 ? "mostly level and upright" : e.diagonal > 0.45 ? "mostly slanted and straight" : "mixed"} (${pct(e.curved)} curved, ${pct(e.axis)} level or upright)`,
    `Light: from ${f.light.strength < 0.08 ? "all sides" : `the ${f.light.from[1] > 0.4 ? "upper " : f.light.from[1] < -0.4 ? "lower " : ""}${f.light.from[0] > 0.3 ? "right" : f.light.from[0] < -0.3 ? "left" : "middle"}`}`,
    `Surface: ${f.drawn > 0.6 ? "drawn, flat areas and lines" : f.texture.energy > 0.45 ? "busy, fine grain" : f.texture.energy > 0.18 ? "some grain" : "smooth"}; ${f.symmetry.radial > 0.5 ? "arranged round a centre" : f.symmetry.mirror > 0.6 ? "left and right mirror each other" : "free composition"}`,
  ];
}
export const swatchOf = (hex: string, share = 0): Swatch => { const l = hexToLab(hex); return { hex, share, L: l[0], C: chroma(l), h: hueOf(l) }; };
