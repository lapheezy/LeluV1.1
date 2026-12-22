import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 140)); });
page.on("requestfailed", (r) => errs.push("REQFAIL " + r.url().slice(0, 120) + " " + (r.failure()?.errorText ?? "")));
page.on("response", (r) => { if (r.status() >= 400) errs.push("HTTP " + r.status() + " " + r.url().slice(0, 120)); });
await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(8000);
const dump = async (label) => {
  const info = await page.evaluate(() => ({
    text: document.body.innerText.replace(/\s+/g, " ").slice(0, 700),
    buttons: [...document.querySelectorAll("button,[role=button],a")].map((b) => (b.innerText || b.getAttribute("aria-label") || "").trim().slice(0, 36)).filter(Boolean).slice(0, 60),
    dialogs: document.querySelectorAll("[role=dialog]").length,
  }));
  console.log("\n### " + label, JSON.stringify(info));
};
await dump("home");
for (const name of ["Environments — touch for every place in LÉLU", "Expand creative objects", "Chat controls", "Show spatial navigation"]) {
  const b = page.locator(`button[aria-label="${name}"]`);
  if (await b.count()) {
    await b.first().click({ force: true }).catch((e) => console.log("click fail", name, String(e).slice(0, 80)));
    await page.waitForTimeout(2500);
    await dump("after " + name);
    await page.screenshot({ path: `docs/missions/h1-59/evidence/full-app-check-2026-12-22/probe2-${name.slice(0, 10).replace(/\W/g, "_")}.png` });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
  } else console.log("missing", name);
}
console.log("\nERRS", [...new Set(errs)].slice(0, 25));
await browser.close();
