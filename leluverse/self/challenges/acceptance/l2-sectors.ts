import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSectorId, SECTOR_SIZE, sectorAt, sectorKeyAt, sectorPath, sectorsAround } from "../src/core/cosmos/space/Sectors.ts";
const k = (x: number, y: number, z: number) => ({ x, y, z });
const plain = (v: { x: number; y: number; z: number }) => [v.x + 0, v.y + 0, v.z + 0].map((n) => (n === 0 ? 0 : n));
test("points fall in the right sector, borders to the higher one", () => {
  assert.equal(SECTOR_SIZE, 400);
  for (const [p, want] of [[[0, 0, 0], [0, 0, 0]], [[199.9, -200, -200.1], [0, 0, -1]], [[200, 600, -601], [1, 2, -2]], [[4e8, 0, -4e8], [1e6, 0, -1e6]]] as const) assert.deepEqual(plain(sectorKeyAt(k(p[0], p[1], p[2]))), [...want], String(p));
});
test("a sector follows from its key alone and keeps its bounds", () => {
  const kinds = new Map<string, number>(), names = new Set<string>(), seeds = new Set<number>();
  const zodiac = /aries|taurus|gemini|cancer|leo\b|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces/i;
  let n = 0;
  for (let x = -5; x < 5; x += 1) for (let y = -5; y < 5; y += 1) for (let z = -5; z < 5; z += 1) {
    const s = sectorAt(k(x, y, z));
    assert.deepEqual(sectorAt(k(x, y, z)), s); assert.equal(s.id, `sector:${x}:${y}:${z}`); assert.deepEqual(plain(s.center), plain(k(x * 400, y * 400, z * 400)));
    for (const a of ["x", "y", "z"] as const) assert.ok(Math.abs(s.landmark[a] - s.center[a]) <= 160, `${s.id}: the landmark is ${Math.abs(s.landmark[a] - s.center[a])} from the centre on ${a}; at most 160`);
    assert.ok(s.hue >= 0 && s.hue <= 360 && s.radius >= 20 && s.radius <= 160, `${s.id}: hue ${s.hue}, radius ${s.radius}`);
    assert.match(s.name, /^\S+ \S+$/); assert.doesNotMatch(s.name, zodiac); assert.doesNotMatch(s.name, /undefined|null|NaN/);
    if (x || y || z) { kinds.set(s.kind, (kinds.get(s.kind) ?? 0) + 1); names.add(s.name); seeds.add(s.seed); n += 1; }
  }
  assert.deepEqual([...kinds.keys()].sort(), ["cluster", "gate", "nebula", "ruin", "system", "void"]);
  assert.equal([...kinds].sort((a, b) => b[1] - a[1])[0][0], "void", JSON.stringify([...kinds]));
  assert.ok(names.size >= 300, `${names.size} different names among ${n}`); assert.ok(seeds.size > 980, `${seeds.size} different seeds among ${n}`);
  const home = sectorAt(k(0, 0, 0)); assert.deepEqual([home.kind, home.name], ["void", "Home Reach"]);
  assert.ok(new Set([0, 1, 2, 3, 4, 5, 6, 7].map((i) => sectorAt(k(1e6 + i, -1e6, 1e6)).seed)).size === 8, "far sectors differ too");
});
test("the neighbourhood is complete and sorted", () => {
  const p = k(190, 0, 0), near = sectorsAround(p, 1), d = (s: { center: { x: number; y: number; z: number } }) => Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z);
  assert.equal(near.length, 27); assert.equal(new Set(near.map((s) => s.id)).size, 27); assert.equal(near[0].id, "sector:0:0:0"); assert.equal(near[1].id, "sector:1:0:0");
  for (let i = 1; i < near.length; i += 1) assert.ok(d(near[i]) >= d(near[i - 1]) - 1e-9);
  assert.equal(sectorsAround(p, 0).length, 1); assert.equal(sectorsAround(p, 99).length, 343); assert.equal(sectorsAround(p, -4).length, 1);
});
test("a path has no gaps and visits every sector the line crosses", () => {
  assert.deepEqual(sectorPath(k(0, 0, 0), k(1200, 0, 0)).map((s) => s.x), [0, 1, 2, 3]); assert.equal(sectorPath(k(5, 5, 5), k(6, 6, 6)).length, 1);
  const a = k(-930, 310, 77), b = k(2210, -1480, 905), path = sectorPath(a, b);
  assert.deepEqual(plain(path[0]), plain(sectorKeyAt(a))); assert.deepEqual(plain(path.at(-1)!), plain(sectorKeyAt(b)));
  for (let i = 1; i < path.length; i += 1) assert.ok((["x", "y", "z"] as const).every((c) => Math.abs(path[i][c] - path[i - 1][c]) <= 1), `gap at ${i}`);
  const ids = path.map((s) => plain(s).join()); assert.equal(new Set(ids).size, ids.length, "a sector is listed twice");
  const missed = new Set<string>(); for (let i = 0; i <= 2000; i += 1) { const t = i / 2000, key = plain(sectorKeyAt(k(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t))).join(); if (!ids.includes(key)) missed.add(key); }
  assert.deepEqual([...missed], [], "sectors the line crosses that are missing");
});
test("ids can be read back, and nothing else can", () => {
  assert.deepEqual(plain(parseSectorId("sector:-3:0:12")!), [-3, 0, 12]);
  for (const bad of ["", "sector:1:2", "sector:1:2:3:4", "sector:a:2:3", "sector:1.5:2:3", "region:1:2:3", " sector:1:2:3", "sector::1:2"]) assert.equal(parseSectorId(bad), null, bad);
});
