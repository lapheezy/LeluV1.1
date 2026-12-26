/** Smoke + screenshots at phone sizes: node scripts/speed/shots.mjs <outdir> [url]. Run via scripts/speed/run-shots.sh */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "docs/missions/speed/shots"; const url = process.argv[3] ?? "http://localhost:3000/";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
for (const [w, h] of [[390, 844], [360, 780]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 160)));
  await p.goto(url); await p.waitForTimeout(9000);
  await p.screenshot({ path: `${out}/${w}x${h}-1-home.png` });
  // long-press the centre of the core (CoreHoldGesture) and tap it, then capture
  await p.touchscreen.tap(w / 2, h * 0.42); await p.waitForTimeout(1500);
  await p.screenshot({ path: `${out}/${w}x${h}-2-tap-core.png` });
  const info = await p.evaluate(() => ({ canvases: document.querySelectorAll("canvas").length, text: document.body.innerText.slice(0, 160).replace(/\n/g, " | "), boot: !!document.getElementById("lelu-boot") }));
  console.log(w + "x" + h, JSON.stringify(info), "pageerrors:", errs.length, errs.slice(0, 3));
  await ctx.close();
}
await b.close();
