/**
 * Total JavaScript downloaded in the first 5 s after first UI (round 3 metric).
 * node scripts/speed/first5s.mjs [--url http://localhost:3000/] [--size 390x844] [--out file.json]
 * Same phone profile as phone-measure.mjs: DPR 3, mobile, CPU 4x slower, 1.6 Mbps / 150 ms RTT, cold cache.
 * Counts each JS resource once by its responseEnd time relative to the moment #lelu-boot is replaced.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const URL0 = arg("url", "http://localhost:3000/");
const [W, H] = arg("size", "390x844").split("x").map(Number);
const out = arg("out", "");
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--js-flags=--expose-gc"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" });
await ctx.addInitScript(() => {
  window.__m = { boot: 0, bootPerf: 0, errors: [] };
  window.addEventListener("error", (e) => window.__m.errors.push(String(e.message)));
  const t = setInterval(() => {
    if (!document.getElementById("lelu-boot") && document.getElementById("root")?.children.length) {
      window.__m.boot = Math.round(performance.now());
      window.__m.bootPerf = performance.now();
      clearInterval(t);
    }
  }, 16);
});
const page = await ctx.newPage();
const c = await ctx.newCDPSession(page);
await c.send("Network.enable");
await c.send("Network.clearBrowserCache");
await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await c.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
const t0 = Date.now();
await page.goto(URL0, { waitUntil: "commit" });
await page.waitForFunction(() => window.__m && window.__m.boot > 0, null, { timeout: 120000 });
const wallToFirstUiMs = Date.now() - t0;
await c.send("Runtime.enable");
await page.waitForTimeout(5000 + 400); // 5 s after boot + settle for resource timing entries
const heap5s = await c.send("Runtime.getHeapUsage").then((h) => Math.round(h.usedSize / 1048576));
const result = await page.evaluate(({ wallToFirstUiMs }) => {
  const m = window.__m;
  const boot = m.bootPerf;
  const js = performance.getEntriesByType("resource")
    .filter((r) => /\.js(\?|$)/.test(r.name))
    .map((r) => ({ name: r.name.split("/").pop().split("?")[0], start: Math.round(r.startTime), end: Math.round(r.responseEnd), decodedKB: +(r.decodedBodySize / 1024).toFixed(1), encodedKB: +(r.encodedBodySize / 1024).toFixed(1) }));
  const within = (from, to) => js.filter((r) => r.end > from && r.end <= to);
  const sum = (list) => Math.round(list.reduce((s, r) => s + r.decodedKB, 0));
  const critical = within(0, boot);
  const post5 = within(boot, boot + 5000);
  const buckets = [[0, 1000], [1000, 2000], [2000, 5000], [5000, 10000]].map(([a, b]) => {
    const list = within(boot + a, boot + b);
    return { afterBootMs: a + "-" + b, requests: list.length, decodedKB: sum(list) };
  });
  const atBoot = js.filter((r) => r.end <= boot);
  return {
    viewport: window.innerWidth + "x" + window.innerHeight,
    wallToFirstUiMs,
    bootUiMs: m.boot,
    criticalJs: { requests: atBoot.length, decodedKB: sum(atBoot) },
    first5sJs: { requests: post5.length, decodedKB: sum(post5) },
    totalBy5s: { requests: atBoot.length + post5.length, decodedKB: sum(atBoot) + sum(post5) },
    buckets,
    heavyBy5s: [...atBoot, ...post5].sort((a, b) => b.decodedKB - a.decodedKB).slice(0, 8).map((r) => r.name + ":" + r.decodedKB + "KB"),
    allBy5s: [...atBoot, ...post5].sort((a, b) => a.name.localeCompare(b.name)).map((r) => r.name + ":" + r.decodedKB),
    errors: m.errors.slice(0, 3),
  };
}, { wallToFirstUiMs });
result.heapAt5sMB = heap5s;
console.log(JSON.stringify(result, null, 1));
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
await browser.close();
