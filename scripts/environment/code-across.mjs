/** The code that crosses the page in Matrix, in every app weight: it must move, cover the screen, and take no taps.
 *    node scripts/environment/code-across.mjs [phone|desktop]      LELU_ENGINE=webkit for Safari's engine */
import { choose, closeControls, launch, open, settled, shot } from "./lib.mjs";
const device = process.argv[2] ?? "phone", b = await launch(); let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  await choose(page, "matrix"); await closeControls(page); await settled(page, "matrix", 90000);
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  const read = () => page.evaluate(() => [...document.querySelectorAll(".env-code b")].map((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round(m.e + m.f); }));
  for (const weight of ["auto", "light", "full"]) {
    await page.evaluate(async (w) => (await import("/src/core/performance/PerformanceMode.ts")).setPerformanceMode(w, "owner", "check"), weight); await page.waitForTimeout(600);
    let mark = await page.evaluate(() => document.documentElement.dataset.leluWeight);
    // The app refuses full weight on a software renderer, rightly; a device with a graphics chip carries this mark by itself.
    if (weight === "full" && mark !== "full") { await page.evaluate(() => { document.documentElement.dataset.leluWeight = "full"; }); mark = "light, set to full by hand"; await page.waitForTimeout(400); }
    const one = await read(); await page.waitForTimeout(2000); const two = await read();
    check(`${weight}: every line and column moves`, one.length === (mark === "light" ? 18 : 13) && one.length === two.length && one.every((v, i) => v !== two[i]), `weight on the page: ${mark}; ${one.join()} then ${two.join()}`);
    const seen = await page.evaluate(() => { const tops = [...document.querySelectorAll('.env-code[data-place="behind"] b:not([data-falls])')].map((e) => Math.round(e.getBoundingClientRect().y)); return { from: Math.min(...tops), to: Math.max(...tops), high: innerHeight, taps: [...document.querySelectorAll(".env-code")].every((e) => getComputedStyle(e).pointerEvents === "none") }; });
    check(`${weight}: from under the notice to the foot of the screen, and nothing of it takes a tap`, seen.from < seen.high * .27 && seen.to > seen.high * .85 && seen.taps, JSON.stringify(seen));
    await shot(page, `r3-matrix-${weight}-${device}`);
  }
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message}`); failed++; }
await b.close(); process.exit(failed ? 1 : 0);
