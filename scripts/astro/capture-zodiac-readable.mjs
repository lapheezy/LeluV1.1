#!/usr/bin/env node
/**
 * Proof shots of the readable zodiac: wheel with sign names next to every symbol, the airy live
 * readout, the natal chart, and the house/transit detail opened by its button.
 *   ORIGIN=http://127.0.0.1:4173 OUT=docs/missions/zodiac-transits npx tsx scripts/astro/capture-zodiac-readable.mjs
 * Phone viewports 390x844 and 360x780, touch, software WebGL. No storage is seeded: Heru's chart and
 * Tampa come from the app's own defaults. Writes:
 *   zodiac-readable-wheel-<w>x<h>.png   collapsed header, the whole wheel with sign names
 *   zodiac-readable-live-<w>x<h>.png    live sky opened at the top: place, rising, Midheaven, planets now
 *   zodiac-readable-natal-<w>x<h>.png   natal chart: birth data, birth rising, birth sky
 *   zodiac-readable-detail-<w>x<h>.png  house cusps and live transits, opened with the button
 *   zodiac-readable-transits-<w>x<h>.png  the live transits to natal (scrolled into view)
 *   zodiac-readable-numbers-<w>x<h>.json stamp, numbers, label spacing and box clearances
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
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const GLYPHS = ["☉", "☽", "☿", "♀", "♂", "♃", "♄", "♅", "♆", "♇"];
const ANGLES = ["ASC", "MC", "DSC", "IC"];

async function wheelState(page, signs) {
  return page.evaluate((signs) => {
    const leaf = [...document.querySelectorAll("span, div")].filter((e) => e.children.length === 0);
    const rows = [];
    for (const name of signs) {
      const hit = leaf.find((e) => (e.textContent || "").trim() === name && e.getBoundingClientRect().width > 0);
      if (!hit) continue;
      const row = hit.parentElement;
      const r = row.getBoundingClientRect();
      rows.push({ name, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom });
    }
    const sane = rows.length === 12 && rows.every((r) => r.w > 24 && r.w < 110 && r.h > 14 && r.h < 44);
    const inside = rows.every((r) => r.x >= 0 && r.y >= 100 && r.right <= innerWidth && r.bottom <= innerHeight - 170);
    const dock = !!document.querySelector('[data-testid="zodiac-transit-dock"]');
    return { count: rows.length, sane, inside, dock };
  }, signs);
}
async function clearToasts(page) {
  const buttons = await page.$$('button:has-text("Clear all")');
  for (const b of buttons) await b.click().catch(() => {});
}
async function hasToasts(page) {
  return page.evaluate(() => [...document.querySelectorAll("[data-lelu-notifications]")].some((e) => e.getBoundingClientRect().height > 0));
}
async function shotClean(page, path) {
  for (let i = 0; i < 6; i++) {
    await clearToasts(page);
    await wait(300);
    if (!(await hasToasts(page))) {
      await page.screenshot({ path });
      if (!(await hasToasts(page))) return;
    }
  }
  await page.screenshot({ path });
}
async function ensureView(page) {
  for (let i = 0; i < 14; i++) {
    const st = await wheelState(page, SIGNS);
    if (st.dock && st.sane && st.inside) return;
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
    await wait(2600);
  }
}
async function openZodiac(page) {
  await page.waitForSelector("canvas", { timeout: 120000 });
  for (let i = 0; i < 20; i++) {
    const st = await wheelState(page, SIGNS);
    if (st.dock && st.sane && st.inside) return;
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
    await wait(2600);
  }
}
async function ensureDock(page) {
  if (await page.$('[data-testid="zodiac-transit-dock"]')) return;
  await ensureView(page);
}
async function ensureExpanded(page) {
  for (let i = 0; i < 4; i++) {
    await ensureDock(page);
    if (await page.$('[data-testid="zodiac-natal"]')) return;
    await page.evaluate(() => document.querySelector('[data-testid="zodiac-transit-dock"] button')?.click());
    await wait(450);
  }
}
async function scrollCardTo(page, selector) {
  await page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return;
    const scroller = el.closest('[data-testid="zodiac-transit-dock"] > div');
    if (!scroller) return;
    scroller.scrollTop += el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8;
  }, selector);
  await wait(350);
}
async function ensureDetailOpen(page) {
  const has = await page.$('[data-testid="zodiac-natal-houses"]');
  if (has) return;
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="zodiac-transit-dock"] button')].find((b) => /house cusps and transits/i.test(b.textContent || ""))?.click());
  await wait(450);
}
async function boxCheck(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('[data-testid="zodiac-transit-dock"]')?.getBoundingClientRect();
    const pill = document.querySelector("[data-workspace-pill]")?.getBoundingClientRect();
    const composer = document.querySelector("[data-lelu-composer]")?.getBoundingClientRect();
    const scroller = document.querySelector('[data-testid="zodiac-transit-dock"] > div');
    const clipped = scroller ? [...scroller.querySelectorAll("div, span, b")].filter((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent || "").trim()) : [];
    return {
      dock: dock ? { top: Math.round(dock.top), bottom: Math.round(dock.bottom) } : null,
      pillTop: pill ? Math.round(pill.top) : null,
      composerTop: composer ? Math.round(composer.top) : null,
      clipped,
    };
  });
}
async function wheelCheck(page, signs, glyphs, angles) {
  return page.evaluate(({ signs, glyphs, angles }) => {
    const leaf = [...document.querySelectorAll("div, span")].filter((e) => e.children.length === 0 && e.getBoundingClientRect().width > 0);
    const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
    const labels = [];
    for (const name of signs) {
      const hit = leaf.find((e) => (e.textContent || "").trim() === name);
      if (!hit) continue;
      const row = hit.parentElement;
      labels.push({ kind: "sign", label: row.textContent.replace(/\s+/g, " ").trim(), ...rect(row), clipped: row.scrollWidth > row.clientWidth + 1 });
    }
    for (const g of glyphs) {
      const hit = leaf.find((e) => (e.textContent || "").trim() === g);
      if (hit) labels.push({ kind: "body", label: g, ...rect(hit) });
    }
    for (const a of angles) {
      const hit = leaf.find((e) => (e.textContent || "").trim() === a);
      if (hit) labels.push({ kind: "angle", label: a, ...rect(hit) });
    }
    const overlaps = [];
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i], b = labels[j];
      const ix = Math.min(a.right, b.right) - Math.max(a.x, b.x);
      const iy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
      if (ix > 1 && iy > 1) overlaps.push([a.label, b.label, Math.round(ix), Math.round(iy)]);
    }
    const signLabels = labels.filter((l) => l.kind === "sign");
    const signOverlaps = overlaps.filter(([a, b]) => signLabels.some((s) => s.label === a) && signLabels.some((s) => s.label === b));
    const inView = signLabels.every((p) => p.x >= 0 && p.y >= 0 && p.right <= innerWidth && p.bottom <= innerHeight);
    return { signs: signLabels, signCount: signLabels.length, signOverlaps, overlaps, inView, clipped: signLabels.filter((p) => p.clipped).map((p) => p.label) };
  }, { signs, glyphs, angles });
}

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
  await wait(6000);
  await openZodiac(page);

  // 1) the wheel with the collapsed header.
  await ensureView(page);
  const wheel = await wheelCheck(page, SIGNS, GLYPHS, ANGLES);
  const wheelBox = await boxCheck(page);
  await shotClean(page, join(OUT, `zodiac-readable-wheel-${w}x${h}.png`));

  // 2) the live readout opened at the top.
  await ensureView(page);
  await ensureExpanded(page);
  const live = await boxCheck(page);
  await shotClean(page, join(OUT, `zodiac-readable-live-${w}x${h}.png`));

  // 3) natal chart top.
  await ensureView(page);
  await ensureExpanded(page);
  await scrollCardTo(page, '[data-testid="zodiac-natal"]');
  const natal = await boxCheck(page);
  await shotClean(page, join(OUT, `zodiac-readable-natal-${w}x${h}.png`));

  // 4) houses and transits opened by their button.
  await ensureView(page);
  await ensureExpanded(page);
  await ensureDetailOpen(page);
  await scrollCardTo(page, '[data-testid="zodiac-natal-houses"]');
  const detail = await boxCheck(page);
  const detailCounts = await page.evaluate(() => ({
    houses: document.querySelectorAll('[data-testid="zodiac-natal-houses"] > div').length,
    transits: document.querySelectorAll('[data-testid="zodiac-transits"] > div').length,
  }));
  await shotClean(page, join(OUT, `zodiac-readable-detail-${w}x${h}.png`));

  // 5) the live transits to natal, scrolled into view.
  await ensureView(page);
  await ensureExpanded(page);
  await ensureDetailOpen(page);
  await scrollCardTo(page, '[data-testid="zodiac-transits"]');
  const transits = await boxCheck(page);
  await shotClean(page, join(OUT, `zodiac-readable-transits-${w}x${h}.png`));

  const readout = await page.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    sky: window.__leluSky?.() ?? null,
    dockText: document.querySelector('[data-testid="zodiac-transit-dock"]')?.innerText ?? null,
    stamp: [...document.querySelectorAll("*")].map((e) => e.children.length === 0 ? e.textContent : "").find((t) => /LÉLU [0-9a-f]{7}/.test(t || "")) ?? null,
  }));
  writeFileSync(join(OUT, `zodiac-readable-numbers-${w}x${h}.json`), JSON.stringify({ ...readout, wheel, wheelBox, live, natal, detail, detailCounts, transits, errors }, null, 2));
  console.log(w, h, readout.stamp, errors.length, "page errors", "signs", wheel.signCount, "sign overlaps", wheel.signOverlaps.length, "all label overlaps", wheel.overlaps.length, "live clipped", live.clipped.length, "dock bottom", live.dock?.bottom, "pill top", live.pillTop);
  await browser.close();
}
