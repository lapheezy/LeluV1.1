/**
 * Round 14: phone frame time for every world, measured the way round 13 was (fresh context, the real "+" control, tier
 * steady for three reads, six seconds of frames), plus what round 13 left out: the true average beside the middle
 * frame, and how the page behaved while the world was arriving (longest single stall from the tap to the timing).
 * 390 x 844 in a cloud browser with software graphics, never an iPhone. Run it alone: anything beside it is measured too.
 *   node scripts/environment/frame14.mjs [world …]
 */
import { launch, open, choose, settled, state } from "./lib.mjs";
import { readFileSync } from "node:fs";
/** Share of processor time this virtual machine was NOT given while it wanted it. Above 10 % a row says nothing about the app. */
const cpu = () => { const v = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number); return { steal: v[7] ?? 0, all: v.reduce((a, b) => a + b, 0) }; };
const ALL = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const record = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], t0 = performance.now(); let l = t0;
  const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) return requestAnimationFrame(f); a.shift(); const sum = a.reduce((x, y) => x + y, 0), over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y); ok({ frames: a.length, averageMs: +(sum / a.length).toFixed(1), middleMs: Math.round(a[a.length >> 1]), p95Ms: Math.round(a[Math.floor(a.length * 0.95)]), worstMs: Math.round(a.at(-1)), over100ms: over }); };
  requestAnimationFrame(f);
}), ms);
let failed = 0;
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ALL) {
  const b = await launch();
  try {
    const { page, errors } = await open(b, { desktop: false });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { window.__stall = 0; let l = performance.now(); const f = (t) => { window.__stall = Math.max(window.__stall, t - l); l = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await choose(page, id);
    const t0 = Date.now();
    let s = await settled(page, id, 80000);
    for (let i = 0; i < 80 && !s.galaxy; i++) { await page.waitForTimeout(400); s = await state(page); }
    const arriveMs = Date.now() - t0;
    await page.waitForTimeout(1500);
    let last = (await state(page)).tier, steady = 0;
    for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
    const stallMs = Math.round(await page.evaluate(() => window.__stall)), c0 = cpu(), f = await record(page, 6000), c1 = cpu(), stealPct = +((100 * (c1.steal - c0.steal)) / (c1.all - c0.all)).toFixed(1), ok = f.averageMs < 50 && f.p95Ms < 150 && f.frames >= 100;
    if (!ok || errors.length) failed++;
    console.log(JSON.stringify({ world: id, ok, ...f, stealPct, tier: (await state(page)).tier, arriveMs, stallMs, errors: errors.join(" | ").slice(0, 200) || undefined }));
  } catch (e) { failed++; console.log("FAIL", id, String(e).slice(0, 300)); }
  await b.close();
}
process.exit(failed ? 1 : 0);
