/**
 * INFINITE STRIP — Infinite Scroll / Infinite Chat on Android phones
 *
 * On Playwright's Android profiles (Pixel 7, Galaxy S9+: viewport, scale,
 * touch, Chrome-on-Android user agent) this drives the real app with real
 * touch input (CDP touch events — the browser's own scroller and snapping,
 * not a scripted scrollLeft) and checks:
 *
 *   space     every page is the full screen width; one bar is the only
 *             header; nothing (the bottom nav) covers a page
 *   swipe     each swipe lands exactly on the next page and the bar's tab
 *             follows; tapping a tab swipes to its page; frame times during
 *             a swipe are recorded (software rendering here — see report)
 *   chat      send LÉLU a message, swipe away while she answers, come back:
 *             the SAME conversation window (not remounted), with her reply
 *   pair      two windows side by side; dragging the divider resizes both;
 *             dragging it over an edge gives one side the whole page
 *   recover   after a reload the strip comes back: windows, order, page, pair
 *   zoom      the preview zooms out to every page; tapping one opens it
 *
 * Screenshots: artifacts/infinite-cosmos/android/<device>/*.jpg
 * Report:      artifacts/infinite-cosmos/android/report.json
 *
 * Run (dev server up):  npx tsx scripts/verify-infinite-strip.mjs   [DEVICES="Pixel 7"]
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:5173/";
const OUT = process.env.OUT ?? "artifacts/infinite-cosmos/android";
const DEVICES = (process.env.DEVICES ?? "Pixel 7,Galaxy S9+").split(",").map((s) => s.trim());

const results = [];
let failures = 0;
const check = (scope, name, ok, note = "") => {
  if (!ok) failures += 1;
  results.push({ scope, name, ok, note });
  console.log(`  ${ok ? "PASS" : "FAIL"}  [${scope}] ${name}${note ? "  — " + note : ""}`);
};

async function gate(page) {
  const g = await page.waitForSelector("[data-lelu-signin-gate]", { timeout: 40000, state: "attached" }).catch(() => null);
  if (g) await page.evaluate(() => [...document.querySelector("[data-lelu-signin-gate]").querySelectorAll("button")].find((b) => /Continue/.test(b.textContent ?? ""))?.click());
  await page.waitForTimeout(5000);
}

async function palette(page, query) {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  const ok = await page.waitForSelector('input[placeholder="Type a command or workspace…"]', { timeout: 6000 }).then(() => true).catch(() => false);
  if (!ok) return false;
  await page.fill('input[placeholder="Type a command or workspace…"]', query);
  await page.waitForTimeout(250);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1400);
  return true;
}

const strip = (page) =>
  page.evaluate(() => {
    const s = document.querySelector(".lip-strip");
    if (!s) return null;
    const pages = [...document.querySelectorAll(".lip-page")];
    const w = s.clientWidth;
    const idx = Math.round(s.scrollLeft / Math.max(1, w));
    const onPage = pages[idx];
    return {
      w,
      left: s.scrollLeft,
      idx,
      count: pages.length,
      labels: pages.map((p) => p.getAttribute("aria-label")),
      panes: onPage ? [...onPage.querySelectorAll("[data-lip-pane]")].map((p) => p.getAttribute("data-lip-pane")) : [],
      activeTab: document.querySelector('[data-lelu-workspace-bar="compact"] .lws-tab[data-on="true"]')?.getAttribute("aria-label") ?? null,
    };
  });

/**
 * A real touch swipe on the strip: dir +1 = to the next page, -1 = back.
 * Touch points go through the browser's own input pipeline (CDP
 * Input.dispatchTouchEvent: touchStart → moves → touchEnd), so the native
 * scroller and scroll-snap do the work — nothing here sets scrollLeft.
 */
async function swipe(page, cdp, dir) {
  // Start where a thumb would, but not on LÉLU herself: her companion is
  // draggable ("drag to move her"), so a swipe that starts on her moves her.
  const box = await page.evaluate((d) => {
    const r = document.querySelector(".lip-strip").getBoundingClientRect();
    const her = document.querySelector('[data-testid="lelu-companion-body"]')?.getBoundingClientRect();
    const fx = d > 0 ? 0.72 : 0.28;
    for (const fy of [0.55, 0.35, 0.75, 0.2]) {
      const x = r.left + r.width * fx;
      const y = r.top + r.height * fy;
      if (!her || !(x >= her.left && x <= her.right && y >= her.top && y <= her.bottom)) return { x, y, w: r.width };
    }
    return { x: r.left + r.width * fx, y: r.top + r.height * 0.55, w: r.width };
  }, dir);
  const x0 = Math.round(box.x);
  const dx = -dir * Math.round(box.w * 0.55);
  const y = Math.round(box.y);
  void box.w;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] });
  for (let k = 1; k <= 12; k++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + (dx * k) / 12, y }] });
    await new Promise((r) => setTimeout(r, 16));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(800);
}

async function openFromPlus(page, appId) {
  await page.evaluate(() => document.querySelector("[data-lip-add]")?.click());
  await page.waitForTimeout(400);
  const had = await page.evaluate((id) => { const b = document.querySelector(`[data-lip-app="${id}"]`); b?.click(); return Boolean(b); }, appId);
  await page.waitForTimeout(1500);
  return had;
}

for (const device of DEVICES) {
  const slug = device.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
  mkdirSync(`${OUT}/${slug}`, { recursive: true });
  const vp = devices[device].viewport;
  console.log(`\n${device} (${vp.width}×${vp.height} @${devices[device].deviceScaleFactor}x, Android)`);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ ...devices[device] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  const shot = (name) => page.screenshot({ path: `${OUT}/${slug}/${name}.jpg`, type: "jpeg", quality: 72 });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 120000 });
  await gate(page);

  /* ---- Infinite Chat: her conversation is page 1 ---- */
  await palette(page, "Layout: Infinite Chat");
  await page.waitForTimeout(1500);
  let s = await strip(page);
  check(slug, "Infinite Chat opens the strip with her conversation as page 1", Boolean(s) && /chat/i.test(s.labels[0] ?? ""), JSON.stringify(s?.labels));
  await shot("1-chat-page");

  /* ---- open more windows from inside the strip ---- */
  const opened = [];
  for (const id of ["browser", "settings", "projects", "memory"]) opened.push(`${id}:${await openFromPlus(page, id)}`);
  s = await strip(page);
  check(slug, "＋ opens windows without leaving the strip; each is a page", s?.count === 5, `${opened.join(" ")} → ${JSON.stringify(s?.labels)}`);

  /* ---- space ---- */
  const space = await page.evaluate(() => {
    const strip = document.querySelector(".lip-strip").getBoundingClientRect();
    const bar = document.querySelector(".lip-bar").getBoundingClientRect();
    const pages = [...document.querySelectorAll(".lip-page")].map((p) => Math.round(p.getBoundingClientRect().width));
    const bottom = document.elementFromPoint(innerWidth / 2, innerHeight - 30);
    return { vw: innerWidth, pages, barH: Math.round(bar.height), stripTop: Math.round(strip.top), stripBottom: Math.round(strip.bottom), vh: innerHeight, bottomOwner: bottom?.closest(".lip") ? "strip" : bottom?.className?.toString().slice(0, 40) };
  });
  check(slug, "every page is the full screen width", space.pages.every((w) => w === space.vw), `${space.pages.join(",")} vs ${space.vw}`);
  check(slug, "one bar is the only header; the strip runs to the bottom", space.barH <= 52 && space.stripTop <= space.barH + 2 && space.stripBottom >= space.vh - 2, JSON.stringify(space));
  check(slug, "nothing covers the bottom of a page", space.bottomOwner === "strip", String(space.bottomOwner));

  /* ---- swipe through every page with a real touch gesture ---- */
  await page.evaluate(() => document.querySelector(".lip-strip").scrollTo({ left: 0 }));
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.__lipFrames = [];
    let last = performance.now();
    const tick = (t) => { window.__lipFrames.push(t - last); last = t; if (window.__lipFrames.length < 4000) window.__lipRaf = requestAnimationFrame(tick); };
    window.__lipRaf = requestAnimationFrame(tick);
  });
  const path = [];
  for (let i = 0; i < 4; i++) {
    await swipe(page, cdp, +1);
    const st = await strip(page);
    path.push(`${st.idx}:${st.activeTab}`);
  }
  const frames = await page.evaluate(() => { cancelAnimationFrame(window.__lipRaf); const f = window.__lipFrames.slice(2).sort((a, b) => a - b); return { n: f.length, p50: Math.round(f[Math.floor(f.length * 0.5)] ?? 0), p95: Math.round(f[Math.floor(f.length * 0.95)] ?? 0) }; });
  s = await strip(page);
  const landed = path.map((p) => Number(p.split(":")[0]));
  check(slug, "each swipe lands exactly on the next page", landed.join(",") === "1,2,3,4" && s.left % s.w === 0, path.join(" → "));
  check(slug, "the bar's tab follows the page", path.every((p, i) => { const label = s.labels[i + 1] ?? ""; const tab = p.split(":")[1]; return tab && label.startsWith(tab); }), path.join(" | "));
  results.push({ scope: slug, name: "frame time during swipes (software rendering, SwiftShader)", ok: true, note: `p50 ${frames.p50} ms, p95 ${frames.p95} ms over ${frames.n} frames` });
  console.log(`  INFO  [${slug}] frame time during swipes: p50 ${frames.p50} ms, p95 ${frames.p95} ms (${frames.n} frames, software GL)`);
  await swipe(page, cdp, -1);
  s = await strip(page);
  check(slug, "swiping back returns one page", s.idx === 3, `idx ${s.idx}`);
  await shot("2-swiped");

  /* ---- a tab tap swipes to its page ---- */
  await page.evaluate(() => [...document.querySelectorAll('[data-lelu-workspace-bar="compact"] .lws-tab')].find((t) => /settings/i.test(t.getAttribute("aria-label") ?? ""))?.click());
  await page.waitForTimeout(900);
  s = await strip(page);
  check(slug, "tapping a tab goes to its page", /settings/i.test(s.labels[s.idx] ?? ""), `${s.idx}: ${s.labels[s.idx]}`);

  /* ---- chat while she answers ---- */
  await page.evaluate(() => document.querySelector(".lip-strip").scrollTo({ left: 0 }));
  await page.waitForTimeout(900);
  const before = await page.evaluate(() => {
    const w = document.querySelector('.lip-page [data-lelu-universe-window]') ?? document.querySelector(".lip-page [data-lelu-module-window]");
    if (w) w.setAttribute("data-mount-marker", "kept");
    return document.querySelectorAll('.lip-page [data-role="assistant"]').length;
  });
  const typed = await page.evaluate(() => {
    const input = document.querySelector('.lip-page textarea[placeholder^="Message LÉLU"], .lip-page input[placeholder^="Message LÉLU"]');
    if (!input) return false;
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value").set;
    setter.call(input, "Tell me, in a few sentences, what the Infinite Cosmos is.");
    input.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const f = document.querySelector(".lip-page [data-lelu-composer]"); const send = [...(f?.querySelectorAll("button") ?? [])].find((b) => /send/i.test(b.textContent ?? "") || /send/i.test(b.getAttribute("aria-label") ?? "")); send?.click(); });
  await page.waitForTimeout(400);
  await swipe(page, cdp, +1);
  await swipe(page, cdp, +1);
  const awayIdx = (await strip(page)).idx;
  await page.waitForTimeout(9000);
  await swipe(page, cdp, -1);
  await swipe(page, cdp, -1);
  const after = await page.evaluate(() => ({
    marker: Boolean(document.querySelector('[data-mount-marker="kept"]')),
    assistants: document.querySelectorAll('.lip-page [data-role="assistant"]').length,
    asked: (document.querySelector(".lip-page [data-lelu-universe-thread]")?.textContent ?? "").includes("what the Infinite Cosmos is"),
  }));
  check(slug, "sent LÉLU a message and swiped away while she answered", typed && awayIdx === 2, `typed ${typed}, away on page ${awayIdx + 1}`);
  check(slug, "back on her page: the same conversation window, not reloaded", after.marker, JSON.stringify(after.marker));
  check(slug, "her reply arrived while you were on another page", after.assistants > before && after.asked, `${before} → ${after.assistants} replies · question in thread: ${after.asked}`);
  await shot("3-chat-after-swiping");

  /* ---- side by side ---- */
  await page.evaluate(() => [...document.querySelectorAll('[data-lelu-workspace-bar="compact"] .lws-tab')].find((t) => /browser/i.test(t.getAttribute("aria-label") ?? ""))?.click());
  await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelector("[data-lip-split]")?.click());
  await page.waitForTimeout(900);
  s = await strip(page);
  check(slug, "◫ puts two windows side by side on one page", s.panes.length === 2, JSON.stringify(s.panes));
  await shot("4-pair-50");
  const dragTo = async (frac) => {
    const d = await page.evaluate(() => { const el = document.querySelector('.lip-page[data-on="true"] [data-lip-divider]'); if (!el) return null; const r = el.getBoundingClientRect(); const pr = el.parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: pr.left, w: pr.width }; });
    if (!d) return null;
    await page.mouse.move(d.x, d.y);
    await page.mouse.down();
    const tx = d.left + d.w * frac;
    for (let k = 1; k <= 8; k++) await page.mouse.move(d.x + ((tx - d.x) * k) / 8, d.y);
    await page.mouse.up();
    await page.waitForTimeout(500);
    return page.evaluate(() => [...document.querySelectorAll('.lip-page[data-on="true"] [data-lip-pane]')].map((p) => Math.round(p.getBoundingClientRect().width)));
  };
  const widths = await dragTo(0.7);
  check(slug, "dragging the divider gives the left side more room (≈70/30)", Boolean(widths) && widths[0] > widths[1] * 1.8, JSON.stringify(widths));
  await shot("5-pair-70");
  const widths2 = await dragTo(0.3);
  check(slug, "…and back the other way (≈30/70)", Boolean(widths2) && widths2[1] > widths2[0] * 1.8, JSON.stringify(widths2));
  await shot("6-pair-30");

  /* ---- recover after a reload (pair kept) ---- */
  const beforeReload = await strip(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await gate(page);
  await page.waitForTimeout(2500);
  const restoredStrip = await strip(page);
  check(slug, "after a reload: the same pages in the same order", Boolean(restoredStrip) && JSON.stringify(restoredStrip.labels) === JSON.stringify(beforeReload.labels), `${JSON.stringify(beforeReload.labels)} ⇒ ${JSON.stringify(restoredStrip?.labels)}`);
  check(slug, "after a reload: the same page on screen, still side by side", Boolean(restoredStrip) && restoredStrip.idx === beforeReload.idx && restoredStrip.panes.length === 2, `idx ${beforeReload.idx} ⇒ ${restoredStrip?.idx}, panes ${JSON.stringify(restoredStrip?.panes)}`);
  await shot("7-after-reload");

  /* ---- drag over an edge: that side takes the page ---- */
  const full = await dragTo(0.96);
  s = await strip(page);
  check(slug, "dragging the divider over the edge gives the left window the whole page", s.panes.length === 1 && /browser/i.test(s.panes[0] ?? ""), `${JSON.stringify(full)} → ${JSON.stringify(s.panes)}`);

  /* ---- zoom out to every page, tap one ---- */
  await page.evaluate(() => document.querySelector("[data-lelu-window-overview-open]")?.click());
  await page.waitForTimeout(700);
  const zoom = await page.evaluate(() => ({ on: Boolean(document.querySelector('.lip[data-zoom="true"]')), picks: document.querySelectorAll(".lip-pick").length }));
  check(slug, "the preview zooms out to every page, live", zoom.on && zoom.picks === (await strip(page)).count, JSON.stringify(zoom));
  await shot("8-zoomed-out");
  await page.evaluate(() => [...document.querySelectorAll(".lip-pick")].find((b) => /memory/i.test(b.getAttribute("aria-label") ?? ""))?.click());
  await page.waitForTimeout(900);
  s = await strip(page);
  check(slug, "tapping a page in the preview opens it", !(await page.$('.lip[data-zoom="true"]')) && /memory/i.test(s.labels[s.idx] ?? ""), `${s.idx}: ${s.labels[s.idx]}`);

  /* ---- Infinite Scroll (no pinned chat) ---- */
  await palette(page, "Layout: Infinite Scroll");
  await page.waitForTimeout(1200);
  s = await strip(page);
  check(slug, "Infinite Scroll keeps the strip; the windows stay open", Boolean(s) && s.count >= 4, JSON.stringify(s?.labels));
  await shot("9-infinite-scroll");

  check(slug, "no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

writeFileSync(`${OUT}/report.json`, JSON.stringify({ base: BASE, at: new Date().toISOString(), devices: DEVICES, failures, results }, null, 2));
const counted = results.filter((r) => !/frame time/.test(r.name));
console.log(`\n${counted.length - failures}/${counted.length} checks passed · ${failures} failed · report: ${OUT}/report.json`);
process.exit(failures ? 1 : 0);
