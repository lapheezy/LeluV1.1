/**
 * One size per run: clean-stamp shots of the real H1-59 pendant and vest.
 * Usage: node shoot-size3.mjs 390x844
 * Shots: proof-spawn (chat reply visible), both, close-pendant, close-vest.
 * The transcript bubble closes through the existing UI: + Chat controls -> Chat workspace ->
 * Escape (grid) -> "Float the windows over the Cosmos" (keeps the Cosmos mounted, so the framed
 * camera pose survives) -> New Chat card -> Escape -> Escape. Then the composer of the new empty
 * conversation sends the next /cosmos frame command, and the same path closes the new bubble.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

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
page.setDefaultTimeout(7000);

async function chat(text, wait = 4300) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) { log("NO COMPOSER", text); return { sent: false }; }
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(wait);
  const reply = await page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done, directly|Done locally|Not done|In the Cosmos/);
    return i >= 0 ? t.slice(i, i + 240) : t.slice(-120);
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
    probe: p && typeof p === "object" ? {
      mounted: p.mounted, missing: p.missing,
      groups: p.scene?.groups?.map((g) => ({ id: g.id, meshes: g.meshes, chainVisible: g.chainVisible, inFrustum: g.inFrustum })),
      store: p.store?.map((o) => ({ name: o.name, visible: o.visible, onScreen: o.onScreen, inFrustum: o.inFrustum, center: o.center, bounds: o.bounds })),
      cam: p.camera?.position,
    } : null,
    overlays: [
      ...cont(".ccx-last"), ...cont("form.ccx-bar"), ...cont("[data-workspace-pill]"),
      ...cont("[data-lelu-eagle-eye-overlay] > div"), ...cont("[data-eagle-eye]"), ...cont('button[aria-label="Command Palette"]'),
      ...cont('[data-testid="lelu-cosmos-dock"]'), ...cont('button[aria-label="Show spatial navigation"]'),
      ...cont('button[aria-label^="Environments"]'), ...cont(".lelu-radial-layer"),
      ...cont('button[aria-label="Minimize Genesis"]'), ...cont('button[aria-label="Enter fullscreen"]'),
    ],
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
  const rec = { label, object: objectName, bounds: b?.map((n) => Math.round(n)) ?? null, inside, overlaps: ov, onScreen: o?.onScreen, inFrustum: o?.inFrustum, visible: o?.visible, ccxLast: st.ccxLast, stamp: st.stamp };
  result.shots[label] = rec;
  return rec;
}

/** Close the transcript bubble through the existing UI, keeping the Cosmos mounted (floating mode). */
async function closeBubble() {
  await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
  await page.waitForTimeout(300);
  await page.locator('[data-core-controls] button[data-open="workspace"]').first().click({ force: true });
  await page.waitForTimeout(1100);
  await page.keyboard.press("Escape"); // close the chat window -> Chat Universe grid
  await page.waitForTimeout(600);
  const floatBtn = page.locator('button[aria-label="Float the windows over the Cosmos"]').first();
  if (await floatBtn.count()) { await floatBtn.click({ force: true }); await page.waitForTimeout(900); }
  else log("NO float toggle");
  const nc = page.locator(".lcu-card-new").first();
  if (await nc.count()) { await nc.click({ force: true }); await page.waitForTimeout(900); }
  else { const nb = page.locator('button[aria-label="New chat"]').first(); if (await nb.count()) { await nb.click({ force: true }); await page.waitForTimeout(800); } }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(900);
  return state();
}

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);

// 1. Spawn both real objects from chat; keep the reply visible for the proof shot.
const spawnPendant = await chat("put the P222 pendant into the cosmos");
const spawnVest = await chat("put the D103 vest into the cosmos");
await chat("/cosmos frame all");
await page.waitForTimeout(1400);
let st = await state();
await page.screenshot({ path: `${OUT}/proof-spawn-${id}.png`, timeout: 15000 });
checkShot(st, "proof-pendant", "H1-59 P222 pendant");
checkShot(st, "proof-vest", "H1-59 D103 vest");
log("proof", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), stamp: st.stamp, count: st.count, names: st.names, triHigh: st.triHigh, triLow: st.triLow, parts: st.parts, ccxLast: st.ccxLast, bounds: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), cam: st.probe?.cam }));

// 2. Both together: same frame-all pose, transcript bubble closed.
st = await closeBubble();
await page.screenshot({ path: `${OUT}/both-${id}.png`, timeout: 15000 });
checkShot(st, "both-pendant", "H1-59 P222 pendant");
checkShot(st, "both-vest", "H1-59 D103 vest");
log("both", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, coreChat: st.coreChat, lcu: st.lcu, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: [result.shots["both-pendant"], result.shots["both-vest"]] }));

// 3. Clean close-up: pendant (frame via the new conversation's composer, then close its bubble).
const framePendant = await chat("/cosmos frame P222 pendant");
st = await closeBubble();
await page.screenshot({ path: `${OUT}/close-pendant-${id}.png`, timeout: 15000 });
checkShot(st, "close-pendant", "H1-59 P222 pendant");
log("close-pendant", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: result.shots["close-pendant"], reply: framePendant.reply }));

// 4. Clean close-up: vest.
const frameVest = await chat("/cosmos frame D103 vest");
st = await closeBubble();
await page.screenshot({ path: `${OUT}/close-vest-${id}.png`, timeout: 15000 });
checkShot(st, "close-vest", "H1-59 D103 vest");
log("close-vest", JSON.stringify({ t: Math.round((Date.now() - t0) / 1000), ccxLast: st.ccxLast, cam: st.probe?.cam, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), rec: result.shots["close-vest"], reply: frameVest.reply }));

result.stamp = st.stamp;
result.spawn = { pendant: spawnPendant.reply, vest: spawnVest.reply };
result.errors = errs.slice(0, 6);
writeFileSync(`${OUT}/shots-${id}.json`, JSON.stringify(result, null, 2));
log("DONE", id, "t", Math.round((Date.now() - t0) / 1000), "errors", JSON.stringify(errs.slice(0, 2)), "stamp", st.stamp);
await browser.close();
