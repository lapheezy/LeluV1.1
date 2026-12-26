/**
 * Which static import edge drags a heavy module into the boot graph?
 * node scripts/speed/boot-chain.mjs [prefix ...]   e.g. src/core/projects src/core/creative
 * BFS from src/main.tsx over static imports/re-exports (not `import type`, not import()).
 * Prints, per prefix, the shortest chain from main.tsx to the first module under that prefix.
 */
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
const root = process.cwd();
const exts = ["", ".ts", ".tsx", ".js", ".jsx", ".json", "/index.ts", "/index.tsx", "/index.js"];
function res(from, spec) {
  let base;
  if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else if (spec.startsWith("@og/")) base = join(root, "src/og", spec.slice(4));
  else return null;
  for (const e of exts) { const f = base + e; if (existsSync(f) && statSync(f).isFile()) return f; }
  return null;
}
const RE = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^'";]*?\s+from\s+)?["']([^"']+)["']/g;
const cache = new Map();
function edges(f) {
  if (cache.has(f)) return cache.get(f);
  let src = ""; try { src = readFileSync(f, "utf8"); } catch {}
  const out = []; let m;
  while ((m = RE.exec(src))) { if (m[2]) continue; if (m[1] === "export" && !m[3]) continue; const r = res(f, m[4]); if (r && /\.(tsx?|jsx?)$/.test(r)) out.push(r); }
  cache.set(f, out); return out;
}
const start = join(root, "src/main.tsx");
const parent = new Map([[start, null]]); const q = [start];
while (q.length) { const f = q.shift(); for (const t of edges(f)) if (!parent.has(t)) { parent.set(t, f); q.push(t); } }
const rel = (f) => relative(root, f);
const prefixes = process.argv.slice(2);
console.log(`modules statically reachable from main.tsx: ${parent.size}`);
if (!prefixes.length) { const by = {}; for (const f of parent.keys()) { const k = rel(f).split("/").slice(0, 3).join("/"); by[k] = (by[k] || 0) + 1; } console.log(Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${v}\t${k}`).join("\n")); }
for (const p of prefixes) {
  const hit = [...parent.keys()].filter((f) => rel(f).startsWith(p));
  console.log(`\n== ${p}: ${hit.length} modules in the boot graph`);
  // all distinct entry edges from outside the prefix
  const ent = new Set();
  for (const f of hit) { const par = parent.get(f); if (par && !rel(par).startsWith(p)) ent.add(rel(par) + "  ->  " + rel(f)); }
  [...ent].slice(0, 12).forEach((e) => console.log("  entry edge: " + e));
  if (hit[0]) { const chain = []; for (let f = hit[0]; f; f = parent.get(f)) chain.push(rel(f)); console.log("  chain: " + chain.reverse().join(" > ")); }
}
// importers of an exact file: node scripts/speed/boot-chain.mjs --who src/core/AIService.ts
const wi = process.argv.indexOf("--who");
if (wi > 0) { for (const t of process.argv.slice(wi + 1)) { console.log(`\n== static importers of ${t}`); for (const f of parent.keys()) if (edges(f).some((e) => rel(e) === t)) console.log("  " + rel(f)); } }
// who pulls a package: node scripts/speed/boot-chain.mjs --pkg three @react-three/fiber
const pi = process.argv.indexOf("--pkg");
if (pi > 0) {
  const pkgs = process.argv.slice(pi + 1); const SRE = /(?:^|\n)\s*(?:import|export)\s+(?!type\s)[^'";]*?(?:from\s+)?["']([^"']+)["']/g;
  for (const p of pkgs) { console.log(`\n== modules in the boot graph importing "${p}"`); for (const f of parent.keys()) { const s = readFileSync(f, "utf8"); let m; SRE.lastIndex = 0; while ((m = SRE.exec(s))) if (m[1] === p || m[1].startsWith(p + "/")) { console.log("  " + rel(f)); break; } } }
}
