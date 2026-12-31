/**
 * Pictures of any pair, chosen with the real controls: the cosmos and the browser windows each wear their own theme.
 * A page that keeps count is open in the browser, so a reload when only the clothes change would be seen.
 *   node scripts/environment/pairs.mjs [phone|desktop] cosmos+browsers …     e.g. forest+ocean volcano+crystal
 */
import { createServer } from "node:http";
import { closeControls, launch, open, openWindow, settled, shot } from "./lib.mjs";
const [device = "phone", ...pairs] = process.argv.slice(2);
let loads = 0, failed = 0;
const server = createServer((q, r) => { if (q.url !== "/tides") return r.writeHead(404).end(); loads++; r.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><title>Harbour tides</title><meta name=viewport content="width=device-width"><body style="margin:0;font:18px/1.6 Georgia;background:#fbf8f1;color:#222"><h1 style="margin:0;padding:22px;background:#0b4a63;color:#fff">Harbour tides</h1><p style="padding:0 22px">High water 06:42 and 19:08. Low water 12:51. Small boats should wait for the second flood.<p style="padding:0 22px"><input id=n style="font:inherit;width:80%">'); }).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const b = await launch(), check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
/** The control a person taps: "+", which slot, which world. */
const pick = async (page, where, id) => {
  await page.evaluate(() => { const p = document.querySelector(".ccx-plus"); if (p.getAttribute("aria-expanded") !== "true") p.click(); });
  await page.waitForSelector(`[data-theme-where="${where}"]`, { state: "attached" });
  await page.evaluate((w) => document.querySelector(`[data-core-controls] [data-theme-where="${w}"]`).click(), where);
  await page.waitForTimeout(80);
  await page.evaluate((x) => document.querySelector(`[data-core-controls] [data-environment="${x}"]`).click(), id);
};
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  await openWindow(page, "browser");
  await page.waitForSelector(".lbr-address input", { timeout: 20000 });
  await page.fill(".lbr-address input", `http://127.0.0.1:${server.address().port}/tides`);
  await page.press(".lbr-address input", "Enter");
  const frame = async () => { for (let i = 0; i < 60; i++) { const f = page.frames().find((x) => x.url().includes("/tides")); if (f) return f; await page.waitForTimeout(200); } throw new Error("the page did not open"); };
  await (await frame()).waitForSelector("#n"); await (await frame()).fill("#n", "kept");
  const look = () => page.evaluate(() => {
    const css = (e) => { const s = getComputedStyle(e), v = (n) => s.getPropertyValue(n).trim(); return { paper: v("--env-paper"), accent: v("--env-accent"), head: v("--cl-font-head"), corner: v("--env-corner"), border: s.borderRadius }; };
    const scope = document.querySelector("[data-theme-scope]");
    return { scope: scope?.getAttribute("data-lelu-environment"), root: document.documentElement.getAttribute("data-lelu-environment"), window: css(document.querySelector("[data-browser-scope] [data-lelu-module-window]")), page: css(document.documentElement), fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family).filter((x, i, a) => a.indexOf(x) === i) };
  });
  for (const pair of pairs) {
    const [cosmos, browsers] = pair.split("+");
    await pick(page, "browsers", browsers); await pick(page, "cosmos", cosmos); await closeControls(page);
    await settled(page, cosmos);
    await page.waitForFunction(async () => { const { default: E } = await import("/src/core/environment/BrowserThemeEngine.ts"); return !E.getInstance().getView().running; }, null, { timeout: 30000 });
    await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
    const l = await look();
    check(`${pair}: each wears its own`, l.scope?.startsWith(browsers) && l.root?.startsWith(cosmos) && l.window.paper !== l.page.paper && l.window.head !== l.page.head, JSON.stringify(l));
    check(`${pair}: the open page was not reloaded`, loads === 1 && (await (await frame()).inputValue("#n")) === "kept", `${loads} load`);
    await shot(page, `r2-pair-${pair.replace("+", "-")}-${device}`);
    // On a phone the browser fills the screen: put it away for the cosmos around it, then bring it back.
    if (device === "phone") { await page.evaluate(() => document.querySelector('[data-browser-scope] [data-cl-control="min"], [data-browser-scope] [aria-label^="Minimi"]')?.click()); await page.waitForTimeout(1500); await shot(page, `r2-pair-${pair.replace("+", "-")}-${device}-cosmos`); await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => /^\W*Browser$/.test(x.textContent.trim()))?.click()); await page.waitForSelector("[data-browser-scope] [data-lelu-module-window]", { timeout: 10000 }); await page.waitForTimeout(600); }
  }
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message}`); failed++; }
await b.close(); server.close(); process.exit(failed ? 1 : 0);
