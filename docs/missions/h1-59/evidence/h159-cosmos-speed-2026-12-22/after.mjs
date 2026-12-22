/**
 * AFTER pass, JOB 1: the real H1-59 P222 pendant and D103 vest in the Cosmos.
 * Real UI: chat messages through LÉLU's composer (DirectCompiler -> cosmos.object.spawn).
 * Shots at 390x844 and 1024x659: both objects, second angle, close picture of each.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SIZES = [
  { id: "390x844", width: 390, height: 844, mobile: true, dpr: 2 },
  { id: "1024x659", width: 1024, height: 659, mobile: false, dpr: 1 },
];
const result = { at: new Date().toISOString(), sizes: {} };
const browser = await chromium.launch({
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
});

function initScript() {
  const gl = { created: 0, lost: 0, renderer: null, sites: [] };
  window.__gl = gl;
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && /webgl/i.test(String(type))) {
      gl.created += 1;
      if (!gl.renderer) {
        try { const ext = ctx.getExtension("WEBGL_debug_renderer_info"); gl.renderer = ext ? String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown"; } catch {}
      }
      this.addEventListener("webglcontextlost", () => (gl.lost += 1));
    }
    return ctx;
  };
}

const objectsState = (page) =>
  page.evaluate(() => {
    let saved = null;
    const keys = Object.keys(localStorage).filter((k) => /cosmos\.objects/.test(k));
    for (const key of keys) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || "null");
        if (parsed && Array.isArray(parsed.objects) && parsed.objects.length) { saved = parsed; break; }
      } catch {}
    }
    const objects = Array.isArray(saved?.objects) ? saved.objects : [];
    let probe = null;
    try { probe = window.__cosmosObjectsProbe ? window.__cosmosObjectsProbe() : null; } catch (e) { probe = `err ${String(e).slice(0, 80)}`; }
    return {
      count: objects.length,
      objects: objects.map((o) => ({
        id: o.id, name: o.name, domain: o.domain, builder: o.builder, parts: o.partCount, place: o.place,
        position: o.frame.position, scale: o.frame.scale, motion: o.motion,
        shapes: o.scene.objects.map((p) => p.shape),
        urls: o.scene.objects.map((p) => p.asset?.url ?? null).filter(Boolean),
        lowUrls: o.scene.objects.map((p) => p.asset?.low ?? null).filter(Boolean),
        colors: o.scene.objects.map((p) => `${p.asset?.label ?? p.id}:${p.color}`),
        trianglesHigh: o.scene.objects.reduce((s, p) => s + (p.asset?.triangles ?? 0), 0),
        trianglesLow: o.scene.objects.reduce((s, p) => s + (p.asset?.lowTriangles ?? 0), 0),
      })),
      probe: probe && typeof probe === "object"
        ? {
            mounted: probe.mounted, missing: probe.missing,
            sceneGroups: probe.scene?.groups?.map((g) => ({ id: g.id, meshes: g.meshes, chainVisible: g.chainVisible, worldPosition: g.worldPosition, inFrustum: g.inFrustum })),
            meshes: probe.scene?.meshes,
            store: probe.store?.map((o) => ({ id: o.id, name: o.name, drawable: o.drawable, sceneParts: o.sceneParts, onScreen: o.onScreen, inFrustum: o.inFrustum, center: o.center, bounds: o.bounds })),
            camera: probe.camera,
          }
        : probe,
      gl: window.__gl,
      storageKeys: keys,
    };
  });

async function chat(page, text) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) return { sent: false };
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(5000);
  const replyText = await page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done, directly|Done locally|Not done|In the Cosmos/);
    return i >= 0 ? t.slice(i, i + 480) : t.slice(-260);
  });
  return { sent: true, replyText };
}

async function dragOrbit(page, width, height) {
  const cx = width / 2, cy = height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(cx + i * 14, cy + i * 2); await page.waitForTimeout(40); }
  await page.mouse.up();
  await page.waitForTimeout(1200);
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
  page.on("response", (r) => { if (/\/cosmos\/h159\//.test(r.url())) result.h159Requests = [...(result.h159Requests ?? []), `${r.status()} ${r.url().split("/").pop()}`]; });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  const before = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-before-spawn-${s.id}.png`, timeout: 15000 }).catch(() => {});

  const spawnPendant = await chat(page, "put the P222 pendant into the cosmos");
  const afterPendant = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-pendant-only-${s.id}.png`, timeout: 15000 }).catch(() => {});

  const spawnVest = await chat(page, "put the D103 vest into the cosmos");
  const afterVest = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-vest-added-${s.id}.png`, timeout: 15000 }).catch(() => {});

  const openCosmos = await chat(page, "open the cosmos");
  await chat(page, "/cosmos frame all");
  await page.waitForTimeout(2500);
  const cosmosView = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-cosmos-all-${s.id}.png`, timeout: 15000 }).catch(() => {});

  // Second angle: the objects turned 55° about Y (a real cosmos.object.transform call).
  const turnPendant = await chat(page, "/cosmos turn P222 pendant 55");
  const turnVest = await chat(page, "/cosmos turn D103 vest 55");
  await page.waitForTimeout(1200);
  const angle2 = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-cosmos-angle2-${s.id}.png`, timeout: 15000 }).catch(() => {});

  // Close pictures: the Cosmos camera's own focus mode, one object each.
  const focusPendant = await chat(page, "/cosmos frame P222 pendant");
  await page.waitForTimeout(2200);
  const closePendant = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-cosmos-close-pendant-${s.id}.png`, timeout: 15000 }).catch(() => {});

  const focusVest = await chat(page, "/cosmos frame D103 vest");
  await page.waitForTimeout(2200);
  const closeVest = await objectsState(page);
  await page.screenshot({ path: `${OUT}/after-cosmos-close-vest-${s.id}.png`, timeout: 15000 }).catch(() => {});

  result.sizes[s.id] = { before, spawnPendant, afterPendant, spawnVest, afterVest, openCosmos, cosmosView, angle2, focusPendant, closePendant, focusVest, closeVest, errors: errs.slice(0, 8) };
  log(s.id, "spawn", JSON.stringify({ count: afterVest.count, names: afterVest.objects.map((o) => o.name), triHigh: afterVest.objects.map((o) => o.trianglesHigh), triLow: afterVest.objects.map((o) => o.trianglesLow), pendantReply: spawnPendant.replyText?.slice(0, 170) }));
  log(s.id, "probe", JSON.stringify({ mounted: cosmosView.probe?.mounted, missing: cosmosView.probe?.missing, groups: cosmosView.probe?.sceneGroups, onScreen: cosmosView.probe?.store?.map((o) => [o.name, o.onScreen, o.inFrustum]) }));
  log(s.id, "requests", JSON.stringify(result.h159Requests?.slice(-10)), "errors", errs.slice(0, 3));
  await ctx.close();
}
writeFileSync(`${OUT}/after.json`, JSON.stringify(result, null, 2));
log("DONE after");
await browser.close();
