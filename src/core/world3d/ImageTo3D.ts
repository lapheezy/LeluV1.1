/**
 * LÉLU — A PICTURE TO EDITABLE 3D PARTS (3D World Expansion)
 *
 * Reads a reference picture on this device, without a model:
 *   1 what is the thing and what is background (transparency, or colours reached from the border)
 *   2 its regions: colours in OKLab, smoothed, joined, and each region's outline
 *   3 how each region is solid: turned on a lathe (an upright shape that mirrors itself), inflated (soft outlines)
 *     or cut from a slab (straight ones); what sits inside another region sits on its surface
 *   4 one named part per region, the picture's own colours on its front
 * Honest limits, kept in the notes: one picture shows one side. Depth and the back are inferred from the outline.
 */
import { dominantColours, type Pixels } from "../environment/imageAnalysis";
import { labToHex, rgbToLab, type Lab } from "../environment/color";
import type { TexturePixels } from "../creative/kit/SceneGeometry";
import type { NewObject } from "./WorldDocument";

export type Solidity = "auto" | "turned" | "soft" | "slab";
export interface PictureParts {
  parts: NewObject[]; /** Texture picture to register under `key` (bottom row first). */ texture: TexturePixels; key: string;
  notes: string[]; /** How the picture was framed, so a render can be laid over it. */ frame: { centre: [number, number]; height: number; width: number };
  mask: Uint8Array; width: number; height: number; palette: string[]; solidity: Record<string, string>; coverage: number;
}

const d2 = (a: Lab, b: Lab) => (a[0] - b[0]) ** 2 * 1.2 + (a[1] - b[1]) ** 2 * 3 + (a[2] - b[2]) ** 2 * 3;

/** Which pixels belong to the thing. */
export function subjectMask(px: Pixels): { mask: Uint8Array; labs: Lab[]; how: string } {
  const { data, width: W, height: H } = px, n = W * H, labs: Lab[] = new Array(n), mask = new Uint8Array(n).fill(1);
  let clear = 0;
  for (let i = 0; i < n; i++) { labs[i] = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); if (data[i * 4 + 3] < 128) { mask[i] = 0; clear++; } }
  if (clear > n * 0.03) return { mask, labs, how: "its transparent background" };
  const border: number[] = [];
  for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) border.push(y * W, y * W + W - 1);
  const tones = dominantColours(border.map((i) => labs[i]), 3).filter((c) => c.share > 0.12), stack = border.filter((i) => tones.some((t) => d2(labs[i], t.lab) < 0.012));
  // Grow inward: a pixel joins when it is like the border, or only a soft step from its neighbour and not far from the border.
  const seen = new Uint8Array(n); for (const i of stack) seen[i] = 1;
  while (stack.length) {
    const i = stack.pop()!; mask[i] = 0; const x = i % W;
    for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= n || seen[j]) continue;
      const near = Math.min(...tones.map((t) => d2(labs[j], t.lab)));
      if (near < 0.012 || (d2(labs[i], labs[j]) < 0.0006 && near < 0.05)) { seen[j] = 1; stack.push(j); }
    }
  }
  return { mask, labs, how: "the colours that reach in from its border" };
}

function components(label: Int16Array, W: number, H: number): { id: Int32Array; list: Array<{ label: number; px: number[] }> } {
  const id = new Int32Array(W * H).fill(-1), list: Array<{ label: number; px: number[] }> = [];
  for (let s = 0; s < label.length; s++) {
    if (label[s] < 0 || id[s] >= 0) continue;
    const px = [s], k = list.length, l = label[s]; id[s] = k;
    for (let q = 0; q < px.length; q++) { const i = px[q], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < label.length && id[j] < 0 && label[j] === l) { id[j] = k; px.push(j); } }
    list.push({ label: l, px });
  }
  return { id, list };
}

/** The outline of a filled mask, walked along pixel corners (so it is exact), then thinned. */
function outline(inside: (x: number, y: number) => boolean, W: number, H: number, tolerance: number): number[][][] {
  const next = new Map<string, Array<[number, number]>>(), key = (x: number, y: number) => `${x},${y}`, add = (a: number, b: number, c: number, d: number) => { const k = key(a, b), l = next.get(k); if (l) l.push([c, d]); else next.set(k, [[c, d]]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(x, y)) { if (!inside(x, y - 1)) add(x, y, x + 1, y); if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1); if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1); if (!inside(x - 1, y)) add(x, y + 1, x, y); }
  const loops: number[][][] = [];
  while (next.size) {
    const start = next.keys().next().value as string; let [x, y] = start.split(",").map(Number); const loop: number[][] = [];
    for (;;) { const k = key(x, y), l = next.get(k); if (!l) break; loop.push([x, y]); const [a, b] = l.pop()!; if (!l.length) next.delete(k); x = a; y = b; if (key(x, y) === start) break; }
    if (loop.length > 7) loops.push(loop);
  }
  const smooth = (l: number[][]) => l.map((_, i) => { const at = (k: number) => l[(i + k + l.length) % l.length]; return [0, 1].map((c) => (at(-2)[c] + at(-1)[c] * 2 + at(0)[c] * 3 + at(1)[c] * 2 + at(2)[c]) / 9); });
  const thin = (l: number[][]): number[][] => { // Ramer–Douglas–Peucker on a closed loop, cut at its two farthest points
    const run = (a: number, b: number): number[] => { let far = 0, at = -1; const [x1, y1] = l[a], [x2, y2] = l[b % l.length], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9; for (let i = a + 1; i < b; i++) { const [x0, y0] = l[i], d = Math.abs((x2 - x1) * (y1 - y0) - (x1 - x0) * (y2 - y1)) / L; if (d > far) { far = d; at = i; } } return far > tolerance ? [...run(a, at), ...run(at, b)] : [a]; };
    let m = 0, best = -1; for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[0][0], l[i][1] - l[0][1]); if (d > best) { best = d; m = i; } }
    return [...run(0, m), ...run(m, l.length)].map((i) => l[i]);
  };
  const area = (l: number[][]) => l.reduce((s, [x, y], i) => { const [a, b] = l[(i + 1) % l.length]; return s + x * b - a * y; }, 0) / 2;
  return loops.map((l) => thin(smooth(l))).filter((l) => l.length >= 3).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
}

/** How far each inside pixel is from the edge (two-pass chamfer). */
function edgeDistance(inside: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H), at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]), D = Math.SQRT2;
  for (let i = 0; i < d.length; i++) d[i] = inside[i] ? 1e6 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D); }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D); }
  return d;
}

const nameOf = (lab: Lab): string => { const C = Math.hypot(lab[1], lab[2]), h = ((Math.atan2(lab[2], lab[1]) * 180) / Math.PI + 360) % 360; if (C < 0.035) return lab[0] > 0.85 ? "white" : lab[0] < 0.3 ? "black" : lab[0] < 0.6 ? "dark grey" : "grey"; if (h < 15 || h >= 345) return "pink"; if (h < 42) return lab[0] < 0.45 ? "brown" : "red"; if (h < 75) return lab[0] < 0.55 ? "brown" : "orange"; if (h < 112) return "yellow"; if (h < 165) return "green"; if (h < 220) return "teal"; if (h < 282) return "blue"; return "purple"; };

export function pictureToParts(px: Pixels, opts: { solidity?: Solidity; height?: number; key?: string; maxParts?: number; picture?: boolean } = {}): PictureParts {
  const { width: W, height: H, data } = px, n = W * H;
  if (W < 16 || H < 16) throw new Error("the picture is too small to read");
  const { mask, labs, how } = subjectMask(px), notes: string[] = [];
  // Keep the real pieces: specks are noise, pinholes are filled.
  const blobs = components(Int16Array.from(mask, (m) => (m ? 0 : -1)), W, H).list, biggest = Math.max(0, ...blobs.map((b) => b.px.length));
  for (const b of blobs) if (b.px.length < Math.max(12, biggest * 0.01)) for (const i of b.px) mask[i] = 0;
  let count = mask.reduce((s, v) => s + v, 0);
  if (count < n * 0.01) throw new Error("no object stands out from the background of this picture; a picture with a plain or transparent background works");
  if (count > n * 0.985) { notes.push("The thing fills the whole picture, so the picture became one relief instead of separate things."); mask.fill(1); count = n; } else notes.push(`The object was told from ${how} (${Math.round((count / n) * 100)}% of the picture).`);

  // Regions of colour.
  const idx: number[] = []; for (let i = 0; i < n; i++) if (mask[i]) idx.push(i);
  const step = Math.max(1, Math.floor(idx.length / 9000)), found = dominantColours(idx.filter((_, i) => i % step === 0).map((i) => labs[i]), 7), tones: Array<{ lab: Lab; share: number }> = [];
  for (const t of found) { const like = tones.find((o) => Math.hypot(o.lab[1] - t.lab[1], o.lab[2] - t.lab[2]) < 0.03 && Math.abs(o.lab[0] - t.lab[0]) < 0.05); if (like) like.share += t.share; else tones.push({ ...t }); }
  let label = new Int16Array(n).fill(-1);
  for (const i of idx) { let b = 0, bd = Infinity; for (let k = 0; k < tones.length; k++) { const t = tones[k].lab, l = labs[i], d = (l[0] - t[0]) ** 2 * 0.55 + (l[1] - t[1]) ** 2 * 4 + (l[2] - t[2]) ** 2 * 4; if (d < bd) { bd = d; b = k; } } label[i] = b; }
  for (let pass = 0; pass < 2; pass++) { const nextL = label.slice(); for (const i of idx) { const x = i % W, y = (i / W) | 0, c = new Map<number, number>(); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const l = label[Y * W + X]; if (l >= 0) c.set(l, (c.get(l) ?? 0) + 1); } nextL[i] = [...c].sort((a, b) => b[1] - a[1])[0][0]; } label = nextL; }
  // Light and shade fade into each other; two real parts meet at a step. Neighbours without a step between them are one.
  {
    const { id, list } = components(label, W, H), pair = new Map<string, { s: number; n: number }>(), up = list.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
    const meet = (a: number, b: number, far: number, back: number) => { if (id[a] < 0 || id[b] < 0 || id[a] === id[b]) return; const k2 = id[a] < id[b] ? `${id[a]}:${id[b]}` : `${id[b]}:${id[a]}`, c = pair.get(k2) ?? { s: 0, n: 0 }; c.s += Math.sqrt(d2(labs[mask[back] ? back : a], labs[mask[far] ? far : b])); c.n++; pair.set(k2, c); };
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 2; x++) { const i = y * W + x; meet(i, i + 1, i + 2, i - 1); meet(i, i + W, i + 2 * W, i - W); }
    for (const [k2, c] of pair) if (c.n > 3 && c.s / c.n < 0.07) { const [a, b] = k2.split(":").map(Number); up[root(a)] = root(b); }
    for (const i of idx) label[i] = root(id[i]);
  }
  const max = opts.maxParts ?? 24;
  for (let guard = 0; guard < 40; guard++) {
    const { id, list } = components(label, W, H), small = list.map((c, i) => ({ c, i })).filter(({ c }) => c.px.length < Math.max(10, count * 0.004)).sort((a, b) => a.c.px.length - b.c.px.length), over = list.length > max && !small.length ? [list.map((c, i) => ({ c, i })).sort((a, b) => a.c.px.length - b.c.px.length)[0]] : small;
    if (!over.length || list.length === 1) break;
    for (const { c, i } of over) { const near = new Map<number, number>(); for (const p of c.px) { const x = p % W; for (const j of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (j >= 0 && j < n && label[j] >= 0 && id[j] !== i) near.set(label[j], (near.get(label[j]) ?? 0) + 1); } const to = [...near].sort((a, b) => b[1] - a[1])[0]; for (const p of c.px) label[p] = to ? to[0] : -1; }
  }
  const { list } = components(label, W, H), regions = list.map((c) => { const f = new Uint8Array(n); let x0 = W, x1 = 0, y0 = H, y1 = 0; const lab: Lab = [0, 0, 0]; for (const i of c.px) { f[i] = 1; const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); for (let k = 0; k < 3; k++) lab[k] += labs[i][k] / c.px.length; } return { px: c.px, own: f, full: f, x0, x1, y0, y1, lab }; }).sort((a, b) => b.px.length - a.px.length);
  // A region that surrounds others is whole underneath them; what it surrounds sits on it.
  for (const r of regions) { const out = new Uint8Array(n), q: number[] = []; const push = (i: number) => { if (!r.own[i] && !out[i]) { out[i] = 1; q.push(i); } }; for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); } while (q.length) { const i = q.pop()!, x = i % W; if (x) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < n - W) push(i + W); } const full = new Uint8Array(n); for (let i = 0; i < n; i++) full[i] = !out[i] && mask[i] ? 1 : 0; r.full = full; }
  const sizeOf = (f: Uint8Array) => f.reduce((s, v) => s + v, 0);

  const bx0 = Math.min(...regions.map((r) => r.x0)), bx1 = Math.max(...regions.map((r) => r.x1)) + 1, by0 = Math.min(...regions.map((r) => r.y0)), by1 = Math.max(...regions.map((r) => r.y1)) + 1;
  const tall = opts.height ?? 2, k = tall / (by1 - by0), cx = (bx0 + bx1) / 2, X = (x: number) => (x - cx) * k, Y = (y: number) => (by1 - y) * k;
  // Does the whole mirror itself left to right about one upright line? Then it was probably turned.
  let same = 0, all = 0; for (let y = by0; y < by1; y++) for (let x = bx0; x < bx1; x++) { const a = mask[y * W + x], b = mask[y * W + Math.min(W - 1, Math.max(0, Math.round(2 * cx - 1 - x)))]; if (a || b) { all++; if (a && b) same++; } }
  const mirror = all ? same / all : 0, want = opts.solidity ?? "auto";

  const key = opts.key ?? `picture-${n}-${count}`, TW = W * 2, tex = new Uint8Array(TW * H * 4), parts: NewObject[] = [], solidity: Record<string, string> = {}, used = new Map<string, number>();
  // The texture is two pictures side by side: the front as it was seen, and for the back each region's plain colour (a
  // face must not look out of the back of a head). Colours come from a little inside each edge, where nothing is blended.
  const far = edgeDistance(mask, W, H), near = new Int32Array(n).fill(-1), qq: number[] = [];
  for (const i of idx) if (far[i] >= 2.4) { near[i] = i; qq.push(i); }
  if (!qq.length) for (const i of idx) { near[i] = i; qq.push(i); }
  for (let q = 0; q < qq.length; q++) { const i = qq[q], x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < n && near[j] < 0) { near[j] = near[i]; qq.push(j); } }
  const plain = new Int32Array(n).fill(-1); regions.forEach((r, k2) => { for (let i = 0; i < n; i++) if (r.full[i] && plain[i] < 0) plain[i] = k2; });
  const rgbOf = regions.map((r) => { const h = labToHex(r.lab); return [1, 3, 5].map((c) => parseInt(h.slice(c, c + 2), 16)); });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.max(0, near[y * W + x]), o = ((H - 1 - y) * TW + x) * 4, b = rgbOf[Math.max(0, plain[i])]; for (let c = 0; c < 3; c++) { tex[o + c] = data[i * 4 + c]; tex[o + W * 4 + c] = b[c]; } tex[o + 3] = tex[o + W * 4 + 3] = 255; }
  const surface = (r: (typeof regions)[number]): NewObject => (opts.picture === false ? { color: labToHex(r.lab) } : { color: "#ffffff", texture: { kind: "image", image: key, scale: 1, bump: 0 } });
  const front = new Float32Array(n); // how far the surface already stands out at each pixel

  const shapeOf = (r: (typeof regions)[number]) => {
    const filled = r.full, area = sizeOf(filled), w = (r.x1 - r.x0 + 1) * k, h = (r.y1 - r.y0 + 1) * k, loops = outline((x, y) => x >= 0 && y >= 0 && x < W && y < H && !!filled[y * W + x], W, H, 0.55);
    
    const centred = Math.abs((r.x0 + r.x1 + 1) / 2 - cx) < Math.max(1.5, (bx1 - bx0) * 0.035), wide = (r.x1 - r.x0 + 1) / (bx1 - bx0);
    // Straight or soft? The share of the outline that lies in long straight runs.
    const o = loops[0] ?? [[0, 0], [1, 0], [0, 1]], per = o.reduce((s, p, i) => s + Math.hypot(p[0] - o[(i + 1) % o.length][0], p[1] - o[(i + 1) % o.length][1]), 0), long = o.reduce((s, p, i) => { const L = Math.hypot(p[0] - o[(i + 1) % o.length][0], p[1] - o[(i + 1) % o.length][1]); return s + (L > per * 0.09 ? L : 0); }, 0) / per;
    // Does this region mirror itself about the axis, row by row?
    let ok = 0, rows = 0; const half: number[] = []; for (let y = r.y0; y <= r.y1; y++) { let a = -1, b = -1; for (let x = r.x0; x <= r.x1; x++) if (filled[y * W + x]) { if (a < 0) a = x; b = x; } if (a < 0) { half.push(0); continue; } rows++; if (Math.abs((a + b + 1) / 2 - cx) < Math.max(1.5, (b - a) * 0.06)) ok++; half.push((b - a + 1) / 2); }
    const inner = regions.some((q) => q !== r && q.full !== r.full && r.px.every((p, i) => i % 7 || q.full[p]) && sizeOf(q.full) > area * 1.3);
    const turnable = centred && rows > 3 && ok / rows > 0.93 && !inner && wide > 0.25;
    const how2: Exclude<Solidity, "auto"> = want !== "auto" ? (want === "turned" && !turnable ? "soft" : want) : turnable && mirror > 0.93 && long < 0.8 ? "turned" : long > 0.55 ? "slab" : "soft";
    return { filled, area, w, h, loops, half, centred, inner, turnable: centred && rows > 3 && ok / rows > 0.93 && !inner && wide > 0.15, how: how2 as Exclude<Solidity, "auto"> };
  };
  const plan = regions.map((r) => shapeOf(r));
  // Something mostly made of flat-sided pieces (a truck, a house) has flat round pieces too: wheels are discs, not balls.
  const weigh = (x: string) => plan.reduce((s2, q, i) => s2 + (q.how === x ? regions[i].px.length : 0), 0);
  if (want === "auto" && weigh("slab") > count * 0.5) for (const q of plan) if (q.how === "soft") q.how = "slab";
  // A stopper on a bottle that is turned is turned as well.
  if (want === "auto" && plan.some((q) => q.how === "turned")) for (const q of plan) if (q.turnable && q.how === "slab") q.how = "turned";
  for (const q of plan) if (q.how === "turned") { const raw = [...q.half], L = raw.length; for (let i = 0; i < L; i++) { let s2 = 0, c = 0; for (let j = -3; j <= 3; j++) { const u = i + j; if (u < 0 || u >= L || Math.abs(raw[u] - raw[i]) > 3) continue; s2 += raw[u] * (4 - Math.abs(j)); c += 4 - Math.abs(j); } q.half[i] = s2 / c; } }
  for (const [at, r] of regions.entries()) {
    const { filled, area, w, h, loops, half, centred, inner, how: how2 } = plan[at], o = loops[0];
    if (!o) continue;
    const word = nameOf(r.lab), where = `${(r.y0 + r.y1) / 2 < by0 + (by1 - by0) * 0.33 ? "upper" : (r.y0 + r.y1) / 2 > by0 + (by1 - by0) * 0.67 ? "lower" : "middle"}${centred ? "" : (r.x0 + r.x1) / 2 < cx ? " left" : " right"}`, base = `${word} ${where}`, c = (used.get(base) ?? 0) + 1; used.set(base, c);
    const name = `${base.replace(/^\w/, (z) => z.toUpperCase())}${c > 1 ? ` ${c}` : ""}`, id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const mx = X((r.x0 + r.x1 + 1) / 2), my = Y((r.y0 + r.y1 + 1) / 2), uv = (x: number, y: number, back = false) => [Math.min(0.499, Math.max(0.001, x / TW)) + (back ? 0.5 : 0), Math.min(1, Math.max(0, 1 - y / H))];
    // How far forward does this start? On the surface it sits on, if it sits on one.
    let under = 0; if (inner) { const q = r.px.reduce((s, p) => s + front[p], 0) / r.px.length; under = q; }
    const look = { roughness: 0.55, metalness: 0, ...surface(r) };
    solidity[name] = how2;
    if (how2 === "turned") {
      // Own triangles rather than a plain lathe, so the picture lies on the front without stretching round the back.
      const ring = 40, rowsN = Math.min(64, half.length), P: number[] = [], U: number[] = [], I: number[] = [];
      for (let q = 0; q <= rowsN; q++) { const f = (q / rowsN) * (half.length - 1), a = half[Math.floor(f)], b = half[Math.min(half.length - 1, Math.ceil(f))], rad = Math.max(0.0005, (a + (b - a) * (f % 1)) * k), y = r.y0 + (q / rowsN) * half.length; for (const back of [false, true]) for (let s = 0; s <= ring / 2; s++) { const t = (s / ring) * Math.PI * 2 + (back ? Math.PI / 2 : -Math.PI / 2); P.push(Math.sin(t) * rad, Y(y) - my, Math.cos(t) * rad); U.push(...uv(cx + (Math.sin(t) * rad * 0.985) / k, Math.min(r.y1 + 0.5, y + 0.25), back)); } }
      const row1 = ring + 2; for (let q = 0; q < rowsN; q++) for (let s = 0; s < ring + 1; s++) { if (s === ring / 2) continue; const a = q * row1 + s, b = a + row1; I.push(a, b, a + 1, b, b + 1, a + 1); }
      for (const [row, up] of [[0, 1], [rowsN, 0]] as const) { const c0 = P.length / 3; P.push(0, P[row * row1 * 3 + 1], 0); U.push(...uv(cx, row ? r.y1 : r.y0 + 0.5)); for (let s = 0; s < ring + 1; s++) { if (s === ring / 2) continue; const a = row * row1 + s; if (up) I.push(c0, a, a + 1); else I.push(c0, a + 1, a); } }
      parts.push({ id, name, shape: "mesh", mesh: { positions: P.map((v) => Math.round(v * 1e4) / 1e4), uvs: U.map((v) => Math.round(v * 1e4) / 1e4), indices: I }, position: [X(cx), my, 0], ...look });
      for (let p = 0; p < n; p++) if (filled[p]) { const y = (p / W) | 0, x = p % W, R = half[y - r.y0] ?? 0, d = x + 0.5 - cx; front[p] = Math.max(front[p], Math.sqrt(Math.max(0, R * R - d * d)) * k); }
      continue;
    }
    const dist = edgeDistance(filled, W, H), deepest = Math.max(...r.px.map((p) => dist[p]), 1), depth = Math.min(how2 === "slab" ? Math.min(w, h) * 0.55 : deepest * k * 0.95, tall * 0.5) * (inner ? 0.35 : 1);
    if (how2 === "slab") {
      const holes = loops.slice(1).filter((l) => l.length > 3).map((l) => l.map(([x, y]) => [X(x) - mx, Y(y) - my]));
      const d = Math.max(0.02 * tall, depth);
      parts.push({ id, name, shape: "extrude", points: o.map(([x, y]) => [X(x) - mx, Y(y) - my]).slice(0, 400), ...(holes.length ? { holes } : {}), size: { depth: d, bevel: Math.min(d * 0.12, deepest * k * 0.2) }, position: [mx, my, inner ? under + d * 0.1 : 0], ...look, ...(look.texture ? { texture: undefined, color: labToHex(r.lab) } : {}) });
      for (let p = 0; p < n; p++) if (filled[p]) front[p] = Math.max(front[p], inner ? under + d * 0.6 : d / 2);
      continue;
    }
    // Inflated: a front and a back sheet that meet at the outline.
    const g = Math.max(1, Math.ceil(Math.sqrt(area / 1500))), vid = new Map<string, number>(), P: number[] = [], U: number[] = [], I: number[] = [], inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !!filled[y * W + x];
    const z = (x: number, y: number) => { let s = 0, c2 = 0; for (const [u, v] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const a = x + u, b = y + v; s += inside(a, b) ? dist[b * W + a] : 0; c2++; if (!inside(a, b)) return 0; } const t = Math.min(1, s / c2 / deepest); return Math.sqrt(1 - (1 - t) ** 2) * depth; };
    const vert = (x: number, y: number, side: 1 | -1) => { const zz = z(x, y), kk = `${x},${y},${side}`, had = vid.get(kk); if (had !== undefined) return had; const i = P.length / 3; P.push(X(x) - mx, Y(y) - my, zz * side * (inner && side < 0 ? 0.2 : 1)); U.push(...uv(x, y, side < 0)); vid.set(kk, i); return i; };
    for (let y = r.y0 - (r.y0 % g); y <= r.y1; y += g) for (let x = r.x0 - (r.x0 % g); x <= r.x1; x += g) { if (!inside(Math.min(x + (g >> 1), W - 1), Math.min(y + (g >> 1), H - 1))) continue; for (const side of [1, -1] as const) { const a = vert(x, y, side), b = vert(x + g, y, side), c3 = vert(x + g, y + g, side), e = vert(x, y + g, side); if (side > 0) I.push(a, e, c3, a, c3, b); else I.push(a, c3, e, a, b, c3); } }
    if (I.length < 12) continue;
    parts.push({ id, name, shape: "mesh", mesh: { positions: P.map((v) => Math.round(v * 1e4) / 1e4), uvs: U.map((v) => Math.round(v * 1e4) / 1e4), indices: I }, position: [mx, my, under], modifiers: [], ...look });
    for (let p = 0; p < n; p++) if (filled[p]) front[p] = Math.max(front[p], under + z((p % W) + 1, ((p / W) | 0) + 1));
  }
  if (!parts.length) throw new Error("no solid part could be made from this picture");
  const kinds = Object.values(solidity), word = { turned: "turned like on a lathe", soft: "inflated from their outline", slab: "cut from a slab" } as const;
  notes.push(`${parts.length} part${parts.length === 1 ? "" : "s"}: ${(["turned", "soft", "slab"] as const).filter((x) => kinds.includes(x)).map((x) => `${kinds.filter((y) => y === x).length} ${word[x]}`).join(", ")}.`, "One picture shows one side: the depth and the back are inferred, not seen.");
  return { parts, texture: { data: tex, width: TW, height: H }, key, notes, frame: { centre: [X(W / 2), Y(H / 2)], height: H * k, width: W * k }, mask, width: W, height: H, palette: tones.map((t) => labToHex(t.lab)), solidity, coverage: count / n };
}
