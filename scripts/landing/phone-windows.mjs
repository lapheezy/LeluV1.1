/** iPhone (emulated 390×844): 3 windows → Split, drag divider, Tile (pyramid), Stack (side by side). */
import { chromium } from "playwright";
const OUT = "docs/missions/wp21_4/shots";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
const errors = []; p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 80; i++) { if (await p.locator("[data-lelu-signin-gate]").count()) await p.evaluate(() => { const b = [...document.querySelectorAll("[data-lelu-signin-gate] button")]; (b.find((e) => /continue/i.test(e.textContent || "")) ?? b.at(-1))?.click(); }); if (await p.locator("[data-core-chat]").count()) break; await p.waitForTimeout(500); }
await p.waitForTimeout(2000);
for (const panel of ["notifications", "browser", "settings"]) { await p.evaluate((panel) => window.dispatchEvent(new CustomEvent("genesis-show-surface", { detail: { panel } })), panel); await p.waitForTimeout(2000); }
const rects = () => p.evaluate(() => [...document.querySelectorAll("[data-lelu-module-window]")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute("data-lelu-module-window")} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
const pick = async (m) => {
  if (!(await p.locator('[data-lelu-workspace-bar="compact"] [data-lelu-layout]').count())) await p.evaluate(() => document.querySelector('[data-lelu-workspace-bar="compact"] [aria-label="Layout"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await p.waitForTimeout(500);
  const ok = await p.evaluate(async (m) => { const { arrangeWorkspace } = await import("/src/app/scene/genesis/layout/stewardActions.ts"); const b = document.querySelector(`[data-lelu-layout="${m}"]`); if (b) { b.dispatchEvent(new MouseEvent("click", { bubbles: true })); return "button"; } return "none"; }, m);
  await p.waitForTimeout(1500);
  return ok;
};
// Each window at pyramid size: does its content scroll, and do taps reach it?
const usability = () => p.evaluate(async () => {
  const res = [];
  for (const w of [...document.querySelectorAll("[data-lelu-module-window]")].filter((e) => e.getBoundingClientRect().height > 0)) {
    const scrollers = [...w.querySelectorAll("*")].filter((e) => { const cs = getComputedStyle(e); return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4; });
    const sc = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    let scrolled = null;
    if (sc) { const t0 = sc.scrollTop; sc.scrollTop = t0 + 150; await new Promise((r) => setTimeout(r, 200)); scrolled = sc.scrollTop - t0; }
    const btn = [...w.querySelectorAll("button")].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top > w.getBoundingClientRect().top + 60; });
    let tap = null;
    if (btn) { const r = btn.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); tap = btn === top || btn.contains(top) ? "reachable" : "covered by " + (top?.className?.toString().slice(0, 40) ?? "?"); }
    const clipped = [...w.querySelectorAll("*")].filter((e) => { const cs = getComputedStyle(e); return cs.overflowY === "hidden" && e.scrollHeight > e.clientHeight + 8 && e.clientHeight > 80; }).map((e) => String(e.className).slice(0, 30) + ":" + (e.scrollHeight - e.clientHeight)).slice(0, 3);
    res.push({ clipped, win: w.getAttribute("data-lelu-module-window"), scrollable: !!sc, scrolledBy: scrolled, tap });
  }
  return res;
});
const out = { bar: await p.locator('[data-lelu-workspace-bar="compact"]').count() };
out.split = { ok: await pick("split"), rects: await rects(), use: await usability() };
console.log("PROBE", JSON.stringify(await p.evaluate(() => ({ bars: [...document.querySelectorAll("[data-lelu-workspace-bar]")].map((e) => { const r = e.getBoundingClientRect(); return e.getAttribute("data-lelu-workspace-bar") + " " + Math.round(r.y) + " " + Math.round(r.width) + "x" + Math.round(r.height) + " vis=" + getComputedStyle(e).visibility + " disp=" + getComputedStyle(e).display; }), divider: document.querySelectorAll("[data-phone-divider]").length, layoutBtns: [...document.querySelectorAll("[data-lelu-layout]")].map((e) => e.getAttribute("data-lelu-layout")), wins: [...document.querySelectorAll("[data-lelu-module-window]")].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top) + "-" + Math.round(r.bottom); }) }))));
await p.screenshot({ path: `${OUT}/phone-1-split.png` });
const d = await p.evaluate(() => { const e = document.querySelector("[data-phone-divider]"); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
if (d) { await p.mouse.move(d[0], d[1]); await p.mouse.down(); await p.mouse.move(d[0], d[1] - 180, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(1200); }
out.dragged = { divider: !!d, rects: await rects() };
await p.screenshot({ path: `${OUT}/phone-2-resized.png` });
out.tile = { ok: await pick("tile"), rects: await rects(), use: await usability() };
await p.screenshot({ path: `${OUT}/phone-3-pyramid.png` });

out.stack = { ok: await pick("stack"), rects: await rects(), use: await usability() };
await p.screenshot({ path: `${OUT}/phone-4-side-by-side.png` });
console.log(JSON.stringify({ ...out, errors }, null, 1));
await b.close();
