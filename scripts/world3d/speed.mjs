/**
 * How fast the 3D Studio runs on the phone profile: six seconds of one finger turning a made world without a pause, six
 * seconds of a character dancing, and six seconds of nothing, in which it must draw nothing at all. Same limits as the
 * worlds behind the chat: 50 ms average, 150 ms p95, 100 frames. Software graphics in a cloud browser, never an iPhone.
 * Everything is done by touch and keys, so it also runs on the built app, which is the one that counts:
 *   npm run build && npx vite preview --host 127.0.0.1 --port 3100, then
 *   LELU_BASE=http://127.0.0.1:3100/ node scripts/world3d/speed.mjs
 */
import { launch, open } from "../environment/lib.mjs";
const b = await launch(), { page, context } = await open(b), cdp = await context.newCDPSession(page); let failed = 0;
await page.getByText("Command Palette").first().dispatchEvent("click"); await page.keyboard.type("3D Studio", { delay: 30 }); await page.waitForTimeout(400); await page.keyboard.press("Enter"); await page.waitForSelector(".w3-canvas", { timeout: 60000 });
const idle = () => page.waitForFunction(() => !document.querySelector(".w3-view")?.hasAttribute("data-busy"), null, { timeout: 60000 }), press = async (n) => { const l = page.locator(`[data-w3="${n}"]:visible`).first(); await l.scrollIntoViewIfNeeded(); await l.tap(); await page.waitForTimeout(300); };
await page.locator('[data-w3="prompt"]').fill("a wooden treasure chest beside two red mushrooms"); await press("make"); await idle(); await press("tab-character"); await press("figure"); await idle(); await press("motion-dance"); await idle(); if (await page.locator('[data-w3="bar-play"][aria-pressed="true"]').count()) await press("bar-play");
await page.waitForTimeout(3000);
const clock = (ms) => page.evaluate((t) => new Promise((ok) => { const c = document.querySelector(".w3-canvas"), d0 = Number(c.dataset.frames), f = []; let l = performance.now(); const s = l, go = () => { const n = performance.now(); f.push(n - l); l = n; if (n - s < t) requestAnimationFrame(go); else { f.sort((a, z) => a - z); ok({ frames: f.length, averageMs: +(f.reduce((a, z) => a + z, 0) / f.length).toFixed(1), p95Ms: Math.round(f[Math.floor(f.length * 0.95)]), worstMs: Math.round(f.at(-1)), drawn: Number(c.dataset.frames) - d0 }); } }; requestAnimationFrame(go); }), ms);
const say = (name, r, ok) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${JSON.stringify(r)}`); }, held = (r) => r.averageMs <= 50 && r.p95Ms <= 150 && r.frames >= 100;
const c = await page.evaluate(() => { const q = document.querySelector(".w3-canvas"), r = q.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, triangles: Number(q.dataset.triangles), size: [q.width, q.height] }; });
const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const run = clock(6000); await touch("touchStart", [[c.x, c.y]]); for (let i = 0, t = Date.now(); Date.now() - t < 6000; i++) { await touch("touchMove", [[c.x + Math.sin(i / 9) * 80, c.y + Math.sin(i / 17) * 30]]); await page.waitForTimeout(12); } await touch("touchEnd", []);
const turn = await run; say("turning the world", { ...turn, triangles: c.triangles, canvas: c.size }, held(turn) && turn.drawn > 60);
await page.waitForTimeout(1500); await page.locator('[data-w3="bar-play"]').tap(); await page.waitForTimeout(800); const play = await clock(6000); say("a character dancing", play, held(play) && play.drawn > 60);
await page.locator('[data-w3="bar-play"]').tap(); await page.waitForTimeout(2500); const rest = await clock(6000); say("resting: nothing is drawn", rest, rest.drawn === 0);
await b.close(); process.exit(failed ? 1 : 0);
