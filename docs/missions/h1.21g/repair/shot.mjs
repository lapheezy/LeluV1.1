/**
 * H1.21G repair harness — a real 1440x900 Chromium page.
 *
 * The Cloud Browser tab could not hold 1440x900. Playwright launches its own
 * browser, so the viewport, the screenshot and the measured layout are the
 * same page. Usage:
 *   node docs/missions/h1.21g/repair/shot.mjs <out.png> [url] [probe-js]
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const out = process.argv[2];
const url = process.argv[3] ?? "http://127.0.0.1:3000/";
const probe = process.argv[4] ?? "";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.waitForTimeout(9_000);

const report = await page.evaluate(() => {
  const rect = (element) => {
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const panel = document.querySelector('[data-testid="previous-work-restore"]');
  const buttons = [...document.querySelectorAll("button")].map((button) => ({
    label: (button.textContent ?? "").trim().slice(0, 120),
    rect: rect(button),
    clipped: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1,
  })).filter((button) => button.label.length > 0);
  return {
    title: document.title,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    dpr: window.devicePixelRatio,
    bodyText: (document.body.innerText ?? "").slice(0, 2000),
    panel: panel ? { rect: rect(panel), text: (panel.textContent ?? "").slice(0, 600) } : null,
    buttons,
    horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
  };
});

if (probe) {
  try {
    report.probe = await page.evaluate(probe);
  } catch (error) {
    report.probeError = String(error);
  }
  await page.waitForTimeout(1_500);
}

report.errors = errors;
await page.screenshot({ path: out, fullPage: false });
writeFileSync(out.replace(/\.png$/, ".json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out, innerWidth: report.innerWidth, innerHeight: report.innerHeight, panel: report.panel?.rect ?? null, buttons: report.buttons.length, horizontalOverflow: report.horizontalOverflow, errors: errors.slice(0, 6) }, null, 2));
await browser.close();
