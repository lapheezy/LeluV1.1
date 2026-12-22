import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e).slice(0, 160)));
await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
const dump = async (label) => {
  const info = await page.evaluate(() => ({
    url: location.pathname + location.hash,
    text: document.body.innerText.replace(/\s+/g, " ").slice(0, 420),
    labels: [...document.querySelectorAll("[aria-label]")].map((b) => b.getAttribute("aria-label")).filter(Boolean).slice(0, 45),
    dialogs: [...document.querySelectorAll("[role=dialog]")].map((d) => d.getAttribute("aria-label") || d.className.slice(0, 30)),
  }));
  console.log("\n### " + label, JSON.stringify(info));
  await page.screenshot({ path: `docs/missions/h1-59/evidence/full-app-check-2026-12-22/probe3-${label.replace(/\W+/g, "_").slice(0, 24)}.png` });
};
const env = page.locator('button[aria-label^="Environments"]').first();
await dump("home");
await env.click({ force: true });
await page.waitForTimeout(1500);
for (const label of ["Cosmos", "Genesis Scene", "Chat Universe", "Work", "Chat workspace", "Neural Map", "Eagle Eye"]) {
  const item = page.getByText(label, { exact: true }).first();
  if (await item.count()) {
    await item.click({ force: true }).catch((e) => console.log("click fail", label, String(e).slice(0, 60)));
    await page.waitForTimeout(4500);
    await dump("env_" + label);
    for (let i = 0; i < 4; i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
    if (!(await page.locator('button[aria-label^="Environments"]').first().isVisible().catch(() => false))) {
      await page.locator('button[aria-label="Minimize Genesis"]').first().click({ force: true }).catch(() => {});
      await page.waitForTimeout(500);
    }
    await env.click({ force: true }).catch(() => {});
    await page.waitForTimeout(1200);
  } else console.log("no item", label);
}
console.log("ERRS", [...new Set(errs)].slice(0, 10));
await browser.close();
