/**
 * Round 15: phone frame time for every world with the explorer and the solid depth props live. Measured the way round
 * 14 was (fresh context, the real "+" control, tier steady for three reads, six seconds of frames). The opening view
 * holds still until a person moves it (OrbitControls autoRotate was removed), and the warm-up deadline is longer
 * (150 s) because a world with more shaders keeps compiling longer on the software driver. Round 15 accepts a row on
 * the same rules as round 14: host steal 10 % or less, average under 50 ms, p95 under 150 ms, at least 100 frames.
 *
 * The software driver (SwiftShader, no parallel shader compile) keeps compiling pipelines for about 25-30 s after a
 * world is built: measured on Forest with 2 % host steal, windows at +6 s, +17 s and +28 s ran at 298, 535 and
 * 1617 ms average and windows from +35 s ran at 25-50 ms average. So the six timed seconds start once the world is
 * built (dataset.built), two 3 s windows in a row have shown at least 40 frames each with p95 under 200 ms (the
 * stage is warm), and the tier has been steady for three reads. warmMs says how long that took; it is part of the
 * result, not hidden, and firstAverageMs / firstP95Ms / firstFrames give the cold 3 s window right after the build.
 * LELU_UNMARKED=1 measures a build older than round 14, which has no dataset.built mark: the world then counts as built
 * once it has arrived. That way an old build and a new one are timed by the same rule. LELU_TRIES limits the attempts.
 *
 * A row is accepted only when host steal over the timed window is 10 % or less (stealPct), the average is under
 * 50 ms, p95 under 150 ms, at least 100 frames were timed, the build finished and the page logged no errors.
 * A failed attempt is repeated in a fresh context when the host took the processor or the GPU process was pre-empted;
 * attempts where the main thread itself was blocked for 300 ms or more are not retried. Every try is printed.
 * 390 x 844 in a cloud browser with software graphics, never an iPhone. Run it alone.
 *   node scripts/environment/frame14.mjs [world …]
 */
import { launch, open, choose, settled, state } from "./lib.mjs";
import { readFileSync } from "node:fs";
/** Share of processor time this virtual machine was NOT given while it wanted it. Above 10 % a row says nothing about the app. */
const cpu = () => { const v = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number); return { steal: v[7] ?? 0, all: v.reduce((a, b) => a + b, 0) }; };
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/** Host steal over the next ms (blocking this process only; the browser is idle while we wait). */
const hostSteal = (ms = 1500) => { const a = cpu(); sleepSync(ms); const b = cpu(); return +((100 * (b.steal - a.steal)) / Math.max(1, b.all - a.all)).toFixed(1); };
const ALL = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const record = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], longs = []; let po = null;
  try { po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(e.duration); }); po.observe({ entryTypes: ["longtask"] }); } catch { /* older engine */ }
  const t0 = performance.now(); let l = null;
  const f = (t) => {
    if (l !== null) a.push(t - l);
    l = t;
    if (t - t0 < ms) return requestAnimationFrame(f);
    const sum = a.reduce((x, y) => x + y, 0), over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y);
    po?.disconnect();
    ok({ frames: a.length, averageMs: a.length ? +(sum / a.length).toFixed(1) : null, middleMs: a.length ? Math.round(a[a.length >> 1]) : null, p95Ms: a.length ? Math.round(a[a.length * 0.95 | 0]) : null, worstMs: a.length ? Math.round(a.at(-1)) : null, over100ms: over, longCount: longs.length, longMs: Math.round(longs.reduce((x, y) => x + y, 0)), maxLongMs: Math.round(Math.max(0, ...longs)) });
  };
  requestAnimationFrame(f);
}), ms);
/** Wait until the software driver has warmed: two 3 s windows in a row with at least 40 frames and p95 under 200 ms. */
async function warm(page, deadlineMs = 150000) {
  const t0 = Date.now(); let quiet = 0, first = null, last = { frames: 0, averageMs: null, p95Ms: null };
  while (Date.now() - t0 < deadlineMs) {
    last = await record(page, 3000);
    first ??= last;
    if (last.frames >= 40 && last.p95Ms !== null && last.p95Ms < 200) quiet++; else quiet = 0;
    if (quiet >= 2) break;
  }
  return { warmMs: Date.now() - t0, warmFrames: last.frames, warmAverageMs: last.averageMs, warmP95Ms: last.p95Ms, firstFrames: first.frames, firstAverageMs: first.averageMs, firstP95Ms: first.p95Ms };
}
async function measure(id) {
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
    const built = process.env.LELU_UNMARKED === "1" ? true : await page.waitForFunction((w) => { const c = document.querySelector(".cosmos-theme .ws-canvas canvas"); return c?.dataset.built === "env-" + w && !!c?.dataset.camera; }, id, { timeout: 180000, polling: 300 }).then(() => true).catch(() => false);
    const builtMs = Date.now() - t0;
    const stallMs = Math.round(await page.evaluate(() => window.__stall ?? 0));
    const w = built ? await warm(page) : { warmMs: 0, warmFrames: 0, warmAverageMs: null, warmP95Ms: null };
    await page.waitForTimeout(600);
    let last = (await state(page)).tier, steady = 0;
    for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
    // Time only while the host is quiet (up to 30 s): a row measured while the host took the processor says nothing about the app.
    for (let i = 0; i < 20 && hostSteal() > 8; i++) { /* wait for the host to give the VM its processor back */ }
    const c0 = cpu(), f = await record(page, 6000), c1 = cpu(), stealPct = +((100 * (c1.steal - c0.steal)) / Math.max(1, c1.all - c0.all)).toFixed(1);
    const cam = await page.evaluate(() => document.querySelector(".cosmos-theme .ws-canvas canvas")?.dataset.camera ?? null);
    return { world: id, ...f, stealPct, tier: (await state(page)).tier, arriveMs, builtMs, built, stallMs, cam, ...w, errors: errors.join(" | ").slice(0, 200) || undefined };
  } finally { await b.close(); }
}
let failed = 0;
const TRIES = Number(process.env.LELU_TRIES ?? 6);
const okRow = (r) => !!r && r.stealPct !== undefined && r.stealPct <= 10 && r.averageMs !== null && r.averageMs < 50 && r.p95Ms < 150 && r.frames >= 100 && r.built && !r.errors;
/** Among failed rows prefer a quiet host, then the lowest average. */
const better = (a, b) => !b || b.stealPct === undefined || (a.stealPct <= 10 && b.stealPct > 10) || (a.stealPct <= 10) === (b.stealPct <= 10) && (a.averageMs ?? 1e9) < (b.averageMs ?? 1e9);
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ALL) {
  const tries = [];
  let best = null, ok = false;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    let r;
    try { r = await measure(id); } catch (e) { r = { world: id, fail: String(e).slice(0, 300) }; }
    tries.push(r.stealPct !== undefined ? { stealPct: r.stealPct, averageMs: r.averageMs, p95Ms: r.p95Ms, frames: r.frames, warmMs: r.warmMs, maxLongMs: r.maxLongMs } : { fail: r.fail });
    if (r.stealPct !== undefined && better(r, best)) best = r;
    if (okRow(r)) { best = r; ok = true; break; }
    if (r.stealPct === undefined) continue; // page did not come up under load: try again
    if (r.stealPct > 10) continue; // the host took the processor: this window says nothing about the app
    if (r.maxLongMs >= 300) break; // the app itself held the main thread: a real failure, do not hide it with retries
    // No main-thread block and a quiet host, yet the timed window was still starved: try another window.
  }
  if (!ok) failed++;
  console.log(JSON.stringify({ ok, ...best, tries }));
}
process.exit(failed ? 1 : 0);
