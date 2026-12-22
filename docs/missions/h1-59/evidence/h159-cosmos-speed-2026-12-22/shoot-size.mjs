/**
 * One size per run: clean-stamp shots of the real H1-59 pendant and vest.
 * Usage: node shoot-size.mjs 390x844
 * Shots: proof-spawn (chat reply visible), both, close-pendant, close-vest.
 * The transcript bubble is closed through the existing UI:
 *   + Chat controls -> Chat workspace -> "New chat" -> "Close Chat Universe".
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
  window.__gl = { created: 0, lost: 0 };
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const c = orig.call(this, type, ...rest);
    if (c && /webgl/i.test(String(type))) { window.__gl.created++; this.addEventListener("webglcontextlost", () => window.__gl.lost++); }
    return c;
  };
  try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {}
});
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 180)));

async function chat(text) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  if (!(await ta.count())) return { sent: false };
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(4200);
  const reply = await page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done, directly|Done locally|Not done|In the Cosmos/);
    return i >= 0 ? t.slice(i, i + 300) : t.slice(-160);
  });
  return { sent: true, reply };
}

const state = () => page.evaluate(() => {
  const p = window.__cosmosObjectsProbe?.();
  const rects = (sel) => [...document.querySelectorAll(sel)].filter((e) => {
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
    shas: document.querySelector("[data-lelu-build]")?.getAttribute("data-lelu-build") ?? null,
    count: objects.length,
    names: objects.map((o) => o.name),
    triHigh: objects.reduce((s, o) => s + o.scene.objects.reduce((a, x) => a + (x.asset?.triangles ?? 0), 0), 0),
    triLow: objects.reduce((s, o) => s + o.scene.objects.reduce((a, x) => a + (x.asset?.lowTriangles ?? 0), 0), 0),
    parts: objects.reduce((s, o) => s + o.scene.objects.length, 0),
    probe: p && typeof p === "object" ? {
      mounted: p.mounted, missing: p.missing,
      groups: p.scene?.groups?.map((g) => ({ id: g.id, meshes: g.meshes, chainVisible: g.chainVisible, inFrustum: g.inFrustum })),
      store: p.store?.map((o) => ({ name: o.name, onScreen: o.onScreen, inFrustum: o.inFrustum, center: o.center, bounds: o.bounds })),
    } : null,
    overlays: [
      ...rects(".ccx-last"), ...rects("form.ccx-bar"), ...rects("[data-workspace-pill]"),
      ...rects(".lsn"), ...rects("[data-eagle-eye]"), ...rects("button[aria-label='Command Palette']"),
    ],
    ccxLast: document.querySelectorAll(".ccx-last").length,
    gl: window.__gl,
    viewport: [window.innerWidth, window.innerHeight],
  };
});

const overlaps = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);
function checkShot(st, objectName, label) {
  const o = st.probe?.store?.find((x) => x.name === objectName);
  const b = o?.bounds;
  const ov = b ? st.overlays.filter((r) => overlaps(b, r)).map((r) => r.sel) : ["no-bounds"];
  const inside = b ? b[0] >= 0 && b[1] >= 0 && b[2] <= st.viewport[0] && b[3] <= st.viewport[1] : false;
  const rec = { label, object: objectName, bounds: b?.map((n) => Math.round(n)) ?? null, inside, overlaps: ov, onScreen: o?.onScreen, inFrustum: o?.inFrustum, ccxLast: st.ccxLast, stamp: st.stamp };
  result.shots[label] = rec;
  return rec;
}

/** Close the chat transcript bubble with the existing UI, then return to the Cosmos. */
async function closeTranscript() {
  await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
  await page.waitForTimeout(500);
  await page.locator('[data-core-controls] button[data-open="workspace"]').first().click({ force: true });
  await page.waitForTimeout(1200);
  const newChat = page.getByRole("button", { name: /^New chat$/i }).first();
  if (await newChat.count()) await newChat.click({ force: true });
  await page.waitForTimeout(900);
  const close = page.getByRole("button", { name: /Close Chat Universe/i }).first();
  if (await close.count()) await close.click({ force: true });
  await page.waitForTimeout(1600);
  return (await state()).ccxLast;
}

async function fitObject(objectName, maxBottomPad = 10, minTopPad = 6) {
  let st = await state();
  // Wheel zoom out until the object clears every overlay and fits the viewport.
  for (let i = 0; i < 8; i++) {
    const o = st.probe?.store?.find((x) => x.name === objectName);
    const b = o?.bounds;
    if (!b) break;
    const ov = st.overlays.filter((r) => overlaps(b, r));
    const tooBig = b[0] < 10 || b[2] > st.viewport[0] - 10 || b[1] < 110 || b[3] > st.viewport[1] - 10;
    if (!ov.length && !tooBig) break;
    await page.mouse.move(st.viewport[0] / 2, st.viewport[1] / 2);
    await page.mouse.wheel(0, 110);
    await page.waitForTimeout(700);
    st = await state();
  }
  return st;
}

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);

// Spawn both real objects from chat and keep the reply visible for the proof shot.
const spawnPendant = await chat("put the P222 pendant into the cosmos");
const spawnVest = await chat("put the D103 vest into the cosmos");
await chat("/cosmos frame all");
await page.waitForTimeout(1800);
const proof = await state();
await page.screenshot({ path: `${OUT}/proof-spawn-${id}.png`, timeout: 15000 });
checkShot(proof, "H1-59 P222 pendant", "proof-pendant");
checkShot(proof, "H1-59 D103 vest", "proof-vest");
log(id, "proof", JSON.stringify({ stamp: proof.stamp, count: proof.count, names: proof.names, triHigh: proof.triHigh, triLow: proof.triLow, parts: proof.parts, pendant: proof.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), ccxLast: proof.ccxLast }));
log(id, "t", Math.round((Date.now() - t0) / 1000), "spawned");

// Both together, transcript closed, camera orbited so the objects sit beside Earth.
let closed = await closeTranscript();
if (closed) { closed = (await closeTranscript()) || closed; }
// Orbit slightly to move the Earth body off the objects' column.
await page.mouse.move(width * 0.5, height * 0.32);
await page.mouse.down({ button: "left" });
await page.mouse.move(width * 0.5 + 90, height * 0.32, { steps: 10 });
await page.mouse.up({ button: "left" });
await page.waitForTimeout(1000);
let st = await state();
// If an object overlaps an overlay (e.g. pill), zoom out a little for the both shot.
const bothOverlap = st.probe?.store?.some((o) => o.bounds && st.overlays.some((r) => overlaps(o.bounds, r)));
if (bothOverlap) {
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, 110);
  await page.waitForTimeout(800);
  st = await state();
}
await page.screenshot({ path: `${OUT}/both-${id}.png`, timeout: 15000 });
checkShot(st, "H1-59 P222 pendant", "both-pendant");
checkShot(st, "H1-59 D103 vest", "both-vest");
log(id, "both", JSON.stringify({ ccxLast: st.ccxLast, store: st.probe?.store?.map((o) => [o.name, o.bounds?.map(Math.round)]), overlaps: st.overlays.filter((r) => st.probe?.store?.some((o) => o.bounds && overlaps(o.bounds, r))).map((r) => r.sel) }));

// Clean close-up: pendant.
await chat("/cosmos frame P222 pendant");
await page.waitForTimeout(1700);
let cl = await closeTranscript();
if (cl) { cl = (await closeTranscript()) || cl; }
st = await fitObject("H1-59 P222 pendant");
// Make sure the other object is not in the close-up frame or overlapping; it is off-centre.
await page.screenshot({ path: `${OUT}/close-pendant-${id}.png`, timeout: 15000 });
checkShot(st, "H1-59 P222 pendant", "close-pendant");
log(id, "close-pendant", JSON.stringify({ ccxLast: st.ccxLast, bounds: st.probe?.store?.find((o) => o.name === "H1-59 P222 pendant")?.bounds?.map(Math.round), overlaps: result.shots["close-pendant"].overlaps }));

// Clean close-up: vest.
await chat("/cosmos frame D103 vest");
await page.waitForTimeout(1700);
cl = await closeTranscript();
if (cl) { cl = (await closeTranscript()) || cl; }
st = await fitObject("H1-59 D103 vest");
await page.screenshot({ path: `${OUT}/close-vest-${id}.png`, timeout: 15000 });
checkShot(st, "H1-59 D103 vest", "close-vest");
log(id, "close-vest", JSON.stringify({ ccxLast: st.ccxLast, bounds: st.probe?.store?.find((o) => o.name === "H1-59 D103 vest")?.bounds?.map(Math.round), overlaps: result.shots["close-vest"].overlaps }));

result.stamp = proof.stamp;
result.spawn = { pendant: spawnPendant.reply, vest: spawnVest.reply };
result.errors = errs.slice(0, 6);
result.gl = proof.gl;
writeFileSync(`${OUT}/shots-${id}.json`, JSON.stringify(result, null, 2));
log(id, "DONE t", Math.round((Date.now() - t0) / 1000), "errors", JSON.stringify(errs.slice(0, 2)));
await browser.close();
