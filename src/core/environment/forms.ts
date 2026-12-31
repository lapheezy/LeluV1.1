/**
 * ==========================================================
 * LÉLU — THE SHARED FORMS
 *
 * Every environment has one FORM: a structure described as the same number of points in the same order. That
 * is what makes a transition between two worlds a real morph: point i of the ocean's current becomes point i
 * of the forest's tree, in 3D (the stage's MorphField) and in 2D (the veil that crosses open windows), instead
 * of one picture fading into another.
 *
 *   fluid        a spiral current of interleaved waves     crystalline  edges of nested, stretched octahedra
 *   branching    a trunk that splits seven times           circuit      right-angled traces and their pads
 *   petal        cupped rings of petals round a centre     handdrawn    one wandering pen line: star, loop, scribble
 *   neutral      a two-armed galaxy disc                     molten       an eruption that opens into arms
 *   code         columns of marks round a drum                sprayed      a crown tag that runs and spatters
 *   plumed       a fan of feathers, each ending in an eye     chromed      a polished ribbon wound round a ring
 *   inked        a cartoon skyline: roof, yard and a round sun
 *
 * Coordinates: roughly the unit ball, y up. Pure and deterministic (seeded).
 * ==========================================================
 */
import { rng } from "../worlds/noise";

export const FORMS = ["fluid", "branching", "petal", "crystalline", "circuit", "handdrawn", "neutral", "molten", "code", "sprayed", "plumed", "chromed", "inked", "mirrored"] as const;
export type Form = (typeof FORMS)[number];

type P = [number, number, number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Points spread evenly along a list of segments, by length. */
function alongSegments(segments: Array<[P, P]>, n: number, jitter: number, r: () => number): Float32Array {
  const len = segments.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  const total = len.reduce((s, l) => s + l, 0) || 1;
  const out = new Float32Array(n * 3);
  let seg = 0, walked = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / n) * total;
    while (seg < segments.length - 1 && walked + len[seg] < d) walked += len[seg++];
    const [a, b] = segments[seg], t = len[seg] ? Math.min(1, (d - walked) / len[seg]) : 0;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = lerp(a[k], b[k], t) + (r() - 0.5) * jitter;
  }
  return out;
}

export function branchSegments(seed = 11, depth = 6): Array<{ a: P; b: P; level: number }> {
  const r = rng(seed);
  const out: Array<{ a: P; b: P; level: number }> = [];
  const grow = (p: P, dir: P, l: number, level: number) => {
    const b: P = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l];
    out.push({ a: p, b, level });
    if (level >= depth) return;
    const kids = level < 2 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const s = 0.62 + level * 0.06;
      const d: P = [dir[0] + (r() - 0.5) * s * 2, dir[1] * 0.82 + 0.22, dir[2] + (r() - 0.5) * s * 2];
      const m = Math.hypot(...d);
      grow(b, [d[0] / m, d[1] / m, d[2] / m], l * (0.7 + r() * 0.12), level + 1);
    }
  };
  grow([0, -1, 0], [0, 1, 0], 0.55, 0);
  return out;
}

export function circuitSegments(seed = 17, traces = 34): Array<[P, P]> {
  const r = rng(seed);
  const snap = (v: number) => Math.round(v * 6) / 6;
  const out: Array<[P, P]> = [];
  for (let i = 0; i < traces; i++) {
    // Traces leave a central chip, turn at right angles and end in a pad.
    const side = i % 4, off = snap((r() - 0.5) * 0.66);
    let p: P = side === 0 ? [0.34, off, 0] : side === 1 ? [-0.34, off, 0] : side === 2 ? [off, 0.34, 0] : [off, -0.34, 0];
    let horizontal = side < 2;
    const sx = Math.sign(p[0]) || (r() > 0.5 ? 1 : -1), sy = Math.sign(p[1]) || (r() > 0.5 ? 1 : -1);
    for (let k = 0; k < 4; k++) {
      const step = (1 + Math.floor(r() * 2)) / 6;
      const q: P = horizontal ? [p[0] + sx * step, p[1], p[2]] : [p[0], p[1] + sy * step, p[2]];
      if (k === 1) q[2] = snap((r() - 0.5) * 0.7);
      out.push([p, q]);
      p = q;
      horizontal = !horizontal;
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, b = ((k + 1) / 6) * Math.PI * 2, w = 0.035;
      out.push([[p[0] + Math.cos(a) * w, p[1] + Math.sin(a) * w, p[2]], [p[0] + Math.cos(b) * w, p[1] + Math.sin(b) * w, p[2]]]);
    }
  }
  const c = 0.34;
  for (const z of [-0.06, 0.06]) out.push([[-c, -c, z], [c, -c, z]], [[c, -c, z], [c, c, z]], [[c, c, z], [-c, c, z]], [[-c, c, z], [-c, -c, z]]);
  return out;
}

const OCTA: P[] = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]];
function crystalSegments(): Array<[P, P]> {
  const out: Array<[P, P]> = [];
  const shard = (cx: number, cy: number, cz: number, w: number, h: number, tilt: number, turn: number) => {
    const at = ([x, y, z]: P): P => {
      const X = x * Math.cos(turn) - z * Math.sin(turn), Z = x * Math.sin(turn) + z * Math.cos(turn);
      return [cx + X * w + y * h * Math.sin(tilt), cy + y * h * Math.cos(tilt), cz + Z * w];
    };
    const ring = OCTA.map(([x, , z]) => at([x, 0.25, z]));
    const base = OCTA.map(([x, , z]) => at([x * 0.72, -1, z * 0.72]));
    const top = at([0, 1, 0]);
    for (let i = 0; i < 4; i++) out.push([ring[i], ring[(i + 1) % 4]], [ring[i], top], [ring[i], base[i]], [base[i], base[(i + 1) % 4]]);
  };
  shard(0, 0.05, 0, 0.3, 0.95, 0, 0.4);
  shard(-0.42, -0.35, 0.1, 0.2, 0.62, -0.45, 0.9);
  shard(0.44, -0.3, 0.05, 0.22, 0.66, 0.42, 0.1);
  shard(-0.16, -0.5, 0.42, 0.15, 0.44, -0.2, 0.2);
  shard(0.2, -0.52, -0.4, 0.16, 0.46, 0.25, 1.2);
  shard(-0.72, -0.62, -0.1, 0.12, 0.34, -0.7, 0.5);
  shard(0.76, -0.6, -0.08, 0.12, 0.36, 0.72, 0.7);
  return out;
}

function handStroke(n: number, r: () => number): Float32Array {
  const pts: P[] = [];
  const add = (count: number, f: (t: number) => [number, number]) => {
    for (let i = 0; i <= count; i++) {
      const [x, y] = f(i / count);
      pts.push([x + (r() - 0.5) * 0.025, y + (r() - 0.5) * 0.025, (r() - 0.5) * 0.06]);
    }
  };
  // a star drawn in one go, a planet with a ring, a loop, a squiggle underneath
  add(60, (t) => { const k = t * 5, i = Math.floor(k), f = k - i, v = (j: number) => { const a = -Math.PI / 2 + (j * 4 * Math.PI) / 5; return [Math.cos(a) * 0.62, -Math.sin(a) * 0.62 + 0.18] as const; }; const a = v(i), b = v(i + 1); return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; });
  add(60, (t) => [0.68 + Math.cos(t * 12.9) * 0.2, 0.68 + Math.sin(t * 12.9) * 0.2]);
  add(50, (t) => [0.68 + Math.cos(t * 6.4) * 0.36, 0.68 + Math.sin(t * 6.4) * 0.09 + Math.cos(t * 6.4) * 0.08]);
  add(70, (t) => [-0.72 + Math.cos(t * 19) * 0.24 * t, 0.62 + Math.sin(t * 19) * 0.24 * t]);
  add(90, (t) => [lerp(-0.95, 0.95, t), -0.72 + Math.sin(t * 38) * 0.11]);
  add(40, (t) => [lerp(-0.7, 0.75, t), -0.93 + Math.sin(t * 5) * 0.03]);
  return alongSegments(pts.slice(1).map((p, i) => [pts[i], p] as [P, P]), n, 0.012, r);
}

/** A crown in one hand movement: the tag that is put over a finished piece. */
const CROWN: P[] = ([[-0.78, -0.3], [-0.95, 0.5], [-0.46, 0.08], [0, 0.78], [0.46, 0.08], [0.95, 0.5], [0.78, -0.3], [-0.84, -0.34], [0.9, -0.44]] as const).map(([x, y]) => [x, y, 0]);
function sprayPoint(t: number, r: () => number, stroke: Float32Array, i: number): P {
  // Most of the paint is on the line, thick in the middle; some hangs from it, some never reached it.
  const soft = () => (r() + r() - 1) * 0.075;
  if (t < 0.7) return [stroke[i * 3] + soft(), stroke[i * 3 + 1] + soft(), (r() - 0.5) * 0.16];
  if (t < 0.8) { const b = Math.floor(r() * 3), a = r() * Math.PI * 2, k = Math.sqrt(r()) * 0.13; return [(b - 1) * 0.96 + Math.cos(a) * k, (b === 1 ? 0.93 : 0.66) + Math.sin(a) * k, (r() - 0.5) * 0.16]; }
  if (t < 0.92) { const d = Math.floor(r() * 9), x = -0.72 + d * 0.18 + (r() - 0.5) * 0.025; return [x, -0.36 - r() * (0.16 + ((d * 5) % 9) * 0.07), 0.04]; }
  const a = r() * Math.PI * 2, k = 0.55 + r() * 0.7; return [Math.cos(a) * k * 1.1, Math.sin(a) * k * 0.9, (r() - 0.5) * 0.5];
}

/** A fan of peacock feathers: eleven shafts from one stem, each ending in a ringed eye. */
function plumePoint(t: number, r: () => number): P {
  const feathers = 11, f = Math.min(feathers - 1, Math.floor(t * feathers)), u = t * feathers - f, ang = -1.18 + (f / (feathers - 1)) * 2.36;
  const len = 0.95 + 0.5 * Math.cos(ang * 0.82), sx = Math.sin(ang), sy = Math.cos(ang), px = -sy, py = sx, bx = 0, by = -0.72;
  const tx = bx + sx * len, ty = by + sy * len;
  if (u < 0.78) { const a = (u / 0.78) * (len - 0.16), w = (r() - 0.5) * (0.05 + 0.1 * Math.sin((u / 0.78) * Math.PI)); return [bx + sx * a + px * w, by + sy * a + py * w, (r() - 0.5) * 0.08]; }
  // the eye: a ring of dots round the tip and a few inside it
  const k = (u - 0.78) / 0.22, a2 = k * Math.PI * 6 + f, rad = k < 0.62 ? 0.115 : 0.05 * Math.sqrt(r());
  return [tx + Math.cos(a2) * rad + px * (r() - 0.5) * 0.03, ty * 0.98 + Math.sin(a2) * rad * 0.8 + py * (r() - 0.5) * 0.03, (r() - 0.5) * 0.12];
}

/** A polished ribbon wound round a ring: the tube runs faster than the ring, so it reads as liquid metal turning. */
function chromePoint(t: number, r: () => number): P {
  const a = t * Math.PI * 2, u = a * 3 + 0.6, rr = 1.02 + 0.3 * Math.cos(u) + (r() - 0.5) * 0.05;
  return [Math.cos(a) * rr, 0.3 * Math.sin(u) * 1.6 + (r() - 0.5) * 0.03, Math.sin(a) * rr];
}

/** One ink line round a little cartoon skyline: the side of a house, its roof, the yard and the sun. */
function inkPoint(t: number, r: () => number): P {
  const u = t * 5, seg = Math.floor(u), f = u - seg;
  const line = (a: [number, number], b: [number, number]): [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  let p: [number, number];
  if (seg === 0) p = line([-1.45, -0.6], [-1.45, 0.0]);
  else if (seg === 1) p = line([-1.45, 0.0], [-0.85, 0.55]);
  else if (seg === 2) p = line([-0.85, 0.55], [-0.25, 0.0]);
  else if (seg === 3) p = line([-0.25, 0.0], [0.15, 0.0]);
  else { const a = f * Math.PI * 2.2; p = [0.72 + Math.cos(a) * 0.42, 0.34 + Math.sin(a) * 0.42]; }
  return [p[0] + (r() - 0.5) * 0.05, p[1] + (r() - 0.5) * 0.05, (r() - 0.5) * 0.25];
}

/** A hall of mirrors: nested rectangular frames stepping back into depth along z; the view down a corridor of parallel mirrors. */
function mirrorPoint(t: number, r: () => number): P {
  const frames = 7, u = t * frames, f = Math.min(frames - 1, Math.floor(u)), k = u - f;
  const shrink = 1 - f / frames, w = 1.32 * shrink + 0.1, h = 0.86 * shrink + 0.08, z = 0.5 - (f / (frames - 1)) * 1.3;
  const per = k * 4, side = Math.floor(per) % 4, q = per - Math.floor(per);
  let x = 0, y = 0;
  if (side === 0) { x = -w + 2 * w * q; y = h; } else if (side === 1) { x = w; y = h - 2 * h * q; } else if (side === 2) { x = w - 2 * w * q; y = -h; } else { x = -w; y = -h + 2 * h * q; }
  return [x + (r() - 0.5) * 0.03, y + (r() - 0.5) * 0.03, z + (r() - 0.5) * 0.04];
}

/** n points of a form (length 3n). The same n gives matching point order across forms, ready to morph. */
export function formPoints(form: Form, n: number, seed = 3): Float32Array {
  const r = rng(seed * 101 + 7);
  if (form === "branching") return alongSegments(branchSegments().map((s) => [s.a, s.b] as [P, P]), n, 0.035, r);
  if (form === "circuit") return alongSegments(circuitSegments(), n, 0.008, r);
  if (form === "crystalline") return alongSegments(crystalSegments(), n, 0.012, r);
  if (form === "handdrawn") return handStroke(n, r);
  const out = new Float32Array(n * 3);
  const stroke = form === "sprayed" ? alongSegments(CROWN.slice(1).map((p, i) => [CROWN[i], p] as [P, P]), Math.ceil(n * 0.7), 0, r) : out;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    let p: P;
    if (form === "fluid") {
      const strand = i % 7, u = t * Math.PI * 5 + strand * 0.9, rad = 0.12 + t * 0.92;
      p = [Math.cos(u) * rad, Math.sin(u * 1.7 + strand) * 0.17 * (0.4 + t) + (strand - 3) * 0.045, Math.sin(u) * rad];
    } else if (form === "petal") {
      const ring = Math.min(3, Math.floor(t * 4.2)), petals = [5, 8, 11, 13][ring];
      const a = r() * Math.PI * 2 + ring * 0.35;
      const lobe = Math.abs(Math.cos((petals / 2) * a)) ** 0.55, k = r() < 0.55 ? 0.9 + r() * 0.1 : Math.sqrt(r());
      const R = (0.24 + ring * 0.25) * lobe * k;
      // Opened toward the viewer, not seen from the side: the disc is tipped up so its rings face the camera.
      const x = Math.cos(a) * R, y = 0.3 - ring * 0.16 + (k ** 2.2) * (0.3 - ring * 0.08), z = Math.sin(a) * R, c = Math.cos(1.15), s = Math.sin(1.15);
      p = [x, y * c - z * s, y * s + z * c];
    } else if (form === "molten") {
      // A throat of fire, arcs that fall back, and the arms the rest of it becomes.
      const a = r() * Math.PI * 2;
      if (t < 0.22) { const h = r(), w = 0.05 + h * h * 0.2; p = [Math.cos(a + h * 5) * w, -1 + h * 1.25, Math.sin(a + h * 5) * w]; }
      else if (t < 0.5) { const jet = Math.floor(r() * 15), b = (jet / 15) * Math.PI * 2, u = r(), R = 0.35 + ((jet * 7) % 5) * 0.12; p = [Math.cos(b) * u * R * 1.5, -0.85 + 4 * (0.95 + ((jet * 3) % 4) * 0.12) * u * (1 - u) + u * 0.12, Math.sin(b) * u * R * 1.5]; }
      else { const u = Math.sqrt((t - 0.5) * 2), arm = i % 3, k = u * 5.2 + (arm * Math.PI * 2) / 3; p = [Math.cos(k) * u, 0.42 + (r() - 0.5) * 0.24 * (1.2 - u) - u * 0.12, Math.sin(k) * u]; p = [p[0] + (r() - 0.5) * 0.09, p[1] + p[2] * 0.25, p[2] + (r() - 0.5) * 0.09]; }
    } else if (form === "code") {
      // Forty columns round two drums; the marks in each stand on one pitch, like letters.
      const c = i % 40, inner = c % 3 === 0, b = (c / 40) * Math.PI * 2, R = inner ? 0.42 : 0.95, tall = 0.35 + ((c * 7) % 11) / 11 * 0.6, row = Math.floor(r() * 22) / 22, bit = Math.floor(r() * 3) - 1;
      p = [Math.cos(b) * R - Math.sin(b) * bit * 0.024, (row * 2 - 1) * tall + Math.floor(r() * 3) * 0.018, Math.sin(b) * R + Math.cos(b) * bit * 0.024];
      out.set(p, i * 3);
      continue;
    } else if (form === "sprayed") {
      p = sprayPoint(t, r, stroke, i);
    } else if (form === "plumed") {
      p = plumePoint(t, r);
    } else if (form === "chromed") {
      p = chromePoint(t, r);
    } else if (form === "inked") {
      p = inkPoint(t, r);
    } else if (form === "mirrored") {
      p = mirrorPoint(t, r);
    } else {
      const arm = i % 2, u = Math.sqrt(t) * 7.5 + arm * Math.PI, rad = Math.sqrt(t) + (r() - 0.5) * 0.12;
      p = [Math.cos(u) * rad, (r() - 0.5) * 0.14 * (1.2 - t), Math.sin(u) * rad];
    }
    out.set([p[0] + (r() - 0.5) * 0.02, p[1] + (r() - 0.5) * 0.02, p[2] + (r() - 0.5) * 0.02], i * 3);
  }
  return out;
}

/** Point-by-point blend of two forms (the CPU version the veil and the tests use; the stage does it in a shader). */
export function morphPoints(from: Float32Array, to: Float32Array, t: number, out = new Float32Array(from.length)): Float32Array {
  const n = from.length / 3;
  for (let i = 0; i < n; i++) {
    // Each point leaves a little after the last one, so the structure unravels and re-knits rather than sliding.
    const k = Math.max(0, Math.min(1, (t * 1.45 - (i / n) * 0.45)));
    const e = k * k * (3 - 2 * k), swirl = Math.sin(e * Math.PI) * 0.35;
    const j = i * 3;
    out[j] = lerp(from[j], to[j], e) + Math.cos(i) * swirl * 0.5;
    out[j + 1] = lerp(from[j + 1], to[j + 1], e) + swirl * 0.35;
    out[j + 2] = lerp(from[j + 2], to[j + 2], e) + Math.sin(i) * swirl * 0.5;
  }
  return out;
}
