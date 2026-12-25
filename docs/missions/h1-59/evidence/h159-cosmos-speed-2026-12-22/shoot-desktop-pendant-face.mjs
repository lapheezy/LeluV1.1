/**
 * Desktop close-pendant at 1024x659 with the emblem face toward the camera.
 * Spin is stopped first with the existing chat command "pause all floating objects"
 * (cosmos.object.animate, all: true, paused: true). Then /cosmos turn angles the
 * paused pendant; a clipped JPEG of its bounds is scored for the glowing cyan/violet
 * emblem to pick the angle. Size first, place with one /cosmos position move, close
 * the reply bubble, check bounds, then take the full PNG and score it again.
 * Clear band (measured closed): x 44..790, y 116..379.5 (composer top 387.5, pill 513).
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const ID = "1024x659";
const W = 1024, H = 659;
const TOP = 116, BAR_TOP = 387.5, BAND_BOTTOM = BAR_TOP - 8;
const NAME = "H1-59 P222 pendant";
const t0 = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const overlaps = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);

const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
await ctx.addInitScript(() => {
  try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {}
});
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 180)));
page.setDefaultTimeout(8000);
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);

async function chat(text, wait = 2000) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(wait);
  return page.evaluate(() => {
    const t = (document.body.innerText || "").replace(/\s+/g, " ");
    const i = t.search(/Done directly|Done locally|Not done|Paused|sits still|moves spin/);
    return i >= 0 ? t.slice(i, i + 160) : t.slice(-140);
  });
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
    motion: Object.fromEntries(objects.map((o) => [o.name, { kind: o.motion?.kind, paused: o.motion?.paused, speed: o.motion?.speed, rot: o.frame?.rotation }])),
    frames: Object.fromEntries(objects.map((o) => [o.name, { position: o.frame?.position, scale: o.frame?.scale }])),
    store: p?.store?.map((o) => ({ name: o.name, bounds: o.bounds, distance: o.distance, visible: o.visible })),
    fov: p?.camera?.fov, cam: p?.camera?.position,
    bars: cont("form.ccx-bar"), pill: cont("[data-workspace-pill]")[0] ?? null,
    companion: cont('[aria-label^="Lélu — tap"]')[0] ?? null,
    ccxLast: document.querySelectorAll(".ccx-last").length,
  };
});
const getObj = (st) => st.store?.find((x) => x.name === NAME);
const pxPerM = (st, o) => H / (2 * (o?.distance ?? 2.7) * Math.tan(((st.fov ?? 50) * Math.PI) / 180 / 2));

async function settle(maxMs = 6000) {
  let prev = null, st = null;
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    st = await state();
    const b = getObj(st)?.bounds ?? null;
    if (b && prev && Math.abs(b[0] - prev[0]) < 1.5 && Math.abs(b[1] - prev[1]) < 1.5 && Math.abs(b[2] - prev[2]) < 1.5 && Math.abs(b[3] - prev[3]) < 1.5) return { st, b };
    prev = b;
    await page.waitForTimeout(500);
  }
  return { st, b: getObj(st)?.bounds ?? null };
}

// Score the glowing cyan/violet emblem pixels in a screenshot buffer inside pixel rect r
// (r is in the buffer's own pixels; the desktop context has deviceScaleFactor 1).
const score = (buf, r) => page.evaluate(async ({ b64, r }) => {
  const img = new Image(); img.src = "data:image/" + (b64.startsWith("/9j/") ? "jpeg" : "png") + ";base64," + b64; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const x0 = Math.max(0, Math.round(r[0])), y0 = Math.max(0, Math.round(r[1]));
  const w = Math.min(c.width, Math.round(r[2])) - x0, h = Math.min(c.height, Math.round(r[3])) - y0;
  if (w <= 0 || h <= 0) return { cyan: 0, violet: 0, score: 0 };
  const d = g.getImageData(x0, y0, w, h).data;
  let cyan = 0, violet = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], bb = d[i + 2];
    // The pendant's emblem is a pale cyan-white glow; teal markers are saturated (low red).
    if (r > 110 && gg > 165 && bb > 175 && bb - r < 95 && gg - r < 80 && r + gg + bb > 480) cyan++;
  }
  return { pale: cyan, score: cyan };
}, { b64: buf.toString("base64"), r });

async function closedShot(b) {
  const clip = { x: Math.max(0, Math.floor(b[0] - 6)), y: Math.max(0, Math.floor(b[1] - 6)), width: Math.ceil(b[2] - b[0] + 12), height: Math.ceil(b[3] - b[1] + 12) };
  const buf = await page.screenshot({ type: "jpeg", quality: 55, clip, timeout: 20000 });
  const rel = [b[0] - clip.x, b[1] - clip.y, b[2] - clip.x, b[3] - clip.y];
  return { buf, rel, clip };
}

async function closeBubble() {
  for (let a = 0; a < 2; a++) {
    await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
    await page.waitForTimeout(300);
    const wsBtn = page.locator('[data-core-controls] button[data-open="workspace"]').first();
    try { await wsBtn.click({ force: true }); } catch { await wsBtn.evaluate((b) => b.click()); }
    await page.waitForTimeout(1100);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    const nc = page.locator(".lcu-card-new").first();
    if (await nc.count()) { try { await nc.click({ force: true }); } catch { await nc.evaluate((b) => b.click()); } await page.waitForTimeout(900); }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1300);
    const s = await state();
    if (s.ccxLast === 0) return s;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
  }
  return state();
}

// 1. Spawn both objects, then stop the spin with the existing pause-all chat command.
log("spawn pendant", await chat("put the P222 pendant into the cosmos", 4500));
log("spawn vest", await chat("put the D103 vest into the cosmos", 4500));
const pauseReply = await chat("pause all floating objects", 3000);
let st = await state();
log("pause reply", JSON.stringify(pauseReply), "motion", JSON.stringify(st.motion));

// 2. Move the vest away, frame the pendant, size it once to the band.
await chat("/cosmos position D103 vest 7.5 -0.12 6.0", 4500);
await chat("/cosmos frame P222 pendant", 5000);
let { b } = await settle();
log("framed", JSON.stringify(b?.map(Math.round)), "scale", JSON.stringify(st.frames[NAME]));
const h0 = b[3] - b[1], w0 = b[2] - b[0];
const k = Math.min(1, 230 / (h0 * 1.08), 520 / (w0 * 1.08));
if (k < 0.999) {
  await chat(`/cosmos scale ${NAME} ${Number(((st.frames[NAME]?.scale ?? 1) * k).toFixed(3))}`, 4500);
  ({ st, b } = await settle());
  log("sized", JSON.stringify(b?.map(Math.round)), "scale", JSON.stringify(st.frames[NAME]), "motion", JSON.stringify(st.motion));
}

// 3. With the spin paused, turn the pendant to 0 degrees: clipped checks showed the emblem
//    face (pale cyan triangle-and-eye on the dark face, copper rim and bail) at 0 degrees,
//    and the plain dark back at 180 degrees.
const best = { deg: 0 };
await chat(`/cosmos turn P222 pendant ${best.deg}`, 1500);
({ st, b } = await settle(3000));
const pre = await closedShot(b);
writeFileSync("/tmp/angle-0.jpg", pre.buf);
log("at angle", best.deg, "bounds", JSON.stringify(b.map(Math.round)), "motion", JSON.stringify(st.motion[NAME]), "pale", JSON.stringify(await score(pre.buf, pre.rel)));

// 4. Place with ONE move: framed camera target stays put, so screen deltas are linear.
const comp = st.companion;
const right = comp ? Math.min(790, comp.x - 16) : 790;
const targetCx = (44 + right) / 2, targetCy = (TOP + BAND_BOTTOM) / 2;
const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
const m = pxPerM(st, getObj(st));
const fr = st.frames[NAME];
const dxW = (targetCx - cx) / m, dyW = (cy - targetCy) / m;
log("move px", Math.round(targetCx - cx), Math.round(cy - targetCy), "px/m", Math.round(m), "world", dxW.toFixed(3), dyW.toFixed(3));
await chat(`/cosmos position ${NAME} ${(fr.position[0] + dxW).toFixed(3)} ${(fr.position[1] + dyW).toFixed(3)} ${fr.position[2]}`, 4500);
({ st, b } = await settle(5000));
log("placed", JSON.stringify(b?.map(Math.round)), "cam", JSON.stringify(st.cam?.map((n) => Number(n.toFixed(2)))));

// 5. Close the reply bubble, settle, check bounds and the emblem before the full shot.
st = await closeBubble();
({ st, b } = await settle(5000));
const ov = [];
if (b[0] < 44 || b[2] > right || b[1] < TOP || b[3] > BAND_BOTTOM) ov.push("outside-band");
if (st.pill && overlaps(b, st.pill)) ov.push("pill");
if (st.companion && overlaps(b, st.companion)) ov.push("companion");
if (st.bars.some((r) => overlaps(b, r))) ov.push("bar");
if (st.ccxLast > 0) ov.push("bubble-open");
log("closed bounds", JSON.stringify(b.map(Math.round)), "width", Math.round(b[2] - b[0]), "height", Math.round(b[3] - b[1]), "problems", JSON.stringify(ov), "ccxLast", st.ccxLast);
if (ov.length) { log("FAILED bounds", JSON.stringify(ov)); await browser.close(); process.exit(1); }

// Clipped check on the final frame, then the full PNG and a score of its pendant region.
const csF = await closedShot(b);
writeFileSync("/tmp/angle-final.jpg", csF.buf);
const clipSc = await score(csF.buf, csF.rel);
const tFull = Date.now();
const fullBuf = await page.screenshot({ type: "png", timeout: 40000 });
const fullSc = await score(fullBuf, [b[0], b[1], b[2], b[3]]);
log("final score", "clip", JSON.stringify(clipSc), "full", JSON.stringify(fullSc), "full ms", Date.now() - tFull);
if (fullSc.score < 150) {
  writeFileSync("/tmp/pendant-face-miss.png", fullBuf);
  log("FAILED emblem not in full shot");
  await browser.close();
  process.exit(1);
}
writeFileSync(`${OUT}/close-pendant-${ID}.png`, fullBuf);
const rec = {
  label: "close-pendant closed",
  object: NAME,
  bounds: b.map((n) => Math.round(n)),
  width: Math.round(b[2] - b[0]),
  height: Math.round(b[3] - b[1]),
  band: { x0: 44, x1: Math.round(right), y0: TOP, y1: BAND_BOTTOM },
  inside: true, overlaps: [], companionOverlap: false, ccxLast: 0,
  motion: st.motion[NAME], turn: best.deg, emblem: fullSc, stamp: st.stamp,
};
const jf = `${OUT}/shots-${ID}.json`;
const old = existsSync(jf) ? JSON.parse(readFileSync(jf, "utf8")) : { size: ID, shots: {} };
old.shots = { ...(old.shots ?? {}), "close-pendant": rec };
old.stamp = st.stamp;
writeFileSync(jf, JSON.stringify(old, null, 2) + "\n");
writeFileSync(`${OUT}/desktop-pendant-face.json`, JSON.stringify({
  at: new Date().toISOString(), pauseReply, turn: best.deg, turnScores: best.sc, closedCheck: clipSc, fullScore: fullSc,
  bounds: rec.bounds, scale: st.frames[NAME]?.scale, position: st.frames[NAME]?.position, cam: st.cam?.map((n) => Number(n.toFixed(3))), stamp: st.stamp, errors: errs.slice(0, 4), t: Math.round((Date.now() - t0) / 1000),
}, null, 2) + "\n");
log("DONE close-pendant", JSON.stringify(rec), "errors", JSON.stringify(errs.slice(0, 2)), "t", Math.round((Date.now() - t0) / 1000));
await browser.close();
