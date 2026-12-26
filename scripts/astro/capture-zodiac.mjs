#!/usr/bin/env node
/**
 * Proof shots of the zodiac sky. Run against a served build:
 *   ORIGIN=http://127.0.0.1:4173 OUT=docs/missions/zodiac-transits npx tsx scripts/astro/capture-zodiac.mjs
 * Phone viewports 390x844 and 360x780, touch, software WebGL. The test observer place is passed on the URL
 * of the page via localStorage and is labelled TEST in the readout — it is not anyone's real place.
 * Writes <OUT>/zodiac-sky-<w>x<h>.png (readout collapsed), zodiac-readout-<w>x<h>.png (expanded) and
 * zodiac-birth-form-<w>x<h>.png (the empty birth-data form) and zodiac-numbers-<w>x<h>.json (the numbers the page showed).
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
const exe = process.env.CHROME || ["chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell"].map((s) => join(CACHE, s)).find(existsSync);
const OBSERVER = JSON.parse(process.env.OBSERVER || '{"label":"TEST place: Greenwich","latitude":51.4779,"longitude":0,"source":"entered"}');
const NATAL = process.env.NATAL ? JSON.parse(process.env.NATAL) : null;
const VIEWS = (process.env.VIEWS || "390x844,360x780").split(",").map((v) => v.split("x").map(Number));


for (const [w, h] of VIEWS) {
  const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--headless=new", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  // Software WebGL (SwiftShader) is detected and the scene throttled; report a phone-class renderer name so
  // the app draws the Cosmos exactly as it does on a real phone. Rendering is still software.
  await ctx.addInitScript(() => {
    for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
      const original = proto.getParameter;
      proto.getParameter = function (p) { return p === 0x9246 ? "Harness GPU" : original.call(this, p); };
    }
  });
  await ctx.addInitScript(({ obs, nat }) => {
    localStorage.setItem("lelu.observer.v1", JSON.stringify(obs));
    if (nat) localStorage.setItem("lelu.natal.v1", JSON.stringify(nat));
  }, { obs: OBSERVER, nat: NATAL });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${ORIGIN}/?perf-world`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await wait(3000);
  const gate = await page.$("[data-lelu-signin-gate] button");
  if (gate) { await gate.click().catch(() => {}); await wait(1500); }
  await wait(9000);
  // The same event LÉLU and the Cosmos map's "✦ Zodiac" button use: the dock claims the camera and flies to the zodiac.
  await page.waitForSelector("canvas", { timeout: 120000 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
  await wait(9000);
  // 1) the sky with the readout collapsed to its header (rising sign), 2) the readout expanded.
  await page.screenshot({ path: join(OUT, `zodiac-sky-${w}x${h}.png`) });
  const head = await page.$('[data-testid="zodiac-transit-dock"] button');
  if (head) { await head.click().catch(() => {}); await wait(900); }
  await page.screenshot({ path: join(OUT, `zodiac-readout-${w}x${h}.png`) });
  // 3) the birth-data form, empty: this is where Heru enters his birth date, time and place. Nothing is pre-filled.
  await page.click('[aria-label="Place, houses and natal chart"]').catch(() => {});
  await wait(500);
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="zodiac-transit-dock"] button')].find((b) => /birth data/i.test(b.textContent || ""))?.click());
  await wait(900);
  await page.evaluate(() => document.querySelector('[data-testid="zodiac-birth-form"]')?.scrollIntoView({ block: "center" }));
  await wait(400);
  await page.screenshot({ path: join(OUT, `zodiac-birth-form-${w}x${h}.png`) });
  const readout = await page.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    sky: window.__leluSky?.() ?? null,
    dock: document.querySelector('[data-testid="zodiac-transit-dock"]')?.innerText ?? null,
    stamp: [...document.querySelectorAll("*")].map((e) => e.children.length === 0 ? e.textContent : "").find((t) => /LÉLU [0-9a-f]{7}/.test(t || "")) ?? null,
  }));
  writeFileSync(join(OUT, `zodiac-numbers-${w}x${h}.json`), JSON.stringify({ ...readout, errors }, null, 2));
  console.log(w, h, readout.stamp, errors.length, "page errors");
  await browser.close();
}
