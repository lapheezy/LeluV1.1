/**
 * Assets made FROM a picture (never the picture itself behind the interface): a tile of its own grain that
 * repeats without a seam, the outline of its strongest shape, and an ornament built by turning that outline
 * round a centre. Pure: RGBA in, RGBA or SVG text out.
 */
import { hexToLab, rgbToLab } from "./color";
import type { Pixels } from "./imageAnalysis";

/** A seamless tile of the picture's surface: relief only, colour and shading removed, ready to be laid under text. */
export function textureTile(px: Pixels, size = 128): Pixels {
  const { data, width: W, height: H } = px, lum = (x: number, y: number) => { const i = (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4; return data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114; };
  const s = Math.min(size, W, H);
  // The patch that has grain everywhere rather than one strong edge.
  let bx = 0, by = 0, best = -1;
  for (let gy = 0; gy <= 4; gy++) for (let gx = 0; gx <= 4; gx++) {
    const x0 = Math.floor(((W - s) * gx) / 4), y0 = Math.floor(((H - s) * gy) / 4), q = [0, 0, 0, 0];
    for (let y = 1; y < s; y += 3) for (let x = 1; x < s; x += 3) q[(y < s / 2 ? 0 : 2) + (x < s / 2 ? 0 : 1)] += Math.min(40, Math.abs(lum(x0 + x, y0 + y) - lum(x0 + x - 1, y0 + y - 1)));
    const score = Math.min(...q);
    if (score > best) { best = score; bx = x0; by = y0; }
  }
  const src = new Float32Array(s * s), R = 6;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let m = 0, c = 0;
    for (let v = -R; v <= R; v += 3) for (let u = -R; u <= R; u += 3) { m += lum(bx + x + u, by + y + v); c++; }
    src[y * s + x] = lum(bx + x, by + y) - m / c;
  }
  const out = new Uint8ClampedArray(size * size * 4), at = (x: number, y: number) => src[(((y % s) + s) % s) * s + (((x % s) + s) % s)];
  const w = (t: number) => { const d = Math.abs(t / size - 0.5) * 2; return 1 - d * d * (3 - 2 * d); };
  let peak = 1;
  const v = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Four half-shifted copies whose weights are zero at their own edges: no seam in either direction.
    const a = w(x), b = w(y), h = size / 2;
    const n = a * a * b * b + (1 - a) ** 2 * b * b + a * a * (1 - b) ** 2 + (1 - a) ** 2 * (1 - b) ** 2;
    const k = (at(x, y) * a * b + at((x + h) % size, y) * (1 - a) * b + at(x, (y + h) % size) * a * (1 - b) + at((x + h) % size, (y + h) % size) * (1 - a) * (1 - b)) / Math.sqrt(n || 1);
    v[y * size + x] = k;
    peak = Math.max(peak, Math.abs(k));
  }
  const gain = Math.min(6, 90 / peak);
  for (let i = 0; i < size * size; i++) { const k = v[i] * gain; out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = k > 0 ? 255 : 0; out[i * 4 + 3] = Math.min(150, Math.abs(k) * 1.7); }
  return { data: out, width: size, height: size };
}

/** Outlines of the picture's strongest shapes, as closed paths in a 0..100 box, largest first. */
export function traceMotifs(px: Pixels, background: string, max = 3): string[] {
  const { data, width: W, height: H } = px, bg = hexToLab(background), mask = new Uint8Array(W * H);
  const dist = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { const l = rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); dist[i] = data[i * 4 + 3] < 40 ? 0 : Math.hypot((l[0] - bg[0]) * 1.1, (l[1] - bg[1]) * 2.4, (l[2] - bg[2]) * 2.4); }
  const order = Float32Array.from(dist).sort(), cut = Math.max(0.09, order[Math.floor(W * H * 0.66)] * 0.92);
  for (let i = 0; i < W * H; i++) mask[i] = dist[i] > cut ? 1 : 0;
  const label = new Int32Array(W * H), regions: Array<{ id: number; size: number; start: number; edge: number }> = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || label[i]) continue;
    const id = regions.length + 1, stack = [i];
    let size = 0, edge = 0;
    label[i] = id;
    while (stack.length) {
      const p = stack.pop()!, x = p % W, y = (p / W) | 0;
      size++;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge++;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && mask[q] && !label[q]) { label[q] = id; stack.push(q); }
    }
    regions.push({ id, size, start: i, edge });
  }
  const min = W * H * 0.004;
  // A shape cut off by the frame is less of a shape than one that is whole.
  return regions.filter((r) => r.size > min && r.size < W * H * 0.8).sort((a, b) => b.size / (1 + b.edge / 12) - a.size / (1 + a.edge / 12)).slice(0, max).map((r) => outline(label, W, H, r.id, r.start)).filter((p): p is string => !!p);
}

const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
function outline(label: Int32Array, W: number, H: number, id: number, start: number): string | null {
  const is = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && label[y * W + x] === id;
  // Moore boundary walk from the first (top-left) pixel.
  const pts: Array<[number, number]> = [];
  let x = start % W, y = (start / W) | 0, d = 6;
  const sx = x, sy = y;
  for (let step = 0; step < W * H; step++) {
    pts.push([x, y]);
    let moved = false;
    for (let k = 0; k < 8; k++) { const nd = (d + 6 + k) % 8, nx = x + DIRS[nd][0], ny = y + DIRS[nd][1]; if (is(nx, ny)) { x = nx; y = ny; d = nd; moved = true; break; } }
    if (!moved || (x === sx && y === sy && pts.length > 3)) break;
  }
  if (pts.length < 12) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = 96 / Math.max(1, Math.max(...xs) - x0, Math.max(...ys) - y0);
  const ox = (100 - (Math.max(...xs) - x0) * k) / 2, oy = (100 - (Math.max(...ys) - y0) * k) / 2;
  // Smooth the pixel staircase, then keep only the points that carry the shape.
  const m = pts.length, smooth = pts.map((_, i) => { let a = 0, b = 0; for (let j = -2; j <= 2; j++) { const p = pts[(i + j + m) % m]; a += p[0]; b += p[1]; } return [ox + (a / 5 - x0) * k, oy + (b / 5 - y0) * k] as [number, number]; });
  let eps = 0.7, kept = simplify(smooth, eps);
  while (kept.length > 90 && eps < 6) kept = simplify(smooth, (eps *= 1.35));
  if (kept.length < 4) return null;
  return `M${kept.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}Z`;
}
function simplify(p: Array<[number, number]>, eps: number): Array<[number, number]> {
  const keep = new Uint8Array(p.length), stack: Array<[number, number]> = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop()!, [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, len = Math.hypot(dx, dy);
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) { const d = len < 1e-6 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs(dy * (p[i][0] - ax) - dx * (p[i][1] - ay)) / len; if (d > far) { far = d; at = i; } }
    if (far > eps) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** The traced shape turned round a centre: a mask, so it takes whatever colour the environment gives it. */
export function ornamentSvg(motifs: string[], turns = 8): string | null {
  if (!motifs.length) return null;
  const ring = (path: string, count: number, r: number, s: number, w: number) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${((360 / count) * i).toFixed(2)} 300 300) translate(300 ${300 - r}) scale(${s}) translate(-50 -50)"><path d="${path}" stroke-width="${(w / s).toFixed(2)}"/></g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600"><g fill="none" stroke="#000" stroke-linejoin="round">${ring(motifs[0], turns, 205, 1.35, 2.4)}${ring(motifs[1] ?? motifs[0], turns, 112, 0.72, 2)}${ring(motifs[2] ?? motifs[0], Math.max(4, turns / 2), 44, 0.42, 1.6)}</g></svg>`;
}
