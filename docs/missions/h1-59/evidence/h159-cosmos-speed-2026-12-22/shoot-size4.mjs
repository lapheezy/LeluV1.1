/**
 * One size per run: clean-stamp shots of the real H1-59 pendant and vest.
 * Usage: node shoot-size4.mjs 390x844
 * Shots: proof-spawn (chat reply visible), both, close-pendant, close-vest.
 * The transcript bubble closes through the existing UI: + Chat controls -> Chat workspace ->
 * Escape (grid) -> "New Chat" card -> Escape -> Escape. The camera pose now survives that
 * round trip (GenesisCameraController restore), so /cosmos frame poses are kept.
 * Objects are placed beside the Earth body and scaled with the existing /cosmos position and
 * /cosmos scale chat commands so the framed object fits the clear area above the workspace pill.
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const id = process.argv[2] ?? "390x844";
const [width, height] = id.split("x").map(Number);
const mobile = width < 600;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const t0 = Date.now();
const result = { size: id, at: new Date().toISOString(), shots: {} };

const browser = await chromium.launch({
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
});
const ctx = await browser.newContext({
  viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile,
  ...(mobile ? { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" } : {}),
});
await ctx.addInitScript(() => {
  try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {}
});
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 180)));
page.setDefaultTimeout(8000);

async function chat(text, wait = 4400) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) { log("NO COMPOSER", text); return { sent: false }; }
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(wait);
  const reply = await page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done, directly|Done locally|Not done|In the Cosmos/);
    return i >= 0 ? t.slice(i, i + 220) : t.slice(-120);
  });
  return { sent: true, reply };
}

const state = () => page.evaluate(() => {
  const p = window.__cosmosObjectsProbe?.();
  const cont = (sel) => [...document.querySelectorAll(sel)].filter((e) => {
    const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return r.width > 4 && r.height > 4 && cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.05;
  }).map((e) => { const r = e.getBoundingClientRect(); return { sel, x: r.x, y: r.y, w: r.width, h: r.height }; });
  let saved = null;
  for (const key of Object.keys(localStorage).filter((k) => /cosmos\.objects/.test(k))) {
    try { const parsed = JSON.parse(localStorage.getItem(key) || "null"); if (parsed && Array.isArray(parsed.objects) && parsed.objects.length) { saved = parsed; break; } } catch {}
  }
  const objects = Array.isArray(saved?.objects) ? saved.objects : [];
  return {
    stamp: document.querySelector("[data-lelu-build]")?.textContent ?? null,
    count: objects.length,
    names: objects.map((o) => o.name),
    triHigh: objects.reduce((s, o) => s + o.scene.objects.reduce((a, x) => a + (x.asset?.triangles ?? 0), 0), 0),
    triLow: objects.reduce((s, o) => s + o.scene.objects.reduce((a, x) => a + (x.asset?.lowTriangles ?? 0), 0), 0),
    parts: objects.reduce((s, o) => s + o.scene.objects.length, 0),
    frames: Object.fromEntries(objects.map((o) => [o.name, { position: o.frame?.position, scale: o.frame?.scale }])),
    probe: p && typeof p === "object" ? {
      mounted: p.mounted, missing: p.missing,
      groups: p.scene?.groups?.map((g) => ({ id: g.id, meshes: g.meshes, chainVisible: g.chainVisible, inFrustum: g.inFrustum })),
      store: p.store?.map((o) => ({ name: o.name, visible: o.visible, onScreen: o.onScreen, inFrustum: o.inFrustum, center: o.center, bounds: o.bounds, distance: o.distance })),
      cam: p.camera?.position, fov: p.camera?.fov,
    } : null,
    overlays: [
      ...cont(".ccx-last"), ...cont("form.ccx-bar"), ...cont("[data-workspace-pill]"),
      ...cont('[data-lelu-eagle-eye-overlay] > div'), ...cont('button[aria-label="Command Palette"]'),
      ...cont('[data-testid="lelu-cosmos-dock"]'), ...cont('button[aria-label="Show spatial navigation"]'),
      ...cont('button[aria-label^="Environments"]'), ...cont('button[aria-label="Minimize Genesis"]'),
      ...cont('button[aria-label="Enter fullscreen"]'),
    ],
    companion: cont('[aria-label^="Lélu — tap"]')[0] ?? null,
    ccxLast: document.querySelectorAll(".ccx-last").length,
    coreChat: Boolean(document.querySelector("[data-core-chat]")),
    lcu: Boolean(document.querySelector(".lcu")),
    wins: document.querySelectorAll("[data-lelu-module-window]").length,
    viewport: [window.innerWidth, window.innerHeight],
  };
});

const overlaps = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);
function checkShot(st, label, objectName) {
  const o = st.probe?.store?.find((x) => x.name === objectName);
  const b = o?.bounds;
  const ov = b ? st.overlays.filter((r) => overlaps(b, r)).map((r) => r.sel) : ["no-bounds"];
  const inside = b ? b[0] >= 0 && b[1] >= 0 && b[2] <= st.viewport[0] && b[3] <= st.viewport[1] : false;
  const comp = st.companion && b ? overlaps(b, { x: st.companion.x, y: st.companion.y, w: st.companion.w, h: st.companion.h }) : false;
  const rec = { label, object: objectName, bounds: b?.map((n) => Math.round(n)) ?? null, inside, overlaps: ov, companionOverlap: comp, onScreen: o?.onScreen, inFrustum: o?.inFrustum, visible: o?.visible, ccxLast: st.ccxLast, stamp: st.stamp };
  result.shots[label] = rec;
  return rec;
}

async function closeBubbleOnce() {
  await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
  await page.waitForTimeout(300);
  const wsBtn = page.locator('[data-core-controls] button[data-open="workspace"]').first();
  // On desktop the popover button can sit outside the viewport, so fall back to a DOM click.
  try { await wsBtn.click({ force: true }); } catch { await wsBtn.evaluate((b) => b.click()); }
  await page.waitForTimeout(1100);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const nc = page.locator(".lcu-card-new").first();
  if (await nc.count()) { try { await nc.click({ force: true }); } catch { await nc.evaluate((b) => b.click()); } await page.waitForTimeout(900); }
  else { const nb = page.locator('button[aria-label="New chat"]').first(); if (await nb.count()) { await nb.click({ force: true }); await page.waitForTimeout(800); } }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1300);
  return state();
}
async function closeBubble() {
  let s = await closeBubbleOnce();
  if (s.ccxLast > 0) { await page.keyboard.press("Escape"); await page.waitForTimeout(800); s = await closeBubbleOnce(); }
  return s;
}

const rectOf = (st, sel) => st.overlays.find((r) => r.sel === sel);
// The composer: the widest visible form.ccx-bar (a small ghost copy can exist at the same time).
const barOf = (st) => st.overlays.filter((r) => r.sel === "form.ccx-bar").sort((a, b) => b.w * b.h - a.w * a.h)[0] ?? null;
const fmt = (n) => Number(n.toFixed(3));
// Desktop: the composer and the pill sit higher once the reply bubble is closed, so the clear
// band is measured in the closed state (calibrated once) and the objects are sized to it.
let closedBarTop = null;
const TOP = 116;
const deskBand = (H) => ({ top: TOP, bottom: (closedBarTop ?? Math.round(H * 0.6)) - 8 });

/** Frame one object and fit it into the clear area above the pill, left of the companion. */
async function closeUp(objectName, otherName, otherPos, pos, tag) {
  // Move the other object far away so it cannot enter this close-up.
  await chat(`/cosmos position ${otherName} ${otherPos[0]} ${otherPos[1]} ${otherPos[2]}`);
  await chat(`/cosmos position ${objectName} ${pos[0]} ${pos[1]} ${pos[2]}`);
  await chat(`/cosmos frame ${objectName.replace(/^H1-59 /, "")}`, 5000);
  let st = await state();
  const get = (s) => s.probe?.store?.find((x) => x.name === objectName);
  let o = get(st);
  if (!o?.bounds) { log("NO BOUNDS", tag, JSON.stringify(st.probe?.store?.map((x) => [x.name, x.visible, x.bounds]))); return st; }
  let b = o.bounds;
  const W = st.viewport[0], H = st.viewport[1];
  const pxPerM = (s, ob) => H / (2 * (ob?.distance ?? 2.7) * Math.tan(((s.probe?.fov ?? 50) * Math.PI) / 180 / 2));
  // Move the object into the clear band left of her companion if it is under her.
  for (let shiftPass = 0; shiftPass < 2; shiftPass++) {
    const comp = st.companion;
    const right = comp ? Math.min(W - 16, comp.x - 16) : W - 16;
    const left = 44;
    const targetCx = (left + right) / 2;
    const cx = (b[0] + b[2]) / 2;
    if (Math.abs(cx - targetCx) < 12) break;
    const fr = st.frames[objectName];
    if (!fr) break;
    const dxWorld = (targetCx - cx) / pxPerM(st, o);
    await chat(`/cosmos position ${objectName} ${fmt(fr.position[0] + dxWorld)} ${fr.position[1]} ${fr.position[2]}`);
    st = await state(); o = get(st); b = o?.bounds ?? b;
  }
  // Scale to fit in the clear band. Phone: measured live (pill and composer in view).
  // Desktop: the closed-state band, fitted around the band centre, then moved there.
  for (let pass = 0; pass < 3; pass++) {
    const pill = rectOf(st, "[data-workspace-pill]");
    const bar = mobile ? barOf(st) : null;
    const comp = st.companion;
    const top = TOP;
    const bottom = mobile ? Math.min(pill ? pill.y - 8 : H - 16, bar ? bar.y - 8 : H - 16) : deskBand(H).bottom;
    const cy = (b[1] + b[3]) / 2, cx = (b[0] + b[2]) / 2;
    const w = b[2] - b[0], h = b[3] - b[1];
    const right = comp ? Math.min(W - 16, comp.x - 16) : W - 16;
    const left = 44;
    const bandCx = (left + right) / 2;
    const roomHalfW = mobile ? Math.min(cx - left, right - cx) : (right - left) / 2;
    const roomHalfH = mobile ? Math.min(cy - top, bottom - cy) : (bottom - top) / 2;
    // Fit with 12% room for the object's own spin, which widens its projected box.
    let k = Math.min(1, (Math.max(1, roomHalfW - 6)) / ((w / 2) * 1.12), (Math.max(1, roomHalfH - 6)) / ((h / 2) * 1.12));
    log("fit", tag, "pass", pass, JSON.stringify({ b: b.map(Math.round), cx: Math.round(cx), cy: Math.round(cy), right: Math.round(right), top, bottom: Math.round(bottom), k: fmt(k), scale: fmt(st.frames[objectName]?.scale), comp: comp && [Math.round(comp.x), Math.round(comp.y), Math.round(comp.w), Math.round(comp.h)] }));
    if (k >= 0.999) break;
    const nextScale = fmt((st.frames[objectName]?.scale ?? 1) * k);
    await chat(`/cosmos scale ${objectName} ${nextScale}`);
    await page.waitForTimeout(500);
    st = await state(); o = get(st); b = o?.bounds ?? b;
  }
  // Desktop: place the scaled object at the centre of the closed-state band (one move).
  if (!mobile) {
    const band = deskBand(H);
    const targetCx = (44 + (st.companion ? Math.min(W - 16, st.companion.x - 16) : W - 16)) / 2;
    const targetCy = (band.top + band.bottom) / 2;
    const dxPx = targetCx - (b[0] + b[2]) / 2, dyPx = (b[1] + b[3]) / 2 - targetCy;
    const fr = st.frames[objectName];
    const m = pxPerM(st, o);
    log("place", tag, "px", Math.round(dxPx), Math.round(dyPx), "px/m", Math.round(m), "band", JSON.stringify(band));
    for (let it = 0; fr && it < 1; it++) {
      const cxx = (b[0] + b[2]) / 2, cyy = (b[1] + b[3]) / 2;
      const ex = targetCx - cxx, ey = targetCy - cyy;
      if (Math.abs(ex) <= 8 && Math.abs(ey) <= 8) break;
      const fp = st.frames[objectName];
      await chat(`/cosmos position ${objectName} ${fmt(fp.position[0] + ex / m)} ${fmt(fp.position[1] + ey / m)} ${fmt(fp.position[2])}`);
      // Let the bounded camera move settle before reading the new bounds.
      await page.waitForTimeout(700);
      st = await state(); o = get(st); b = o?.bounds ?? b;
      log("place", tag, "iter", it, JSON.stringify(b?.map(Math.round)), "err", Math.round(targetCx - (b[0] + b[2]) / 2), Math.round(targetCy - (b[1] + b[3]) / 2));
    }
  }
  st = await closeBubble();
  await page.screenshot({ path: `${OUT}/${tag}-${id}.png`, timeout: 15000 });
  return st;
}

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);

// 1. Spawn both real objects from chat; keep the reply visible for the proof shot.
const spawnPendant = await chat("put the P222 pendant into the cosmos");
const spawnVest = await chat("put the D103 vest into the cosmos");
await chat("/cosmos frame all");
await page.waitForTimeout(1400);
let st = await state();
const proofFile = `${OUT}/proof-spawn-${id}.png`;
const forceProof = process.env.FORCE_PROOF === "1";
const ONLY = process.env.ONLY ?? "";
if (existsSync(proofFile) && !forceProof) log("keeping existing", proofFile);
else await page.screenshot({ path: proofFile, timeout: 15000 });
checkShot(st, "proof-pendant", "H1-59 P222 pendant");
checkShot(st, "proof-vest", "H1-59 D103 vest");
log("proof", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), stamp: st.stamp, count: st.count, names: st.names, triHigh: st.triHigh, triLow: st.triLow, parts: st.parts, ccxLast: st.ccxLast, bounds: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]) }));
if (process.env.PROOF_ONLY === "1") {
  // Retake only the proof shot; keep the other records in the existing shots json.
  const jf = `${OUT}/shots-${id}.json`;
  const old = existsSync(jf) ? JSON.parse(readFileSync(jf, "utf8")) : {};
  old.size = id; old.at = new Date().toISOString(); old.stamp = st.stamp;
  old.shots = { ...(old.shots ?? {}), "proof-pendant": result.shots["proof-pendant"], "proof-vest": result.shots["proof-vest"] };
  old.errors = errs.slice(0, 6);
  writeFileSync(jf, JSON.stringify(old, null, 2));
  log("DONE proof-only", id, "stamp", st.stamp);
  await browser.close();
  process.exit(0);
}
if (!mobile) {
  if (ONLY) {
    // Single-shot run: use the measured closed-state composer top (387.5 at 1024x659).
    closedBarTop = Math.round(height * 0.588);
    log("desktop closed layout (default)", closedBarTop);
  } else {
    // Measure the closed-state desktop layout: the composer and pill sit higher without the bubble.
    const sc = await closeBubble();
    closedBarTop = barOf(sc)?.y ?? Math.round(height * 0.588);
    log("desktop closed layout", JSON.stringify({ bar: barOf(sc), bars: sc.overlays.filter((r) => r.sel === "form.ccx-bar"), pill: rectOf(sc, "[data-workspace-pill]"), comp: sc.companion && [Math.round(sc.companion.x), Math.round(sc.companion.y), Math.round(sc.companion.w), Math.round(sc.companion.h)] }));
  }
}

// 2. Both together beside the Earth body: placed off the Earth's axis, then lifted clear of the
//    companion and pill, transcript bubble closed.
if (!ONLY || ONLY === "both") {
await chat("/cosmos position P222 pendant 3.6 0.4 5.0");
await chat("/cosmos position D103 vest 4.6 -0.12 5.0");
await chat("/cosmos frame all");
await page.waitForTimeout(1200);
st = await state();
{
  const pend = st.probe?.store?.find((o) => o.name === "H1-59 P222 pendant");
  const p = st.frames["H1-59 P222 pendant"];
  const pxm = height / (2 * (pend?.distance ?? 6.5) * Math.tan(((st.probe?.fov ?? 50) * Math.PI) / 180 / 2));
  if (mobile) {
    const lift = 1.15; // world metres up: clears her companion and the pill on a phone
    await chat(`/cosmos position P222 pendant ${fmt(p.position[0])} ${fmt(p.position[1] + lift)} ${fmt(p.position[2])}`);
    const v = st.frames["H1-59 D103 vest"];
    await chat(`/cosmos position D103 vest ${fmt(v.position[0])} ${fmt(v.position[1] + lift)} ${fmt(v.position[2])}`);
    log("both lift px/m", Math.round(pxm), "lift", lift);
  } else {
    // Desktop: scale both into the closed-state band, then centre the pair in it.
    const band = deskBand(height);
    const comp = st.companion;
    const right = comp ? Math.min(width - 16, comp.x - 16) : width - 16;
    const boxOf = (s) => {
      const bs = ["H1-59 P222 pendant", "H1-59 D103 vest"].map((n) => s.probe?.store?.find((o) => o.name === n)?.bounds).filter(Boolean);
      return { x0: Math.min(...bs.map((b) => b[0])), y0: Math.min(...bs.map((b) => b[1])), x1: Math.max(...bs.map((b) => b[2])), y1: Math.max(...bs.map((b) => b[3])) };
    };
    let bx = boxOf(st);
    const k = Math.min(1, (Math.max(1, right - 44 - 12)) / ((bx.x1 - bx.x0) * 1.12), (Math.max(1, band.bottom - band.top - 10)) / ((bx.y1 - bx.y0) * 1.22));
    log("both desktop box", JSON.stringify(bx), "k", fmt(k), "band", JSON.stringify(band));
    if (k < 0.999) {
      await chat(`/cosmos scale P222 pendant ${fmt((st.frames["H1-59 P222 pendant"]?.scale ?? 1) * k)}`);
      await chat(`/cosmos scale D103 vest ${fmt((st.frames["H1-59 D103 vest"]?.scale ?? 1) * k)}`);
      st = await state(); bx = boxOf(st);
    }
    const tCx = (44 + right) / 2, tCy = (band.top + band.bottom) / 2;
    const dxPx = tCx - (bx.x0 + bx.x1) / 2, dyPx = (bx.y0 + bx.y1) / 2 - tCy;
    log("both desktop shift px", Math.round(dxPx), Math.round(dyPx), "px/m", Math.round(pxm));
    if (Math.abs(dxPx) > 6 || Math.abs(dyPx) > 6) {
      for (const n of ["H1-59 P222 pendant", "H1-59 D103 vest"]) {
        const f = st.frames[n];
        await chat(`/cosmos position ${n} ${fmt(f.position[0] + dxPx / pxm)} ${fmt(f.position[1] + dyPx / pxm)} ${fmt(f.position[2])}`);
      }
    }
  }
}
st = await closeBubble();
await page.screenshot({ path: `${OUT}/both-${id}.png`, timeout: 15000 });
checkShot(st, "both-pendant", "H1-59 P222 pendant");
checkShot(st, "both-vest", "H1-59 D103 vest");
log("both", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, coreChat: st.coreChat, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: [result.shots["both-pendant"], result.shots["both-vest"]] }));

}

// 3. Clean close-up: pendant (vest moved far away).
if (!ONLY || ONLY === "pendant") {
st = await closeUp("H1-59 P222 pendant", "H1-59 D103 vest", [7.5, -0.12, 6.0], [3.2, 0.4, 5.0], "close-pendant");
checkShot(st, "close-pendant", "H1-59 P222 pendant");
log("close-pendant", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: result.shots["close-pendant"], frame: st.frames["H1-59 P222 pendant"] }));
}

// 4. Clean close-up: vest (pendant moved far away).
if (!ONLY || ONLY === "vest") {
st = await closeUp("H1-59 D103 vest", "H1-59 P222 pendant", [-1.8, 0.4, 6.0], [3.2, 0.12, 5.0], "close-vest");
checkShot(st, "close-vest", "H1-59 D103 vest");
log("close-vest", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: result.shots["close-vest"], frame: st.frames["H1-59 D103 vest"] }));
}

result.stamp = st.stamp;
result.spawn = { pendant: spawnPendant.reply, vest: spawnVest.reply };
result.errors = errs.slice(0, 6);
const jf = `${OUT}/shots-${id}.json`;
if (ONLY && existsSync(jf)) {
  // Single-shot run: merge this shot into the existing record, keep the others.
  const old = JSON.parse(readFileSync(jf, "utf8"));
  old.at = result.at; old.stamp = result.stamp;
  old.shots = { ...(old.shots ?? {}), ...result.shots };
  writeFileSync(jf, JSON.stringify(old, null, 2));
} else {
  writeFileSync(jf, JSON.stringify(result, null, 2));
}
log("DONE", id, "t", Math.round((Date.now() - t0) / 1000), "errors", JSON.stringify(errs.slice(0, 2)), "stamp", st.stamp);
await browser.close();
