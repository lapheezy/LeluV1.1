/**
 * Shared driver for the Mission 47.1 checks: opens the REAL app at phone size (390 x 844, touch) or desktop,
 * passes the sign-in gate as a guest, and saves pictures. A headless Chromium with a software rasteriser:
 * it proves what is drawn and what works, never how fast or how it feels on a real iPhone.
 */
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

export const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:3000/";
export const PICTURES = process.env.LELU_PICTURES ?? "docs/missions/mission-47-1/pictures";

export async function launch() {
  return chromium.launch({
    ...(process.env.LELU_CHROMIUM ? { executablePath: process.env.LELU_CHROMIUM } : {}),
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
}

export async function open(browser, { desktop = false, path = "", reducedMotion = "no-preference", storageState } = {}) {
  const context = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 800 }, reducedMotion, storageState }
      : { ...devices["iPhone 13"], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion, storageState },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  await enter(page);
  return { context, page, errors };
}

/** Past the sign-in gate as a guest, exactly the button a person presses. */
export async function enter(page) {
  await page.waitForFunction(() => document.querySelector("[data-workspace='genesis-unified']"), null, { timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const gate = document.querySelector("[data-lelu-signin-gate]");
    [...(gate?.querySelectorAll("button") ?? [])].find((b) => /continue/i.test(b.innerText))?.click();
  });
  await page.waitForTimeout(600);
}

export const openWindow = (page, id) =>
  page.evaluate(async (target) => {
    const { default: Bus } = await import("/src/core/cognition/UIActionBus.ts");
    return Bus.getInstance().dispatch({ type: "open_panel", target, reason: "verify", initiatedBy: "lelu" });
  }, id);

export async function shot(page, name) {
  const path = `${PICTURES}/${name}.png`;
  await page.screenshot({ path, scale: "css", timeout: 60000, animations: "allow" });
  console.log(`picture ${path}`);
  return path;
}
