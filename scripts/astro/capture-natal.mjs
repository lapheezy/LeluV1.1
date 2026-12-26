#!/usr/bin/env node
/**
 * Proof shots of Heru's natal chart and the live rising sign for Tampa, from a clean build of main.
 *   ORIGIN=http://127.0.0.1:4173 OUT=docs/missions/zodiac-transits npx tsx scripts/astro/capture-natal.mjs
 * The page is NOT seeded with storage: the defaults must come from the app itself (Heru's birth data and
 * Tampa). Phone viewports 390x844 and 360x780, touch, software WebGL. Writes:
 *   heru-sky-rising-<w>x<h>.png   the ring and Earth with the collapsed live header (rising sign)
 *   heru-live-rising-<w>x<h>.png  the live readout opened: place, rising sign, Midheaven, transiting bodies
 *   heru-natal-<w>x<h>.png        scrolled to the natal chart: birth sky, cusps, live transits
 *   heru-numbers-<w>x<h>.json     the numbers the page showed, the stamp, and page errors
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const ORIGIN = process.env.ORIGIN || "http://127.0.0.1:4173";
const OUT = process.env.OUT || "docs/missions/zodiac-transits";
mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CACHE = join(homedir(), ".cache/ms-playwright");
const exe = process.env.CHROME || ["chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell", "chromium-1234/chrome-linux64/chrome"].map((s) => join(CACHE, s)).find(existsSync);
const VIEWS = (process.env.VIEWS || "390x844,360x780").split(",").map((v) => v.split("x").map(Number));

for (const [w, h] of VIEWS) {
  const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--headless=new", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const original = proto.getParameter;
      proto.getParameter = function (p) { return p === 0x9246 ? "Harness GPU" : original.call(this, p); };
    }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${ORIGIN}/?perf-world`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await wait(3000);
  const gate = await page.$("[data-lelu-signin-gate] button");
  if (gate) { await gate.click().catch(() => {}); await wait(1500); }
  await wait(9000);
  await page.waitForSelector("canvas", { timeout: 120000 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
  await wait(9000);

  // 1) the sky with the collapsed header (live rising sign).
  await page.screenshot({ path: join(OUT, `heru-sky-rising-${w}x${h}.png`) });

  // 2) the live readout opened, at the top: place, rising sign, Midheaven, transiting bodies.
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="zodiac-transit-dock"] button')][0]?.click());
  await wait(1200);
  await page.screenshot({ path: join(OUT, `heru-live-rising-${w}x${h}.png`) });

  // 3) open the ⋯ menu (forms/houses) and scroll the natal chart into the card's view.
  await page.click('[aria-label="Place, houses and natal chart"]').catch(() => {});
  await wait(500);
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="zodiac-natal"]');
    if (el) el.scrollIntoView({ block: "start" });
  });
  await wait(800);
  await page.screenshot({ path: join(OUT, `heru-natal-${w}x${h}.png`) });

  const readout = await page.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    sky: window.__leluSky?.() ?? null,
    dock: document.querySelector('[data-testid="zodiac-transit-dock"]')?.innerText ?? null,
    natalText: document.querySelector('[data-testid="zodiac-natal"]')?.innerText ?? null,
    stamp: [...document.querySelectorAll("*")].map((e) => e.children.length === 0 ? e.textContent : "").find((t) => /LÉLU [0-9a-f]{7}/.test(t || "")) ?? null,
  }));
  writeFileSync(join(OUT, `heru-numbers-${w}x${h}.json`), JSON.stringify({ ...readout, errors }, null, 2));
  console.log(w, h, readout.stamp, errors.length, "page errors");
  await browser.close();
}
