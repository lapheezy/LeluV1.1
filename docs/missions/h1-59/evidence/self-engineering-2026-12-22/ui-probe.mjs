import { chromium } from "playwright";
const ctx = await chromium.launchPersistentContext("/tmp/lelu-backup-profile", {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"],
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(7500);
console.log("labels", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => { const r = b.getBoundingClientRect(); return r.width && r.height ? (b.getAttribute("aria-label") || b.innerText.trim().slice(0, 20)) : null; }).filter(Boolean).slice(0, 30))));
console.log("text", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 260));
await page.screenshot({ path: "/tmp/phase2-loaded.png" });
await ctx.close();
