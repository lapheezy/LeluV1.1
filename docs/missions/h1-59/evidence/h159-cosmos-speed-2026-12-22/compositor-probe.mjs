/** Find what costs compositor frames at 1024x659: toggle CSS effects and canvases, measure rAF fps. */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const TAG = process.argv[2] ?? "before";
const BASE = "http://127.0.0.1:4173/";
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 659 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
async function fps(ms = 2500) {
  return page.evaluate(async (ms) => {
    const t0 = performance.now(); let n = 0, run = true;
    const tick = () => { n++; if (run) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    await new Promise((r) => setTimeout(r, ms));
    run = false;
    return +(n / ((performance.now() - t0) / 1000)).toFixed(1);
  }, ms);
}
const out = { baseline: await fps() };
out.counts = await page.evaluate(() => ({
  fixed: [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).position === "fixed").length,
  backdrop: [...document.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== "none") || (s.webkitBackdropFilter && s.webkitBackdropFilter !== "none"); }).length,
  filters: [...document.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return s.filter && s.filter !== "none"; }).slice(0, 8).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}:${getComputedStyle(e).filter.slice(0, 40)}`),
  blurred: [...document.querySelectorAll("*")].filter((e) => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== "none"); }).slice(0, 8).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}:${getComputedStyle(e).backdropFilter.slice(0, 40)}`),
  animated: document.getAnimations ? document.getAnimations().length : null,
  canvases: [...document.querySelectorAll("canvas")].map((c) => `${c.width}x${c.height} ${c.className}`),
}));
await page.addStyleTag({ content: `*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }` });
await page.waitForTimeout(400);
out.noBackdrop = await fps();
await page.addStyleTag({ content: `*, *::before, *::after { filter: none !important; box-shadow: none !important; text-shadow: none !important; }` });
await page.waitForTimeout(400);
out.noFilterShadow = await fps();
await page.addStyleTag({ content: `*, *::before, *::after { animation: none !important; transition: none !important; }` });
await page.waitForTimeout(400);
out.noAnimation = await fps();
await page.evaluate(() => document.querySelectorAll("canvas").forEach((c) => (c.style.display = "none")));
await page.waitForTimeout(400);
out.noCanvas = await fps();
await page.evaluate(() => { const s = document.createElement("style"); s.textContent = `body * { visibility: hidden }`; document.head.appendChild(s); });
await page.waitForTimeout(400);
out.hiddenAll = await fps();
writeFileSync(`docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22/compositor-${TAG}.json`, JSON.stringify({ tag: TAG, at: new Date().toISOString(), ...out }, null, 2));
console.log(JSON.stringify({ tag: TAG, baseline: out.baseline, noBackdrop: out.noBackdrop, noCanvas: out.noCanvas, backdrop: out.counts.backdrop, animated: out.counts.animated, filters: out.counts.filters }, null, 1));
await browser.close();
