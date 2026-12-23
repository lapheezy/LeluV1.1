/**
 * BEFORE pass for the two open items:
 *  JOB 1 pendant + vest in the Cosmos from the real H1-59 files
 *  JOB 2 desktop 1024x659 speed (heap, fps, WebGL contexts, triangles)
 * Same measuring steps run again in after.mjs.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const TAG = process.argv[2] ?? "before";
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SIZES = [
  { id: "390x844", width: 390, height: 844, mobile: true, dpr: 2 },
  { id: "1024x659", width: 1024, height: 659, mobile: false, dpr: 1 },
];
const result = { at: new Date().toISOString(), tag: TAG, sizes: {} };
const browser = await chromium.launch({
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info", "--js-flags=--expose-gc"],
});

function initScript() {
  const gl = { created: 0, lost: 0, renderer: null, sites: [] };
  window.__gl = gl;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && /webgl/i.test(String(type))) {
      gl.created += 1;
      if (gl.sites.length < 16) {
        const stack = (new Error().stack || "").split("\n").slice(2, 6).map((l) => l.trim().replace(/https?:\/\/[^)]*\//g, "")).join(" | ");
        gl.sites.push({ type: String(type), size: `${this.width}x${this.height}`, stack: stack.slice(0, 320) });
      }
      this.addEventListener("webglcontextlost", () => (gl.lost += 1));
      if (!gl.renderer) {
        try {
          const ext = ctx.getExtension("WEBGL_debug_renderer_info");
          gl.renderer = ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
        } catch {}
      }
    }
    return ctx;
  };
  window.__longTasks = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longTasks.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); } catch {}
}

async function sample(page, ms = 3000) {
  return page.evaluate(async (windowMs) => {
    if (window.gc) { try { window.gc(); } catch {} }
    const start = performance.now();
    let frames = 0, worst = 0, prev = start, run = true;
    const probe = (now) => { frames += 1; worst = Math.max(worst, now - prev); prev = now; if (run) requestAnimationFrame(probe); };
    requestAnimationFrame(probe);
    const fpsSamples = [];
    while (performance.now() - start < windowMs) {
      const s = window.__leluRenderStats;
      if (s && typeof s.fps === "number") fpsSamples.push(s.fps);
      await new Promise((r) => setTimeout(r, 200));
    }
    run = false;
    const el = (performance.now() - start) / 1000;
    const s = window.__leluRenderStats ?? {};
    return {
      rafFps: +(frames / el).toFixed(1),
      worstGapMs: Math.round(worst),
      statsFps: fpsSamples.length ? Math.round(fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length) : null,
      calls: s.calls ?? null,
      triangles: s.triangles ?? null,
      dpr: s.dpr ?? null,
      buffer: s.buffer ?? null,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      contexts: window.__gl.created,
      lost: window.__gl.lost,
      sites: window.__gl.sites,
      canvases: [...document.querySelectorAll("canvas")].map((c) => { const r = c.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }),
      longTasks: window.__longTasks.length,
      longTaskMs: window.__longTasks.reduce((a, b) => a + b, 0),
    };
  }, ms);
}

async function cosmosState(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem("lelu.cosmos.objects.v1");
    let saved = null;
    try { saved = raw ? JSON.parse(raw) : null; } catch {}
    const objects = Array.isArray(saved?.objects) ? saved.objects : [];
    let probe = null;
    try { probe = window.__cosmosObjectsProbe ? window.__cosmosObjectsProbe() : null; } catch (e) { probe = `err ${String(e).slice(0, 100)}`; }
    return {
      count: objects.length,
      objects: objects.map((o) => ({
        id: o.id, name: o.name, domain: o.domain, builder: o.builder, parts: o.partCount,
        place: o.place, position: o.frame.position, scale: o.frame.scale,
        shapes: o.scene.objects.map((p) => p.shape),
        assets: o.scene.objects.map((p) => p.asset?.url ?? null).filter(Boolean),
        source: o.source,
        triangles: o.scene.objects.reduce((sum, p) => sum + (p.asset?.triangles ?? 0), 0),
      })),
      probe: probe && typeof probe === "object" ? { store: probe.store, scene: probe.scene, mounted: probe.mounted, missing: probe.missing, camera: probe.camera } : probe,
    };
  });
}

async function chat(page, text) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) return { sent: false, reason: "no composer" };
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(5000);
  const reply = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll("[data-lelu-chat-message], .lc-msg, [class*=message]")].filter((e) => /Done|Not done|spawn|cosmos/i.test(e.textContent || ""));
    const t = (nodes.map((e) => e.textContent || "").join(" ").replace(/\s+/g, " ") || (document.body.innerText || "").replace(/\s+/g, " "));
    const i = t.search(/Done, directly|Done locally|Not done/);
    return i >= 0 ? t.slice(i, i + 420) : t.slice(-260);
  });
  return { sent: true, replyText: reply };
}

for (const s of SIZES) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.dpr, isMobile: s.mobile, hasTouch: s.mobile,
    ...(s.mobile ? { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" } : {}),
  });
  await ctx.addInitScript(initScript);
  await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  const home = await sample(page, 3000);
  await page.screenshot({ path: `${OUT}/${TAG}-home-${s.id}.png`, timeout: 15000 }).catch(() => {});
  const beforeObjects = await cosmosState(page);
  const spawnPendant = await chat(page, "put the P222 pendant into the cosmos");
  const afterPendant = await cosmosState(page);
  await page.screenshot({ path: `${OUT}/${TAG}-after-pendant-${s.id}.png`, timeout: 15000 }).catch(() => {});
  const spawnVest = await chat(page, "put the D103 vest into the cosmos");
  const afterVest = await cosmosState(page);
  await page.screenshot({ path: `${OUT}/${TAG}-after-vest-${s.id}.png`, timeout: 15000 }).catch(() => {});
  const openCosmos = await chat(page, "open the cosmos");
  await page.waitForTimeout(1200);
  const cosmosView = await cosmosState(page);
  await page.screenshot({ path: `${OUT}/${TAG}-cosmos-${s.id}.png`, timeout: 15000 }).catch(() => {});
  const view = await sample(page, 3000);

  // Job 2 profile scenario (the same steps run in after.mjs): fresh home, expand the creative dock, build a chair.
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  const profile = { freshLoad: await sample(page, 3000) };
  const open = page.locator('button[aria-label="Expand creative objects"]').first();
  profile.openButton = await open.count();
  if (profile.openButton) { await open.click({ force: true }).catch(() => {}); await page.waitForTimeout(1500); }
  profile.dockOpen = await sample(page, 2500);
  await page.screenshot({ path: `${OUT}/${TAG}-desktop-dock-open-${s.id}.png`, timeout: 15000 }).catch(() => {});
  // Allocation sampling during the chair build.
  let cdp = null;
  try { cdp = await ctx.newCDPSession(page); await cdp.send("Profiler.enable"); } catch {}
  if (cdp) await cdp.send("HeapProfiler.startSampling", { samplingInterval: 32768 }).catch(() => {});
  const chair = page.locator('[data-lelu-action="build-chair"]').first();
  profile.chairButton = await chair.count();
  if (profile.chairButton) { await page.evaluate(() => document.querySelector('[data-lelu-action="build-chair"]')?.click()); await page.waitForTimeout(4000); }
  let alloc = null;
  if (cdp) {
    const r = await cdp.send("HeapProfiler.stopSampling").catch(() => null);
    const prof = r?.profile;
    if (prof?.head) {
      const totals = new Map();
      const nodeById = new Map();
      (function collect(n) { nodeById.set(n.id, n); n.children.forEach(collect); })(prof.head);
      (function add(n) {
        const f = n.callFrame;
        const key = `${f.functionName || "(anon)"} @ ${String(f.url || "").split("/").pop()}:${f.lineNumber + 1}`;
        totals.set(key, (totals.get(key) ?? 0) + (n.selfSize ?? 0));
        n.children.forEach(add);
      })(prof.head);
      const sum = [...totals.values()].reduce((a, b) => a + b, 0);
      alloc = { samples: prof.samples?.length ?? 0, totalMB: +(sum / 1048576).toFixed(1), top: [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => ({ fn: k, mb: +(v / 1048576).toFixed(1) })) };
    }
  }
  profile.afterBuild = await sample(page, 3000);
  profile.afterBuild.alloc = alloc;
  await page.screenshot({ path: `${OUT}/${TAG}-creative-build-${s.id}.png`, timeout: 15000 }).catch(() => {});

  result.sizes[s.id] = { home, view, beforeObjects, spawnPendant, afterPendant, spawnVest, afterVest, openCosmos, cosmosView, profile, errors: errs.slice(0, 8) };
  log(s.id, "home", JSON.stringify({ heap: home.heapMB, fps: home.rafFps, ctx: home.contexts, tri: home.triangles, calls: home.calls, screens: home.canvases.length, stats: home.statsFps }));
  log(s.id, "cosmos", JSON.stringify({ before: beforeObjects.count, afterVest: afterVest.count, names: afterVest.objects.map((o) => o.name), pendantReply: spawnPendant.replyText?.slice(0, 120), probe: typeof cosmosView.probe }));
  log(s.id, "profile", JSON.stringify({ fresh: [profile.freshLoad.heapMB, profile.freshLoad.rafFps, profile.freshLoad.contexts], dock: [profile.dockOpen.heapMB, profile.dockOpen.rafFps, profile.dockOpen.contexts], build: [profile.afterBuild.heapMB, profile.afterBuild.rafFps, profile.afterBuild.contexts, profile.afterBuild.longTasks, profile.afterBuild.longTaskMs], alloc: profile.afterBuild.alloc?.totalMB, top: profile.afterBuild.alloc?.top?.slice(0, 5), sites: profile.afterBuild.sites.map((x) => x.stack.slice(0, 90)) }));
  await ctx.close();
}
writeFileSync(`${OUT}/${TAG}.json`, JSON.stringify(result, null, 2));
log("DONE", TAG);
await browser.close();
