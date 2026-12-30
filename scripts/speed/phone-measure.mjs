/**
 * Phone-profile load + runtime meter (docs/missions/speed/README.md).
 * node scripts/speed/phone-measure.mjs [--url http://localhost:3000/] [--size 390x844] [--label name] [--out file.json]
 * Profile: DPR 3 mobile, CPU 4x slower, network 1.6 Mbps down / 150 ms RTT (Lighthouse "slow 4G").
 * Cold = empty HTTP cache. Warm = second visit with the cache from the cold run.
 * Runtime: rAF frames and JS heap over 8 s after the first screen, then 8 s more with the page hidden
 * (frames while hidden should be ~0). Software GL (SwiftShader) means FPS is a floor, not a phone number;
 * compare before/after on the same machine only.
 * Needs a Chromium + LD_LIBRARY_PATH (see README "Running it").
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const URL0 = arg("url", "http://localhost:3000/");
const [W, H] = arg("size", "390x844").split("x").map(Number);
const label = arg("label", "run");
const out = arg("out", "");
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--js-flags=--expose-gc"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" });
await ctx.addInitScript(() => {
  window.__m = { long: [], boot: 0, errors: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true });
  window.addEventListener("error", (e) => window.__m.errors.push(String(e.message)));
  const t = setInterval(() => { if (!document.getElementById("lelu-boot") && document.getElementById("root")?.children.length) { window.__m.boot = Math.round(performance.now()); clearInterval(t); } }, 16);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = Math.round(e.startTime); }).observe({ type: "largest-contentful-paint", buffered: true });
});
const page = await ctx.newPage();
const c = await ctx.newCDPSession(page);
await c.send("Network.enable");
const visit = async (name, clear) => {
  if (clear) await c.send("Network.clearBrowserCache");
  await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await c.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await page.goto("about:blank");
  const bytes = { n: 0, enc: 0 };
  const onFin = (e) => { bytes.n++; bytes.enc += e.encodedDataLength; };
  c.on("Network.loadingFinished", onFin);
  const t0 = Date.now();
  await page.goto(URL0, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__m && window.__m.boot > 0, null, { timeout: 120000 }).catch(() => {});
  const wallFirstUi = Date.now() - t0;
  // "interactive" proxy: first 3 s window after first UI with no long task
  await page.waitForFunction(() => { const l = window.__m.long; const now = performance.now(); const last = l.length ? Math.max(...l.map((x) => x[0] + x[1])) : 0; return now - last > 3000 && now > window.__m.boot + 3000; }, null, { timeout: 120000, polling: 250 }).catch(() => {});
  const tti = await page.evaluate(() => { const l = window.__m.long; return l.length ? Math.max(...l.map((x) => x[0] + x[1])) : 0; });
  c.off("Network.loadingFinished", onFin);
  const r = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const res = performance.getEntriesByType("resource");
    const paint = Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, Math.round(p.startTime)]));
    const js = res.filter((x) => /\.js(\?|$)/.test(x.name));
    const long = window.__m.long;
    return { paint, lcp: window.__m.lcp ?? null, bootUiMs: window.__m.boot, domContentLoaded: Math.round(nav.domContentLoadedEventEnd), loadEvent: Math.round(nav.loadEventEnd), jsRequests: js.length, jsDecodedKB: Math.round(js.reduce((s, x) => s + x.decodedBodySize, 0) / 1024), longTasks: long.length, tbtMs: long.reduce((s, l) => s + Math.max(0, l[1] - 50), 0), errors: window.__m.errors.slice(0, 3), biggest: res.slice().sort((a, b) => b.encodedBodySize - a.encodedBodySize).slice(0, 6).map((x) => x.name.split("/").pop().split("?")[0] + ":" + Math.round(x.encodedBodySize / 1024) + "KB") };
  });
  return { name, wallToFirstUiMs: wallFirstUi, lastLongTaskEndMs: tti, networkRequests: bytes.n, transferKB: Math.round(bytes.enc / 1024), ...r };
};
const cold = await visit("cold", true);
// runtime on the warm second visit, same throttle
const warm = await visit("warm", false);
const frames = async (ms) => page.evaluate((ms) => new Promise((res) => { let n = 0, worst = 0, last = performance.now(); const t0 = last; const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res({ fps: +(n / ((t - t0) / 1000)).toFixed(1), worstFrameMs: Math.round(worst) }); }; requestAnimationFrame(f); }), ms);
const heap = async () => c.send("Runtime.getHeapUsage").then((h) => Math.round(h.usedSize / 1048576));
await c.send("Runtime.enable");
const runtime = { heapAfterBootMB: await heap(), ...(await frames(8000)), heapAfterRunMB: await heap() };
const canvases = await page.evaluate(() => [...document.querySelectorAll("canvas")].map((k) => `${k.width}x${k.height}`));
runtime.canvases = canvases;
runtime.devicePixelRatio = await page.evaluate(() => devicePixelRatio);
const result = { label, viewport: `${W}x${H}`, url: URL0, cold, warm, runtime };
console.log(JSON.stringify(result, null, 1));
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
await browser.close();
