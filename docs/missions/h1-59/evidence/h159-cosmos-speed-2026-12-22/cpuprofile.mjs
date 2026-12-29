/** CPU profile at home, 1024x659 (production build). */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const TAG = process.argv[2] ?? "before";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 659 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Profiler.enable");
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
await cdp.send("Profiler.setSamplingInterval", { interval: 500 }).catch(() => {});
await cdp.send("Profiler.start");
const t0 = Date.now();
await page.waitForTimeout(5000);
const { profile } = await cdp.send("Profiler.stop");
const ms = Date.now() - t0;
const nodes = new Map();
for (const n of profile.nodes) nodes.set(n.id, n);
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const id = profile.samples[i];
  const dt = (profile.timeDeltas[i] ?? 0) / 1000;
  self.set(id, (self.get(id) ?? 0) + dt);
}
const row = (id) => {
  const n = nodes.get(id); const f = n.callFrame;
  return { fn: `${f.functionName || "(anon)"} @ ${String(f.url || "").split("/").pop()}:${f.lineNumber + 1}`, selfMs: 0, totalMs: 0 };
};
const selfByFn = new Map();
const totalByFn = new Map();
const key = (id) => row(id).fn;
for (const [id, dt] of self) {
  const m = selfByFn.get(key(id)) ?? { fn: key(id), selfMs: 0 };
  m.selfMs += dt; selfByFn.set(key(id), m);
  const seen = new Set();
  let cur = id;
  while (cur !== undefined) {
    const k = key(cur);
    if (!seen.has(k)) { seen.add(k); const t = totalByFn.get(k) ?? { fn: k, totalMs: 0 }; t.totalMs += dt; totalByFn.set(k, t); }
    cur = parent.get(cur);
  }
}
const out = {
  tag: TAG, windowMs: ms,
  totalSelfMs: Math.round([...self.values()].reduce((a, b) => a + b, 0)),
  topSelf: [...selfByFn.values()].sort((a, b) => b.selfMs - a.selfMs).slice(0, 25).map((x) => ({ fn: x.fn, selfMs: Math.round(x.selfMs) })),
  topTotal: [...totalByFn.values()].sort((a, b) => b.totalMs - a.totalMs).slice(0, 30).map((x) => ({ fn: x.fn, totalMs: Math.round(x.totalMs) })),
  longTasks: await page.evaluate(() => window.__longTasks ?? null),
};
writeFileSync(`${OUT}/cpu-${TAG}.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 5000));
await browser.close();
