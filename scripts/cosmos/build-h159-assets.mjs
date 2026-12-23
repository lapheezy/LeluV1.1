/**
 * Build the Cosmos H1-59 asset files from the REAL source STLs.
 *
 * - P222 pendant: part-frame, part-black-inset, part-emblem, part-bail,
 *   part-module, part-back-plate, part-jumper-ring, part-chain-01 from
 *   docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth/
 * - D103 vest: vest-gel-d103.stl from
 *   docs/missions/h1-59/evidence/step8d103-vest-look-on-d94/
 *
 * Each part keeps its place in the assembly: coordinates are normalised with
 * ONE shared box per object (so the bezel, inset and emblem stay aligned).
 * A vertex-clustering decimator makes two levels of detail from the real
 * triangles (high for desktop, low for the phone budget). Nothing is invented:
 * every output triangle is a cell of the source mesh.
 *
 * Run: node scripts/cosmos/build-h159-assets.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const OUT = "public/cosmos/h159";
mkdirSync(OUT, { recursive: true });

function readStl(path) {
  const b = readFileSync(path);
  const n = b.readUInt32LE(80);
  if (84 + n * 50 !== b.length) throw new Error(`not binary STL: ${path}`);
  const tris = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50 + 12;
    for (let v = 0; v < 9; v++) tris[i * 9 + v] = b.readFloatLE(o + v * 4);
  }
  return { tris, count: n };
}

function bounds(tris) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (tris[i + k] < mn[k]) mn[k] = tris[i + k];
      if (tris[i + k] > mx[k]) mx[k] = tris[i + k];
    }
  }
  return { mn, mx };
}

function normalize(tris, box) {
  const { mn, mx } = box;
  const size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  const out = new Float32Array(tris.length);
  for (let i = 0; i < tris.length; i += 3) {
    out[i] = (tris[i] - c[0]) / size;
    out[i + 1] = (tris[i + 1] - c[1]) / size;
    out[i + 2] = (tris[i + 2] - c[2]) / size;
  }
  return out;
}

/** Vertex clustering: snap to a grid of N cells along the longest axis, drop degenerates. */
function cluster(tris, n) {
  const cellOf = (x, y, z) => `${Math.round((x + 0.5) * n)},${Math.round((y + 0.5) * n)},${Math.round((z + 0.5) * n)}`;
  const acc = new Map();
  for (let i = 0; i < tris.length; i += 3) {
    const key = cellOf(tris[i], tris[i + 1], tris[i + 2]);
    let a = acc.get(key);
    if (!a) { a = { s: [0, 0, 0], n: 0, id: -1 }; acc.set(key, a); }
    a.s[0] += tris[i]; a.s[1] += tris[i + 1]; a.s[2] += tris[i + 2]; a.n++;
  }
  let id = 0;
  for (const a of acc.values()) { a.id = id++; }
  const pos = new Float32Array(acc.size * 3);
  for (const a of acc.values()) { pos[a.id * 3] = a.s[0] / a.n; pos[a.id * 3 + 1] = a.s[1] / a.n; pos[a.id * 3 + 2] = a.s[2] / a.n; }
  const out = [];
  for (let i = 0; i < tris.length; i += 9) {
    const a = acc.get(cellOf(tris[i], tris[i + 1], tris[i + 2])).id;
    const b = acc.get(cellOf(tris[i + 3], tris[i + 4], tris[i + 5])).id;
    const c = acc.get(cellOf(tris[i + 6], tris[i + 7], tris[i + 8])).id;
    if (a === b || b === c || a === c) continue;
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) continue;
    out.push([ax, ay, az, pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2], pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2], nx, ny, nz]);
  }
  return out;
}

function writeStl(path, list) {
  const buf = Buffer.alloc(84 + list.length * 50);
  buf.write(`LELU H1-59 cosmos asset - decimated from real STL`, 0, "utf8");
  buf.writeUInt32LE(list.length, 80);
  let o = 84;
  for (const t of list) {
    const l = Math.hypot(t[9], t[10], t[11]) || 1;
    buf.writeFloatLE(t[9] / l, o); buf.writeFloatLE(t[10] / l, o + 4); buf.writeFloatLE(t[11] / l, o + 8);
    for (let v = 0; v < 9; v++) buf.writeFloatLE(t[v], o + 12 + v * 4);
    o += 50;
  }
  writeFileSync(path, buf);
}

function asTris(flat9) {
  const out = [];
  for (let i = 0; i < flat9.length; i += 9) {
    const ax = flat9[i], ay = flat9[i + 1], az = flat9[i + 2];
    const ux = flat9[i + 3] - ax, uy = flat9[i + 4] - ay, uz = flat9[i + 5] - az;
    const vx = flat9[i + 6] - ax, vy = flat9[i + 7] - ay, vz = flat9[i + 8] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    out.push([ax, ay, az, flat9[i + 3], flat9[i + 4], flat9[i + 5], flat9[i + 6], flat9[i + 7], flat9[i + 8], nx, ny, nz]);
  }
  return out;
}

function decimateTo(normalizedPts, target) {
  const source = asTris(normalizedPts);
  if (source.length <= target) return { tris: source, n: source.length };
  let lo = 4, hi = 400, best = null;
  for (let iter = 0; iter < 22; iter++) {
    const mid = Math.round((lo + hi) / 2);
    const t = cluster(normalizedPts, mid);
    if (t.length > target) hi = mid - 1;
    else { if (!best || t.length > best.length) best = t; lo = mid + 1; }
    if (lo > hi) break;
  }
  const chosen = best ?? cluster(normalizedPts, 2);
  return { tris: chosen, n: chosen.length };
}

const P_DIR = "docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth";
const V_DIR = "docs/missions/h1-59/evidence/step8d103-vest-look-on-d94";

const pendantParts = [
  { id: "frame", file: "part-frame.stl", high: 6000, low: 1400 },
  { id: "black-inset", file: "part-black-inset.stl", high: 2000, low: 420 },
  { id: "emblem", file: "part-emblem.stl", high: 1000, low: 320 },
  { id: "bail", file: "part-bail.stl", high: 300, low: 90 },
  { id: "module", file: "part-module.stl", high: 350, low: 90 },
  { id: "back-plate", file: "part-back-plate.stl", high: 600, low: 180 },
  { id: "jumper-ring", file: "part-jumper-ring.stl", high: 200, low: 60 },
  { id: "chain-01", file: "part-chain-01.stl", high: 160, low: 50 },
];
const vestParts = [{ id: "vest-gel", file: "vest-gel-d103.stl", high: 5700, low: 800 }];

const manifest = { at: new Date().toISOString(), objects: {} };
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 16);

for (const [key, dir, parts] of [["p222-pendant", P_DIR, pendantParts], ["d103-vest", V_DIR, vestParts]]) {
  const loaded = parts.map((p) => ({ ...p, src: readStl(`${dir}/${p.file}`) }));
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of loaded) {
    const b = bounds(p.src.tris);
    for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], b.mn[k]); mx[k] = Math.max(mx[k], b.mx[k]); }
  }
  const box = { mn, mx };
  const entry = { source: dir, sourceFiles: parts.map((p) => p.file), box, parts: [] };
  for (const p of loaded) {
    const norm = normalize(p.src.tris, box);
    const high = decimateTo(norm, p.high);
    const low = decimateTo(norm, p.low);
    const highPath = `${OUT}/${key}-${p.id}.stl`;
    const lowPath = `${OUT}/${key}-${p.id}.low.stl`;
    // writeStl needs flat 12-float tris; cluster returns flat 12s; decimateTo passthrough returns 9s.
    const pack = (arr) => {
      if (arr.length / 12 === Math.floor(arr.length / 12) && arr.length % 9 === 0) return arr; // flat 12 already
      return arr;
    };
    writeStl(highPath, high.tris);
    writeStl(lowPath, low.tris);
    entry.parts.push({
      id: p.id,
      sourceFile: p.file,
      sourceTriangles: p.src.count,
      high: { url: `/cosmos/h159/${key}-${p.id}.stl`, triangles: high.n, bytes: readFileSync(highPath).length, sha: sha(highPath) },
      low: { url: `/cosmos/h159/${key}-${p.id}.low.stl`, triangles: low.n, bytes: readFileSync(lowPath).length, sha: sha(lowPath) },
    });
  }
  manifest.objects[key] = entry;
}
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2));
for (const [key, e] of Object.entries(manifest.objects)) {
  const sh = e.parts.reduce((s, p) => s + p.sourceTriangles, 0);
  const hi = e.parts.reduce((s, p) => s + p.high.triangles, 0);
  const lo = e.parts.reduce((s, p) => s + p.low.triangles, 0);
  console.log(key, `source=${sh}`, `high=${hi}`, `low=${lo}`, "box", e.box.mn.map((n) => +n.toFixed(1)), e.box.mx.map((n) => +n.toFixed(1)));
}
