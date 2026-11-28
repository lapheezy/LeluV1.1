/**
 * WP21 theme probe: does a chosen theme reach the app windows (frame, title bar, controls, text),
 * and does it switch live with Notifications open? Writes shots to docs/missions/wp21_5/shots/.
 *
 *   node scripts/wp21/theme-probe.mjs            desktop 1440x900
 *   PHONE=1 node scripts/wp21/theme-probe.mjs    emulated phone 390x844
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const PHONE = process.env.PHONE === "1";
const OUT = "docs/missions/wp21_5/shots";
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = PHONE
  ? await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  : await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 100; i++) {
  const gate = await p.locator("[data-lelu-signin-gate]").count();
  if (gate) await p.evaluate(() => { const b = [...document.querySelectorAll("[data-lelu-signin-gate] button")]; (b.find((e) => /continue/i.test(e.textContent || "")) ?? b.at(-1))?.click(); });
  if (await p.locator("[data-core-chat]").count()) break;
  await p.waitForTimeout(400);
}
await p.waitForTimeout(2500);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("genesis-show-surface", { detail: { panel: "notifications" } })));
await p.waitForTimeout(2500);

const read = () =>
  p.evaluate(() => {
    const root = document.documentElement;
    const win = document.querySelector('[data-lelu-module-window="notifications"]');
    const frame = win?.querySelector(".genesis-window-frame") ?? null;
    const chrome = win?.querySelector("[data-lelu-module-chrome]") ?? null;
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const title = chrome?.querySelector('[data-lelu-text="title"]') ?? null;
    const buttons = chrome ? [...chrome.querySelectorAll("button")].slice(0, 3).map((x) => getComputedStyle(x).borderColor) : [];
    return {
      theme: root.dataset.leluTheme ?? "none",
      experience: root.dataset.leluExperience ?? "none",
      wTint: getComputedStyle(root).getPropertyValue("--w-tint").trim(),
      wInk: getComputedStyle(root).getPropertyValue("--w-ink").trim(),
      chromeVar: getComputedStyle(root).getPropertyValue("--lelu-chrome-bg").trim(),
      windowBg: cs(frame)?.backgroundColor ?? null,
      windowBorder: cs(frame)?.borderColor ?? null,
      chromeBg: cs(chrome)?.backgroundColor ?? null,
      chromeColor: cs(chrome)?.color ?? null,
      titleColor: cs(title)?.color ?? null,
      buttonBorders: buttons,
      world: document.querySelector("[data-cosmos-theme]")?.getAttribute("data-cosmos-theme") ?? "none",
    };
  });

const themes = ["volcano", "winter", "retro-terminal", "primary-cosmos"];
const out = { mode: PHONE ? "phone" : "desktop", states: {} };
for (const t of themes) {
  out.states[t] = await p.evaluate(async (t) => {
    const m = await import("/src/core/worlds/cosmosTheme.ts");
    return m.setTheme(t);
  }, t);
  await p.waitForTimeout(3200);
  out.states[t] = { applied: out.states[t], ...(await read()) };
  await p.screenshot({ path: `${OUT}/theme-${PHONE ? "phone-" : ""}${t}.png` });
}
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await b.close();
