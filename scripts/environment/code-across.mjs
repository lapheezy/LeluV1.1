/** Matrix as a device at full weight shows it (the mark is set by hand, see below): the code that crosses the page must move, and stay behind the controls.  node scripts/environment/code-across.mjs [phone|desktop] */
import { choose, closeControls, launch, open, settled, shot } from "./lib.mjs";
const device = process.argv[2] ?? "phone", b = await launch(); let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  // The app refuses full weight on a software renderer, rightly; a device with a graphics chip carries this mark by itself.
  await choose(page, "matrix"); await closeControls(page); await settled(page, "matrix", 90000);
  await page.evaluate(() => { document.documentElement.dataset.leluWeight = "full"; });
  await page.waitForSelector(".env-code b", { state: "attached", timeout: 15000 });
  const read = () => page.evaluate(() => [...document.querySelectorAll(".env-code b")].map((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.round(m.e + m.f); }));
  const one = await read(); await page.waitForTimeout(2500); const two = await read();
  check("every line and column moves", one.length === 10 && one.every((v, i) => v !== two[i]), `${one.join()} then ${two.join()}`);
  check("nothing of it takes a tap", await page.evaluate(() => [...document.querySelectorAll(".env-code")].every((e) => getComputedStyle(e).pointerEvents === "none")));
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  await shot(page, `r2-matrix-full-weight-${device}`);
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message}`); failed++; }
await b.close(); process.exit(failed ? 1 : 0);
