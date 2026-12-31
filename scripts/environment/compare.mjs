/**
 * Demonstration E, the numbers: main and this branch, both as production builds, through the same steps in the same
 * browser at 390 x 844. It is a CLOUD browser that draws with SOFTWARE: the figures are honest against each other
 * and say nothing about the speed of an iPhone. Run it alone, one round at a time, and take the middle of three.
 *   node scripts/environment/compare.mjs start <folder of a build> <label> [ocean]
 *   node scripts/environment/compare.mjs change <folder of a build> <label>
 *   node scripts/environment/compare.mjs draw <folder of a build> <label> [ocean|forest|crystal|volcano|matrix]   full quality asked for
 *   node scripts/environment/compare.mjs cycle <folder of a build> <label> [transition: quick|natural|slow]   Cycle on both slots, all round
 *   node scripts/environment/compare.mjs matrix <folder of a build> <label> [auto|light|full]   the page's frames with and without its code
 *   node scripts/environment/compare.mjs middle <file of the printed lines>
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";
import { launch } from "./lib.mjs";
const [part, dir, label, world] = process.argv.slice(2);
if (part === "middle") {
  const rows = readFileSync(dir, "utf8").split("\n").filter((l) => l.startsWith("{")).map((l) => JSON.parse(l)), by = Map.groupBy(rows, (r) => r.label);
  for (const [k, a] of by) console.log(JSON.stringify({ label: k, rounds: a.length, ...Object.fromEntries(Object.keys(a[0]).filter((x) => typeof a[0][x] === "number").map((x) => { const v = a.map((r) => r[x]).sort((p, q) => p - q); return [x, `${v[Math.floor(v.length / 2)]} (${v[0]} to ${v.at(-1)})`]; })) }));
  process.exit(0);
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".wasm": "application/wasm" };
let sent = 0; const zipped = new Map();
const server = createServer((q, r) => {
  const path = normalize(decodeURIComponent(q.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  if (path.startsWith("/api")) return r.writeHead(404).end();
  let f = join(dir, path);
  if (!existsSync(f) || statSync(f).isDirectory()) { if (extname(path)) return r.writeHead(404).end(); f = join(dir, "index.html"); }
  const zip = /\.(js|css|html|json|svg)$/.test(f);
  if (!zipped.has(f)) zipped.set(f, zip ? gzipSync(readFileSync(f), { level: 5 }) : readFileSync(f));
  const body = zipped.get(f); sent += body.length;
  r.writeHead(200, { "content-type": TYPES[extname(f)] ?? "application/octet-stream", ...(zip ? { "content-encoding": "gzip" } : {}), "content-length": body.length }).end(body);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/`, b = await launch();
const phone = (storageState) => b.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState });
const guest = async (p) => { await p.waitForFunction(() => document.querySelector("[data-lelu-signin-gate] button, .ccx textarea"), null, { timeout: 60000 }); await p.evaluate(() => [...document.querySelectorAll("[data-lelu-signin-gate] button")].find((x) => /continue/i.test(x.innerText))?.click()); };
const pick = async (p, id) => { await p.evaluate(() => { const c = document.querySelector(".ccx-plus"); if (c?.getAttribute("aria-expanded") !== "true") c.click(); }); await p.waitForSelector(`[data-environment="${id}"]`, { state: "attached", timeout: 20000 }); await p.evaluate((x) => { document.querySelector(`[data-environment="${x}"]`).click(); document.querySelector(".ccx-plus").click(); }, id); };
const drawn = (p, form) => p.waitForFunction((f) => document.querySelector(".cosmos-theme canvas")?.dataset.galaxy === `${f}:1.00`, form, { timeout: 60000, polling: 50 });
/** Share of the wanted processor time the host gave to others meanwhile: a cloud machine is not equally fast from one minute to the next. */
const cpu = () => { try { const v = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number); return { busy: v[0] + v[1] + v[2], steal: v[7] }; } catch { return { busy: 0, steal: 0 }; } };
const stolen = (a) => { const z = cpu(), s = z.steal - a.steal; return Math.round((100 * s) / Math.max(1, s + z.busy - a.busy)); };
/** Waits until the renderer has worked off what a change left behind: a second of quick frames. */
const quiet = (p, ms = 45000) => p.evaluate((ms) => new Promise((ok) => { const t0 = performance.now(); let l = t0, since = t0; const f = (t) => { if (t - l > 60) since = t; l = t; if (t - since > 1000 || t - t0 > ms) ok(Math.round(since - t0)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms);
/** Every frame the page really showed for a while. */
const frames = (p, ms) => p.evaluate((ms) => new Promise((ok) => { const a = [], t0 = performance.now(); let l = t0; const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { a.shift(); a.sort((x, y) => x - y); ok({ n: a.length, middle: Math.round(a[a.length >> 1]), p95: Math.round(a[Math.floor(a.length * 0.95)]), worst: Math.round(a.at(-1)) }); } }; requestAnimationFrame(f); }), ms);
const heap = async (c, p) => { const s = await c.newCDPSession(p); await s.send("HeapProfiler.collectGarbage"); const r = +((await s.send("Runtime.getHeapUsage")).usedSize / 1048576).toFixed(1); await s.detach(); return r; };
try {
  if (part === "start") {
    let saved;
    { // a throwaway visit: fills the server's cache and, for the Ocean, makes the choice that is remembered
      const c = await phone(), p = await c.newPage(); await p.goto(url); await guest(p); await p.waitForSelector(".ccx textarea", { timeout: 60000 });
      if (world) { await pick(p, world); await drawn(p, "fluid"); await p.waitForTimeout(1500); saved = await c.storageState({ indexedDB: true }); }
      await c.close();
    }
    sent = 0;
    const c = await phone(saved), p = await c.newPage(), t0 = Date.now(), out = { label };
    await p.goto(url, { waitUntil: "commit" });
    await p.waitForFunction(() => document.querySelector("[data-lelu-signin-gate] button, .ccx textarea"), null, { timeout: 60000, polling: 20 });
    out.firstScreenMs = Date.now() - t0;
    await guest(p);
    await p.waitForSelector(".ccx textarea", { timeout: 60000 });
    out.chatReadyMs = Date.now() - t0; out.sentKB = Math.round(sent / 1024);
    if (world) { await drawn(p, "fluid"); out.worldDrawnMs = Date.now() - t0; }
    out.firstPaintMs = await p.evaluate(() => Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1));
    await p.waitForTimeout(Math.max(0, 14000 - (Date.now() - t0))); // late parts arrive; the same age for every case
    out.allSentKB = Math.round(sent / 1024);
    const f = await frames(p, 6000); out.frameMs = f.middle; out.frameP95 = f.p95;
    out.heapMB = await heap(c, p); out.canvases = await p.evaluate(() => document.querySelectorAll("canvas").length);
    console.log(JSON.stringify(out));
  } else if (part === "draw") {
    // A slow device leaves the 3D standing still, so a quick frame there is only an idle page. With full quality
    // chosen the scene moves, and this counts the moments something was really drawn on the largest 3D canvas.
    const c = await phone(), p = await c.newPage(), out = { label };
    await p.addInitScript(() => {
      try { localStorage.setItem("lelu.performance.v1", JSON.stringify({ mode: "full", by: "owner", reason: "measurement" })); } catch { /* the gate page */ }
      const seen = (window.__drawn = new Map()); let tick = 0; const step = () => { tick++; requestAnimationFrame(step); }; requestAnimationFrame(step);
      for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) for (const n of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) { const o = P[n]; if (o) P[n] = function (...a) { const k = seen.get(this.canvas) ?? { at: [], calls: 0, last: -1 }; k.calls++; if (k.last !== tick) { k.last = tick; k.at.push(performance.now()); } seen.set(this.canvas, k); return o.apply(this, a); }; }
    });
    await p.goto(url); await guest(p); await p.waitForSelector(".ccx textarea", { timeout: 60000 });
    if (world) { await pick(p, world); await drawn(p, { ocean: "fluid", forest: "branching", crystal: "crystalline", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" }[world]); }
    await p.waitForTimeout(9000); // shaders compiled, quality chosen
    const r = await p.evaluate(async () => { for (const k of window.__drawn.values()) { k.at = []; k.calls = 0; } await new Promise((ok) => setTimeout(ok, 12000)); return [...window.__drawn].filter(([v]) => v.isConnected).map(([v, k]) => ({ size: `${v.width}x${v.height}`, area: v.width * v.height, frames: k.at.length, calls: k.calls, gaps: k.at.slice(1).map((t, i) => t - k.at[i]).sort((a, b) => a - b) })).sort((a, b) => b.frames - a.frames || b.area - a.area); });
    const v = r[0]; out.drawnFramesIn12s = v?.frames ?? 0;
    if (v?.gaps.length) { out.frameMs = Math.round(v.gaps[v.gaps.length >> 1]); out.frameP95Ms = Math.round(v.gaps[Math.floor(v.gaps.length * 0.95)]); out.drawCallsPerFrame = Math.round(v.calls / v.frames); }
    out.canvas = v?.size; out.others = r.slice(1).map((x) => `${x.size}: ${x.frames}`).join(", "); out.tier = await p.evaluate(() => document.querySelector(".cosmos-theme .ws")?.getAttribute("data-world-tier"));
    console.log(JSON.stringify(out));
  } else if (part === "cycle") {
    // Cosmos and browsers both cycle, two themes at once, by the app's own timer. Then back to the world it began with,
    // so memory is compared between two moments that show the same.
    const c = await phone(), p = await c.newPage(), chosen = { quick: 1200, natural: 2400, slow: 5000 }[world ?? "natural"], many = +(process.env.CHANGES ?? 4), began = cpu();
    const settled = () => p.waitForFunction(() => ["settled", null].includes(document.documentElement.getAttribute("data-env-phase")), null, { timeout: 60000 });
    await p.goto(url); await guest(p); await p.waitForSelector(".ccx textarea", { timeout: 60000 });
    await pick(p, "ocean"); await drawn(p, "fluid"); await settled(); await quiet(p);
    const count = () => p.evaluate(() => ({ canvases: document.querySelectorAll("canvas").length, nodes: document.querySelectorAll("*").length })), before = await heap(c, p), had = await count();
    await p.evaluate(() => {
      const w = (window.__c = { all: [], now: null }), root = document.documentElement; let last = performance.now();
      const f = (t) => { const on = !["settled", null].includes(root.getAttribute("data-env-phase")); if (on && !w.now) w.now = { t0: last, gaps: [] }; if (w.now) { w.now.gaps.push(t - last); if (!on) { w.now.ms = t - w.now.t0; w.now.to = root.getAttribute("data-lelu-environment"); w.all.push(w.now); w.now = null; } } last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
    });
    const tap = (s) => p.evaluate(async (s) => { const plus = document.querySelector(".ccx-plus"); if (plus.getAttribute("aria-expanded") !== "true") plus.click(); await new Promise((ok) => setTimeout(ok, 150)); document.querySelector(`[data-core-controls] ${s}`).click(); await new Promise((ok) => setTimeout(ok, 150)); }, s);
    for (const s of ['[data-theme-where="both"]', `[data-transition="${world ?? "natural"}"]`, '[data-show-every="10"]', '[data-show-mode="cycle"]', '[data-show-every="10"]']) await tap(s).catch(() => {});
    await p.evaluate(() => document.querySelector(".ccx-plus").click());
    const rows = [], end = Date.now() + 150000;
    for (let at = cpu(); rows.length < many && Date.now() < end; await p.waitForTimeout(150)) {
      const x = await p.evaluate((i) => window.__c.all[i] ?? null, rows.length); if (!x) continue;
      const g = [...x.gaps].sort((a, b) => a - b), row = { change: rows.length + 1, to: x.to, chosenMs: chosen, tookMs: Math.round(x.ms), frames: g.length, frameMs: Math.round(g[g.length >> 1]), worstMs: Math.round(g.at(-1)), stolenPct: stolen(at) };
      rows.push(row); at = cpu(); console.log(JSON.stringify(row));
    }
    await tap("[data-show-stop]"); await p.evaluate(() => document.querySelector(".ccx-plus").click()); await settled();
    await pick(p, "ocean"); await drawn(p, "fluid"); await settled(); await quiet(p);
    const m = (k) => { const v = rows.map((r) => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, has = await count();
    console.log(JSON.stringify({ label, changes: rows.length, chosenMs: chosen, tookMs: m("tookMs"), frameMs: m("frameMs"), worstMs: Math.max(...rows.map((r) => r.worstMs)), heapBeforeMB: before, heapAfterMB: await heap(c, p), canvases: `${had.canvases} then ${has.canvases}`, nodes: `${had.nodes} then ${has.nodes}`, stolenPct: stolen(began) }));
  } else if (part === "matrix") {
    const c = await phone(), p = await c.newPage(), weight = world ?? "auto", out = { label, weight };
    await p.addInitScript((w) => { try { if (w !== "auto") localStorage.setItem("lelu.performance.v1", JSON.stringify({ mode: w, by: "owner", reason: "measurement" })); } catch { /* the gate page */ } }, weight);
    await p.goto(url); await guest(p); await p.waitForSelector(".ccx textarea", { timeout: 60000 });
    await pick(p, "matrix"); await drawn(p, "code"); await p.waitForFunction(() => ["settled", null].includes(document.documentElement.getAttribute("data-env-phase")), null, { timeout: 60000 }); out.quietAfterMs = await quiet(p);
    const at = cpu();
    out.pageWeight = await p.evaluate(() => document.documentElement.dataset.leluWeight); out.codeLines = await p.evaluate(() => document.querySelectorAll(".env-code b").length);
    const f = await frames(p, 8000); Object.assign(out, { frameMs: f.middle, p95Ms: f.p95, worstMs: f.worst });
    await p.addStyleTag({ content: ".env-code { display: none !important; }" }); await p.waitForTimeout(800);
    const g = await frames(p, 8000); Object.assign(out, { withoutCodeFrameMs: g.middle, withoutCodeP95Ms: g.p95, withoutCodeWorstMs: g.worst, stolenPct: stolen(at) });
    console.log(JSON.stringify(out));
  } else {
    const c = await phone(), p = await c.newPage(); await p.goto(url); await guest(p); await p.waitForSelector(".ccx textarea", { timeout: 60000 });
    if (!(await p.evaluate(async () => { document.querySelector(".ccx-plus")?.click(); await new Promise((r) => setTimeout(r, 1500)); return !!document.querySelector('[data-environment="ocean"]'); }))) console.log(`${label}: there is no Ocean, Forest or Crystal to change to`);
    else {
      await pick(p, "ocean"); await drawn(p, "fluid"); await p.waitForTimeout(3000);
      const before = await heap(c, p), out = { label, heapBeforeMB: before };
      for (const [id, form] of [["forest", "branching"], ["crystal", "crystalline"]]) {
        const t = Date.now(); await pick(p, id); const f = frames(p, 4000); await drawn(p, form);
        out[`${id}Ms`] = Date.now() - t; const g = await f; out[`${id}FrameMs`] = g.middle; out[`${id}WorstMs`] = g.worst; await p.waitForTimeout(1500);
      }
      out.wholeChangeMs = out.forestMs + out.crystalMs; out.heapAfterMB = await heap(c, p);
      console.log(JSON.stringify(out));
    }
  }
} catch (e) { console.log("FAIL", String(e).slice(0, 300)); process.exitCode = 1; } finally { await b.close(); server.close(); }
process.exit();
