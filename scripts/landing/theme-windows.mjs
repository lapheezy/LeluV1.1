/** Theme → windows: Volcano, then Winter (snow); open Notifications; read the window's colours. */
import { chromium } from "playwright";
const OUT = "docs/missions/wp21_4/shots";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = []; p.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 80; i++) { if (await p.locator("[data-lelu-signin-gate]").count()) await p.evaluate(() => { const b = [...document.querySelectorAll("[data-lelu-signin-gate] button")]; (b.find((e) => /continue/i.test(e.textContent || "")) ?? b.at(-1))?.click(); }); if (await p.locator("[data-core-chat]").count()) break; await p.waitForTimeout(500); }
await p.waitForTimeout(2000);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("genesis-show-surface", { detail: { panel: "notifications" } })));
await p.waitForTimeout(2500);
const out = {};
for (const t of ["volcano", "winter", "primary-cosmos"]) {
  await p.evaluate(async (t) => (await import("/src/core/worlds/cosmosTheme.ts")).setTheme(t), t);
  await p.waitForTimeout(5000);
  out[t] = await p.evaluate(() => { const f = document.querySelector('[data-lelu-module-window="notifications"] .genesis-window-frame'); const cs = f ? getComputedStyle(f) : null; return { theme: document.documentElement.dataset.leluCosmosTheme, tint: getComputedStyle(document.documentElement).getPropertyValue("--w-tint").trim(), windowBg: cs?.backgroundColor, header: (() => { const c = document.querySelector("[data-lelu-module-chrome=\"notifications\"]"); return c ? getComputedStyle(c).backgroundColor : null; })(), world: document.querySelector("[data-cosmos-theme]")?.getAttribute("data-cosmos-theme") ?? "none" }; });
  await p.screenshot({ path: `${OUT}/theme-window-${t}.png` });
}
console.log(JSON.stringify({ ...out, errors }, null, 1));
await b.close();
