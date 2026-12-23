/**
 * Full app check — drives the built LÉLU app at the four requested sizes.
 * Usage: node verify.mjs [--size=360x780] [--soak=180] [--out=dir]
 * Records measured numbers and screenshots. Never reports PASS itself.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const BASE = arg("base", "http://127.0.0.1:4173/");
const SOAK_S = Number(arg("soak", "180"));
const OUT = arg("out", "docs/missions/h1-59/evidence/full-app-check-2026-12-22");
const ONLY = arg("size", "");
const PHASES = arg("phases", "all");
mkdirSync(OUT, { recursive: true });

const PROFILES = [
  { id: "360x780", name: "iphone-se-360x780", width: 360, height: 780, mobile: true, dpr: 3 },
  { id: "390x844", name: "iphone-14-390x844", width: 390, height: 844, mobile: true, dpr: 3 },
  { id: "430x932", name: "iphone-promax-430x932", width: 430, height: 932, mobile: true, dpr: 3 },
  { id: "1024x659", name: "desktop-1024x659", width: 1024, height: 659, mobile: false, dpr: 1 },
].filter((p) => !ONLY || p.id === ONLY);

function initScript() {
  const gl = { created: 0, lost: 0, renderer: null };
  window.__gl = gl;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && /webgl/i.test(String(type))) {
      gl.created += 1;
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
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longTasks.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] });
  } catch {}
}

async function sample(page, cdp, ms = 3000) {
  await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
  const before = await page.evaluate(() => window.__leluRenderStats ? { ...window.__leluRenderStats } : null);
  const res = await page.evaluate(async (windowMs) => {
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
      paintedFrames: window.__leluRenderStats?.frames ?? null,
      statsFps: fpsSamples.length ? Math.round(fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length) : null,
      calls: s.calls ?? null,
      triangles: s.triangles ?? null,
      dpr: s.dpr ?? null,
      buffer: s.buffer ?? null,
      fpsNow: typeof s.fps === "number" ? Math.round(s.fps) : null,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      contexts: window.__gl.created,
      lost: window.__gl.lost,
      canvases: [...window.__gl && [...document.querySelectorAll("canvas")]].map((c) => { const r = c.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; }),
      dialog: [...document.querySelectorAll("[role=dialog]")].map((d) => d.getAttribute("aria-label") || "").filter(Boolean).slice(0, 4),
      title: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 140),
    };
  }, ms);
  if (before && typeof before.frames === "number" && typeof res.paintedFrames === "number") res.paintedInWindow = res.paintedFrames - before.frames;
  return res;
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
}

async function closeOverlays(page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(150); }
}

async function openEnv(page, label) {
  await closeOverlays(page);
  let envBtn = page.locator('button[aria-label^="Environments"]').first();
  if (!(await envBtn.isVisible().catch(() => false))) {
    await page.locator('button[aria-label="Minimize Genesis"]').first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
    envBtn = page.locator('button[aria-label^="Environments"]').first();
  }
  await envBtn.click({ force: true });
  await page.waitForTimeout(900);
  const item = page.locator(`[data-lelu-radial-menu] button[aria-label="${label}"]`).first();
  if (!(await item.count())) return { ok: false, why: `no radial item "${label}"` };
  await item.click({ force: true });
  await page.waitForTimeout(3000);
  return { ok: true };
}

async function reloadHome(page) {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.querySelector("#root")?.children.length ?? 0) > 0, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(9000);
}

async function goCore(page) {
  await closeOverlays(page);
  let envBtn = page.locator('button[aria-label^="Environments"]').first();
  if (!(await envBtn.isVisible().catch(() => false))) {
    await page.locator('button[aria-label="Minimize Genesis"]').first().click({ force: true }).catch(() => {});
    await page.waitForTimeout(500);
    envBtn = page.locator('button[aria-label^="Environments"]').first();
  }
  await envBtn.click({ force: true });
  await page.waitForTimeout(800);
  const item = page.locator('[data-lelu-radial-menu] button[aria-label="LÉLU CORE"]').first();
  if (await item.count()) { await item.click({ force: true }).catch(() => {}); await page.waitForTimeout(2000); }
  else {
    // already on core: close the ring
    await page.keyboard.press("Escape").catch(() => {});
  }
}

async function runProfile(browser, profile) {
  const context = await browser.newContext({
    viewport: { width: profile.width, height: profile.height },
    isMobile: profile.mobile, hasTouch: profile.mobile, deviceScaleFactor: profile.dpr,
    userAgent: profile.mobile
      ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
      : undefined,
  });
  const out = { profile: profile.name, size: profile.id, dpr: profile.dpr, at: new Date().toISOString(), features: {}, errors: [], reqFail: [], apiBad: [], crashes: [] };
  const errors = [];
  const reqFail = [];
  const apiBad = [];
  let crashed = false;
  let page;
  const wire = async (p) => {
    p.on("crash", () => { crashed = true; out.crashes.push(new Date().toISOString()); });
    p.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
    p.on("pageerror", (e) => errors.push("PAGEERROR " + String(e).slice(0, 200)));
    p.on("requestfailed", (r) => reqFail.push(r.url().replace(BASE, "/").slice(0, 110) + " " + (r.failure()?.errorText ?? "")));
    p.on("response", (r) => { if (r.status() >= 400) apiBad.push(r.status() + " " + r.url().replace(BASE, "/").slice(0, 110)); });
    await p.addInitScript(initScript);
  };
  page = await context.newPage();
  await wire(page);
  const t0 = Date.now();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  const booted = await page.waitForFunction(() => (document.querySelector("#root")?.children.length ?? 0) > 0, { timeout: 45000 }).then(() => true).catch(() => false);
  out.booted = booted; out.bootMs = Date.now() - t0;
  await page.evaluate(() => {
    const gate = document.querySelector("[data-lelu-signin-gate]");
    if (gate) [...gate.querySelectorAll("button")].find((b) => /Continue/.test(b.innerText))?.click();
  }).catch(() => {});
  await page.waitForTimeout(9000);
  let cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable").catch(() => {});
  await cdp.send("HeapProfiler.enable").catch(() => {});
  out.gpu = await page.evaluate(() => window.__gl?.renderer ?? null);
  const feature = async (name, fn) => {
    const e0 = errors.length, f0 = reqFail.length, a0 = apiBad.length;
    const rec = { loaded: false, why: "", shot: "" };
    if (page.isClosed() || crashed) { rec.recoveredFromCrash = true; crashed = false; page = await context.newPage(); await wire(page); await page.goto(BASE, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(9000); cdp = await context.newCDPSession(page); }
    try {
      await fn(rec);
      rec.loaded = true;
    } catch (e) {
      rec.why = String(e).slice(0, 200);
      if (page.isClosed() || crashed) { rec.crashed = true; }
    }
    rec.metrics = await sample(page, cdp, 2500);
    rec.newErrors = errors.slice(e0, e0 + 8);
    rec.newReqFail = [...new Set(reqFail.slice(f0, f0 + 8))];
    rec.newApiBad = [...new Set(apiBad.slice(a0, a0 + 8))];
    rec.shot = `${OUT}/${profile.id}-${name}.png`;
    await shot(page, `${profile.id}-${name}`);
    out.features[name] = rec;
    console.log(`[${profile.id}] ${name}: ${rec.loaded ? "loaded" : "FAIL " + rec.why} heap=${rec.metrics.heapMB}MB tri=${rec.metrics.triangles} calls=${rec.metrics.calls} rafFps=${rec.metrics.rafFps} ctx=${rec.metrics.contexts} err=${rec.newErrors.length}`);
    writeFileSync(`${OUT}/result-${profile.id}.json`, JSON.stringify(out, null, 2));
  };

  // 1. home core
  await feature("home_core", async (rec) => {
    if (!out.booted) throw new Error("root never booted");
    rec.controls = await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /Environments|Talk to|Chat controls|creative/i.test(l)));
  });
  if (PHASES !== "soak-only") {
    // 2. chat (Core chat: composer on home)
    await feature("chat", async (rec) => {
      const box = page.locator("[data-lelu-composer] textarea, [data-lelu-composer] input, textarea, [contenteditable=true]").first();
      if (!(await box.count())) throw new Error("no composer found");
      await box.click({ force: true }).catch(() => {});
      await box.fill("Hello LÉLU, this is a check.").catch(async () => { await box.type("Hello LÉLU, this is a check."); });
      rec.composerValue = await box.inputValue().catch(() => "(contenteditable)");
      const sendBtn = page.locator('button[aria-label^="Send"]').first();
      rec.sendEnabled = await sendBtn.isEnabled().catch(() => false);
    });

    // 3. cosmos
    await feature("cosmos", async (rec) => {
      const r = await openEnv(page, "Cosmos"); if (!r.ok) throw new Error(r.why);
    });

    // 4. genesis scene
    await feature("genesis_scene", async (rec) => {
      const r = await openEnv(page, "Genesis Scene"); if (!r.ok) throw new Error(r.why);
      rec.dialogs = await page.evaluate(() => [...document.querySelectorAll("[role=dialog]")].map((d) => d.getAttribute("aria-label")));
    });

    // 5. chat universe
    await feature("chat_universe", async (rec) => {
      const r = await openEnv(page, "Chat Universe"); if (!r.ok) throw new Error(r.why);
      rec.panel = await page.locator('[role=dialog][aria-label="Chat Universe"]').count();
      const newChat = page.locator('button[aria-label="New chat"]').first();
      rec.newChatButton = await newChat.count();
      if (rec.newChatButton) { await newChat.click({ force: true }); await page.waitForTimeout(1200); }
      rec.cards = await page.locator(".lcu-card, .lcu-orbit").count();
    });

    // 6. thread / chat workspace
    await feature("thread_workspace", async (rec) => {
      const r = await openEnv(page, "Chat workspace"); if (!r.ok) throw new Error(r.why);
      const tab = page.getByText("Thread", { exact: true }).first();
      if (await tab.count()) { await tab.click({ force: true }).catch(() => {}); await page.waitForTimeout(1800); }
      rec.composer = await page.locator("[data-lelu-composer] textarea, [data-lelu-composer] input, textarea").count();
      rec.threadMarkers = await page.evaluate(() => [...document.querySelectorAll("[data-variant], [data-thread], [class*=thread]")].length);
    });

    // 7. work / workspace
    await feature("workspace", async (rec) => {
      const r = await openEnv(page, "Work"); if (!r.ok) throw new Error(r.why);
      const sub = page.locator('[data-lelu-radial-menu] button[aria-label="Workspace"], [data-lelu-radial-menu] button[aria-label="Projects"]').first();
      if (await sub.count()) { await sub.click({ force: true }); await page.waitForTimeout(2500); }
      rec.workspaceMarkers = await page.evaluate(() => document.querySelectorAll("[data-workspace], [class*=workspace], [class*=project]").length);
      rec.text = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 160));
    });

    // 8. neural map
    await feature("neural_map", async (rec) => {
      const r = await openEnv(page, "Neural Map"); if (!r.ok) throw new Error(r.why);
      const sub = page.locator('[data-lelu-radial-menu] button[aria-label^="V2"]').first();
      if (await sub.count()) { await sub.click({ force: true }); await page.waitForTimeout(2500); }
      rec.mapNodes = await page.evaluate(() => document.querySelectorAll("[data-neural-map], [class*=neural-map], svg").length);
    });

    // 9. Eagle Eye Earth: Environments > Scene > Earth
    await feature("eagle_eye", async (rec) => {
      await goCore(page);
      await closeOverlays(page);
      await page.locator('button[aria-label^="Environments"]').first().click({ force: true });
      await page.waitForTimeout(800);
      const sceneBtn = page.locator('[data-lelu-radial-menu] button[aria-label="Scene"]').first();
      if (!(await sceneBtn.count())) throw new Error("Scene radial item missing");
      // ring items in the inner ring need a second tap in some layouts; click and re-check
      let earth = page.locator('[data-lelu-radial-menu] button[aria-label="Earth"]').first();
      if (!(await earth.count())) { await sceneBtn.click({ force: true }); await page.waitForTimeout(900); earth = page.locator('[data-lelu-radial-menu] button[aria-label="Earth"]').first(); }
      if (!(await earth.count())) throw new Error("Earth item not reachable from Environments > Scene");
      await earth.click({ force: true });
      await page.waitForTimeout(4500);
      rec.eagleEye = await page.locator("[data-lelu-eagle-eye]").count();
      if (!rec.eagleEye) {
        // some builds open Earth as a panel: look for its caption
        rec.panelText = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 200));
      }
    });

    // 10. voice mic
    await feature("voice_mic", async (rec) => {
      await reloadHome(page);
      const mic = page.locator('button[aria-label^="Talk to LÉLU"]').first();
      rec.micLabels = await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /Talk to|mic|voice/i.test(l)));
      if (!(await mic.count())) throw new Error("mic button not found");
      await mic.click({ force: true });
      await page.waitForTimeout(3500);
      rec.voice = await page.evaluate(() => ({
        labels: [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /voice|mic|listen|stop|speak|talk/i.test(l)).slice(0, 10),
        status: [...document.querySelectorAll("[role=status],[role=alert]")].map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 140)).slice(0, 5),
      }));
      const health = await fetch(BASE + "api/voice/status").then((r) => r.json()).catch((e) => ({ error: String(e) }));
      const vox = await fetch(BASE + "api/voice/vox/health").then((r) => r.json()).catch((e) => ({ error: String(e) }));
      rec.voiceServer = { status: health, voxAvailable: vox.available, voxChosen: vox.chosen, voxWorker: vox.snapshot?.workers?.[0]?.last?.reason ?? null };
      await mic.click({ force: true }).catch(() => {});
    });

    // 11. creative objects dock
    await feature("creative_objects", async (rec) => {
      await reloadHome(page);
      const open = page.locator('button[aria-label="Expand creative objects"]').first();
      if (await open.count()) { await open.click({ force: true }).catch(() => {}); await page.waitForTimeout(1800); }
      rec.dock = await page.evaluate(() => ({
        text: [...document.querySelectorAll("[class*=creative],[class*=dock]")].map((e) => (e.innerText || "").replace(/\s+/g, " ").slice(0, 300)).filter(Boolean).slice(0, 4),
        storeKeys: Object.keys(localStorage).filter((k) => /creative|cosmos|object|lelu/i.test(k)).slice(0, 12),
        creativeStored: (() => { try { const raw = localStorage.getItem("lelu.creative.objects.v1"); return raw ? raw.length : null; } catch { return null; } })(),
      }));
    });
  }

  // 12. soak: ≥3 min with scene switches
  if (SOAK_S > 0) {
    const soakStart = Date.now();
    const switches = [];
    const errorsBefore = errors.length;
    const seq = ["Cosmos", "Chat Universe", "Work", "Genesis Scene", "Chat workspace"];
    let i = 0;
    while ((Date.now() - soakStart) / 1000 < SOAK_S) {
      const label = seq[i % seq.length];
      const t = Date.now();
      const r = await openEnv(page, label).catch((e) => ({ ok: false, why: String(e).slice(0, 80) }));
      await page.waitForTimeout(2500);
      const m = await sample(page, cdp, 1500).catch((e) => ({ error: String(e).slice(0, 80) }));
      switches.push({ label, ok: r.ok, why: r.why ?? "", wallMs: Date.now() - t, heapMB: m.heapMB, fps: m.rafFps ?? m.rafFps, tri: m.triangles ?? null, calls: m.calls ?? null });
      i++;
    }
    await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
    out.soak = {
      seconds: Math.round((Date.now() - soakStart) / 1000),
      switches,
      newErrors: errors.slice(errorsBefore),
      alive: await page.evaluate(() => (document.querySelector("#root")?.children.length ?? 0) > 0),
      contexts: await page.evaluate(() => window.__gl?.created ?? null),
      lost: await page.evaluate(() => window.__gl?.lost ?? null),
      heapMB: await page.evaluate(() => performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null),
      longTasks: await page.evaluate(() => ({ count: window.__longTasks?.length ?? 0, ms: (window.__longTasks ?? []).reduce((a, b) => a + b, 0) })),
    };
    out.soak.shot = `${OUT}/${profile.id}-soak-end.png`;
    await shot(page, `${profile.id}-soak-end`);
    console.log(`[${profile.id}] soak: ${out.soak.seconds}s switches=${switches.length} alive=${out.soak.alive} lost=${out.soak.lost} heap=${out.soak.heapMB}MS err=${out.soak.newErrors.length}`);
  }

  out.errors = [...new Set(errors)].slice(0, 20);
  out.reqFail = [...new Set(reqFail)].slice(0, 20);
  out.apiBad = [...new Set(apiBad)].slice(0, 20);
  await context.close();
  writeFileSync(`${OUT}/result-${profile.id}.json`, JSON.stringify(out, null, 2));
  return out;
}

const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info", "--js-flags=--expose-gc"] });
for (const profile of PROFILES) {
  try {
    await runProfile(browser, profile);
  } catch (e) {
    console.log(`[${profile.id}] FATAL`, String(e).slice(0, 300));
    writeFileSync(`${OUT}/fatal-${profile.id}.txt`, String(e));
  }
}
await browser.close();
