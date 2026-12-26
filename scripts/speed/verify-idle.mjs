/**
 * Round 3 behaviour proof on the production build (390x844).
 * node scripts/speed/verify-idle.mjs [--url http://localhost:3000/] [--out file.json]
 * Proves: a send that arrives before the idle brain is up is accepted, waits for
 * the brain, and is answered; voice starts; 3 canvases; a tap on the core opens
 * the Cosmos (Chat Universe); no page errors.
 * The brain chunks are delayed by 2.5 s in this run so a send right after first
 * paint really arrives before the brain is ready (same pages, same code).
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg("url", "http://localhost:3000/");
const outfile = arg("out", "");
const browser = await chromium.launch({
  args: [
    "--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
  ],
});
const mkContext = async (withMic = false) => browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  ...(withMic ? { permissions: ["microphone"] } : {}),
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
});
const initScript = () => {
  window.__m = { boot: 0, bootWall: 0, errors: [], unhandled: [] };
  window.addEventListener("error", (e) => window.__m.errors.push(String(e.message)));
  window.addEventListener("unhandledrejection", (e) => window.__m.unhandled.push(String(e.reason).slice(0, 200)));
  const t = setInterval(() => {
    if (!document.getElementById("lelu-boot") && document.getElementById("root")?.children.length) {
      window.__m.boot = Math.round(performance.now());
      window.__m.bootWall = Date.now();
      clearInterval(t);
    }
  }, 16);
};
const result = {};

/* ---- 1. send right after first paint, brain chunk delayed ---- */
const ctx = await mkContext(true);
await ctx.addInitScript(initScript);
const page = await ctx.newPage();
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 160)));
const brainRequests = [];
await ctx.route(/\/assets\/(AIService|Orchestrator|ProactiveCore|CognitiveLoop)-[^/]+\.js$/, async (route) => {
  const start = Date.now();
  await new Promise((r) => setTimeout(r, 2500));
  brainRequests.push({ file: route.request().url().split("/").pop(), start, end: Date.now() });
  await route.continue();
});
await page.goto(url, { waitUntil: "commit" });
await page.waitForFunction(() => window.__m && window.__m.boot > 0, null, { timeout: 60000 });
const bootWall = await page.evaluate(() => window.__m.bootWall);
const box = page.locator('textarea[aria-label="Message LÉLU"]').first();
await box.waitFor({ state: "visible", timeout: 15000 });
const prompt = "speed check " + Math.random().toString(36).slice(2, 6);
const tSend = Date.now();
const sendMsAfterBoot = tSend - bootWall;
await box.fill(prompt);
await page.locator('[aria-label="Send to LÉLU"]').first().click();
const cleared = (await box.inputValue().catch(() => "")) === "";
let reply = null;
try {
  await page.waitForFunction(() => {
    const el = document.querySelector(".ccx-her");
    return el && el.textContent && el.textContent.trim().length > 0;
  }, null, { timeout: 60000, polling: 250 });
  reply = await page.evaluate(() => document.querySelector(".ccx-her")?.textContent?.trim().slice(0, 300) ?? null);
} catch { reply = null; }
const brainBeforeSend = brainRequests.filter((r) => r.end < tSend).length;
const brainReqStartAfterSend = brainRequests.filter((r) => r.start >= tSend - 50).length;
result.send = {
  prompt, sendMsAfterBoot, accepted: cleared, cleared, reply,
  replyMsAfterSend: Date.now() - tSend,
  brainRequests: brainRequests.map((r) => ({ file: r.file, startedMsAfterSend: r.start - tSend, finishedMsAfterSend: r.end - tSend })),
  brainReadyBeforeSend: brainBeforeSend > 0,
  brainRequestedAtSend: brainReqStartAfterSend > 0,
};

/* ---- 2. three canvases ---- */
result.canvases = await page.evaluate(() => [...document.querySelectorAll("canvas")].map((k) => `${k.width}x${k.height}`));

/* ---- 3. voice starts from the first-screen mic control ---- */
const mic = page.locator('[aria-label="Talk to LÉLU (cosmos-core)"]').first();
let voice = { clicked: false };
if (await mic.count()) {
  await mic.click();
  try {
    await page.waitForFunction(() => {
      const v = window.__leluVoice;
      const label = document.querySelector('[aria-label^="Stop listening (cosmos-core)"]');
      return Boolean(label || (v && v.active));
    }, null, { timeout: 15000, polling: 150 });
  } catch {}
  voice = await page.evaluate(() => ({
    clicked: true,
    label: document.querySelector('[aria-label*="cosmos-core"]')?.getAttribute("aria-label") ?? null,
    published: window.__leluVoice ? {
      phase: window.__leluVoice.phase,
      active: window.__leluVoice.active,
      micStreamActive: window.__leluVoice.diagnostics?.micStreamActive ?? null,
    } : null,
  }));
  const stop = page.locator('[aria-label^="Stop listening (cosmos-core)"]').first();
  if (await stop.count()) await stop.click().catch(() => {});
}
result.voice = voice;
result.errorsPage1 = { pageErrors, windowErrors: await page.evaluate(() => window.__m.errors.slice(0, 5)), unhandled: await page.evaluate(() => window.__m.unhandled.slice(0, 5)) };
await ctx.close();

/* ---- 4. core tap opens the Cosmos (Chat Universe), fresh page ---- */
const ctx2 = await mkContext();
await ctx2.addInitScript(initScript);
const page2 = await ctx2.newPage();
const pageErrors2 = [];
page2.on("pageerror", (e) => pageErrors2.push(String(e.message).slice(0, 160)));
await page2.goto(url, { waitUntil: "load" });
await page2.waitForTimeout(9000);
const before = await page2.evaluate(() => ({
  universe: document.documentElement.dataset.leluUniverse ?? null,
  canvases: document.querySelectorAll("canvas").length,
  atCore: (() => { const el = document.elementFromPoint(195, Math.round(844 * 0.42)); return el ? el.tagName : null; })(),
}));
await page2.touchscreen.tap(195, Math.round(844 * 0.42));
await page2.waitForTimeout(1800);
const after = await page2.evaluate(() => ({
  universe: document.documentElement.dataset.leluUniverse ?? null,
  chatCards: document.querySelectorAll(".lcu-card").length,
  newChatControl: !!document.querySelector('[aria-label="Close Chat Universe"]'),
  ccxHidden: document.querySelector("[data-core-chat]")?.getAttribute("data-hidden") !== null,
}));
result.coreTap = { before, after };
result.errorsPage2 = { pageErrors: pageErrors2, windowErrors: await page2.evaluate(() => window.__m.errors.slice(0, 5)), unhandled: await page2.evaluate(() => window.__m.unhandled.slice(0, 5)) };
await ctx2.close();
console.log(JSON.stringify(result, null, 1));
if (outfile) writeFileSync(outfile, JSON.stringify(result, null, 1));
await browser.close();
