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
 *   zodiac-readable-numbers-<w>x<h>.json stamp, numbers, label spacing, box clearances, and shot
 *   measurements: cap height of each sign name in ink pixels, wheel pixels under each label box
 *   (from a second shot with the sign labels hidden), spacing around the ring
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
    const rows = [];
    for (const name of signs) {
      const row = document.querySelector(`[data-zodiac-sign="${name}"]`);
      if (!row) continue;
      const r = row.getBoundingClientRect();
      rows.push({ name, x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom });
    }
    const sane = rows.length === 12 && rows.every((r) => r.w > 24 && r.w < 110 && r.h > 24 && r.h < 36);
    const inside = rows.every((r) => r.x >= 0 && r.y >= 60 && r.right <= innerWidth && r.bottom <= innerHeight - 130);
    const tab = document.querySelector("[data-spatial-nav-tab]")?.getBoundingClientRect();
    const hitTab = tab ? rows.some((r) => Math.min(r.right, tab.right) - Math.max(r.x, tab.left) > 1 && Math.min(r.bottom, tab.bottom) - Math.max(r.y, tab.top) > 1) : false;
    const dock = !!document.querySelector('[data-testid="zodiac-transit-dock"]');
    return { count: rows.length, sane, inside, dock, hitTab };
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
    if (st.dock && st.sane && st.inside && !st.hitTab) return;
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
    await wait(2600);
  }
}
async function openZodiac(page) {
  await page.waitForSelector("canvas", { timeout: 120000 });
  for (let i = 0; i < 20; i++) {
    const st = await wheelState(page, SIGNS);
    if (st.dock && st.sane && st.inside && !st.hitTab) return;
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
    const signLabels = [];
    for (const name of signs) {
      const row = document.querySelector(`[data-zodiac-sign="${name}"]`);
      if (!row) continue;
      const glyph = document.querySelector(`[data-zodiac-glyph="${name}"]`);
      const nm = document.querySelector(`[data-zodiac-name="${name}"]`);
      const cs = nm ? getComputedStyle(nm) : null;
      const s = {
        kind: "sign", name, label: row.textContent.replace(/\s+/g, " ").trim(), ...rect(row),
        glyph: glyph ? rect(glyph) : null, text: nm ? rect(nm) : null,
        fontSize: cs ? parseFloat(cs.fontSize) : null, fontWeight: cs ? cs.fontWeight : null, fontFamily: cs ? cs.fontFamily : null,
        clipped: row.scrollWidth > row.clientWidth + 1 || (nm ? nm.scrollWidth > nm.clientWidth + 1 : false),
      };
      labels.push(s); signLabels.push(s);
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
    const signOverlaps = overlaps.filter(([a, b]) => signLabels.some((s) => s.label === a) && signLabels.some((s) => s.label === b));
    const inView = signLabels.every((p) => p.x >= 0 && p.y >= 0 && p.right <= innerWidth && p.bottom <= innerHeight);
    const dock = document.querySelector('[data-testid="zodiac-transit-dock"]')?.getBoundingClientRect();
    const pill = document.querySelector("[data-workspace-pill]")?.getBoundingClientRect();
    const composer = document.querySelector("[data-lelu-composer]")?.getBoundingClientRect();
    const tab = document.querySelector("[data-spatial-nav-tab]")?.getBoundingClientRect();
    const tabBox = tab ? { x: tab.x, y: tab.y, w: tab.width, h: tab.height, right: tab.right, bottom: tab.bottom } : null;
    const tabOverlaps = tab ? signLabels.filter((p) => Math.min(p.right, tab.right) - Math.max(p.x, tab.left) > 1 && Math.min(p.bottom, tab.bottom) - Math.max(p.y, tab.top) > 1).map((p) => p.name) : [];
    const f = (v) => +v.toFixed(1);
    const band = {
      dockBottom: dock ? f(dock.bottom) : null, pillTop: pill ? f(pill.top) : null, composerTop: composer ? f(composer.top) : null,
      left: f(Math.min(...signLabels.map((p) => p.x))), right: f(Math.max(...signLabels.map((p) => p.right))),
      top: f(Math.min(...signLabels.map((p) => p.y))), bottom: f(Math.max(...signLabels.map((p) => p.bottom))),
      clearLeft: f(Math.min(...signLabels.map((p) => p.x))), clearRight: f(innerWidth - Math.max(...signLabels.map((p) => p.right))),
      clearTop: dock ? f(Math.min(...signLabels.map((p) => p.y)) - dock.bottom) : null,
      clearBottom: pill ? f(pill.top - Math.max(...signLabels.map((p) => p.bottom))) : null,
    };
    const cx = signLabels.reduce((a, p) => a + (p.x + p.right) / 2, 0) / Math.max(1, signLabels.length);
    const cy = signLabels.reduce((a, p) => a + (p.y + p.bottom) / 2, 0) / Math.max(1, signLabels.length);
    const ordered = signs.map((n) => signLabels.find((s) => s.name === n)).filter(Boolean);
    const angs = ordered.map((p) => Math.atan2((p.y + p.bottom) / 2 - cy, (p.x + p.right) / 2 - cx) * 180 / Math.PI);
    const steps = angs.map((a, i) => { let d = angs[(i + 1) % 12] - a; while (d <= -180) d += 360; while (d > 180) d -= 360; return Math.abs(d); });
    const spacing = { steps: steps.map((s) => +s.toFixed(2)), min: +Math.min(...steps).toFixed(2), max: +Math.max(...steps).toFixed(2) };
    return { signs: signLabels, signCount: signLabels.length, signOverlaps, overlaps, inView, clipped: signLabels.filter((p) => p.clipped).map((p) => p.label), band, spacing, tab: tabBox, tabOverlaps };
  }, { signs, glyphs, angles });
}

/** Measures the rendered wheel shot: cap-height ink pixels of every sign name (capital letter of each
 *  name, from the screenshot), and the drawn extent of the wheel in the labels-hidden shot (largest
 *  connected bright component = ring with ticks, star figures, Earth, planet dots), checked against
 *  every sign box. */
async function measureShot(page, shotPath, hiddenPath, wheel) {
  const toUrl = (p) => "data:image/png;base64," + readFileSync(p).toString("base64");
  const req = wheel.signs.map((s) => ({ name: s.name, row: { x: s.x, y: s.y, right: s.right, bottom: s.bottom }, glyph: s.glyph, text: s.text, fontSize: s.fontSize, fontWeight: s.fontWeight, fontFamily: s.fontFamily }));
  const bounds = { top: wheel.band.dockBottom ?? 0, bottom: wheel.band.pillTop ?? 9999 };
  return page.evaluate(async ({ shot, hidden, req, bounds }) => {
    const load = (url) => new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = () => rej(new Error("image load")); img.src = url; });
    const [a, b] = await Promise.all([load(shot), load(hidden)]);
    const grab = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(img, 0, 0); return { w: img.width, h: img.height, d: ctx.getImageData(0, 0, img.width, img.height).data }; };
    const A = grab(a), B = grab(b);
    const L = (D, x, y) => { const i = (y * D.w + x) * 4; return 0.2126 * D.d[i] + 0.7152 * D.d[i + 1] + 0.0722 * D.d[i + 2]; };
    const THR = 90;
    const fontCanvas = document.createElement("canvas").getContext("2d");
    const items = [];
    for (const it of req) {
      const t = it.text;
      const x0 = Math.max(0, Math.floor(t.x) - 2), x1 = Math.min(A.w - 1, Math.ceil(t.right) + 2);
      const y0 = Math.max(0, Math.floor(t.y) - 1), y1 = Math.min(A.h - 1, Math.ceil(t.bottom) + 2);
      fontCanvas.font = `${it.fontWeight} ${it.fontSize}px ${it.fontFamily}`;
      const capW = Math.max(4, Math.round(fontCanvas.measureText(it.name[0]).width));
      // A capital letter has a real stroke: its ink column holds >= 3 ink pixels and each row of its
      // columns holds >= 2. Single background star specks (1-2 px) do not count.
      let firstCol = -1;
      for (let x = x0; x <= x1; x++) { let n = 0; for (let y = y0; y <= y1; y++) if (L(A, x, y) > THR) n++; if (n >= 3) { firstCol = x; break; } }
      let capHeight = 0, capTop = null, capBottom = null;
      if (firstCol >= 0) {
        const cEnd = Math.min(x1, firstCol + capW - 1);
        for (let y = y0; y <= y1; y++) {
          let n = 0;
          for (let x = firstCol; x <= cEnd; x++) if (L(A, x, y) > THR) n++;
          if (n >= 2) { if (capTop === null) capTop = y; capBottom = y; }
        }
        if (capTop !== null) capHeight = capBottom - capTop + 1;
      }
      items.push({ name: it.name, capHeight, capTop, capBottom, fontPx: it.fontSize, fontWeight: it.fontWeight, capW, text: t });
    }
    // Drawn wheel in the labels-hidden shot: the ring curve (with its ticks and attached star lines) is
    // the largest 4-connected bright component (luminance > 100) near the label centroid. The band
    // background sits near 60-90, single star dust specks are 1-2 px, and the SPATIAL side tab lives at
    // x < 28 and the readout/pill outside the band bounds. All star figures, Earth and planet dots are
    // drawn inside the closed ring, so a sign box holding no ring component pixel is clear of them.
    const cx = req.reduce((s, it) => s + (it.row.x + it.row.right) / 2, 0) / req.length;
    const cy = req.reduce((s, it) => s + (it.row.y + it.row.bottom) / 2, 0) / req.length;
    const RAD = 112;
    const wx0 = Math.max(28, Math.round(cx) - RAD), wx1 = Math.min(B.w - 1, Math.round(cx) + RAD);
    const wy0 = Math.max(Math.round(bounds.top) + 2, Math.round(cy) - RAD), wy1 = Math.min(Math.round(bounds.bottom) - 4, Math.round(cy) + RAD, B.h - 1);
    const W = wx1 - wx0 + 1, Hh = wy1 - wy0 + 1;
    const on = new Uint8Array(W * Hh);
    for (let y = wy0; y <= wy1; y++) for (let x = wx0; x <= wx1; x++) if (L(B, x, y) > 100) on[(y - wy0) * W + (x - wx0)] = 1;
    const seen = new Uint8Array(W * Hh);
    const comps = [];
    const stack = [];
    for (let i = 0; i < W * Hh; i++) {
      if (!on[i] || seen[i]) continue;
      const pts = [];
      let x0 = W, x1 = -1, y0 = Hh, y1 = -1;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        const p = stack.pop(); pts.push(p);
        const px = p % W, py = (p - px) / W;
        if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || nx >= W || ny < 0 || ny >= Hh) continue;
          const q = ny * W + nx;
          if (on[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
        }
      }
      comps.push({ size: pts.length, box: { x: x0 + wx0, y: y0 + wy0, right: x1 + wx0, bottom: y1 + wy0 }, pts });
    }
    comps.sort((u, v) => v.size - u.size);
    const main = comps[0] ?? null;
    const wheelComp = main ? { ...main.box, size: main.size } : null;
    const overlaps = [], gaps = [];
    if (main) {
      for (const it of req) {
        const r = { x: it.row.x - 2, y: it.row.y - 2, right: it.row.right + 2, bottom: it.row.bottom + 2 };
        let inside = 0, best = 1e9;
        for (const p of main.pts) {
          const px = wx0 + (p % W), py = wy0 + Math.floor(p / W);
          if (px >= r.x && px <= r.right && py >= r.y && py <= r.bottom) inside++;
          const dx = Math.max(r.x - px, 0, px - r.right), dy = Math.max(r.y - py, 0, py - r.bottom);
          const d = Math.hypot(dx, dy); if (d < best) best = d;
        }
        if (inside > 0) overlaps.push(it.name);
        gaps.push(best);
      }
    }
    return { items, image: [A.w, A.h], wheel: { box: wheelComp, components: comps.slice(0, 3).map((c) => ({ size: c.size, box: c.box })), overlaps, minGap: gaps.length ? +Math.min(...gaps).toFixed(1) : null } };
  }, { shot: toUrl(shotPath), hidden: toUrl(hiddenPath), req, bounds });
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
  const wheelPath = join(OUT, `zodiac-readable-wheel-${w}x${h}.png`);
  await shotClean(page, wheelPath);
  // Same frame with only the sign labels hidden: any bright pixel inside a sign box is wheel content
  // (star line, star, ring, or planet dot) crossing that label's band.
  await page.evaluate(() => { document.querySelectorAll("[data-zodiac-sign]").forEach((e) => { e.style.visibility = "hidden"; }); });
  await wait(250);
  const hiddenPath = join("/tmp", `zodiac-wheel-nolabels-${w}x${h}.png`);
  await shotClean(page, hiddenPath);
  await page.evaluate(() => { document.querySelectorAll("[data-zodiac-sign]").forEach((e) => { e.style.visibility = ""; }); });
  await wait(200);
  const shotMeasure = await measureShot(page, wheelPath, hiddenPath, wheel);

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
  writeFileSync(join(OUT, `zodiac-readable-numbers-${w}x${h}.json`), JSON.stringify({ ...readout, wheel, wheelBox, shotMeasure, live, natal, detail, detailCounts, transits, errors }, null, 2));
  const caps = shotMeasure.items.map((i) => i.capHeight);
  console.log(w, h, readout.stamp, errors.length, "page errors", "signs", wheel.signCount, "sign overlaps", wheel.signOverlaps.length, "all label overlaps", wheel.overlaps.length, "clipped", wheel.clipped.length, "cap min/max", Math.min(...caps), Math.max(...caps), "wheel/label overlaps", shotMeasure.wheel.overlaps.length, "wheel gap", shotMeasure.wheel.minGap, "band clear L/R/T/B", wheel.band.clearLeft, wheel.band.clearRight, wheel.band.clearTop, wheel.band.clearBottom, "spacing", wheel.spacing.min, wheel.spacing.max, "tab hits", wheel.tabOverlaps.length, "live clipped", live.clipped.length, "dock bottom", live.dock?.bottom, "pill top", live.pillTop);
  await browser.close();
}
