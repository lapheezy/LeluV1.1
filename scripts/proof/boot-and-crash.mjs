/**
 * LÉLU — how fast she opens on an iPhone 16e profile, and proof that she senses a crash coming.
 *
 *   node scripts/proof/boot-and-crash.mjs <base-url> <out-dir> [--boot-only] [--runs 3]
 *
 * Boot: cold cache, processor slowed 4×, LTE (12 Mbps, 70 ms). "Usable" is the moment a visible message
 * box accepts text. Chromium only: WebKit has no way to slow the processor.
 * Crash: real strains are made inside the page (a blocked main thread, leaking memory, failing server
 * calls, thrown errors, a session that dies), and each must be sensed, said and survived.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const BASE = args[0] ?? "http://127.0.0.1:4173";
const OUT = path.resolve(args[1] ?? "boot-and-crash");
const RUNS = Number(args[args.indexOf("--runs") + 1]) || 3;
mkdirSync(OUT, { recursive: true });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" };
const browser = await chromium.launch({ args: ["--js-flags=--expose-gc", "--enable-precise-memory-info"] });
const result = { base: BASE, at: new Date().toISOString(), boot: [], crash: [] };

const watch = () => {
  window.__long = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch { /* not in this engine */ }
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== "hidden"; };
  const t = setInterval(() => {
    if (!window.__ui && [...document.querySelectorAll("#root button, #root textarea")].some(shown)) window.__ui = performance.now();
    const box = [...document.querySelectorAll("textarea, input[type=text], input:not([type])")].find((e) => shown(e) && !e.disabled && !e.readOnly);
    if (!window.__usable && box) window.__usable = performance.now();
    if (window.__usable) clearInterval(t);
  }, 20);
};
async function boot(warmContext) {
  const context = warmContext ?? (await browser.newContext(phone));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
  await page.addInitScript(watch);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 70, downloadThroughput: 1_500_000, uploadThroughput: 500_000 });
  await page.goto(BASE, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__usable, null, { timeout: 40_000 }).catch(() => {});
  const usableReq = await page.evaluate(() => performance.getEntriesByType("resource").length);
  await page.waitForTimeout(8000);
  const row = await page.evaluate(() => { const long = window.__long; const from = window.__usable ?? 0; return {
    fcpMs: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0), firstButtonMs: Math.round(window.__ui ?? 0), usableMs: Math.round(window.__usable ?? 0),
    blockedMs: Math.round(long.reduce((a, [, d]) => a + Math.max(0, d - 50), 0)), longestMs: Math.round(Math.max(0, ...long.map((x) => x[1]))), blockedAfterUsableMs: Math.round(long.filter(([s]) => s > from).reduce((a, [, d]) => a + Math.max(0, d - 50), 0)),
    requests: performance.getEntriesByType("resource").length, kb: Math.round(performance.getEntriesByType("resource").reduce((a, r) => a + (r.encodedBodySize || 0), 0) / 1024), fps: window.__leluRenderStats?.fps ?? null }; });
  await page.close();
  return { context, row: { ...row, requestsBeforeUsable: usableReq, errors } };
}
for (let i = 0; i < RUNS; i += 1) {
  const cold = await boot();
  result.boot.push({ kind: "cold", ...cold.row });
  const warm = await boot(cold.context);
  result.boot.push({ kind: "warm", ...warm.row });
  await cold.context.close();
  console.log("cold", JSON.stringify(cold.row), "\nwarm", JSON.stringify(warm.row));
}
const median = (kind, k) => { const v = result.boot.filter((b) => b.kind === kind).map((b) => b[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
result.median = { coldUsableMs: median("cold", "usableMs"), warmUsableMs: median("warm", "usableMs"), coldBlockedMs: median("cold", "blockedMs"), coldRequestsBeforeUsable: median("cold", "requestsBeforeUsable") };
console.log("MEDIAN", JSON.stringify(result.median));

let ok = true;
if (!args.includes("--boot-only")) {
  const check = async (name, strain, sign, { kind = null, wait = 30_000 } = {}) => {
    // No service worker in the strain contexts: a worker can answer /api/** itself,
    // which would bypass page.route and the forced server failure would never happen.
    const context = await browser.newContext({ ...phone, serviceWorkers: "block" });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__leluCrashSense, null, { timeout: 30_000 });
    await page.waitForTimeout(22_000); // the start-up grace period
    const calm = await page.evaluate(() => window.__leluCrashSense().level);
    await strain(page);
    const event = await page.waitForFunction(([s, k]) => window.__leluCrashSense().events.find((e) => (k ? e.kind === k : e.findings.some((f) => f.sign === s))), [sign, kind], { timeout: wait }).then((h) => h.jsonValue(), () => null);
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `crash-${name}.png`) });
    const alive = await page.evaluate(() => document.querySelectorAll("#root button").length > 0);
    await context.close();
    const pass = Boolean(event && alive);
    ok &&= pass;
    result.crash.push({ name, pass, calmBefore: calm, event, stillRunning: alive });
    console.log(`${pass ? "PASS" : "FAIL"} ${name}: ${event ? `${event.kind}, ${event.findings.map((f) => f.detail).join("; ")} → ${event.actions.join(", ") || "warned"}` : "not sensed"}; still running: ${alive}`);
  };
  await Promise.all([
    check("frozen-screen", (p) => p.evaluate(() => { const end = Date.now() + 5000; while (Date.now() < end); }), "freeze"),
    check("failing-server", async (p) => { await p.route("**/api/**", (r) => r.fulfill({ status: 502, body: "bad gateway" })); await p.evaluate(async () => { for (let i = 0; i < 45; i += 1) await fetch("/api/health").catch(() => {}); }); }, "calls"),
    check("burst-of-errors", (p) => p.evaluate(() => { for (let i = 0; i < 6; i += 1) setTimeout(() => { throw new Error("made on purpose"); }, i * 50); }), "errors"),
  ]);
  await check("memory-leak", (p) => p.evaluate(() => { window.__leak = []; window.__leakTimer = setInterval(() => window.__leak.push(Array.from({ length: 6_000_000 }, (_, i) => i + 0.5)), 1000); setTimeout(() => { clearInterval(window.__leakTimer); window.__leak = []; }, 45_000); }), "memory", { wait: 50_000 });

  // A session that dies in front of the person: the next one starts light.
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__leluCrashSense, null, { timeout: 30_000 });
  await page.waitForTimeout(5000);
  const key = await page.evaluate(() => Object.keys(localStorage).find((k) => k.includes("crash-sense")));
  const marker = await page.evaluate((k) => localStorage.getItem(k), key);
  await page.close(); // closes in order, so put back the mark a killed tab leaves
  const again = await context.newPage();
  await again.addInitScript(([k, v]) => { if (!sessionStorage.getItem("x")) { sessionStorage.setItem("x", "1"); localStorage.setItem(k, v); } }, [key, marker]);
  await again.goto(BASE, { waitUntil: "domcontentloaded" });
  await again.waitForFunction(() => window.__leluCrashSense, null, { timeout: 30_000 });
  const first = await again.evaluate(() => window.__leluCrashSense().events[0] ?? null);
  await again.waitForTimeout(5000);
  await again.screenshot({ path: path.join(OUT, "crash-after-killed-session.png") });
  const pass = first?.kind === "safe-start";
  ok &&= pass;
  result.crash.push({ name: "killed-session", pass, marker, event: first });
  console.log(`${pass ? "PASS" : "FAIL"} killed-session: ${JSON.stringify(first)}`);
  await context.close();
}
await browser.close();
writeFileSync(path.join(OUT, "report.json"), JSON.stringify(result, null, 1));
process.exit(ok ? 0 : 1);
