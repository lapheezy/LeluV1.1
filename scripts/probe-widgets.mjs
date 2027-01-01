// Look at the widget board on desktop and iPhone: node scripts/probe-widgets.mjs [base-url] [output-dir]
import { chromium, devices } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:3002/";
const OUT = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
async function look(name, options) {
  const page = await (await browser.newContext(options)).newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.locator("[data-lelu-widgets-toggle]").click({ timeout: 45000 });
  await page.waitForFunction(() => [...document.querySelectorAll("[data-widget-id]")].every((card) => card.dataset.widgetLiveStatus !== "loading"), null, { timeout: 40000 }).catch(() => errors.push("some widgets never loaded"));
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => {
    const box = (element) => { const r = element?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map(Math.round) : null; };
    return {
      area: box(document.querySelector("[data-widget-area]")),
      chat: box([...document.querySelectorAll("[data-lelu-composer]")].find((item) => item.getBoundingClientRect().width > 40)),
      cards: [...document.querySelectorAll("[data-widget-id]")].map((card) => `${card.dataset.widgetKind} ${card.dataset.widgetLiveStatus} ${box(card)} :: ${card.querySelector("[data-widget-body]").innerText.replace(/\s+/g, " ").slice(0, 110)}`),
    };
  });
  await page.screenshot({ path: `${OUT}/probe-${name}.png` });
  console.log(name, JSON.stringify({ ...seen, errors }, null, 1));
}
await look("desktop", { viewport: { width: 1440, height: 900 } });
await look("phone", devices["iPhone 13"]);
await browser.close();
