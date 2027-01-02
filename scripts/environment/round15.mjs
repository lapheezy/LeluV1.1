/**
 * Round 15: the pictures. For every world, on a phone first and on a desktop second: the default view and a moved
 * view, both full frames of the running app with the explorer live and the new 3D layers in. Every picture is taken
 * when the world says it is built (dataset.built) and the explorer has written its camera; it is thrown out when it
 * is mostly black; the stamp must be clean (no "+dirty"). Phone pictures come from a 390 x 844 touch profile; desktop
 * from 1280 x 800 with mouse drag, wheel and right-drag pan. Cloud browser, software graphics, never an iPhone.
 *   node scripts/environment/round15.mjs <phone|desktop> <world> [more …]
 */
import sharp from "sharp";
import { PICTURES, launch, open, settled, state, closeControls } from "./lib.mjs";
const [device, ...jobs] = process.argv.slice(2);
if (!/^(phone|desktop)$/.test(device ?? "") || !jobs.length) throw new Error("usage: round15.mjs <phone|desktop> <world> …");
const desktop = device === "desktop", SHEET = "[data-core-controls]";
let b = null, failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const sleep = (page, ms) => page.waitForTimeout(ms);
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };

const tapControl = async (page, sel) => {
  const at = await page.evaluate(async (s) => {
    const e = document.querySelector(s); if (!e) return null;
    if (e.disabled) return { disabled: true };
    const sheet = e.closest("[data-core-controls]");
    if (sheet && !e.closest(".ccx-sheet-head, .ccx-sheet-foot")) {
      const q = sheet.getBoundingClientRect();
      for (let i = 0; i < 8; i++) { const r = e.getBoundingClientRect(); if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break; sheet.scrollTop += r.top - q.top - q.height / 2; await new Promise((ok) => setTimeout(ok, 160)); }
    }
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, free: hit === e || e.contains(hit), over: hit?.outerHTML?.slice(0, 100) };
  }, sel);
  if (!at) throw new Error(`no ${sel}`);
  if (at.disabled) return "disabled";
  if (desktop) await page.mouse.click(at.x, at.y);
  else if (at.free) await page.touchscreen.tap(at.x, at.y);
  else throw new Error(`${sel} lies under ${at.over}`);
  await page.waitForTimeout(200);
};
const ensureSheet = async (page) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!(await page.$(SHEET))) { await page.evaluate(() => document.querySelector(".ccx-plus")?.click()); await page.waitForTimeout(400); }
    const ok = await page.waitForSelector(`${SHEET} [data-environment="ocean"]`, { state: "attached", timeout: 6000 }).then(() => true).catch(() => false);
    if (ok) { await page.waitForSelector(SHEET, { state: "visible", timeout: 6000 }).catch(() => {}); return true; }
    await page.waitForTimeout(500);
    const close = await page.$(`${SHEET} [data-sheet-close]`);
    if (close) { await page.evaluate((sel) => document.querySelector(sel)?.click(), `${SHEET} [data-sheet-close]`); await page.waitForTimeout(500); }
  }
  return false;
};
const closeSheet = async (page) => {
  // The "+" button opens and closes the sheet; the little handle at its top does not close it.
  for (let i = 0; i < 4 && (await page.$(SHEET)); i++) {
    await closeControls(page);
    await page.waitForTimeout(500);
    if (!(await page.$(SHEET))) break;
    const x = await page.$(`${SHEET} [data-sheet-close]`);
    if (x) await x.click().catch(() => {});
    await page.waitForTimeout(500);
  }
  await page.waitForSelector(SHEET, { state: "detached", timeout: 8000 }).catch(() => {});
};
const choose = async (page, world) => {
  await ensureSheet(page);
  await tapControl(page, `[data-core-controls] [data-theme-where="cosmos"]`).catch(() => {});
  for (let a = 0; a < 3; a++) { try { await tapControl(page, `[data-core-controls] [data-environment="${world}"]`); break; } catch { await ensureSheet(page); } }
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  await closeSheet(page);
  let s = await settled(page, world, 120000);
  for (let i = 0; i < 80 && !s.galaxy; i++) { await page.waitForTimeout(400); s = await state(page); }
  check("chosen by hand", s.shown?.split("@")[0] === world && s.form === FORMS[world], JSON.stringify({ shown: s.shown, form: s.form }));
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1000);
};
const alive = (page) => page.evaluate(async () => {
  const mod = await import("/src/core/environment/AliveEngine.ts");
  const A = mod.default.getInstance(), stage = document.querySelector(".cosmos-theme"), r = A.report("cosmos");
  return { report: r, breath: stage?.style.getPropertyValue("--alive-breath") ?? "", canvas: !!document.querySelector("[data-alive-beings]") };
});
const darkness = async (path) => {
  const { data, info } = await sharp(path).greyscale().raw().toBuffer({ resolveWithObject: true }), thirds = [0, 0, 0];
  for (let i = 0; i < data.length; i++) if (data[i] < 16) thirds[Math.min(2, Math.floor((Math.floor(i / info.width) * 3) / info.height))]++;
  return { size: `${info.width}x${info.height}`, black: +(thirds.reduce((x, y) => x + y) / data.length).toFixed(3), thirds: thirds.map((v) => +((v * 3) / data.length).toFixed(2)) };
};
const snap = async (page, name) => {
  await page.waitForFunction(() => !/failure|failed|unreachable/i.test(document.body.innerText), null, { timeout: 4000, polling: 300 }).catch(() => {});
  const path = `${PICTURES}/${name}.png`;
  await page.screenshot({ path, scale: "css", timeout: 150000, animations: "allow" });
  const d = await darkness(path), stamp = await page.evaluate(() => /LÉLU [0-9a-f]{7}\S*/.exec(document.body.innerText)?.[0] ?? null);
  check(`picture ${name}`, d.black < 0.25 && d.thirds.every((v) => v < 0.5), JSON.stringify({ ...d, stamp }));
  check(`clean stamp ${name}`, !!stamp && !stamp.includes("dirty"), stamp ?? "");
};
const camOf = (page) => page.evaluate(() => { const c = document.querySelector(".cosmos-theme .ws-canvas canvas"); return { cam: c?.dataset.camera ?? null, look: c?.dataset.look ?? null }; });
const built = (page, id) => page.waitForFunction((w) => { const c = document.querySelector(".cosmos-theme .ws-canvas canvas"); return c?.dataset.built === `env-${w}` && !!c?.dataset.camera; }, id, { timeout: 180000, polling: 250 });
const bubbleClear = (page) => page.evaluate(() => { const e = document.querySelector("[data-notify-bubble]"), r = e?.getBoundingClientRect(); const bar = document.querySelector(".ccx-bar")?.getBoundingClientRect(); return { r: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, text: e?.innerText.trim() ?? null, bar: bar && { x: Math.round(bar.x), y: Math.round(bar.y), w: Math.round(bar.width), h: Math.round(bar.height) } }; });

async function worldShot(id) {
  const { page, errors } = await open(b, { desktop });
  await sleep(page, 1200);
  await choose(page, id);
  await built(page, id);
  let a = null, living = false;
  for (let i = 0; i < 16; i++) { const r = await alive(page); if (r.report && r.report.world === id && r.report.form === FORMS[id] && r.report.alive >= 6 && r.canvas && !!r.breath) { a = r; break; } await sleep(page, 300); }
  for (let i = 0; a && !living && i < 12; i++) { await sleep(page, 500); const r = await alive(page); living = r.report.age > a.report.age || r.report.born > a.report.born || r.report.season[0] !== a.report.season[0]; }
  check(`${id} is alive`, !!a && living, JSON.stringify(a && { alive: a.report.alive, born: a.report.born, generation: a.report.generation }));
  const bubble = await bubbleClear(page);
  check(`${id} bubble clear of the composer`, !!bubble.r && bubble.r.w === 40 && (!bubble.text || /^\d+\+?$/.test(bubble.text)) && (!bubble.bar || bubble.r.y + bubble.r.h < bubble.bar.y || bubble.r.x > bubble.bar.x + bubble.bar.w), JSON.stringify(bubble));
  await sleep(page, 3500);
  const before = await camOf(page);
  // poseOf(world): camera at (0, height, 30.0) looking at (0, height + 46 sin pitch, 30 - 46 cos pitch). Every world has
  // its own camera height; the boondocks pitch is 0.09, the rest 0.13.
  const opening = (c, l) => /^0\.0,\d+(\.\d+)?,30\.0$/.test(c ?? "") && /^0\.0,\d+(\.\d+)?,-15\.[678]$/.test(l ?? "");
  check(`${id} explorer mounted at its opening pose`, opening(before.cam, before.look), JSON.stringify(before));
  await snap(page, `r15-${id}-${device}`);
  // Move the world the way a person does: drag to look, pinch/wheel to zoom, two-finger drag / right-drag to pan.
  if (desktop) {
    await page.mouse.move(640, 420); await page.mouse.down(); await page.mouse.move(900, 460, { steps: 14 }); await page.mouse.up();
    await sleep(page, 700);
    await page.mouse.move(640, 420); await page.mouse.wheel(0, -500); await sleep(page, 700);
    await page.mouse.move(640, 420); await page.mouse.down({ button: "right" }); await page.mouse.move(540, 360, { steps: 12 }); await page.mouse.up({ button: "right" });
  } else {
    const cdp = await page.context().newCDPSession(page);
    const touch = async (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[70, 430]]);
    for (let i = 1; i <= 12; i++) { await touch("touchMove", [[70 + i * 11, 430 + i * 2]]); await sleep(page, 25); }
    await touch("touchEnd", []); await sleep(page, 800);
    await touch("touchStart", [[140, 420], [230, 420]]);
    for (let i = 1; i <= 10; i++) { await touch("touchMove", [[140 - i * 8, 420], [230 + i * 8, 420]]); await sleep(page, 25); }
    await touch("touchEnd", []); await sleep(page, 800);
    await touch("touchStart", [[140, 420], [230, 420]]);
    for (let i = 1; i <= 10; i++) { await touch("touchMove", [[140 + i * 4, 420 - i * 9], [230 + i * 4, 420 - i * 9]]); await sleep(page, 25); }
    await touch("touchEnd", []);
  }
  // The camera writes its pose every 0.2 s: wait until it has moved on the page, not only in the request.
  await page.waitForFunction((p) => { const c = document.querySelector(".cosmos-theme .ws-canvas canvas"); return c && (c.dataset.camera !== p.cam || c.dataset.look !== p.look); }, before, { timeout: 20000, polling: 200 }).catch(() => {});
  await sleep(page, 1500);
  const after = await camOf(page);
  check(`${id} moved`, !!after.cam && (after.cam !== before.cam || after.look !== before.look), JSON.stringify({ before, after }));
  const chatOpen = await page.evaluate(() => document.body.innerText.includes("In your Cosmos"));
  check(`${id} move does not open the workspace`, !chatOpen);
  await snap(page, `r15-${id}-moved-${device}`);
  check(`${id} no page errors`, !errors.length, errors.join(" | ").slice(0, 300));
}

for (const job of jobs) {
  b = await launch();
  try { await worldShot(job); }
  catch (e) { failed++; console.log("FAIL", job, String(e).slice(0, 400)); }
  await b.close();
}
process.exit(failed ? 1 : 0);
