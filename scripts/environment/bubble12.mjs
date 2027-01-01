/**
 * Round 12: the notification bubble driven in the real app, phone (real touch input) and desktop (mouse):
 * count only at rest, tap opens and closes, drag saves, reload restores, long press hides, Controls and a new
 * notification bring it back. Then the browser themes in Fixed, Cycle and Random while the cosmos stays put.
 * A cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/bubble12.mjs [phone|desktop|stall|browsers]   (each part runs alone; no argument runs all of them)
 */
import { launch, open, state } from "./lib.mjs";
const only = process.argv[2] ?? "all";
const b = await launch();
let failed = 0;
const ok = (n, c, d = "") => { console.log(`${c ? "PASS" : "FAIL"} ${n} ${d}`); if (!c) failed++; };
for (const desktop of [false, true]) {
  if (only !== "all" && only !== (desktop ? "desktop" : "phone")) continue;
  const { page, errors, context } = await open(b, { desktop });
  // A finger on the phone profile (real touch events from the browser), the mouse on desktop.
  const cdp = desktop ? null : await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const down = (x, y) => desktop ? page.mouse.move(x, y).then(() => page.mouse.down()) : touch("touchStart", x, y);
  const move = (x, y) => desktop ? page.mouse.move(x, y) : touch("touchMove", x, y);
  const up = () => desktop ? page.mouse.up() : touch("touchEnd");
  await page.waitForTimeout(1800);
  // real notification store
  await page.evaluate(async () => {
    const mod = await import("/src/core/notifications/NotificationProvider.ts");
    const p = mod.default.getInstance();
    p.clearHistory();
    p.notify({ title: "Eagle Eye found a new thread", body: "Three related notes are waiting in the workspace.", type: "info" });
    p.notify({ title: "Self-study finished", body: "The latest check on model architectures is done.", type: "info" });
  });
  await page.waitForTimeout(500);
  let s = await page.evaluate(() => {
    const b = document.querySelector("[data-notify-bubble]"), c = document.querySelector("[data-notify-count]");
    const r = b.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, count: c?.textContent, bubbleText: b.innerText.trim(), panel: !!document.querySelector("[data-notify-panel]") };
  });
  ok(`${desktop ? "desktop" : "phone"} rest: badge count only, no notification text`, s.count === "2" && s.bubbleText === "2" && !s.panel, JSON.stringify(s));
  // Measured against the real boxes, not assumed from a height.
  const clear = await page.evaluate(() => {
    const b = document.querySelector("[data-notify-bubble]").getBoundingClientRect();
    const find = { readout: document.querySelector('[data-testid="eagle-eye-readout"]'), filter: document.querySelector('[data-testid="eagle-eye-filter"]'), composer: document.querySelector(".ccx-bar"), workspace: [...document.querySelectorAll("button, a")].find((e) => /your workspace/i.test(e.innerText)) };
    return Object.entries(find).map(([name, e]) => { if (!e) return { name, missing: true }; const r = e.getBoundingClientRect(); return { name, box: [r.x, r.y, r.width, r.height].map(Math.round), over: b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top }; });
  });
  ok(`${desktop ? "desktop" : "phone"} rest: clear of Eagle Eye readout and filter, workspace button and chat bar`, clear.every((c) => !c.missing && !c.over), JSON.stringify(clear));
  // tap to open list
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  if (desktop) await page.mouse.click(cx, cy); else await page.touchscreen.tap(cx, cy);
  await page.waitForTimeout(400);
  s = await page.evaluate(() => {
    const b = document.querySelector("[data-notify-bubble]").getBoundingClientRect(), p = document.querySelector("[data-notify-panel]")?.getBoundingClientRect();
    const rows = [...document.querySelectorAll("[data-notify-record]")].map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 60));
    const vw = innerWidth, vh = innerHeight;
    return { b: { x: b.x, y: b.y, w: b.width, h: b.height }, p: p && { x: p.x, y: p.y, w: p.width, h: p.height }, rows, vw, vh };
  });
  const p = s.p;
  ok(`${desktop ? "desktop" : "phone"} tap opens list beside bubble`, !!p && s.rows.length === 2 && p.w <= 300 && p.h <= 360 && (p.x + p.w <= s.b.x || p.x >= s.b.x + s.b.w) && p.x >= 0 && p.x + p.w <= s.vw && p.y >= 0 && p.y + p.h <= s.vh, JSON.stringify(s));
  // tap again closes
  if (desktop) await page.mouse.click(cx, cy); else await page.touchscreen.tap(cx, cy);
  await page.waitForTimeout(300);
  ok(`${desktop ? "desktop" : "phone"} tap again closes list`, await page.evaluate(() => !document.querySelector("[data-notify-panel]")));
  // drag to the left side
  const tx = desktop ? 400 : 90, ty = desktop ? 300 : 380;
  // When each pointer event was made and when the page got it, so a slow machine can be told from a fault.
  await page.evaluate(() => { window.__ptr = []; for (const k of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window.addEventListener(k, (e) => window.__ptr.push(`${k.slice(7)} made ${Math.round(e.timeStamp)} got ${Math.round(performance.now())}`), true); });
  await down(cx, cy);
  for (let i = 1; i <= 12; i++) { await move(cx + ((tx - cx) * i) / 12, cy + ((ty - cy) * i) / 12); await page.waitForTimeout(20); }
  await up();
  await page.waitForTimeout(300);
  const moved = await page.evaluate(() => { const r = document.querySelector("[data-notify-bubble]")?.getBoundingClientRect(); return { x: r ? Math.round(r.x) : -999, y: r ? Math.round(r.y) : -999, saved: localStorage.getItem("lelu.notify.bubble.v1") }; });
  if (moved.x === -999) console.log("pointer events:", (await page.evaluate(() => window.__ptr)).join(" | "));
  ok(`${desktop ? "desktop" : "phone"} drag moves bubble and saves position`, Math.abs(moved.x - (tx - 20)) < 12 && Math.abs(moved.y - (ty - 20)) < 12 && !!moved.saved && moved.saved.includes('"x"'), JSON.stringify(moved));
  // reload restores position
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 }); await page.waitForSelector("[data-notify-bubble]", { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(2500);
  const after = await page.evaluate(() => { const r = document.querySelector("[data-notify-bubble]")?.getBoundingClientRect(); const c = document.querySelector("[data-notify-count]")?.textContent; return r ? { x: Math.round(r.x), y: Math.round(r.y), c } : { x: -1, y: -1, c: null }; });
  ok(`${desktop ? "desktop" : "phone"} reload restores dragged position and count`, !!after && Math.abs(after.x - moved.x) < 3 && Math.abs(after.y - moved.y) < 3 && after.c === "2", JSON.stringify(after));
  // long press hides
  const bx = after.x + 20, by = after.y + 20;
  await down(bx, by); await page.waitForTimeout(650); await up();
  await page.waitForTimeout(350);
  const hidden = await page.evaluate(() => ({ bubble: !!document.querySelector("[data-notify-bubble]"), saved: localStorage.getItem("lelu.notify.bubble.v1") }));
  ok(`${desktop ? "desktop" : "phone"} long press hides bubble`, !hidden.bubble && hidden.saved.includes('"hidden":true'), JSON.stringify(hidden));
  // Controls restore
  await page.click(".ccx-plus");
  await page.waitForSelector("[data-core-controls]", { timeout: 10000 });
  // The sheet slides up; a tap is only aimed once it has stopped, and once the button is scrolled clear of its head and foot.
  for (let was = NaN, i = 0; i < 40; i++) { await page.waitForTimeout(160); const top = await page.evaluate(() => document.querySelector("[data-core-controls]")?.getBoundingClientRect().top ?? null); if (top === was) break; was = top; }
  const at = await page.evaluate(async () => {
    const e = document.querySelector("[data-notify-bubble-show]"), sh = e.closest("[data-core-controls]"), q = sh.getBoundingClientRect();
    for (let i = 0; i < 8; i++) { const r = e.getBoundingClientRect(); if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break; sh.scrollTop += r.top - q.top - q.height / 2; await new Promise((done) => setTimeout(done, 260)); }
    await new Promise((done) => setTimeout(done, 260));
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, free: hit === e || e.contains(hit), over: hit?.outerHTML.slice(0, 140) };
  });
  ok(`${desktop ? "desktop" : "phone"} the Controls button is reachable by a tap`, at.free, at.free ? "" : at.over);
  if (desktop) await page.mouse.click(at.x, at.y); else await page.touchscreen.tap(at.x, at.y);
  await page.waitForSelector("[data-notify-bubble]", { timeout: 6000 }).catch(() => {});
  const back = await page.evaluate(() => ({ bubble: !!document.querySelector("[data-notify-bubble]"), count: document.querySelector("[data-notify-count]")?.textContent }));
  ok(`${desktop ? "desktop" : "phone"} Controls/More button brings bubble back`, back.bubble && back.count === "2", JSON.stringify(back));
  // close sheet if still open, hide again, new notification wakes it
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(200);
  const bb = await page.evaluate(() => { const r = document.querySelector("[data-notify-bubble]").getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; });
  await down(bb.x, bb.y); await page.waitForTimeout(650); await up();
  await page.waitForTimeout(300);
  const hid2 = await page.evaluate(() => !document.querySelector("[data-notify-bubble]") && JSON.parse(localStorage.getItem("lelu.notify.bubble.v1")).hidden === true);
  await page.evaluate(async () => { const mod = await import("/src/core/notifications/NotificationProvider.ts"); mod.default.getInstance().notify({ title: "A new notification arrived", body: "The bubble comes back with the new count.", type: "info" }); });
  await page.waitForSelector("[data-notify-bubble]", { timeout: 6000 }).catch(() => {});
  const woke = await page.evaluate(() => ({ bubble: !!document.querySelector("[data-notify-bubble]"), count: document.querySelector("[data-notify-count]")?.textContent, saved: localStorage.getItem("lelu.notify.bubble.v1") }));
  ok(`${desktop ? "desktop" : "phone"} new notification brings hidden bubble back with new count`, hid2 && woke.bubble && woke.count === "3" && woke.saved.includes('"hidden":false'), JSON.stringify({ hid2, ...woke }));
  ok(`${desktop ? "desktop" : "phone"} no page errors`, errors.length === 0, errors.join(" | ").slice(0, 200));
  await page.close();
}
// A page that stalls for 0.9 s just as a drag starts: the 500 ms hold must not win over movement already queued.
if (only === "all" || only === "stall") for (const desktop of [false, true]) {
  const { page, context } = await open(b, { desktop });
  await page.waitForSelector("[data-notify-bubble]");
  const cdp = await context.newCDPSession(page), at = await page.evaluate(() => { const r = document.querySelector("[data-notify-bubble]").getBoundingClientRect(); return { x: r.x + 20, y: r.y + 20 }; });
  const send = (kind, x, y) => desktop
    ? cdp.send("Input.dispatchMouseEvent", { type: { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[kind], x, y, button: "left", buttons: kind === "up" ? 0 : 1, clickCount: 1 })
    : cdp.send("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd" }[kind], touchPoints: kind === "up" ? [] : [{ x, y }] });
  for (let round = 1; round <= 3; round++) {
    await page.evaluate(() => document.querySelector("[data-notify-bubble]")?.addEventListener("pointerdown", () => setTimeout(() => { const t = performance.now(); while (performance.now() - t < 900); }, 0), { once: true }));
    const dx = round % 2 ? -100 : 100, from = round % 2 ? at : { x: at.x - 100, y: at.y - 60 }, sent = [send("down", from.x, from.y)];
    await new Promise((done) => setTimeout(done, 120));
    for (let i = 1; i <= 5; i++) { sent.push(send("move", from.x + (dx * i) / 5, from.y + (Math.sign(dx) * 60 * i) / 5)); await new Promise((done) => setTimeout(done, 30)); }
    sent.push(send("up", from.x + dx, from.y + Math.sign(dx) * 60)); await Promise.all(sent); await page.waitForTimeout(700);
    const s = await page.evaluate(() => ({ bubble: !!document.querySelector("[data-notify-bubble]"), saved: JSON.parse(localStorage.getItem("lelu.notify.bubble.v1") ?? "{}") }));
    ok(`${desktop ? "desktop" : "phone"} stalled drag ${round}: moves, does not hide`, s.bubble && !s.saved.hidden && Math.abs(s.saved.x + 20 - from.x - dx) < 12, JSON.stringify(s));
    if (!s.bubble) break;
  }
  await page.close();
}
if (only === "all" || only === "browsers") {
  const { page, errors } = await open(b, {});
  const live = () => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const l = O.getInstance().getLive(); return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, mode: `${l.show.cosmos}/${l.show.browsers}` }; });
  const rest = async () => { await page.waitForTimeout(400); for (let i = 0; i < 900 && await page.evaluate(async () => { const { default: B } = await import("/src/core/environment/BrowserThemeEngine.ts"); return B.getInstance().coordinator.state.running; }); i++) await page.waitForTimeout(150); for (let i = 0; i < 600 && (await state(page)).running; i++) await page.waitForTimeout(150); };
  const press = async (sel) => {
    if (!(await page.$("[data-core-controls]"))) await page.click(".ccx-plus");
    await page.waitForSelector(`[data-core-controls] ${sel}`, { state: "attached", timeout: 20000 });
    await page.evaluate((q) => document.querySelector(`[data-core-controls] ${q}`).click(), sel);
    await page.waitForTimeout(300);
  };
  await press('[data-theme-where="cosmos"]'); await press('[data-environment="ocean"]'); await rest();
  await press('[data-theme-where="browsers"]'); await press('[data-environment="crystal"]'); await rest();
  let was = await live();
  ok("browsers Fixed: Crystal browsers on an Ocean cosmos", was.cosmos === "ocean" && was.browsers === "crystal" && was.mode === "fixed/fixed", JSON.stringify(was));
  for (const mode of ["cycle", "random"]) {
    await press('[data-theme-where="browsers"]'); await press(`[data-show-mode="${mode}"]`); await press('[data-show-every="300"]');
    for (let i = 1; i <= 3; i++) {
      await press("[data-show-next]"); await rest();
      const now = await live();
      ok(`browsers ${mode} ${i}: browsers change, cosmos stays`, now.cosmos === "ocean" && now.browsers !== was.browsers && now.mode === `fixed/${mode}`, `${was.browsers} -> ${now.browsers}, ${now.mode}`);
      was = now;
    }
  }
  ok("browser themes no page errors", errors.length === 0, errors.join(" | ").slice(0, 200));
}
await b.close();
process.exit(failed ? 1 : 0);
