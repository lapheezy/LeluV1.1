/**
 * LÉLU — COLD-START METER (Mission 45)
 *
 * Opens a served PRODUCTION build in a fresh browser profile as an iPhone
 * would, and reports when each thing a person waits for really happened.
 *
 *   node scripts/measure-cold-start.mjs <url> [--runs 3] [--net lte|slow4g|none]
 *        [--cpu 4] [--json out.json] [--label before] [--shot out.png]
 *
 * What makes it an iPhone and not merely a small window:
 *   - Safari has no requestIdleCallback, so it is removed before any script
 *     runs. Every "load it on idle" then takes the fallback a phone takes.
 *   - CPU and network are throttled through the DevTools protocol.
 * What it is NOT: Safari's engine, or an iPhone's GPU. WebGL is a software
 * rasteriser here. Compare runs of this meter with each other only.
 *
 * "usable" is proved, not inferred: text is typed into the composer through
 * real input events, and the time is when the box shows it and Send is enabled.
 */
import { createRequire } from "node:module";
import { existsSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const args = process.argv.slice(2);
const url = args[0];
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
if (!url || url.startsWith("--")) {
  console.error("usage: node scripts/measure-cold-start.mjs <url> [--runs n] [--net lte|slow4g|none] [--cpu n]");
  process.exit(2);
}
const runs = Number(opt("runs", 3));
const cpu = Number(opt("cpu", 4));
const netName = opt("net", "lte");
const NET = {
  lte: { latency: 70, downloadThroughput: (12e6 / 8), uploadThroughput: 5e6 / 8 },
  slow4g: { latency: 150, downloadThroughput: (1.6e6 / 8), uploadThroughput: 750e3 / 8 },
  none: null,
}[netName];
const settleMs = Number(opt("settle", 6000));
const limit = Number(opt("limit", 120000));

async function once(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    delete window.requestIdleCallback;
    delete window.cancelIdleCallback;
    const m = (window.__cold = { long: [], at: {} });
    const mark = (k) => { if (!(k in m.at)) m.at[k] = performance.now(); };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) m.long.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "first-contentful-paint") m.at.fcp = e.startTime; }).observe({ type: "paint", buffered: true });
    const look = () => {
      if (document.querySelector("[data-lelu-composer] textarea")) mark("composerInDom");
      if (document.querySelector("canvas")) mark("canvasInDom");
      if (!document.getElementById("lelu-boot") && document.getElementById("root")?.childElementCount) mark("bootScreenGone");
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  if (NET) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NET });
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  let requests = 0, bytes = 0, js = 0, jsBytes = 0;
  const kind = new Map();
  const finished = [];
  const t0 = Date.now();
  cdp.on("Network.requestWillBeSent", (e) => { requests += 1; kind.set(e.requestId, [e.type, e.request.url]); });
  cdp.on("Network.loadingFinished", (e) => {
    bytes += e.encodedDataLength;
    const [type, u] = kind.get(e.requestId) ?? [];
    if (type === "Script") { js += 1; jsBytes += e.encodedDataLength; }
    finished.push([Date.now() - t0, type, u, e.encodedDataLength]);
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(url, { waitUntil: "commit", timeout: limit });
  // The composer has to be THE thing a thumb would hit, then accept a letter.
  await page.waitForFunction(() => {
    const t = document.querySelector("[data-lelu-composer] textarea");
    if (!t) return false;
    const b = t.getBoundingClientRect();
    return b.width > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === t;
  }, null, { timeout: limit, polling: 50 });
  const atBox = { requests, bytes, js, jsBytes, hittable: await page.evaluate(() => performance.now()) };
  await page.evaluate(() => document.querySelector("[data-lelu-composer] textarea").focus());
  await page.keyboard.insertText("hi");
  await page.waitForFunction(() => {
    const t = document.querySelector("[data-lelu-composer] textarea");
    const s = document.querySelector('[data-lelu-composer] button[type="submit"]');
    if (t?.value === "hi" && s && !s.disabled) { window.__cold.at.usable ??= performance.now(); return true; }
    return false;
  }, null, { timeout: limit, polling: 16 });
  await page.waitForTimeout(settleMs);
  const r = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const entry = performance.getEntriesByType("resource").filter((e) => /assets\/(index|boot-)/.test(e.name));
    const { at, long } = window.__cold;
    const sum = (from, to) => long.filter(([s]) => s >= from && s < to).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
    return {
      ttfb: nav.responseStart, documentDone: nav.responseEnd,
      entryJsDownloaded: Math.max(0, ...entry.filter((e) => e.name.endsWith(".js")).map((e) => e.responseEnd)),
      ...at,
      blockedBeforeUsable: sum(0, at.usable), blockedAfterUsable: sum(at.usable, Infinity),
      longestTask: Math.max(0, ...long.map(([, d]) => d)),
      appMarks: Object.fromEntries(performance.getEntriesByType("mark").map((e) => [e.name, Math.round(e.startTime)])),
    };
  });
  if (opt("shot")) await page.screenshot({ path: opt("shot") });
  await context.close();
  return { ...r, atComposer: atBox, total: { requests, bytes, js, jsBytes }, errors, finished };
}

const executablePath = process.env.CHROME_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch({ executablePath, args: ["--enable-unsafe-swiftshader"] });
const all = [];
for (let i = 0; i < runs; i += 1) all.push(await once(browser));
await browser.close();

const median = (xs) => xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const keys = ["ttfb", "documentDone", "entryJsDownloaded", "fcp", "bootScreenGone", "composerInDom", "usable", "canvasInDom", "blockedBeforeUsable", "blockedAfterUsable", "longestTask"];
const summary = Object.fromEntries(keys.map((k) => [k, Math.round(median(all.map((r) => r[k])))]));
summary.atComposer = { requests: median(all.map((r) => r.atComposer.requests)), kB: Math.round(median(all.map((r) => r.atComposer.bytes)) / 1024) };
summary.total = { requests: median(all.map((r) => r.total.requests)), kB: Math.round(median(all.map((r) => r.total.bytes)) / 1024) };
const report = { label: opt("label", ""), url, at: new Date().toISOString(), profile: { net: netName, cpu, runs, viewport: "390x844", idleCallback: "removed (Safari)" }, median: summary, usableRuns: all.map((r) => Math.round(r.usable)), errors: [...new Set(all.flatMap((r) => r.errors))], appMarks: all[0].appMarks };
console.log(JSON.stringify(report, null, 1));
if (opt("json")) writeFileSync(opt("json"), JSON.stringify({ ...report, requests: all[0].finished }, null, 1));
