/**
 * "Minimise — keeps running": a page with typed words and a scroll position is minimised and brought back, by tapping.
 *   node scripts/environment/keeps.mjs [phone|desktop]      LELU_ENGINE=webkit for Safari's engine
 */
import { createServer } from "node:http";
import { choose, launch, open, openWindow, settled, shot } from "./lib.mjs";
const device = process.argv[2] ?? "phone"; let loads = 0, failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const server = createServer((q, r) => { if (q.url !== "/tides") return r.writeHead(404).end(); loads++; r.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><title>Harbour tides</title><meta name=viewport content="width=device-width"><body style="margin:0;font:18px/1.6 Georgia;background:#fbf8f1;color:#222"><h1 style="margin:0;padding:22px;background:#0b4a63;color:#fff">Harbour tides</h1><p style="padding:0 22px">Seconds this page has been running: <b id=t>0</b><p style="padding:0 22px"><input id=n style="font:inherit;width:80%">${"<p style='padding:0 22px'>High water 06:42 and 19:08. Low water 12:51. Small boats should wait for the second flood.".repeat(14)}<script>setInterval(()=>t.textContent=+t.textContent+1,1000)</script>`); }).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const b = await launch();
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" }), press = (sel) => (device === "phone" ? page.tap(sel) : page.click(sel));
  await choose(page, "ocean"); await settled(page, "ocean");
  await openWindow(page, "browser");
  await page.waitForSelector(".lbr-address input", { timeout: 20000 });
  await page.fill(".lbr-address input", `http://127.0.0.1:${server.address().port}/tides`); await page.press(".lbr-address input", "Enter");
  let f; for (let i = 0; i < 60 && !(f = page.frames().find((x) => x.url().includes("/tides"))); i++) await page.waitForTimeout(200);
  await f.waitForSelector("#n"); await f.fill("#n", "Boat leaves at seven"); await f.evaluate(() => scrollTo(0, 60));
  const read = async () => { const x = page.frames().find((y) => y.url().includes("/tides")); return x ? x.evaluate(() => ({ typed: document.querySelector("#n").value, y: scrollY, seconds: +document.querySelector("#t").textContent })) : null; };
  await shot(page, `r3-window-1-before-${device}`);
  const before = await read();
  await press(device === "phone" ? "[data-lelu-sheet-minimize]" : '[data-lelu-module-window="browser"] [aria-label^="Minimi"]');
  await page.waitForTimeout(4000);
  check("minimised: the window is off the screen", await page.evaluate(() => { const w = document.querySelector('[data-lelu-module-window="browser"]'); return !w || w.getBoundingClientRect().width === 0; }));
  await shot(page, `r3-window-2-minimised-${device}`);
  await press('[data-tab-id="browser"]');
  await page.waitForFunction(() => document.querySelector('[data-lelu-module-window="browser"]')?.getBoundingClientRect().width > 0, null, { timeout: 10000 });
  await page.waitForTimeout(900);
  const after = await read();
  check("the page was loaded once", loads === 1, `${loads} load(s)`);
  check("what was typed and the place on the page are kept", after?.typed === "Boat leaves at seven" && Math.abs(after?.y - before.y) <= 6, `${JSON.stringify(before)} then ${JSON.stringify(after)}`);
  check("it went on running while it was away", after?.seconds >= before.seconds + 4, `${before.seconds} s then ${after?.seconds} s`);
  await shot(page, `r3-window-3-restored-${device}`);
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message.slice(0, 500)}`); failed++; }
await b.close(); server.close(); process.exit(failed ? 1 : 0);
