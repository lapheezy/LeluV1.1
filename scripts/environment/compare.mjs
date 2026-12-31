/**
 * Demonstration E, the numbers: main and this branch, both as production builds, through the same steps in the same
 * browser at 390 x 844. It is a CLOUD browser that draws with SOFTWARE: the figures are honest against each other
 * and say nothing about the speed of an iPhone. Run it alone, one round at a time, and take the middle of three.
 *   node scripts/environment/compare.mjs start <folder of a build> <label> [ocean]
 *   node scripts/environment/compare.mjs change <folder of a build> <label>
 *   node scripts/environment/compare.mjs draw <folder of a build> <label> [ocean|forest|crystal|volcano|matrix]   full quality asked for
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
    if (world) { await pick(p, world); await drawn(p, { ocean: "fluid", forest: "branching", crystal: "crystalline", volcano: "molten", matrix: "code" }[world]); }
    await p.waitForTimeout(9000); // shaders compiled, quality chosen
    const r = await p.evaluate(async () => { for (const k of window.__drawn.values()) { k.at = []; k.calls = 0; } await new Promise((ok) => setTimeout(ok, 12000)); return [...window.__drawn].filter(([v]) => v.isConnected).map(([v, k]) => ({ size: `${v.width}x${v.height}`, area: v.width * v.height, frames: k.at.length, calls: k.calls, gaps: k.at.slice(1).map((t, i) => t - k.at[i]).sort((a, b) => a - b) })).sort((a, b) => b.frames - a.frames || b.area - a.area); });
    const v = r[0]; out.drawnFramesIn12s = v?.frames ?? 0;
    if (v?.gaps.length) { out.frameMs = Math.round(v.gaps[v.gaps.length >> 1]); out.frameP95Ms = Math.round(v.gaps[Math.floor(v.gaps.length * 0.95)]); out.drawCallsPerFrame = Math.round(v.calls / v.frames); }
    out.canvas = v?.size; out.others = r.slice(1).map((x) => `${x.size}: ${x.frames}`).join(", "); out.tier = await p.evaluate(() => document.querySelector(".cosmos-theme .ws")?.getAttribute("data-world-tier"));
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
