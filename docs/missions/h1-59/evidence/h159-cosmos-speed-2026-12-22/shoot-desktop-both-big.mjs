/**
 * Desktop both shot at 1024x659, pendant and vest larger in the clear band.
 * Spin paused with the existing chat command (pause all floating objects); pendant turned to 0
 * so the emblem faces the camera. Size first (pendant ~215 px tall), then one move for each
 * object to centre the pair in the closed-state band (x 44..790, y 116..379.5), close bubble,
 * check bounds of both, then the full PNG.
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const ID = "1024x659";
const W = 1024, H = 659, TOP = 116, BAR_TOP = 387.5, BAND_BOTTOM = BAR_TOP - 8;
const P = "H1-59 P222 pendant", V = "H1-59 D103 vest";
const t0 = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const overlaps = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);

const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);
async function chat(text, wait = 4500) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  await ta.click({ force: true }); await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(wait);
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
    frames: Object.fromEntries(objects.map((o) => [o.name, { position: o.frame?.position, scale: o.frame?.scale, motion: o.motion }])),
    store: p?.store?.map((o) => ({ name: o.name, bounds: o.bounds, distance: o.distance })),
    fov: p?.camera?.fov, bars: cont("form.ccx-bar"), pill: cont("[data-workspace-pill]")[0] ?? null,
    companion: cont('[aria-label^="Lélu — tap"]')[0] ?? null,
    ccxLast: document.querySelectorAll(".ccx-last").length,
  };
});
const getObj = (st, n) => st.store?.find((x) => x.name === n);
async function settle(names, maxMs = 6000) {
  let prev = null, st = null;
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    st = await state();
    const bs = names.map((n) => getObj(st, n)?.bounds ?? null);
    if (bs.every(Boolean) && prev && bs.every((b, i) => b.every((v, j) => Math.abs(v - prev[i][j]) < 1.5))) return { st, bs };
    prev = bs;
    await page.waitForTimeout(500);
  }
  return { st, bs: names.map((n) => getObj(st, n)?.bounds ?? null) };
}
async function closeBubble() {
  for (let a = 0; a < 2; a++) {
    await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
    await page.waitForTimeout(300);
    const ws = page.locator('[data-core-controls] button[data-open="workspace"]').first();
    try { await ws.click({ force: true }); } catch { await ws.evaluate((b) => b.click()); }
    await page.waitForTimeout(1100);
    await page.keyboard.press("Escape"); await page.waitForTimeout(600);
    const nc = page.locator(".lcu-card-new").first();
    if (await nc.count()) { try { await nc.click({ force: true }); } catch { await nc.evaluate((b) => b.click()); } await page.waitForTimeout(900); }
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    await page.keyboard.press("Escape"); await page.waitForTimeout(1300);
    const s = await state();
    if (s.ccxLast === 0) return s;
    await page.keyboard.press("Escape"); await page.waitForTimeout(700);
  }
  return state();
}

await chat("put the P222 pendant into the cosmos");
await chat("put the D103 vest into the cosmos");
await chat("pause all floating objects", 2500);
await chat(`/cosmos position ${P} 3.6 0.4 5.0`);
await chat(`/cosmos position ${V} 4.6 0.4 5.0`); // same world height as the pendant: aligned on screen
await chat("/cosmos frame all", 5000);
let { st, bs } = await settle([P, V]);
let [bp, bv] = bs;
log("framed", JSON.stringify(bp?.map(Math.round)), JSON.stringify(bv?.map(Math.round)), "scales", st.frames[P]?.scale, st.frames[V]?.scale, "motion", JSON.stringify(st.frames[P]?.motion));

// Size first: with the pair aligned at the same world height, a 215 px pendant plus the vest
// is about 217 px tall combined and fits the 263.5 px band.
const hp = bp[3] - bp[1];
const k = Math.min(1.25, 215 / hp);
await chat(`/cosmos scale ${P} ${Number(((st.frames[P]?.scale ?? 1) * k).toFixed(3))}`);
await chat(`/cosmos scale ${V} ${Number(((st.frames[V]?.scale ?? 1) * k).toFixed(3))}`);
await chat(`/cosmos turn ${P} 0`, 1500);
({ st, bs } = await settle([P, V]));
[bp, bv] = bs;
const box = { x0: Math.min(bp[0], bv[0]), y0: Math.min(bp[1], bv[1]), x1: Math.max(bp[2], bv[2]), y1: Math.max(bp[3], bv[3]) };
log("sized box", JSON.stringify([box.x0, box.y0, box.x1, box.y1].map(Math.round)), "k", k.toFixed(3), "pendant", JSON.stringify(bp.map(Math.round)), "vest", JSON.stringify(bv.map(Math.round)));

// One move for each: centre the pair in the band.
const comp = st.companion;
const right = comp ? Math.min(790, comp.x - 16) : 790;
const tCx = (44 + right) / 2, tCy = (TOP + BAND_BOTTOM) / 2;
const m = H / (2 * (getObj(st, P)?.distance ?? 6.5) * Math.tan(((st.fov ?? 50) * Math.PI) / 180 / 2));
const dxW = (tCx - (box.x0 + box.x1) / 2) / m, dyW = ((box.y0 + box.y1) / 2 - tCy) / m;
log("move px", Math.round(tCx - (box.x0 + box.x1) / 2), Math.round((box.y0 + box.y1) / 2 - tCy), "px/m", Math.round(m), "world", dxW.toFixed(3), dyW.toFixed(3));
for (const n of [P, V]) {
  const f = st.frames[n];
  await chat(`/cosmos position ${n} ${(f.position[0] + dxW).toFixed(3)} ${(f.position[1] + dyW).toFixed(3)} ${f.position[2]}`);
}
st = await closeBubble();
({ st, bs } = await settle([P, V]));
[bp, bv] = bs;
const problems = [];
for (const [n, b] of [[P, bp], [V, bv]]) {
  if (b[0] < 44 || b[2] > right || b[1] < TOP || b[3] > BAND_BOTTOM) problems.push(n + ":outside-band");
  if (st.pill && overlaps(b, st.pill)) problems.push(n + ":pill");
  if (comp && overlaps(b, comp)) problems.push(n + ":companion");
  if (st.bars.some((r) => overlaps(b, r))) problems.push(n + ":bar");
  if (b[1] < 105) problems.push(n + ":top-bar");
}
if (st.ccxLast > 0) problems.push("bubble-open");
log("closed", "pendant", JSON.stringify(bp.map(Math.round)), Math.round(bp[2] - bp[0]), "x", Math.round(bp[3] - bp[1]), "vest", JSON.stringify(bv.map(Math.round)), Math.round(bv[2] - bv[0]), "x", Math.round(bv[3] - bv[1]), "problems", JSON.stringify(problems), "ccxLast", st.ccxLast);
if (problems.length) { log("FAILED", JSON.stringify(problems)); await browser.close(); process.exit(1); }
const fullBuf = await page.screenshot({ type: "png", timeout: 40000 });
writeFileSync(`${OUT}/both-${ID}.png`, fullBuf);
const mk = (n, b) => ({ object: n, bounds: b.map((x) => Math.round(x)), width: Math.round(b[2] - b[0]), height: Math.round(b[3] - b[1]), inside: true, overlaps: [], companionOverlap: false, ccxLast: 0, stamp: st.stamp });
const jf = `${OUT}/shots-${ID}.json`;
const old = existsSync(jf) ? JSON.parse(readFileSync(jf, "utf8")) : { size: ID, shots: {} };
old.shots = { ...(old.shots ?? {}), "both-pendant": mk(P, bp), "both-vest": mk(V, bv) };
old.stamp = st.stamp;
writeFileSync(jf, JSON.stringify(old, null, 2) + "\n");
writeFileSync(`${OUT}/desktop-both-big.json`, JSON.stringify({ at: new Date().toISOString(), k: Number(k.toFixed(3)), pendant: mk(P, bp), vest: mk(V, bv), scales: { pendant: st.frames[P]?.scale, vest: st.frames[V]?.scale }, positions: { pendant: st.frames[P]?.position, vest: st.frames[V]?.position }, stamp: st.stamp, t: Math.round((Date.now() - t0) / 1000) }, null, 2) + "\n");
log("DONE both", JSON.stringify({ pendant: mk(P, bp), vest: mk(V, bv) }), "t", Math.round((Date.now() - t0) / 1000));
await browser.close();
