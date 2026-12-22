import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const p = await c.newPage();
p.on("crash", () => console.log("PAGE CRASHED"));
p.on("close", () => console.log("PAGE CLOSED"));
p.on("console", (m) => { if (m.type() === "error") console.log("CE", m.text().slice(0, 120)); });
await p.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
await p.waitForTimeout(9000);
await p.locator('button[aria-label^="Environments"]').first().click({ force: true });
await p.waitForTimeout(1000);
console.log("items:", await p.evaluate(() => [...document.querySelectorAll("[data-lelu-radial-menu] button[aria-label]")].map((x) => x.getAttribute("aria-label"))));
const scene = p.locator('[data-lelu-radial-menu] button[aria-label="Scene"]').first();
console.log("scene count", await scene.count());
await scene.click({ force: true });
await p.waitForTimeout(1500);
console.log("items2:", await p.evaluate(() => [...document.querySelectorAll("[data-lelu-radial-menu] button[aria-label]")].map((x) => x.getAttribute("aria-label"))));
const earth = p.locator('[data-lelu-radial-menu] button[aria-label="Earth"]').first();
console.log("earth count", await earth.count());
if (await earth.count()) {
  await earth.click({ force: true });
  await p.waitForTimeout(6000);
  console.log("after earth: eagle=", await p.locator("[data-lelu-eagle-eye]").count(), "canvas=", await p.locator("canvas").count(), "text=", (await p.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 200))));
  await p.screenshot({ path: "docs/missions/h1-59/evidence/full-app-check-2026-12-22/eagle-390.png" });
}
await b.close();
