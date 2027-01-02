/**
 * LÉLU — SCENE3D: EDITABLE GEOMETRY, MODIFIERS AND TEXTURES
 *
 * What the 3D World Expansion adds to the Scene3D program, kept beside it so Scene3D stays one scene format:
 *   shapes      extrude (an outline, with holes), lathe (a turned profile), tube (a path), mesh (own triangles)
 *   modifiers   taper, twist, bend, stretch, inflate, noise, push (a sculpting stroke), subdivide
 *   textures    wood, brick, marble, checker, stripes, fabric, noise, scales, or a picture; each with real relief
 * Deterministic, no DOM: the same object builds in the browser, in a worker and in a test.
 */
import type * as ThreeNS from "three";
import { clamp, fbm, noise2D } from "./Rng";

type THREE = typeof ThreeNS;
export type V3 = [number, number, number];

export const ADVANCED = ["extrude", "lathe", "tube", "mesh"] as const;
export const MODIFIERS = ["taper", "twist", "bend", "stretch", "inflate", "noise", "push", "subdivide"] as const;
export const TEXTURES = ["checker", "stripes", "noise", "wood", "brick", "marble", "fabric", "scales", "image"] as const;
export const MESH_LIMIT = { vertices: 60_000, points: 400 };

/** Own triangles. Treated as immutable: an edit makes a new one, so undo history can share it. */
export interface MeshData { positions: number[]; indices?: number[]; uvs?: number[] }
export interface Modifier { type: (typeof MODIFIERS)[number]; axis?: "x" | "y" | "z"; amount: number; at?: V3; radius?: number }
export interface SceneTexture { kind: (typeof TEXTURES)[number]; color2?: string; scale: number; bump: number; image?: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nums = (v: unknown, max: number): number[] | null => (Array.isArray(v) || ArrayBuffer.isView(v)) && (v as number[]).length <= max && Array.prototype.every.call(v, Number.isFinite) ? (Array.isArray(v) ? v as number[] : Array.from(v as unknown as number[])) : null;

export function readMesh(v: unknown): MeshData | string {
  if (!isObj(v)) return "mesh needs {positions, indices?}";
  const positions = nums(v.positions, MESH_LIMIT.vertices * 3);
  if (!positions || positions.length < 9 || positions.length % 3) return `mesh positions must be 9 to ${MESH_LIMIT.vertices * 3} numbers in threes`;
  const n = positions.length / 3;
  let indices: number[] | undefined;
  if (v.indices !== undefined) {
    const i = nums(v.indices, MESH_LIMIT.vertices * 6);
    if (!i || i.length % 3 || i.some((x) => x < 0 || x >= n || x !== Math.floor(x))) return "mesh indices must be whole triangles that point at its vertices";
    indices = i;
  }
  const uvs = nums(v.uvs, n * 2);
  return { positions, ...(indices ? { indices } : {}), ...(uvs && uvs.length === n * 2 ? { uvs } : {}) };
}

/** 2D or 3D points for an outline, a profile or a path. */
export function readPoints(v: unknown): number[][] | undefined {
  if (!Array.isArray(v) || v.length < 2 || v.length > MESH_LIMIT.points) return undefined;
  const ok = v.every((p) => Array.isArray(p) && p.length >= 2 && p.length <= 3 && p.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e4));
  return ok ? (v as number[][]) : undefined;
}

export function readModifiers(v: unknown): Modifier[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter(isObj).filter((m) => (MODIFIERS as readonly unknown[]).includes(m.type)).slice(0, 64).map((m): Modifier => ({
    type: m.type as Modifier["type"],
    axis: (["x", "y", "z"].includes(String(m.axis)) ? m.axis : "y") as "y",
    amount: clamp(Number.isFinite(m.amount) ? Number(m.amount) : 0, -720, 720),
    ...(Array.isArray(m.at) && m.at.length === 3 && m.at.every((n) => Number.isFinite(n)) ? { at: m.at as V3 } : {}),
    ...(Number.isFinite(m.radius) ? { radius: clamp(Number(m.radius), 0.001, 100) } : {}),
  }));
  return out.length ? out : undefined;
}

export function readTexture(v: unknown, hex: (x: unknown, f: string) => string): SceneTexture | undefined {
  const t = typeof v === "string" ? { kind: v } : isObj(v) ? v : null;
  if (!t || !(TEXTURES as readonly unknown[]).includes(t.kind)) return undefined;
  const r = t as Record<string, unknown>;
  if (r.kind === "image" && typeof r.image !== "string") return undefined;
  return {
    kind: r.kind as SceneTexture["kind"], scale: clamp(Number.isFinite(r.scale) ? Number(r.scale) : 1, 0.05, 40), bump: clamp(Number.isFinite(r.bump) ? Number(r.bump) : 0.5, 0, 3),
    ...(r.color2 ? { color2: hex(r.color2, "#222222") } : {}), ...(typeof r.image === "string" ? { image: r.image } : {}),
  };
}

/* ---------- geometry ---------- */

export interface AdvancedObject { shape: string; size: Record<string, number>; points?: number[][]; holes?: number[][][]; mesh?: MeshData }

export function advancedGeometry(o: AdvancedObject, T: THREE): ThreeNS.BufferGeometry {
  const s = o.size, seg = Math.round(clamp(s.segments ?? 32, 3, 128));
  if (o.shape === "lathe") {
    const pts = (o.points ?? [[0.001, 0], [0.4, 0], [0.3, 0.6], [0.001, 1]]).map(([r, y]) => new T.Vector2(Math.max(0.0005, r), y));
    return new T.LatheGeometry(pts, seg);
  }
  if (o.shape === "tube") {
    const pts = (o.points ?? [[0, 0, 0], [0, 1, 0]]).map((p) => new T.Vector3(p[0], p[1], p[2] ?? 0));
    const closed = s.closed === 1;
    return new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), Math.min(400, pts.length * 10), s.radius ?? 0.08, Math.min(seg, 24), closed);
  }
  if (o.shape === "extrude") {
    const outline = o.points ?? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    for (const h of o.holes ?? []) shape.holes.push(new T.Path(h.map(([x, y]) => new T.Vector2(x, y))));
    const depth = s.depth ?? 0.3, bevel = clamp(s.bevel ?? 0, 0, depth / 2);
    const g = new T.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 12 });
    g.translate(0, 0, -depth / 2 + bevel);
    return g;
  }
  const g = new T.BufferGeometry(), m = o.mesh;
  if (!m) return new T.BoxGeometry(1, 1, 1);
  g.setAttribute("position", new T.Float32BufferAttribute(m.positions, 3));
  if (m.uvs) g.setAttribute("uv", new T.Float32BufferAttribute(m.uvs, 2));
  if (m.indices) g.setIndex(m.indices);
  g.computeVertexNormals();
  return g;
}

/** Split every triangle into four, so a smooth modifier has something to bend. Keeps UVs. */
function subdivide(g: ThreeNS.BufferGeometry, T: THREE): ThreeNS.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g, p = src.getAttribute("position"), uv = src.getAttribute("uv");
  const P: number[] = [], U: number[] = [];
  const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0];
  const mid = (a: number[], b: number[]) => a.map((n, i) => (n + b[i]) / 2);
  const put = (...v: number[][]) => v.forEach((q) => { P.push(q[0], q[1], q[2]); U.push(q[3], q[4]); });
  for (let i = 0; i < p.count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); put(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const out = new T.BufferGeometry();
  out.setAttribute("position", new T.Float32BufferAttribute(P, 3));
  out.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
  out.computeVertexNormals();
  if (src !== g) src.dispose();
  g.dispose();
  return out;
}

/** Vertices at the same place share one normal, so a subdivided or sculpted surface has no facets or splits. */
export function smoothNormals(g: ThreeNS.BufferGeometry, creaseDeg = 50): void {
  g.computeVertexNormals();
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), at = new Map<string, number[]>();
  const key = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), l = at.get(k); if (l) l.push(i); else at.set(k, [i]); }
  const src = Float32Array.from(n.array as Float32Array), limit = Math.cos((creaseDeg * Math.PI) / 180);
  for (const l of at.values()) {
    if (l.length < 2) continue;
    for (const i of l) {
      let x = 0, y = 0, z = 0;
      for (const j of l) { const d = src[i * 3] * src[j * 3] + src[i * 3 + 1] * src[j * 3 + 1] + src[i * 3 + 2] * src[j * 3 + 2]; if (d >= limit) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; } }
      const m = Math.hypot(x, y, z) || 1;
      n.setXYZ(i, x / m, y / m, z / m);
    }
  }
}

export function applyModifiers(input: ThreeNS.BufferGeometry, mods: Modifier[] | undefined, T: THREE, seed = 1): ThreeNS.BufferGeometry {
  if (!mods?.length) return input;
  let g = input, moved = false;
  for (const m of mods) {
    if (m.type === "subdivide") {
      for (let k = 0; k < clamp(Math.round(m.amount || 1), 1, 3); k++) { if ((g.index ? g.index.count : g.getAttribute("position").count) > MESH_LIMIT.vertices) break; g = subdivide(g, T); }
      continue;
    }
    moved = true;
    g.computeBoundingBox();
    const box = g.boundingBox!, p = g.getAttribute("position") as ThreeNS.BufferAttribute, a = { x: 0, y: 1, z: 2 }[m.axis ?? "y"], b = (a + 1) % 3, c = (a + 2) % 3;
    const lo = box.min.getComponent(a), span = Math.max(1e-6, box.max.getComponent(a) - lo), mid = [0, 1, 2].map((i) => (box.min.getComponent(i) + box.max.getComponent(i)) / 2);
    const size = Math.max(...[0, 1, 2].map((i) => box.max.getComponent(i) - box.min.getComponent(i)), 1e-6);
    const noise = m.type === "noise" ? noise2D(seed) : null;
    if (m.type === "push" || m.type === "inflate") smoothNormals(g, 180);
    const nor = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)], t = (v[a] - lo) / span;
      if (m.type === "taper") { const k = Math.max(0.001, 1 - m.amount * t); v[b] = mid[b] + (v[b] - mid[b]) * k; v[c] = mid[c] + (v[c] - mid[c]) * k; }
      else if (m.type === "stretch") v[a] = mid[a] + (v[a] - mid[a]) * Math.max(0.01, 1 + m.amount);
      else if (m.type === "twist") { const r = ((m.amount * Math.PI) / 180) * t, x = v[b] - mid[b], y = v[c] - mid[c]; v[b] = mid[b] + x * Math.cos(r) - y * Math.sin(r); v[c] = mid[c] + x * Math.sin(r) + y * Math.cos(r); }
      else if (m.type === "bend") {
        // A true arc: the length along the axis is kept, the far end turns by `amount` degrees.
        const th = (m.amount * Math.PI) / 180;
        if (Math.abs(th) > 1e-4) { const R = span / th, x = v[b] - mid[b], r = th * t; v[a] = lo + (R - x) * Math.sin(r); v[b] = mid[b] + R - (R - x) * Math.cos(r); }
      } else if (m.type === "inflate") { v[0] += nor.getX(i) * m.amount; v[1] += nor.getY(i) * m.amount; v[2] += nor.getZ(i) * m.amount; }
      else if (m.type === "noise") { const f = (fbm(noise!, (v[0] / size) * 5 + v[2] / size * 2, (v[1] / size) * 5 - v[2] / size * 3, 3)) * m.amount; const len = Math.hypot(v[0] - mid[0], v[1] - mid[1], v[2] - mid[2]) || 1; for (let k = 0; k < 3; k++) v[k] += ((v[k] - mid[k]) / len) * f; }
      else if (m.type === "push" && m.at) { const d = Math.hypot(v[0] - m.at[0], v[1] - m.at[1], v[2] - m.at[2]), R = m.radius ?? size * 0.25; if (d < R) { const k = (1 - (d / R) ** 2) ** 2 * m.amount; v[0] += nor.getX(i) * k; v[1] += nor.getY(i) * k; v[2] += nor.getZ(i) * k; } }
      p.setXYZ(i, v[0], v[1], v[2]);
    }
    p.needsUpdate = true;
  }
  if (moved) smoothNormals(g);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/* ---------- textures ---------- */

export interface TexturePixels { data: Uint8Array; width: number; height: number }
/** Decoded pictures, by the key an object's texture names. Filled by preloadImages (browser) or registerImage (tests, importers). */
const PICTURES = new Map<string, TexturePixels>();
export const registerImage = (key: string, px: TexturePixels) => { PICTURES.set(key, px); };
export const pictureOf = (key: string) => PICTURES.get(key);

const rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
const SIZE = 128, CACHE = new Map<string, { color: TexturePixels; normal: TexturePixels | null }>();

/** The colour and the relief (as a normal map) of one surface. The colour is in the texture, so its material colour is white. */
export function texturePixels(t: SceneTexture, color: string, seed = 7): { color: TexturePixels; normal: TexturePixels | null } | null {
  if (t.kind === "image") { const px = t.image ? PICTURES.get(t.image) : undefined; return px ? { color: px, normal: null } : null; }
  const key = `${t.kind}|${color}|${t.color2 ?? ""}|${t.bump}|${seed}`, had = CACHE.get(key);
  if (had) return had;
  const N = SIZE, a = rgb(color), b = rgb(t.color2 ?? (t.kind === "brick" ? "#c9beb0" : t.kind === "marble" ? "#6f6a78" : `#${a.map((n) => Math.round(n * 0.55).toString(16).padStart(2, "0")).join("")}`));
  const noise = noise2D(seed), h = new Float32Array(N * N), mixAt = new Float32Array(N * N);
  // Noise that repeats at the edge: four corners blended, so a tiled surface has no seam.
  const tile = (x: number, y: number, f: number, o: number) => { const u = x / N, v = y / N, s = (i: number, j: number) => fbm(noise, (u + i) * f, (v + j) * f, o); return s(0, 0) * (1 - u) * (1 - v) + s(-1, 0) * u * (1 - v) + s(0, -1) * (1 - u) * v + s(-1, -1) * u * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    let m = 0, r = 0;
    if (t.kind === "checker") { m = (Math.floor(u * 4) + Math.floor(v * 4)) % 2; r = m * 0.2; }
    else if (t.kind === "stripes") { m = Math.sin(u * Math.PI * 16) > 0 ? 1 : 0; r = m * 0.3; }
    else if (t.kind === "noise") { m = clamp(tile(x, y, 6, 4) * 0.9 + 0.5, 0, 1); r = m; }
    else if (t.kind === "wood") { const g = Math.sin((u * 6 + tile(x, y, 2, 3) * 1.4) * Math.PI * 2) * 0.5 + 0.5; m = g * 0.75 + clamp(tile(x, y * 0.2, 22, 2) * 0.5 + 0.2, 0, 0.3); r = 1 - m * 0.5; }
    else if (t.kind === "marble") { m = clamp(1 - Math.abs(Math.sin((u + v + tile(x, y, 3, 4) * 1.2) * Math.PI * 2)) * 3.2, 0, 1) * 0.85; r = 0.5 - m * 0.1; }
    else if (t.kind === "fabric") { const o = Math.floor(u * 32) % 2 === Math.floor(v * 32) % 2, w = Math.sin((o ? u : v) * Math.PI * 64) * 0.5 + 0.5; m = o ? 0.15 : 0.5 * w; r = w; }
    else if (t.kind === "scales") { const row = Math.floor(v * 8), fu = (u * 8 + (row % 2) * 0.5) % 1 - 0.5, fv = (v * 8) % 1, d = Math.hypot(fu, fv * 0.9 - 0.05); m = d > 0.5 ? 1 : d * 0.8; r = clamp(1 - d * 1.5, 0, 1); }
    else { const row = Math.floor(v * 8), fu = (u * 4 + (row % 2) * 0.5) % 1, fv = (v * 8) % 1, mortar = fu < 0.05 || fv < 0.11; m = mortar ? 1 : clamp(tile(x, y, 12, 2) * 0.3, 0, 0.25); r = mortar ? 0 : 0.85 + tile(x, y, 24, 2) * 0.15; }
    mixAt[i] = clamp(m, 0, 1); h[i] = r;
  }
  const data = new Uint8Array(N * N * 4), nd = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, m = mixAt[i], dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * t.bump * 2, dy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * t.bump * 2, l = Math.hypot(dx, dy, 1);
    data.set([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m, 255], i * 4);
    nd.set([(-dx / l) * 127 + 128, (-dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], i * 4);
  }
  const out = { color: { data, width: N, height: N }, normal: t.bump > 0 ? { data: nd, width: N, height: N } : null };
  if (CACHE.size > 60) CACHE.delete(CACHE.keys().next().value as string);
  CACHE.set(key, out);
  return out;
}

/** Decode every picture a program names, so building it is immediate. Browser only; elsewhere pictures are registered. */
export async function preloadImages(images: Record<string, string> | undefined): Promise<void> {
  if (!images || typeof document === "undefined") return;
  await Promise.all(Object.entries(images).map(async ([key, url]) => {
    if (PICTURES.has(key)) return;
    try { const px = await pixelsOf(url, 512, true); PICTURES.set(key, { data: new Uint8Array(px.data.buffer), width: px.width, height: px.height }); } catch { /* an unreadable picture leaves the plain colour */ }
  }));
}

/** A picture's pixels at most `max` wide or high. `flip` stores the bottom row first, as a texture is read. */
export async function pixelsOf(src: string | Blob, max = 256, flip = false): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const im = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("the picture could not be read")); i.src = url; });
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) throw new Error("this browser gave no canvas to read the picture with");
    if (flip) { g.translate(0, c.height); g.scale(1, -1); }
    g.drawImage(im, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height);
    return { data: d.data, width: d.width, height: d.height };
  } finally { if (typeof src !== "string") URL.revokeObjectURL(url); }
}
