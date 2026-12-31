/**
 * Demonstration B: the browser changes form nine times and its tabs seven times while the same pages stay open.
 * The pages are served here so that a reload can be counted: each says how often it was loaded, and keeps what
 * was typed into it. A page that was remounted would lose both.
 *   node scripts/environment/browser.mjs [prefix] [phone|desktop] [move: only the moving and resizing]
 */
import { createServer } from "node:http";
import { atRest, choose, closeControls, launch, open, openWindow, settled, shot } from "./lib.mjs";
const [prefix = "b", device = "phone"] = process.argv.slice(2);
const loads = {};
const PAGES = { tides: ["Harbour tides", "#0b4a63", "High water 06:42 and 19:08. Low water 12:51. Small boats should wait for the second flood."], orchard: ["The old orchard", "#3d5a2a", "Forty trees, nine of them older than the house. The russets keep until March."], letters: ["Letters from Oslo", "#5a2a4a", "The ferry was late again, and the light was worth it."], relay: ["Relay notes", "#2a2f5a", "Four contacts, one coil. Listen for the click, not the lamp."] };
const server = createServer((q, r) => {
  const id = q.url.split("/")[1].split("?")[0], p = PAGES[id];
  if (!p) return r.writeHead(404).end();
  loads[id] = (loads[id] ?? 0) + 1;
  r.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><title>${p[0]}</title><meta name=viewport content="width=device-width"><body style="margin:0;font:18px/1.6 Georgia;background:#fbf8f1;color:#222"><div style="background:${p[1]};color:#fff;padding:34px 20px 22px"><h1 style="margin:0;font-size:30px">${p[0]}</h1></div><div style="padding:18px 20px"><p>${p[2]}</p><input id=n placeholder="A note" style="font-size:16px;padding:8px;width:80%"><p><a href="/${id}?second">Next page</a></p>${`<p style="color:#666">${p[2]}</p>`.repeat(9)}</div>`);
}).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const base = `http://127.0.0.1:${server.address().port}`, b = await launch();
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  await choose(page, "ocean");
  await closeControls(page);
  await settled(page, "ocean");
  await openWindow(page, "browser");
  await page.waitForSelector(".lbr-address input", { timeout: 20000 });
  const ids = Object.keys(PAGES);
  for (const [i, id] of ids.entries()) {
    if (i) await page.evaluate(() => document.querySelector('button[aria-label="New tab"]').click());
    await page.fill(".lbr-address input", `${base}/${id}`);
    await page.press(".lbr-address input", "Enter");
    await page.waitForFunction((n) => document.querySelectorAll(".lbf-pane iframe").length === n, i + 1, { timeout: 8000 });
    await page.waitForTimeout(250);
  }
  const frame = (id) => page.frames().find((f) => f.url().includes(`/${id}`));
  for (const id of ids) { for (let i = 0; i < 60 && !frame(id); i++) await page.waitForTimeout(250); await frame(id).waitForSelector("#n"); await frame(id).evaluate((t) => { document.getElementById("n").value = `kept ${t}`; window.scrollTo(0, 60); }, id); }
  const intact = async () => { const got = []; for (const id of ids) got.push(await frame(id)?.evaluate(() => document.getElementById("n").value).catch(() => "gone")); return got.every((v, i) => v === `kept ${ids[i]}`) && ids.every((id) => loads[id] === 1); };
  check("four pages are open and running", (await intact()), JSON.stringify(loads));
  const click = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error(`no ${s}`); e.click(); }, sel);
  const arrange = async (sel) => { await page.evaluate(() => { if (!document.querySelector(".lba")) document.querySelector("[data-browser-arrange]").click(); }); await page.waitForSelector(".lba"); if (sel) await click(sel); };
  const done = () => page.evaluate(() => document.querySelector(".lba header button")?.click());
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 12000 }).catch(() => {});
  await arrange();
  await page.waitForTimeout(250);
  await shot(page, `${prefix}-0-arrange`);
  const only = process.argv[4], forms = only ? ["immersive"] : ["conventional", "floating", "spatial", "split", "research", "documents", "canvas", "galaxy", "immersive"], tabs = ["bubbles", "bubbles", "shards", "strip", "branches", "notes", "nodes", "petals", "bubbles"];
  for (const [i, f] of forms.entries()) {
    if (forms[i - 1] === "immersive") await click("[data-browser-chrome]");
    await arrange(`[data-browser-form="${f}"]:not(.lbr)`);
    await click(`[data-browser-tabs="${tabs[i]}"]`);
    await done();
    await page.waitForTimeout(560);
    const seen = await page.evaluate(() => [...document.querySelectorAll('.lbf-pane[data-shown="true"]')].length);
    check(`${f} with ${tabs[i]}`, (await page.getAttribute(".lbf", "data-form")) === f && (await intact()), `${seen} pages in view`);
    await shot(page, `${prefix}-${i + 1}-${f}`);
  }
  await click("[data-browser-chrome]");
  await arrange('[data-browser-form="documents"]:not(.lbr)');
  await done();
  await page.waitForTimeout(500);
  // The pages must have stopped sliding into the new form, or the starting place is read halfway.
  await atRest(page);
  await page.waitForTimeout(1500);
  // Real pointer: drag the front page by its bar, then resize it by its corner.
  const box = (s) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s);
  /** Where a page is once it is DRAWN where the app put it: standing still is not enough, a starved browser may not have begun to move it. */
  const rest = async (q) => {
    const read = () => page.evaluate((q) => { const e = document.querySelector(q), field = document.querySelector(".lbf"), r = e.getBoundingClientRect(), f = field.getBoundingClientRect(), k = f.width / field.offsetWidth /* a desktop draws the interface a little larger */, t = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(e.style.transform); return { box: { x: r.x, y: r.y, w: r.width, h: r.height }, off: Math.max(Math.abs(r.width - k * parseFloat(e.style.width)), Math.abs(r.height - k * parseFloat(e.style.height)), Math.abs(r.x - f.x - k * t[1]), Math.abs(r.y - f.y - k * t[2])) }; }, q);
    for (let i = 0; i < 60; i++) { const n = await read(); if (n.off < 4) { await page.waitForTimeout(300); const again = await read(); if (again.off < 4 && Math.abs(again.box.x - n.box.x) < 1) return again.box; } await page.waitForTimeout(150); }
    throw new Error(`the page never arrived where the app put it: ${JSON.stringify(await read())} ${await page.evaluate((q) => document.querySelector(q).getAttribute("style") + " field " + JSON.stringify(document.querySelector(".lbf").getBoundingClientRect()) + " " + document.getAnimations().filter((a) => a.effect?.target?.closest?.(".lbf")).map((a) => `${a.transitionProperty ?? a.animationName}:${a.playState}:${Math.round(a.currentTime)}`).join(), q)}`);
  };
  const live = '.lbf-pane[data-live="true"]', b0 = await rest(live), bar = await box(`${live} .lbf-bar b`);
  const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(520); };
  await drag(bar.x + 30, bar.y + 8, -20, -70);
  const b1 = await rest(live);
  check("a page moves under the finger", Math.abs(b1.x - b0.x + 20) < 6 && Math.abs(b1.y - b0.y + 70) < 6, JSON.stringify([b0, b1].map((q) => [Math.round(q.x), Math.round(q.y)])));
  const grip = await box(`${live} .lbf-grip`);
  await drag(grip.x + 18, grip.y + 18, -60, -80);
  const b2 = await rest(live);
  check("a page is resized by its corner", Math.abs(b2.w - b1.w + 60) < 6 && Math.abs(b2.h - b1.h + 80) < 6);
  await arrange('[data-op="dock-bottom"]');
  await done();
  await page.waitForTimeout(500);
  await shot(page, `${prefix}-10-docked`);
  await arrange('[data-op="dock-bottom"]');
  await page.fill(".lba input", "Evening");
  await click('[data-op="save"]');
  const saved = await rest(live);
  await page.fill(".lba input", "Trip");
  await click('[data-op="group"]');
  await click(".lba-row:last-child button");
  await done();
  await click('.lbf-pane[data-live="true"]') ;
  await page.waitForTimeout(400);
  check("reset returns to the world's own form", (await page.getAttribute(".lbf", "data-form")) === "floating");
  await arrange('[data-restore="Evening"]');
  await done();
  await page.waitForTimeout(550);
  const back = await rest(live);
  check("a saved layout comes back", (await page.getAttribute(".lbf", "data-form")) === "documents" && Math.abs(back.x - saved.x) < 3 && Math.abs(back.w - saved.w) < 3, JSON.stringify([saved, back].map((q) => [Math.round(q.x), Math.round(q.w)])));
  await click(`${live} .lbf-bar button[aria-label^="Minimise"]`);
  await page.waitForSelector("[data-tray]", { timeout: 4000 });
  await click("[data-tray]");
  await click(`${live} .lbf-bar button[aria-label^="Maximise"]`);
  await page.waitForTimeout(500);
  check("minimise, bring back, maximise", (await box(live)).w > (device === "desktop" ? 500 : 380));
  check("after all of it every page is the same running page", await intact(), JSON.stringify(loads));
  // Navigation still works in the transformed browser.
  await page.fill(".lbr-address input", `${base}/tides?again`);
  await page.press(".lbr-address input", "Enter");
  await page.waitForTimeout(700);
  await click('button[aria-label="Back"]');
  await page.waitForTimeout(700);
  check("going somewhere and back works", /relay|tides|letters|orchard/.test(await page.inputValue(".lbr-address input")) && !/again/.test(await page.inputValue(".lbr-address input")), await page.inputValue(".lbr-address input"));
  check("no page errors", !errors.length, errors.join());
} catch (e) { failed++; const pg = b.contexts()[0]?.pages()[0]; await pg?.screenshot({ path: "/tmp/m47/fail.png", scale: "css" }).catch(() => {}); console.log(await pg?.evaluate(() => document.querySelector(".lbf")?.outerHTML.slice(0, 1500))); console.log("FAIL", String(e).slice(0, 500)); } finally { await b.close(); server.close(); }
process.exit(failed ? 1 : 0);
