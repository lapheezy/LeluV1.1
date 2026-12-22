/**
 * Desktop 1024x659 speed profile (JOB 2). Same steps in before and after runs.
 * Sequence: home -> expand creative dock -> build pendant + chair ->
 * Cosmos -> Chat Universe -> Work -> Genesis Scene -> Chat workspace -> soak switches.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const TAG = process.argv[2] ?? "before";
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function initScript() {
  const gl = { created: 0, lost: 0, live: 0, sites: [] };
  window.__gl = gl;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && /webgl/i.test(String(type))) {
      gl.created += 1;
      gl.live += 1;
      const stack = (new Error().stack || "").split("\n").slice(2, 8).map((l) => l.trim().replace(/https?:\/\/[^)]*\//g, "")).join(" | ");
      const site = stack.split(" | ").slice(0, 3).join(" | ").slice(0, 240);
      const found = gl.sites.find((s) => s.site === site);
      if (found) found.count += 1;
      else if (gl.sites.length < 40) gl.sites.push({ site, count: 1, type: String(type), size: `${this.width}x${this.height}` });
      this.addEventListener("webglcontextlost", () => { gl.lost += 1; });
    }
    return ctx;
  };
  window.__longTasks = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longTasks.push({ at: Math.round(e.startTime), ms: Math.round(e.duration) }); }).observe({ entryTypes: ["longtask"] }); } catch {}
}

async function sample(page, ms = 2000) {
  return page.evaluate(async (windowMs) => {
    if (window.gc) { try { window.gc(); } catch {} }
    const start = performance.now();
    let frames = 0, worst = 0, prev = start, run = true;
    const probe = (now) => { frames += 1; worst = Math.max(worst, now - prev); prev = now; if (run) requestAnimationFrame(probe); };
    requestAnimationFrame(probe);
    await new Promise((r) => setTimeout(r, windowMs));
    run = false;
    const el = (performance.now() - start) / 1000;
    const lt = window.__longTasks;
    return {
      rafFps: +(frames / el).toFixed(1),
      worstGapMs: Math.round(worst),
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      contextsCreated: window.__gl.created,
      contextsLost: window.__gl.lost,
      sites: window.__gl.sites,
      canvases: [...document.querySelectorAll("canvas")].map((c) => { const r = c.getBoundingClientRect(); return { size: `${Math.round(r.width)}x${Math.round(r.height)}`, connected: c.isConnected }; }),
      longTasks: lt.length,
      longTaskMs: lt.reduce((a, b) => a + b.ms, 0),
      worstLongTaskMs: lt.reduce((a, b) => Math.max(a, b.ms), 0),
    };
  }, ms);
}

async function closeRadial(page) { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(200); }
async function openEnv(page, label) {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(150);
  let envBtn = page.locator('button[aria-label^="Environments"]').first();
  if (!(await envBtn.isVisible().catch(() => false))) {
    await page.locator('button[aria-label="Minimize Genesis"]').first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(400);
    envBtn = page.locator('button[aria-label^="Environments"]').first();
  }
  await envBtn.click({ force: true });
  await page.waitForTimeout(700);
  const item = page.locator(`[data-lelu-radial-menu] button[aria-label="${label}"]`).first();
  if (!(await item.count())) { await closeRadial(page); return { ok: false, why: `no radial item ${label}` }; }
  await item.click({ force: true });
  await page.waitForTimeout(1800);
  return { ok: true };
}

const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info", "--js-flags=--expose-gc"] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 659 }, deviceScaleFactor: 1 });
await ctx.addInitScript(initScript);
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
const cdp = await ctx.newCDPSession(page);
await cdp.send("HeapProfiler.enable").catch(() => {});
await cdp.send("Profiler.enable").catch(() => {});

const out = { tag: TAG, at: new Date().toISOString(), steps: {}, errors: [] };
async function step(name, fn, { shot = true, alloc = false } = {}) {
  const t = Date.now();
  if (alloc) await cdp.send("HeapProfiler.startSampling", { samplingInterval: 32768 }).catch(() => {});
  const r = await fn();
  let profile = null;
  if (alloc) {
    const s = await cdp.send("HeapProfiler.stopSampling").catch(() => null);
    const head = s?.profile?.head;
    if (head) {
      const totals = new Map();
      const walk = (n) => {
        const f = n.callFrame;
        const key = `${f.functionName || "(anon)"} @ ${String(f.url || "").split("/").pop()}:${f.lineNumber + 1}`;
        totals.set(key, (totals.get(key) ?? 0) + (n.selfSize ?? 0));
        n.children.forEach(walk);
      };
      walk(head);
      const sum = [...totals.values()].reduce((a, b) => a + b, 0);
      profile = { samples: s.profile.samples?.length ?? 0, totalMB: +(sum / 1048576).toFixed(1), top: [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ({ fn: k, mb: +(v / 1048576).toFixed(1) })) };
    }
  }
  const m = await sample(page, 2000);
  if (profile) m.alloc = profile;
  await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
  m.wallMs = Date.now() - t;
  m.result = r;
  out.steps[name] = m;
  if (shot) await page.screenshot({ path: `${OUT}/${TAG}-profile-${name}.png`, timeout: 15000 }).catch(() => {});
  log(name, JSON.stringify({ heap: m.heapMB, fps: m.rafFps, ctx: m.contextsCreated, lost: m.contextsLost, canvases: m.canvases.length, longTaskMs: m.longTaskMs, worst: m.worstLongTaskMs, alloc: profile?.totalMB, top: profile?.top?.slice(0, 4), res: r }));
}

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
await step("home", async () => ({ title: await page.title() }));

async function chat(text, waitMs = 6000) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) return { sent: false };
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(waitMs);
  return { sent: true, text: await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(-260)) };
}

await step("chat-universe-open", async () => {
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
  await page.waitForTimeout(1500);
  return { chatUniverse: await page.locator("[aria-label='Chat Universe']").count() };
});

await step("build-pendant", async () => chat("/build pendant", 9000), { alloc: true });
await step("spawn-pendant", async () => ({ chat: await chat("put it into the cosmos", 6000), cosmos: await page.evaluate(() => { try { return JSON.parse(localStorage.getItem("lelu.cosmos.objects.v1") || "null")?.objects?.length ?? null; } catch { return null; } }) }), { alloc: true });
await step("build-chair", async () => chat("/build chair", 9000), { alloc: true });
await step("spawn-chair", async () => ({ chat: await chat("put it into the cosmos", 6000), cosmos: await page.evaluate(() => { try { return JSON.parse(localStorage.getItem("lelu.cosmos.objects.v1") || "null")?.objects?.length ?? null; } catch { return null; } }) }), { alloc: true });

for (const label of ["Cosmos", "Chat Universe", "Work", "Genesis Scene", "Chat workspace"]) {
  await step(`env-${label.replace(/\s+/g, "-").toLowerCase()}`, async () => {
    const r = await openEnv(page, label);
    await page.waitForTimeout(800);
    return r;
  }, { alloc: label === "Chat Universe" || label === "Genesis Scene" });
}

// Soak: 5 switches with no recreation expected -> contexts should stay flat.
const seq = ["Cosmos", "Chat Universe", "Work", "Genesis Scene", "Chat workspace", "Cosmos", "Chat Universe", "Work", "Genesis Scene", "Chat workspace"];
await step("soak-10-switches", async () => {
  const results = [];
  for (const label of seq) results.push({ label, ...(await openEnv(page, label)) });
  await page.waitForTimeout(800);
  return results;
});

out.errors = errs.slice(0, 10);
writeFileSync(`${OUT}/profile-${TAG}.json`, JSON.stringify(out, null, 2));
log("DONE", TAG);
await browser.close();
