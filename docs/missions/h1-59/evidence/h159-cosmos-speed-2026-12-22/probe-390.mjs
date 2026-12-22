import { chromium } from "playwright";
const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22";
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" });
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1", "true"); localStorage.setItem("lelu.creative.dock.seen.v1", "true"); } catch {} });
const page = await ctx.newPage();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const t0 = Date.now();
async function chat(text) {
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  await ta.click({ force: true }); await ta.fill(text);
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForTimeout(4500);
}
const probe = () => page.evaluate(() => {
  const p = window.__cosmosObjectsProbe?.();
  const r = (sel) => [...document.querySelectorAll(sel)].filter((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 4 && b.height > 4 && cs.display !== "none" && cs.visibility !== "hidden"; }).map((e) => { const b = e.getBoundingClientRect(); return [sel, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; });
  return {
    store: p?.store?.map((o) => ({ n: o.name.slice(7), b: o.bounds?.map(Math.round), c: [Math.round(o.center?.x ?? 0), Math.round(o.center?.y ?? 0)] })),
    overlays: [...r(".ccx-last"), ...r("form.ccx-bar"), ...r("[data-workspace-pill]")],
  };
});
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
await chat("put the P222 pendant into the cosmos");
await chat("put the D103 vest into the cosmos");
await chat("/cosmos frame all");
await page.waitForTimeout(1500);
log("t", Math.round((Date.now() - t0) / 1000), "frame all", JSON.stringify(await probe()));
// Pan test: right drag up 80 px.
await page.mouse.move(195, 420);
await page.mouse.down({ button: "right" });
await page.mouse.move(195, 340, { steps: 10 });
await page.mouse.up({ button: "right" });
await page.waitForTimeout(800);
log("after right-drag up 80", JSON.stringify(await probe()));
await page.screenshot({ path: `${OUT}/test-390-pan.png`, timeout: 15000 });
// Left drag test: orbit horizontally 100 px.
await page.mouse.move(195, 300);
await page.mouse.down({ button: "left" });
await page.mouse.move(295, 300, { steps: 10 });
await page.mouse.up({ button: "left" });
await page.waitForTimeout(800);
log("after left-drag right 100", JSON.stringify(await probe()));
await page.screenshot({ path: `${OUT}/test-390-orbit.png`, timeout: 15000 });
// Open chat workspace through the + controls panel.
await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
await page.waitForTimeout(700);
log("controls buttons", await page.evaluate(() => [...document.querySelectorAll("[data-core-controls] button")].map((b) => b.textContent.trim()).slice(0, 12)));
await page.locator('[data-core-controls] button[data-open="workspace"]').first().click({ force: true });
await page.waitForTimeout(1500);
log("workspace visible buttons", await page.evaluate(() => [...document.querySelectorAll("button, [role=button]")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 4 && r.height > 4; }).map((b) => b.getAttribute("aria-label") || b.textContent.trim().slice(0, 20)).slice(0, 40)));
await page.screenshot({ path: `${OUT}/test-390-workspace.png`, timeout: 15000 });
log("t", Math.round((Date.now() - t0) / 1000));
await browser.close();
