/**
 * Clean-stamp retake: pendant and vest in the Cosmos at 4 sizes.
 * Also reframes each close-up so the object rect does not overlap the chat
 * panel, the composer, the "Your workspace" pill or the top controls.
 * Real UI only: chat messages through LÉLU's composer, plus mouse pan/zoom on
 * the real OrbitControls.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SIZES = [
  { id: "360x780", width: 360, height: 780, mobile: true, dpr: 2 },
  { id: "390x844", width: 390, height: 844, mobile: true, dpr: 2 },
  { id: "430x932", width: 430, height: 932, mobile: true, dpr: 2 },
  { id: "1024x659", width: 1024, height: 659, mobile: false, dpr: 1 },
];
const result = { at: new Date().toISOString(), sizes: {} };
const browser = await chromium.launch({
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
});

function initScript() {
  const gl = { created: 0, lost: 0, renderer: null };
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

const state = (page) =>
  page.evaluate(() => {
    let saved = null;
    for (const key of Object.keys(localStorage).filter((k) => /cosmos\.objects/.test(k))) {
      try { const parsed = JSON.parse(localStorage.getItem(key) || "null"); if (parsed && Array.isArray(parsed.objects) && parsed.objects.length) { saved = parsed; break; } } catch {}
    }
    const objects = Array.isArray(saved?.objects) ? saved.objects : [];
    let probe = null;
    try { probe = window.__cosmosObjectsProbe ? window.__cosmosObjectsProbe() : null; } catch {}
    const rect = (sel) => {
      const els = [...document.querySelectorAll(sel)].filter((e) => {
        const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        return r.width > 4 && r.height > 4 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
      });
      return els.map((e) => { const r = e.getBoundingClientRect(); return { sel, x: r.x, y: r.y, w: r.width, h: r.height }; });
    };
    const overlays = [
      ...rect(".ccx-last"), ...rect("form.ccx-bar"), ...rect("[data-workspace-pill]"),
      ...rect("button[aria-label='Command Palette']"), ...rect("[data-eagle-eye]"),
    ];
    const stampEl = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && /LÉLU [0-9a-f]{7,}/.test(e.textContent || ""));
    return {
      stamp: stampEl ? stampEl.textContent.trim() : null,
      count: objects.length,
      names: objects.map((o) => o.name),
      trianglesHigh: objects.reduce((s, o) => s + o.scene.objects.reduce((a, p) => a + (p.asset?.triangles ?? 0), 0), 0),
      trianglesLow: objects.reduce((s, o) => s + o.scene.objects.reduce((a, p) => a + (p.asset?.lowTriangles ?? 0), 0), 0),
      muted: objects.map((o) => ({ name: o.name, parts: o.partCount, shape: [...new Set(o.scene.objects.map((p) => p.shape))] })),
      probe: probe && typeof probe === "object" ? {
        mounted: probe.mounted, missing: probe.missing,
        groups: probe.scene?.groups?.map((g) => ({ id: g.id, meshes: g.meshes, chainVisible: g.chainVisible, inFrustum: g.inFrustum })),
        store: probe.store?.map((o) => ({ id: o.id, name: o.name, onScreen: o.onScreen, inFrustum: o.inFrustum, center: o.center, bounds: o.bounds })),
      } : probe,
      overlays,
      viewport: [window.innerWidth, window.innerHeight],
      gl: window.__gl,
    };
  });

async function chat(page, text) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) return { sent: false };
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(4500);
  const replyText = await page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done, directly|Done locally|Not done|In the Cosmos/);
    return i >= 0 ? t.slice(i, i + 420) : t.slice(-220);
  });
  return { sent: true, replyText };
}

const overlap = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);

async function chooseObject(page, name) {
  const s = await state(page);
  const o = s.probe?.store?.find((x) => x.name === name);
  return { bounds: o?.bounds, center: o?.center, overlays: s.overlays, viewport: s.viewport, onScreen: o?.onScreen, inFrustum: o?.inFrustum };
}

async function rightDrag(page, dx, dy) {
  await page.mouse.move(Math.round(dx / 2 + 100), Math.round(dy / 2 + 300));
  await page.mouse.down({ button: "right" });
  await page.mouse.move(Math.round(dx + 100), Math.round(dy + 300), { steps: 10 });
  await page.mouse.up({ button: "right" });
  await page.waitForTimeout(700);
}

async function frameObject(page, objectName, label) {
  let cur = await chooseObject(page, objectName);
  // Safe rect: below the top controls, above the chat panel and composer.
  const chatTop = Math.min(...cur.overlays.filter((o) => o.sel === ".ccx-last" || o.sel === "form.ccx-bar").map((o) => o.y), cur.viewport[1]);
  const topBar = Math.max(...cur.overlays.filter((o) => o.sel !== ".ccx-last" && o.sel !== "form.ccx-bar" && o.y < cur.viewport[1] * 0.25).map((o) => o.y + o.h), 0);
  const safe = {
    x0: Math.max(10, Math.min(...cur.overlays.filter((o) => o.y < cur.viewport[1] * 0.25 && o.sel !== ".ccx-last" && o.sel !== "form.ccx-bar").map((o) => o.x + o.w), 0) + 8),
    x1: cur.viewport[0] - 10,
    y0: Math.max(100, topBar + 6),
    y1: chatTop - 8,
  };
  // Keep room for the canvas bounds: if the band is small, shrink to it.
  const target = { cx: (safe.x0 + safe.x1) / 2, cy: (safe.y0 + safe.y1) / 2, w: safe.x1 - safe.x0, h: safe.y1 - safe.y0 };

  // Calibrate right-drag pan direction and speed once.
  const before = await chooseObject(page, objectName);
  await rightDrag(page, 30, -30);
  const after = await chooseObject(page, objectName);
  const kx = (after.center.x - before.center.x) / 30 || 1;
  const ky = (after.center.y - before.center.y) / -30 || 1;

  for (let i = 0; i < 10; i++) {
    cur = await chooseObject(page, objectName);
    const b = cur.bounds;
    const bh = b[3] - b[1], bw = b[2] - b[0];
    if (bh > target.h * 0.96 || bw > target.w * 0.96) {
      // Zoom out with the wheel on the canvas.
      await page.mouse.move(cur.viewport[0] / 2, cur.viewport[1] / 2);
      await page.mouse.wheel(0, 140);
      await page.waitForTimeout(700);
      continue;
    }
    const dx = target.cx - cur.center.x, dy = target.cy - cur.center.y;
    if (Math.abs(dx) < 4 && Math.abs(dy) < 4) break;
    const mx = Math.max(-260, Math.min(260, dx / kx));
    const my = Math.max(-260, Math.min(260, dy / ky));
    await rightDrag(page, mx, my);
  }
  await page.waitForTimeout(800);
  const fin = await chooseObject(page, objectName);
  const overlaps = fin.overlays.filter((o) => overlap(fin.bounds, o)).map((o) => o.sel);
  const inside = fin.bounds[0] >= 0 && fin.bounds[1] >= 0 && fin.bounds[2] <= fin.viewport[0] && fin.bounds[3] <= fin.viewport[1];
  return { objectName, label, bounds: fin.bounds.map((n) => Math.round(n)), center: fin.center, onScreen: fin.onScreen, inFrustum: fin.inFrustum, inside, overlaps, safe: { ...safe, ...target }, overlays: fin.overlays };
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
  const requests = [];
  page.on("response", (r) => { if (/\/cosmos\/h159\//.test(r.url())) requests.push(`${r.status()} ${r.url().split("/").pop()}`); });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);

  const spawnPendant = await chat(page, "put the P222 pendant into the cosmos");
  const spawnVest = await chat(page, "put the D103 vest into the cosmos");
  const openCosmos = await chat(page, "open the cosmos");
  await chat(page, "/cosmos frame all");
  await page.waitForTimeout(2500);
  const all = await state(page);
  await page.screenshot({ path: `${OUT}/clean-cosmos-all-${s.id}.png`, timeout: 15000 });

  const turnPendant = await chat(page, "/cosmos turn P222 pendant 55");
  const turnVest = await chat(page, "/cosmos turn D103 vest 55");
  await page.waitForTimeout(1200);
  const angle2 = await state(page);
  await page.screenshot({ path: `${OUT}/clean-cosmos-angle2-${s.id}.png`, timeout: 15000 });

  const focusPendant = await chat(page, "/cosmos frame P222 pendant");
  await page.waitForTimeout(2200);
  const closePendant = await frameObject(page, "H1-59 P222 pendant", "pendant");
  await page.screenshot({ path: `${OUT}/clean-close-pendant-${s.id}.png`, timeout: 15000 });

  const focusVest = await chat(page, "/cosmos frame D103 vest");
  await page.waitForTimeout(2200);
  const closeVest = await frameObject(page, "H1-59 D103 vest", "vest");
  await page.screenshot({ path: `${OUT}/clean-close-vest-${s.id}.png`, timeout: 15000 });

  result.sizes[s.id] = {
    stamp: all.stamp, spawnPendant, spawnVest, openCosmos, turnPendant, turnVest, focusPendant, focusVest,
    all: { count: all.count, names: all.names, trianglesHigh: all.trianglesHigh, trianglesLow: all.trianglesLow, probe: all.probe, gl: all.gl },
    angle2: { count: angle2.count, probe: angle2.probe },
    closePendant, closeVest,
    requests: requests.slice(-12), errors: errs.slice(0, 6),
  };
  log(s.id, "stamp", JSON.stringify(all.stamp));
  log(s.id, "objects", JSON.stringify({ count: all.count, names: all.names, triHigh: all.trianglesHigh, triLow: all.trianglesLow }));
  log(s.id, "close-pendant", JSON.stringify({ bounds: closePendant.bounds, inside: closePendant.inside, overlaps: closePendant.overlaps, onScreen: closePendant.onScreen }));
  log(s.id, "close-vest", JSON.stringify({ bounds: closeVest.bounds, inside: closeVest.inside, overlaps: closeVest.overlaps, onScreen: closeVest.onScreen }));
  log(s.id, "errors", JSON.stringify(errs.slice(0, 3)));
  await ctx.close();
}
writeFileSync(`${OUT}/clean.json`, JSON.stringify(result, null, 2));
log("DONE retake");
await browser.close();
