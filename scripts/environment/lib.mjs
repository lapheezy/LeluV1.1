/**
 * Shared driver for the Mission 47.1 checks: opens the REAL app at phone size (390 x 844, touch) or desktop,
 * passes the sign-in gate as a guest, and saves pictures. A headless Chromium with a software rasteriser:
 * it proves what is drawn and what works, never how fast or how it feels on a real iPhone.
 */
import { createRequire } from "node:module";
const { chromium, webkit, devices } = createRequire(import.meta.url)("playwright");

export const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:3000/";
export const PICTURES = process.env.LELU_PICTURES ?? "docs/missions/mission-47-1/pictures";

/** LELU_ENGINE=webkit runs a check in Safari's engine (the Linux build of it: not Safari, and not an iPhone). */
export async function launch() {
  if (process.env.LELU_ENGINE === "webkit") { const w = await webkit.launch({ headless: true }), end = w.close.bind(w); w.close = () => Promise.race([end(), new Promise((ok) => setTimeout(ok, 5000))]); return w; }
  const b = await chromium.launch({
    ...(process.env.LELU_CHROMIUM ? { executablePath: process.env.LELU_CHROMIUM } : {}),
    args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  // The software renderer sometimes never answers "close"; the checks are done by then, so do not wait for it.
  const close = b.close.bind(b);
  b.close = () => Promise.race([close(), new Promise((ok) => setTimeout(ok, 5000))]);
  return b;
}

export async function open(browser, { desktop = false, path = "", reducedMotion = "no-preference", storageState } = {}) {
  const context = await browser.newContext(
    desktop
      ? { viewport: { width: 1280, height: 800 }, reducedMotion, storageState }
      // iPhone 16e profile at the full 390 x 844 viewport (the stock descriptor subtracts browser chrome; a proof picture wants the whole screen). 2x pixels keep the software-rendering cloud browser comparable with round 13. Never a real iPhone.
      : { ...devices["iPhone 16e"], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion, storageState },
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
  // The status bar rotates through what she is studying; a line about an old failure would read as a failure of this picture.
  await page.waitForFunction(() => !/failure|failed|unreachable/i.test(document.body.innerText), null, { timeout: 20000, polling: 400 }).catch(() => console.log("NOTE the screen speaks of a failure"));
  const path = `${PICTURES}/${name}.png`;
  await page.screenshot({ path, scale: "css", timeout: 60000, animations: "allow" });
  console.log(`picture ${path}`);
  return path;
}

/** Chooses an environment with the control a person uses: "+" in the chat box, then the environment's button. */
export async function choose(page, id) {
  await page.evaluate(() => { const b = document.querySelector(".ccx-plus"); if (b?.getAttribute("aria-expanded") !== "true") b?.click(); });
  await page.waitForSelector(`[data-environment="${id}"]`, { timeout: 15000, state: "attached" });
  await page.evaluate((x) => document.querySelector(`[data-environment="${x}"]`)?.click(), id);
}
export const closeControls = (page) => page.evaluate(() => { const b = document.querySelector(".ccx-plus"); if (b?.getAttribute("aria-expanded") === "true") b.click(); });
/**
 * One of her running engines, asked inside the page. On the development server it is imported by its source file; in the
 * built app, where names are shortened, it is found among the files the page has already loaded by the methods it has.
 */
export const ask = (page, [src, methods], question, arg) =>
  page.evaluate(async ([src, methods, question, arg]) => {
    const kept = (window.__leluEngines ??= {});
    if (!kept[src]) {
      if (document.querySelector('script[src*="/@vite/client"]')) kept[src] = (await import(src)).default;
      else {
        const files = new Set([...document.querySelectorAll('script[src*="/assets/"]')].map((e) => e.src).concat([...document.querySelectorAll('link[rel="modulepreload"]')].map((e) => e.href), performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /\/assets\/[^?]+\.js$/.test(n))));
        for (const f of files) { const m = await import(f).catch(() => ({})); for (const v of Object.values(m)) if (typeof v === "function" && typeof v.getInstance === "function" && methods.every((k) => k in v.prototype)) kept[src] = v; if (kept[src]) break; }
      }
      if (!kept[src]) throw new Error(`${src} is not in the files this page has loaded`);
    }
    return new Function("engine", "arg", `return (${question})(engine, arg)`)(kept[src].getInstance(), arg);
  }, [src, methods, question.toString(), arg]);
const ENVIRONMENT = ["/src/core/environment/EnvironmentEngine.ts", ["applyPair", "restorePrevious", "languageId"]];
/** What is really on screen: read from the document and the running engine, not from what was asked for. */
export const state = (page) =>
  ask(page, ENVIRONMENT, (e) => {
    const v = e.getView(), r = document.documentElement, cs = getComputedStyle(r), stage = document.querySelector(".cosmos-theme .ws");
    return { shown: v.shown ? `${v.shown.id}@${v.shown.version}` : null, running: v.running, progress: +e.coordinator.state.progress.toFixed(3), previewing: v.previewing, attr: r.getAttribute("data-lelu-environment"), form: r.getAttribute("data-env-form"), composition: r.getAttribute("data-cosmos-composition"), paper: cs.getPropertyValue("--env-paper").trim(), world: stage?.getAttribute("data-world") ?? null, tier: stage?.getAttribute("data-world-tier") ?? null, ms: stage?.getAttribute("data-world-ms") ?? null, galaxy: document.querySelector(".cosmos-theme canvas")?.dataset.galaxy ?? null, flat: !!document.querySelector("[data-world-flat]") };
  });
/** One-shot animations and colour transitions have ended: only then can two moments be compared. */
export const atRest = (page) => page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity && !a.effect?.target?.closest?.("canvas")), null, { timeout: 6000, polling: 250 }).catch(() => console.log("NOTE something kept animating"));
export async function settled(page, id, timeout = 60000) {
  for (const end = Date.now() + timeout; Date.now() < end; await page.waitForTimeout(150)) {
    const s = await state(page);
    // Settled means drawn, not only decided: the galaxy that is on the canvas must have finished forming.
    if (!s.running && (s.shown?.split("@")[0] ?? "none") === id && (!s.galaxy || s.galaxy.endsWith(":1.00"))) return s;
  }
  throw new Error(`${id} did not settle in ${timeout} ms: ${JSON.stringify(await state(page))}`);
}
