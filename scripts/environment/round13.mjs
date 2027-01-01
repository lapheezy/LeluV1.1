/**
 * Round 13: one phone picture and phone frame time for a chosen living world, one desktop picture, three name-phone
 * shots, and for `distort` / `invert` the three states composed into r13-distort-*.png / r13-invert-*.png.
 * Run only against a clean export build. 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/round13.mjs <world> [phone|desktop]
 *   node scripts/environment/round13.mjs name <boondocks|peacock|graffiti> phone
 *   node scripts/environment/round13.mjs distort [phone|desktop]
 *   node scripts/environment/round13.mjs invert [phone|desktop]
 */
import { execSync } from "node:child_process";
import sharp from "sharp";
import { PICTURES, launch, open, settled, state } from "./lib.mjs";
const [id, second = "phone", third = "phone"] = process.argv.slice(2);
if (!id) throw new Error("usage: round13.mjs <world|name|distort|invert> [phone|desktop]");
const device = id === "name" ? third : second, desktop = device === "desktop", b = await launch(), SHEET = "[data-core-controls]";
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const sleep = (page, ms) => page.waitForTimeout(ms);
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
const frames = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], t0 = performance.now(); let l = t0;
  const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { a.shift(); const over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y); ok({ n: a.length, over100: over, middle: Math.round(a[a.length >> 1]), p95: Math.round(a[Math.floor(a.length * 0.95)]), worst: Math.round(a.at(-1)) }); } };
  requestAnimationFrame(f);
}), ms);
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
const NAMES = { ocean: "Ocean Cosmos", forest: "Forest Cosmos", flower: "Flower Cosmos", crystal: "Crystal Cosmos", circuit: "Circuit Cosmos", doodle: "Doodle Universe", volcano: "Volcano Cosmos", matrix: "Matrix Cosmos", graffiti: "Graffiti Cosmos", peacock: "Peacock Cosmos", chromium: "Chromium Cosmos", boondocks: "Boondocks Cosmos", mirror: "Mirror Cosmos" };
const alive = (page) => page.evaluate(async () => {
  const mod = await import("/src/core/environment/AliveEngine.ts");
  const A = mod.default.getInstance(), root = document.documentElement, r = A.report("cosmos");
  return { report: r, attr: root.getAttribute("data-alive-cosmos"), filter: root.style.getPropertyValue("--alive-cosmos-filter"), breath: root.style.getPropertyValue("--alive-breath"), paper: root.style.getPropertyValue("--env-paper"), ink: root.style.getPropertyValue("--env-ink"), canvas: !!document.querySelector("[data-alive-beings]") };
});
const luminance = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(String(h || "")); if (!m) return null; const n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return +(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).toFixed(4); };
const choose = async (page, world) => {
  await ensureSheet(page);
  await tapControl(page, `[data-core-controls] [data-theme-where="cosmos"]`).catch(() => {});
  for (let a = 0; a < 3; a++) { try { await tapControl(page, `[data-core-controls] [data-environment="${world}"]`); break; } catch { await ensureSheet(page); } }
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  let s = await settled(page, world, 80000);
  for (let i = 0; i < 80 && !s.galaxy; i++) { await page.waitForTimeout(400); s = await state(page); }
  check("chosen by hand", s.shown?.split("@")[0] === world && s.form === FORMS[world], JSON.stringify({ shown: s.shown, form: s.form }));
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1000);
};
const snap = async (page, name) => {
  await page.waitForFunction(() => !/failure|failed|unreachable/i.test(document.body.innerText), null, { timeout: 4000, polling: 300 }).catch(() => {});
  const path = `${PICTURES}/${name}.png`;
  await page.screenshot({ path, scale: "css", timeout: 90000, animations: "allow" });
  console.log(`picture ${path}`);
  return path;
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
const openModeRow = async (page, flag) => {
  for (let a = 0; a < 5; a++) {
    await page.waitForSelector(SHEET, { state: "detached", timeout: 3000 }).catch(() => {});
    if (await page.$(SHEET)) { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(600); }
    if (!(await page.$(SHEET))) { await page.evaluate(() => document.querySelector(".ccx-plus")?.click()); await page.waitForTimeout(500); }
    const ok = await page.waitForSelector(`${SHEET} [data-show-${flag}="1"]`, { state: "visible", timeout: 6000 }).then(() => true).catch(() => false);
    if (ok) return true;
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(600);
  }
  return false;
};
const closeSheet = async (page) => {
  await page.evaluate(() => { const btn = document.querySelector("[data-sheet-close]"); if (btn) btn.click(); else document.querySelector(".ccx-plus")?.click(); });
  await page.waitForTimeout(500);
  await page.waitForSelector(SHEET, { state: "detached", timeout: 8000 }).catch(() => {});
};
const bubbleClear = (page) => page.evaluate(() => { const e = document.querySelector("[data-notify-bubble]"), r = e?.getBoundingClientRect(); const bar = document.querySelector(".ccx-bar")?.getBoundingClientRect(); return { r: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, text: e?.innerText.trim() ?? null, bar: bar && { x: Math.round(bar.x), y: Math.round(bar.y), w: Math.round(bar.width), h: Math.round(bar.height) } }; });
const compose = async (device, name, raws, labels, footerNote) => {
  const metas = [];
  for (const n of raws) metas.push(await sharp(`/tmp/r13-raw-${device}-${n}.png`).metadata());
  const w = metas[0].width, h = metas[0].height, gap = 12, label = 36, foot = 28;
  const W = gap + raws.length * (w + gap), H = label + gap + h + gap + foot;
  const sha = execSync("git rev-parse --short HEAD").toString().trim();
  const comps = raws.map((n, i) => ({ input: `/tmp/r13-raw-${device}-${n}.png`, left: gap + i * (w + gap), top: label + gap }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    labels.map((t, i) => `<text x="${gap + i * (w + gap) + 2}" y="23" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff">${t}</text>`).join("") +
    `<text x="${gap + 2}" y="${H - 9}" font-family="DejaVu Sans, Arial, sans-serif" font-size="11" fill="#b9b3c9">LÉLU ${sha} · mission/47.1-generative-environment · development · clean build · ${footerNote} · ${device === "desktop" ? "1280 x 800 desktop" : "390 x 844 phone profile"}</text></svg>`;
  const out = `${PICTURES}/r13-${name}-${device}.png`;
  await sharp({ create: { width: W, height: H, channels: 4, background: "#0b0714" } }).composite([...comps, { input: Buffer.from(svg), left: 0, top: 0 }]).png().toFile(out);
  console.log(`picture ${out} ${W}x${H}`);
  console.log(JSON.stringify({ [name]: device, width: W, height: H, sha, labels }));
};

async function distort() {
  const { page, errors } = await open(b, { desktop });
  await sleep(page, 1200);
  const world = "matrix";
  await choose(page, world);
  await openModeRow(page, "distort");
  await tapControl(page, `[data-show-distort="1"]`);
  const set = await page.evaluate(async () => { const o = (await import("/src/core/interface/InterfaceOrchestrator.ts")).default.getInstance(); const b = document.querySelector('[data-show-distort="1"]'); return { show: o.getLive().show, on: b?.getAttribute("data-on") }; });
  check("Distort switch in the Mode row turns cosmos Distort on", set.show.cosmosDistort === true && set.on === "true", JSON.stringify({ cosmosDistort: set.show.cosmosDistort, on: set.on }));
  const sheetText = await page.evaluate(() => document.querySelector("[data-core-controls]")?.innerText ?? "");
  check("the controls name Distort and Invert beside Fixed, Cycle and Random", /Fixed/.test(sheetText) && /Cycle/.test(sheetText) && /Random/.test(sheetText) && /Distort/.test(sheetText) && /Invert/.test(sheetText));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-controls.png`, scale: "css", timeout: 90000, animations: "allow" });
  await closeSheet(page);
  let a = null;
  for (let i = 0; i < 80; i++) { const r = await alive(page); if (r.report && r.report.world === world && r.report.warp.some((v) => Math.abs(v) > 0.05) && String(r.filter).includes("url(#alive-warp)")) { a = r; break; } await sleep(page, 400); }
  check("Matrix warps: ripple filter on and a nonzero ripple, bend, stretch and shear mix", !!a && a.attr === "on" && a.report.warp.some((v) => Math.abs(v) > 0.05), JSON.stringify(a && { world: a.report.world, form: a.report.form, warp: a.report.warp, attr: a.attr, filter: a.filter }));
  check("the stage is alive: its creatures live and breathing is on", !!a && a.canvas && a.report.alive >= 6 && !!a.breath && a.report.does.length > 10, JSON.stringify(a && { alive: a.report.alive, born: a.report.born, era: a.report.era, breath: a.breath, does: a.report.does.slice(0, 40) }));
  const g = await bubbleClear(page);
  check("nothing covers the composer or chat bar", !!g.r && g.r.w === 40 && g.r.x + g.r.w === (desktop ? 1280 : 390) - 8 && (!g.bar || g.r.y + g.r.h < g.bar.y || g.r.x > g.bar.x + g.bar.w), JSON.stringify(g));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-a.png`, scale: "css", timeout: 90000, animations: "allow" });
  const first = a.report.warp.slice();
  let moved = false;
  for (let i = 0; i < 16 && !moved; i++) { await sleep(page, 400); const r = await alive(page); if (r.report && r.report.warp.some((v, k) => Math.abs(v - first[k]) > 0.06)) moved = true; }
  const bb = await alive(page);
  check("the warp mix moves over time (not one frozen effect)", moved, JSON.stringify({ before: first, after: bb.report?.warp }));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-b.png`, scale: "css", timeout: 90000, animations: "allow" });
  await compose(device, "distort", ["controls", "a", "b"], ["Controls · Distort on", "World · warped (ripple, shear)", "A moment later · the warp moved"], `Distort on Matrix, warp ${first.map((v) => v.toFixed(2)).join("/")}`);
  check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
}

async function invert() {
  const { page, errors } = await open(b, { desktop });
  await sleep(page, 1200);
  const world = "graffiti";
  await choose(page, world);
  await sleep(page, 1200);
  const before = await alive(page);
  await openModeRow(page, "invert");
  await tapControl(page, `[data-show-invert="1"]`);
  const set = await page.evaluate(async () => { const o = (await import("/src/core/interface/InterfaceOrchestrator.ts")).default.getInstance(); const b = document.querySelector('[data-show-invert="1"]'); return { show: o.getLive().show, on: b?.getAttribute("data-on") }; });
  check("Invert switch in the Mode row turns cosmos Invert on", set.show.cosmosInvert === true && set.on === "true", JSON.stringify({ cosmosInvert: set.show.cosmosInvert, on: set.on }));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-controls.png`, scale: "css", timeout: 90000, animations: "allow" });
  await closeSheet(page);
  let turned = null;
  for (let i = 0; i < 100; i++) { const r = await alive(page); if (r.report && r.report.world === world && r.report.invert > 0.9) { turned = r; break; } await sleep(page, 400); }
  const lum0 = luminance(before.paper), lum1 = turned && luminance(turned.paper);
  check("Graffiti turns over: colours and light flip dark to light", !!turned && String(turned.filter).includes("invert(") && lum0 !== null && lum1 !== null && Math.abs(lum1 - lum0) > 0.3, JSON.stringify({ beforePaper: before.paper, turnedPaper: turned?.paper, lum0, lum1, invert: turned?.report?.invert, filter: turned?.filter }));
  check("text stays readable through the turn (ink and paper are different colours)", !!turned && turned.ink && turned.paper && turned.ink.toLowerCase() !== turned.paper.toLowerCase(), JSON.stringify({ ink: turned?.ink, paper: turned?.paper }));
  check("the stage is alive: its creatures live and breathing is on", !!turned && turned.canvas && turned.report.alive >= 6 && !!turned.breath, JSON.stringify(turned && { alive: turned.report.alive, born: turned.report.born, era: turned.report.era, breath: turned.breath }));
  const g = await bubbleClear(page);
  check("nothing covers the composer or chat bar", !!g.r && g.r.w === 40 && g.r.x + g.r.w === (desktop ? 1280 : 390) - 8 && (!g.bar || g.r.y + g.r.h < g.bar.y || g.r.x > g.bar.x + g.bar.w), JSON.stringify(g));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-turned.png`, scale: "css", timeout: 90000, animations: "allow" });
  let back = null;
  for (let i = 0; i < 140; i++) { const r = await alive(page); if (r.report && r.report.world === world && r.report.invert < 0.05) { back = r; break; } await sleep(page, 400); }
  const lum2 = back && luminance(back.paper);
  check("it turns back to its own colours and light on its own", !!back && Math.abs((lum2 ?? 9) - lum0) < 0.02 && Math.abs((back.report?.invert ?? 9)) < 0.05, JSON.stringify({ backPaper: back?.paper, lum2, lum0, invert: back?.report?.invert }));
  await page.screenshot({ path: `/tmp/r13-raw-${device}-back.png`, scale: "css", timeout: 90000, animations: "allow" });
  await compose(device, "invert", ["controls", "turned", "back"], ["Controls · Invert on", "Turned over · colours and light flipped", "Turned back · its own light"], `Invert on Graffiti, paper ${before.paper} -> ${turned?.paper} -> ${back?.paper}`);
  check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
}

async function nameShot(world) {
  const { page, errors } = await open(b, { desktop: false });
  await sleep(page, 1200);
  await choose(page, world);
  await page.waitForTimeout(1600);
  await ensureSheet(page);
  await tapControl(page, `[data-core-controls] [data-theme-where="cosmos"]`).catch(() => {});
  await page.evaluate((x) => { const e = document.querySelector(`[data-core-controls] [data-environment="${x}"]`), sheet = e?.closest("[data-core-controls]"); if (!e || !sheet) return; const q = sheet.getBoundingClientRect(); for (let i = 0; i < 8; i++) { const r = e.getBoundingClientRect(); if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break; sheet.scrollTop += r.top - q.top - q.height / 2; } }, world);
  await page.waitForTimeout(700);
  const seen = await page.evaluate((x) => { const h = document.querySelector("[data-core-controls]"), e = h?.querySelector(`[data-environment="${x}"]`); return { text: h?.innerText ?? "", on: e?.getAttribute("data-on") ?? null, label: e?.innerText ?? null }; }, world);
  check("the sheet names the world and shows its button chosen", seen.text.includes(NAMES[world]) && /true/.test(String(seen.on)), JSON.stringify({ label: seen.label, on: seen.on }));
  await snap(page, `r13-${world}-name-phone`);
  check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
}

try {
  if (id === "distort") await distort();
  else if (id === "invert") await invert();
  else if (id === "name") await nameShot(second);
  else {
    const { page, errors } = await open(b, { desktop });
    await sleep(page, 1200);
    await ensureSheet(page);
    await tapControl(page, `[data-core-controls] [data-theme-where="cosmos"]`).catch(() => {});
    await tapControl(page, `[data-core-controls] [data-environment="${id}"]`);
    await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
    let s = await settled(page, id, 80000);
    for (let i = 0; i < 80 && !s.galaxy; i++) { await page.waitForTimeout(400); s = await state(page); }
    check("chosen by hand", s.shown?.split("@")[0] === id && s.galaxy?.startsWith(FORMS[id] ?? id) && s.form === FORMS[id], JSON.stringify({ shown: s.shown, galaxy: s.galaxy, form: s.form, tier: s.tier, errors: (s.errors ?? []).join(" | ").slice(0, 200) }));
    await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);
    // Alive guard: this world's own creatures exist, grow and move, its breath runs, and its season/era report is real.
    let a = null, moved = false;
    for (let i = 0; i < 16; i++) { const r = await alive(page); if (r.report && r.report.world === id && r.report.form === FORMS[id] && r.report.alive >= 6 && r.canvas && !!r.breath) { a = r; break; } await sleep(page, 300); }
    if (a) { const g0 = a.report; await sleep(page, 1200); for (let i = 0; i < 8 && !moved; i++) { const r = await alive(page); if (r.report && (r.report.age > g0.age + 0.0001 || r.report.born > g0.born || r.report.meanShape !== g0.meanShape || r.report.season[0] !== g0.season[0])) moved = true; else await sleep(page, 300); } }
    check("the world is alive: its own creatures live, grow, drift and breathe", !!a && moved, JSON.stringify(a && { alive: a.report.alive, born: a.report.born, died: a.report.died, era: a.report.era, generation: a.report.generation, season: a.report.season, breath: a.breath, does: a.report.does.slice(0, 50) }));
    if (!desktop) {
      await page.waitForTimeout(2000);
      let last = (await state(page)).tier, steady = 0;
      for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
      const f = await frames(page, 6000);
      const after = await state(page);
      const fin = await alive(page);
      console.log(JSON.stringify({ world: id, device, frameMs: f.middle, p95Ms: f.p95, worstMs: f.worst, over100ms: f.over100, frames: f.n, tier: after.tier, stageMs: after.ms, creatures: fin.report?.alive ?? null, born: fin.report?.born ?? null, died: fin.report?.died ?? null, era: fin.report?.era ?? null, season: fin.report?.season ?? null }));
    } else {
      await page.waitForTimeout(2600);
      const fin = await alive(page);
      console.log(JSON.stringify({ world: id, device, creatures: fin.report?.alive ?? null, born: fin.report?.born ?? null, died: fin.report?.died ?? null, era: fin.report?.era ?? null, season: fin.report?.season ?? null }));
    }
    const bubble = await bubbleClear(page);
    check("notification bubble rests at the right edge, small, count only (never notification text), clear of the composer", !!bubble.r && bubble.r.w === 40 && bubble.r.x + bubble.r.w === (desktop ? 1280 : 390) - 8 && (!bubble.text || /^\d+\+?$/.test(bubble.text)) && (!bubble.bar || bubble.r.y + bubble.r.h < bubble.bar.y || bubble.r.x > bubble.bar.x + bubble.bar.w), JSON.stringify(bubble));
    await snap(page, `r13-${id}-${device}`);
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
