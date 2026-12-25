/**
 * One desktop close-up per run: real H1-59 object in the clear band of 1024x659, bubble closed.
 * Usage: node shoot-desktop-close.mjs pendant|vest
 * Method: spawn both, frame one, size it to the band, place it with ONE /cosmos position move,
 * wait for the camera to stop (stable bounds), check the screen bounds, then close the reply
 * bubble and check again before the shot. A miss reloads and tries one different move (max 3).
 * The desktop layout was measured with the reply bubble closed: composer bar top y=387.5,
 * pill top y=513, companion x from 806. Clear band: x 44..790, y 116..379.5.
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const W = 1024, H = 659;
const TOP = 116, BAR_TOP = 387.5, PILL_TOP = 513;
const BAND_BOTTOM = BAR_TOP - 8; // 379.5
const BAND = { x0: 44, x1: 790, y0: TOP, y1: BAND_BOTTOM };
const which = process.argv[2] ?? "pendant";
const SPEC = {
  pendant: { name: "H1-59 P222 pendant", frame: "P222 pendant", other: "D103 vest", otherPos: [7.5, -0.12, 6.0], tag: "close-pendant", minH: 170, minW: 70 },
  vest: { name: "H1-59 D103 vest", frame: "D103 vest", other: "P222 pendant", otherPos: [-1.8, 0.4, 6.0], tag: "close-vest", minH: 150, minW: 110 },
}[which];
const ID = "1024x659";
const t0 = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const TURNS = (process.env.TURNS ?? "0").split(",").map(Number);
const TRIES = [
  { kx: 1, ky: 1 },
  { kx: 1, ky: 0.72 },
  { kx: 0.9, ky: 1.28 },
].map((t, i) => ({ ...t, turn: TURNS[i] ?? TURNS[0] ?? 0 }));

const overlaps = (b, r) => !(b[2] <= r.x || b[0] >= r.x + r.w || b[3] <= r.y || b[1] >= r.y + r.h);

async function open() {
  const browser = await chromium.launch({
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
  });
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
  return { browser, page, errs };
}

async function chat(page, text, wait = 4500) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  await ta.click({ force: true });
  await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(wait);
}

const state = (page) => page.evaluate(() => {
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
    frames: Object.fromEntries(objects.map((o) => [o.name, { position: o.frame?.position, scale: o.frame?.scale }])),
    store: p?.store?.map((o) => ({ name: o.name, visible: o.visible, onScreen: o.onScreen, bounds: o.bounds, distance: o.distance })),
    fov: p?.camera?.fov, cam: p?.camera?.position,
    bars: cont("form.ccx-bar"), pill: cont("[data-workspace-pill]")[0] ?? null,
    companion: cont('[aria-label^="Lélu — tap"]')[0] ?? null,
    ccxLast: document.querySelectorAll(".ccx-last").length,
  };
});

const getObj = (st, name) => st.store?.find((x) => x.name === name);
const pxPerM = (st, o) => H / (2 * (o?.distance ?? 2.7) * Math.tan(((st.fov ?? 50) * Math.PI) / 180 / 2));

async function settle(page, name, maxMs = 7000) {
  // Read the bounds until they stop moving: the camera keeps moving for a while after a command.
  let prev = null, st = null;
  const t = Date.now();
  while (Date.now() - t < maxMs) {
    st = await state(page);
    const b = getObj(st, name)?.bounds ?? null;
    if (b && prev && Math.abs(b[0] - prev[0]) < 1.5 && Math.abs(b[1] - prev[1]) < 1.5 && Math.abs(b[2] - prev[2]) < 1.5 && Math.abs(b[3] - prev[3]) < 1.5) return { st, b };
    prev = b;
    await page.waitForTimeout(700);
  }
  return { st, b: getObj(st, name)?.bounds ?? null };
}

async function closeBubble(page) {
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
    const s = await state(page);
    if (s.ccxLast === 0) return s;
    await page.keyboard.press("Escape");
    await page.waitForTimeout(700);
  }
  return state(page);
}

function judge(st, b, label) {
  const comp = st.companion;
  const right = comp ? Math.min(BAND.x1, comp.x - 16) : BAND.x1;
  const ov = [];
  if (b[0] < BAND.x0 || b[2] > right || b[1] < BAND.y0 || b[3] > BAND.y1) ov.push("outside-band");
  if (b[3] > BAR_TOP) ov.push("composer");
  if (st.pill && overlaps(b, st.pill)) ov.push("pill");
  if (comp && overlaps(b, comp)) ov.push("companion");
  if (st.bars.some((r) => overlaps(b, r))) ov.push("composer-bar");
  if (b[1] < 105) ov.push("top-bar");
  const w = b[2] - b[0], h = b[3] - b[1];
  if (h < SPEC.minH || w < SPEC.minW) ov.push("too-small");
  if (st.ccxLast > 0) ov.push("bubble-open");
  const r = { label, bounds: b.map((n) => Math.round(n)), width: Math.round(w), height: Math.round(h), band: { x0: BAND.x0, x1: Math.round(right), y0: BAND.y0, y1: BAND.y1 }, problems: ov, ok: ov.length === 0, ccxLast: st.ccxLast, stamp: st.stamp };
  log("judge", JSON.stringify(r));
  return r;
}

// Count the pendant's glowing cyan/violet emblem pixels inside its screen bounds.
const emblemScore = (page, buf, b) => page.evaluate(async ({ b64, b }) => {
  const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  const x0 = Math.max(0, Math.round(b[0])), y0 = Math.max(0, Math.round(b[1]));
  const w = Math.min(c.width, Math.round(b[2])) - x0, h = Math.min(c.height, Math.round(b[3])) - y0;
  if (w <= 0 || h <= 0) return { cyan: 0, violet: 0, score: 0 };
  const d = g.getImageData(x0, y0, w, h).data;
  let cyan = 0, violet = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], bb = d[i + 2];
    if (bb > 210 && gg > 140 && r < 140 && bb + gg - 2 * r > 170) cyan++;
    if (r > 90 && bb > 170 && bb - gg > 60 && r + bb > 300 && gg < 170) violet++;
  }
  return { cyan, violet, score: cyan + 2 * violet };
}, { b64: buf.toString("base64"), b });

let final = null;
for (let ti = 0; ti < TRIES.length && !final; ti++) {
  const { kx, ky, turn } = TRIES[ti];
  const { browser, page, errs } = await open();
  try {
    log("try", ti + 1, which, JSON.stringify({ kx, ky, turn }), "t", Math.round((Date.now() - t0) / 1000));
    // Spawn both real objects from chat.
    await chat(page, "put the P222 pendant into the cosmos");
    await chat(page, "put the D103 vest into the cosmos");
    // Move the other object far away, then frame this one.
    await chat(page, `/cosmos position ${SPEC.other} ${SPEC.otherPos[0]} ${SPEC.otherPos[1]} ${SPEC.otherPos[2]}`);
    await chat(page, `/cosmos frame ${SPEC.frame}`, 5000);
    if (turn) await chat(page, `/cosmos turn ${SPEC.frame} ${turn}`, 1200);
    let { st, b } = await settle(page, SPEC.name);
    log("framed", JSON.stringify(b?.map(Math.round)), "scale", JSON.stringify(st.frames[SPEC.name]));
    if (!b) throw new Error("no bounds after frame");

    // 1. SIZE FIRST: fit the closed-state band height (230 px target, 8% room for the spin).
    const targetH = 230;
    const h = b[3] - b[1], w = b[2] - b[0];
    const k = Math.min(1, targetH / (h * 1.08), 520 / (w * 1.08));
    if (k < 0.999) {
      const nextScale = Number(((st.frames[SPEC.name]?.scale ?? 1) * k).toFixed(3));
      await chat(page, `/cosmos scale ${SPEC.name} ${nextScale}`);
      ({ st, b } = await settle(page, SPEC.name));
      log("sized", JSON.stringify(b?.map(Math.round)), "scale", JSON.stringify(st.frames[SPEC.name]));
    }
    if (!b) throw new Error("no bounds after scale");

    // 2. PLACE SECOND: one /cosmos position move. The framed camera target stays at the object's
    //    old position, so the screen move is linear: +world y moves the object up on screen.
    const comp = st.companion;
    const right = comp ? Math.min(BAND.x1, comp.x - 16) : BAND.x1;
    const targetCx = (BAND.x0 + right) / 2, targetCy = (BAND.y0 + BAND.y1) / 2;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const m = pxPerM(st, getObj(st, SPEC.name));
    const fr = st.frames[SPEC.name];
    const dxWorld = ((targetCx - cx) / m) * kx;
    const dyWorld = ((cy - targetCy) / m) * ky;
    log("move px", Math.round(targetCx - cx), Math.round(cy - targetCy), "px/m", Math.round(m), "world", dxWorld.toFixed(3), dyWorld.toFixed(3));
    await chat(page, `/cosmos position ${SPEC.name} ${(fr.position[0] + dxWorld).toFixed(3)} ${(fr.position[1] + dyWorld).toFixed(3)} ${fr.position[2]}`);
    ({ st, b } = await settle(page, SPEC.name, 8000));
    log("placed", JSON.stringify(b?.map(Math.round)), "cam", JSON.stringify(st.cam?.map((n) => Number(n.toFixed(2)))));
    if (!b) throw new Error("no bounds after move");
    let j1 = judge(st, b, `${SPEC.tag} before close`);

    // 3. Close the reply bubble, let the camera stop again, check the bounds before the shutter.
    st = await closeBubble(page);
    ({ st, b } = await settle(page, SPEC.name, 8000));
    if (!b) throw new Error("no bounds after close");
    const rec = judge(st, b, `${SPEC.tag} closed`);
    if (rec.ok) {
      await page.waitForTimeout(500);
      // The pendant moves spin, so wait for the frame where the emblem face is toward the camera.
      let best = null;
      const tS = Date.now();
      let tries = which === "pendant" ? 16 : 1;
      for (let i = 0; i < tries && Date.now() - tS < 30000; i++) {
        const st2 = await state(page);
        const b2 = getObj(st2, SPEC.name)?.bounds;
        if (!b2) break;
        let buf = null;
        try { buf = await page.screenshot({ timeout: 40000 }); } catch (e) { log("screenshot retry", i, String(e).slice(0, 50)); continue; }
        const sc = which === "pendant" ? await emblemScore(page, buf, b2) : { score: 1, cyan: 0, violet: 0 };
        log("spin scan", i, JSON.stringify(sc), "bounds", JSON.stringify(b2.map(Math.round)), "t", Math.round((Date.now() - tS) / 1000));
        if (!best || sc.score > best.sc.score) best = { buf, sc, bounds: b2 };
        if (which !== "pendant" || sc.score >= 2500) break;
        await page.waitForTimeout(350);
      }
      if (which === "pendant" && (!best || best.sc.score < 150)) {
        log("MISS try", ti + 1, "no emblem face seen", "best", JSON.stringify(best?.sc ?? null));
        continue;
      }
      writeFileSync(`${OUT}/${SPEC.tag}-${ID}.png`, best.buf);
      const bFinal = best.bounds;
      log("emblem", which === "pendant" ? JSON.stringify(best.sc) : "n/a", "bounds", JSON.stringify(bFinal.map(Math.round)));
      final = { rec: { ...rec, bounds: bFinal.map((n) => Math.round(n)), emblem: best.sc }, scale: st.frames[SPEC.name]?.scale, position: st.frames[SPEC.name]?.position, cam: st.cam?.map((n) => Number(n.toFixed(3))), stamp: st.stamp, errors: errs.slice(0, 4), try: ti + 1, t: Math.round((Date.now() - t0) / 1000) };
      log("SHOT", JSON.stringify(final));
    } else {
      log("MISS try", ti + 1, JSON.stringify(rec.problems), "first check", JSON.stringify(j1.problems));
    }
  } catch (e) {
    log("ERROR try", ti + 1, String(e).slice(0, 200));
  } finally {
    await browser.close();
  }
}

if (final) {
  const jf = `${OUT}/shots-${ID}.json`;
  const old = existsSync(jf) ? JSON.parse(readFileSync(jf, "utf8")) : { size: ID, shots: {} };
  old.shots = { ...(old.shots ?? {}), [SPEC.tag]: final.rec };
  delete old.note;
  old.stamp = final.stamp;
  writeFileSync(jf, JSON.stringify(old, null, 2) + "\n");
  writeFileSync(`${OUT}/desktop-${which}-try.json`, JSON.stringify({ at: new Date().toISOString(), ...final }, null, 2) + "\n");
}
log(final ? "DONE " + SPEC.tag : "FAILED " + SPEC.tag, "t", Math.round((Date.now() - t0) / 1000));
process.exit(final ? 0 : 1);
