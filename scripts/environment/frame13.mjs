/**
 * Round 13: phone frame time for every one of the thirteen living worlds on the clean build.
 * Each world gets a fresh browser context (one switch only, like the ordinary capture), so a long chain of worlds
 * does not pile up renderers; the world is chosen by the real "+" control and its button. Six seconds of frames are
 * timed after the quality tier has been steady for three reads. 390 x 844 is a cloud browser with software
 * graphics, never an iPhone.
 *   node scripts/environment/frame13.mjs
 */
import { launch, open, choose, settled, state } from "./lib.mjs";
const ALL = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
const frames = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], t0 = performance.now(); let l = t0;
  const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { a.shift(); const over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y); ok({ n: a.length, over100: over, middle: Math.round(a[a.length >> 1]), p95: Math.round(a[Math.floor(a.length * 0.95)]), worst: Math.round(a.at(-1)) }); } };
  requestAnimationFrame(f);
}), ms);
let failed = 0;
const b = await launch();
try {
  for (const id of ALL) {
    const { context, page, errors } = await open(b, { desktop: false });
    try {
      await page.waitForTimeout(1200);
      await choose(page, id);
      let s = await settled(page, id, 80000), t0 = Date.now();
      for (let i = 0; i < 80 && !s.galaxy; i++) { await page.waitForTimeout(400); s = await state(page); }
      if (s.shown?.split("@")[0] !== id || s.form !== FORMS[id]) { failed++; console.log(`FAIL ${id} not shown ${JSON.stringify({ shown: s.shown, form: s.form })}`); continue; }
      await page.waitForTimeout(1500);
      let last = (await state(page)).tier, steady = 0;
      for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
      const f = await frames(page, 6000);
      const after = await state(page);
      if (errors.length) { failed++; console.log(`FAIL ${id} page errors ${errors.join(" | ").slice(0, 200)}`); }
      console.log(JSON.stringify({ world: id, device: "phone", frameMs: f.middle, p95Ms: f.p95, worstMs: f.worst, over100ms: f.over100, frames: f.n, tier: after.tier, stageMs: after.ms, settleMs: Date.now() - t0 }));
    } finally { await context.close().catch(() => {}); }
  }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 300)); }
await b.close();
process.exit(failed ? 1 : 0);
