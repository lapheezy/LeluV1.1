import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(25_000);
await page.screenshot({ path: "/tmp/ui-1.png", fullPage: false });
console.log("title:", await page.title());
console.log("textareas:", await page.locator("textarea").count(), "inputs:", await page.locator("input").count(), "buttons:", await page.locator("button").count());
console.log("body:", (await page.locator("body").innerText()).slice(0, 600).replace(/\n{2,}/g, "\n"));
await browser.close();
