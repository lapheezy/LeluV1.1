import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sectorAt } from "../src/core/cosmos/space/Sectors.ts";
const code = readFileSync("src/core/cosmos/space/Sectors.ts", "utf8");
const list = (name: string) => new Set((new RegExp(`const ${name}\\s*(?::[^=]+)?=\\s*\\[([\\s\\S]*?)\\]`).exec(code)?.[1].match(/"[^"]+"/g) ?? []).map((w) => w.slice(1, -1)));
const adjectives = list("adjectives"), nouns = list("nouns");
const check = (x: number, y: number, z: number) => { const s = sectorAt({ x, y, z }); const [a, n, ...more] = s.name.split(" "); assert.ok(adjectives.has(a) && nouns.has(n) && !more.length, `sector ${x},${y},${z} is called "${s.name}"`); assert.equal(sectorAt({ x, y, z }).name, s.name); return s.name; };
test("every sector nearby has two words from the lists", () => {
  assert.ok(adjectives.size >= 20 && nouns.size >= 20, "the two lists of words");
  const names = new Set<string>();
  for (let x = -5; x < 5; x += 1) for (let y = -5; y < 5; y += 1) for (let z = -5; z < 5; z += 1) if (x || y || z) names.add(check(x, y, z));
  assert.ok(names.size >= 300, `${names.size} different names`);
});
test("sectors far away too", () => { for (let i = 0; i < 3000; i += 1) check(1e6 - i * 667, i * 331 - 1e6, (i % 7) * 142857); });
test("both words use their whole list", () => {
  const seen = [new Set<string>(), new Set<string>()];
  for (let i = 1; i < 6000; i += 1) { const [a, n] = check(i % 31, i % 37, i % 41).split(" "); seen[0].add(a); seen[1].add(n); }
  assert.equal(seen[0].size, adjectives.size); assert.equal(seen[1].size, nouns.size);
});
test("home keeps its name, and seeds did not change", () => {
  assert.equal(sectorAt({ x: 0, y: 0, z: 0 }).name, "Home Reach");
  assert.deepEqual([[1, 0, 0], [-3, 2, 5], [1e6, -1e6, 7]].map(([x, y, z]) => { const s = sectorAt({ x, y, z }); return [s.seed, s.kind]; }), [[880113020, "cluster"], [4084371172, "ruin"], [1969219863, "void"]]);
});
