/**
 * The controls sheet on a phone, by TAPS ONLY: every tap lands on the glass where the control is drawn, and first the
 * check asks what is really there, so a control under something else fails.
 *   node scripts/environment/sheet.mjs [place|taps] [picture name part]      LELU_ENGINE=webkit for Safari's engine
 */
import { atRest, launch, open, settled, shot, state } from "./lib.mjs";
const [part = "place", tag = "phone"] = process.argv.slice(2), b = await launch(); let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const SHEET = "[data-core-controls]";
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height, b: r.bottom } : null; }, sel);
/** Scrolls the sheet (nothing else), then taps the middle of the control on the glass. */
async function tap(page, sel) {
  const at = await page.evaluate(async (s) => {
    const e = document.querySelector(s); if (!e) return { none: true };
    const sheet = e.closest("[data-core-controls]");
    if (sheet && !e.closest(".ccx-sheet-head, .ccx-sheet-foot")) { const r = e.getBoundingClientRect(), q = sheet.getBoundingClientRect(); if (r.top < q.top + 54 || r.bottom > q.bottom - 66) { sheet.scrollTop += r.top - q.top - q.height / 2; await new Promise((ok) => setTimeout(ok, 120)); } }
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, w: Math.round(r.width), h: Math.round(r.height), free: hit === e || e.contains(hit), over: hit?.outerHTML?.slice(0, 120) };
  }, sel);
  if (at.none) throw new Error(`no ${sel}`);
  if (!at.free) throw new Error(`${sel} lies under ${at.over}`);
  await page.evaluate(() => { window.__hit = null; addEventListener("click", (e) => { window.__hit = e.target; }, { capture: true, once: true }); });
  await page.touchscreen.tap(at.x, at.y);
  for (let i = 0; i < 40 && !(await page.evaluate(() => !!window.__hit)); i++) await page.waitForTimeout(50);
  const landed = await page.evaluate((s) => { const h = window.__hit; return !h ? "nothing" : h.closest(s) || !h.isConnected ? null : h.outerHTML.slice(0, 120); }, sel);
  if (landed) throw new Error(`the tap for ${sel} landed on ${landed}`);
  await page.waitForTimeout(120);
  return at;
}
const live = (page) => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const l = O.getInstance().getLive(); return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, ...{ mode: `${l.show.cosmos}/${l.show.browsers}`, every: l.show.everySeconds, time: l.show.transitionSeconds } }; });
const still = async (page, ms = 60000) => { for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(150)) if (!(await state(page)).running) return; throw new Error("the change did not end"); };
/** Choosing a world puts the sheet away, so the world is seen. */
const shut = async (page) => { await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }); await page.waitForTimeout(250); };
/** The sheet has stopped sliding. */
const calm = async (page) => { for (let was = NaN, i = 0; i < 30; i++) { await page.waitForTimeout(250); const at = await page.evaluate((q) => document.querySelector(q)?.scrollTop, SHEET); if (at === was) return; was = at; } };
const openSheet = async (page) => { if (!(await box(page, SHEET))) await tap(page, ".ccx-plus"); await page.waitForSelector(SHEET); };
try {
  const { page, errors } = await open(b);
  // What the page itself saw, printed when a check fails.
  await page.evaluate(() => { const log = (window.__log = []), t0 = performance.now(), say = (x) => { log.push(`${Math.round(performance.now() - t0)} ${x}`); if (log.length > 40) log.shift(); }; for (const n of ["pointerdown", "click"]) addEventListener(n, (e) => say(`${n} ${e.target.tagName} ${(e.target.getAttribute?.("aria-label") ?? e.target.textContent ?? "").slice(0, 24)} trusted=${e.isTrusted}`), true); let was = false; setInterval(() => { const is = !!document.querySelector("[data-core-controls]"); if (is !== was) say(is ? "SHEET OPEN" : "SHEET CLOSED"); was = is; }, 10); });
  const place = async (name) => {
    const s = await box(page, SHEET), bar = await box(page, ".ccx-bar"), eye = Math.max(...(await Promise.all(["eagle-eye-readout", "eagle-eye-filter"].map((t) => box(page, `[data-testid="${t}"]`)))).map((r) => r?.b ?? 0));
    check(`${name}: the sheet ends above the chat box and starts below the Eagle Eye notice`, s && s.b <= bar.y && s.y >= eye, `notice ends ${Math.round(eye)}, sheet ${Math.round(s.y)} to ${Math.round(s.b)}, chat box from ${Math.round(bar.y)}`);
  };
  if (part === "place") {
    await openSheet(page); await atRest(page); await place("opened");
    for (const [jump, sel] of [["worlds", '[data-section="environment"] h4'], ["mode", '[data-show-mode="cycle"]'], ["time", '[data-transition="dream"]'], ["more", '[data-section="open"] h4'], ["add", '[data-section="add"] h4']]) {
      // The notice may change its text between the tap and the reading; the controls then stay, and the heading does not: tap again.
      let t, r, s, ok = false;
      for (let i = 0; i < 3 && !ok; i++) { t = await tap(page, `[data-sheet-jump="${jump}"]`); await calm(page); [r, s] = await page.evaluate((q) => q.map((x) => { const e = document.querySelector(x).getBoundingClientRect(); return { y: e.y, b: e.bottom }; }), [sel, SHEET]); ok = r.y >= s.y + 40 && r.b <= s.b - 50; }
      check(`one tap at the foot shows ${jump}`, ok, `the button is ${t.w}x${t.h} at ${Math.round(t.y)} of 844; the part at ${Math.round(r.y)}`);
    }
    // A thumb that drags: the sheet scrolls to its end, the page behind it does not move.
    if (process.env.LELU_ENGINE !== "webkit") {
      const cdp = await page.context().newCDPSession(page);
      const finger = async (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y ? [{ x: 195, y }] : [] });
      for (let i = 0; i < 12; i++) { await finger("touchStart", 560); for (let y = 545; y > 200; y -= 25) { await finger("touchMove", y); await page.waitForTimeout(12); } await finger("touchEnd"); await page.waitForTimeout(60); }
      await page.waitForTimeout(500);
      const e = await page.evaluate((q) => { const s = document.querySelector(q); return { left: Math.round(s.scrollHeight - s.clientHeight - s.scrollTop), page: scrollY + document.documentElement.scrollTop }; }, SHEET);
      check("a thumb scrolls it to its end, and only it", e.left <= 1 && e.page === 0, JSON.stringify(e));
    }
    const r = await page.evaluate((q) => {
      const s = document.querySelector(q), all = [...s.querySelectorAll("button, input, select, textarea, a")].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.width);
      return { n: all.length, small: all.filter((x) => x.r.height < 44 || x.r.width < 44).map((x) => `${(x.e.textContent || x.e.getAttribute("aria-label")).trim().slice(0, 24)} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`), zoom: [...document.querySelectorAll(".ccx input, .ccx textarea, .ccx select")].filter((e) => e.type !== "file" && parseFloat(getComputedStyle(e).fontSize) < 16).length, wide: Math.max(s.scrollWidth - s.clientWidth, document.documentElement.scrollWidth - innerWidth), view: document.querySelector("meta[name=viewport]").content };
    }, SHEET);
    check("every control is at least 44 x 44", !r.small.length, `${r.n} controls ${r.small.join(", ")}`);
    check("no field is under 16 px, so an iPhone does not zoom; nothing slides sideways", !r.zoom && r.wide <= 0, r.view);
    await tap(page, "[data-sheet-close]"); check("its × closes it", !(await box(page, SHEET)));
    await openSheet(page); const h = await box(page, "[data-sheet-head]");
    await page.evaluate(([x, y]) => { const t = document.querySelector("[data-sheet-head] b"), ev = (n, dy) => t.dispatchEvent(new PointerEvent(n, { bubbles: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y + dy })); t.closest("[data-sheet-head]").setPointerCapture = () => {}; ev("pointerdown", 0); ev("pointermove", 60); ev("pointermove", 130); ev("pointerup", 130); }, [h.x + 90, h.y + 24]);
    await page.waitForTimeout(200); check("pulling its head down closes it", !(await box(page, SHEET)));
    await openSheet(page); await tap(page, '[data-sheet-jump="mode"]'); await calm(page); const was = await box(page, '[data-show-mode="cycle"]');
    await page.evaluate(() => { const e = document.querySelector('[data-testid="eagle-eye-readout"]'); e.style.minHeight = "150px"; }); await page.waitForFunction((q) => document.querySelector(q).getBoundingClientRect().y > 200, SHEET, { timeout: 5000 }).catch(() => {}); await place("with a longer notice"); const now = await box(page, '[data-show-mode="cycle"]'); check("a notice that grows does not move the controls", Math.abs(now.y - was.y) <= 1, `${Math.round(was.y)} then ${Math.round(now.y)}`);
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(2500);
    const s = await box(page, SHEET), bar = await box(page, ".ccx-bar"); check("on its side: above the chat box, on the screen, the notice steps aside", s.b <= bar.y && s.y >= 0 && s.h > 150 && await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="eagle-eye-readout"]')).visibility === "hidden"), `sheet ${Math.round(s.y)} to ${Math.round(s.b)}, chat box ${Math.round(bar.y)} to ${Math.round(bar.b)}`);
    await shot(page, `r3-sheet-on-its-side-${tag}`);
  } else {
    await openSheet(page); await tap(page, '[data-sheet-jump="worlds"]'); await calm(page);
    await tap(page, '[data-transition="flash"]');
    const want = async (n, f, why) => { const l = await live(page); check(n, f(l), why ?? JSON.stringify(l)); };
    await want("Flash", (l) => l.time === 0.6);
    for (const id of ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"]) { await openSheet(page); await tap(page, '[data-theme-where="cosmos"]'); await tap(page, `${SHEET} [data-environment="${id}"]`); await shut(page); await still(page); await want(`Cosmos → ${id}`, (l) => l.cosmos === id); }
    await openSheet(page); await tap(page, '[data-theme-where="browsers"]'); await tap(page, `${SHEET} [data-environment="crystal"]`); await shut(page); await still(page); await want("Browsers → crystal", (l) => l.browsers === "crystal" && l.cosmos === "matrix");
    await openSheet(page); await tap(page, '[data-theme-where="both"]'); await tap(page, `${SHEET} [data-environment="doodle"]`); await shut(page); await still(page); await want("Both → doodle", (l) => l.cosmos === "doodle" && (l.browsers === null || l.browsers === "doodle"));
    await openSheet(page); await tap(page, '[data-theme-where="both"]');
    await tap(page, '[data-show-mode="random"]'); await want("Random", (l) => l.mode === "random/random");
    await tap(page, '[data-show-mode="cycle"]'); await want("Cycle", (l) => l.mode === "cycle/cycle");
    for (const s of [30, 300, 60]) { await tap(page, `[data-show-every="${s}"]`); await want(`every ${s} s`, (l) => l.every === s); }
    await tap(page, '[data-set="every"] [data-more]'); await want("+ makes 60 s into 65 s", (l) => l.every === 65);
    await tap(page, '[data-set="every"] [data-less]'); await want("− makes it 60 s again", (l) => l.every === 60);
    await tap(page, '[data-set="every"] input'); await page.keyboard.press("ControlOrMeta+a"); await page.keyboard.type("90");
    const zoom = await page.evaluate(() => visualViewport.scale); await tap(page, '[data-set="time"] [data-transition="own"]'); await want("a written number is kept when the field is left, and the page did not zoom", (l) => l.every === 90 && l.time === null && zoom === 1);
    for (const [id, s] of [["quick", 1.2], ["natural", 2.4], ["slow", 5], ["dream", 10], ["flash", 0.6]]) { await tap(page, `[data-transition="${id}"]`); await want(`transition ${id}`, (l) => l.time === s); }
    await tap(page, '[data-show-every="10"]'); await want("every 10 s", (l) => l.every === 10); await tap(page, '[data-show-every="300"]');
    await still(page); const was = (await live(page)).cosmos; await tap(page, "[data-show-next]"); await still(page); await want("Next theme now", (l) => l.cosmos !== was);
    await tap(page, '[data-transition="dream"]'); const at = (await live(page)).cosmos; await tap(page, "[data-show-next]"); await tap(page, "[data-environment-cancel]"); await still(page); await want("Cancel the change", (l) => l.cosmos === at);
    await tap(page, "[data-show-stop]"); await want("Stop, keep this look", (l) => l.mode === "fixed/fixed" && l.cosmos === at);
    await tap(page, '[data-theme-where="cosmos"]'); await tap(page, '[data-show-mode="cycle"]'); await tap(page, '[data-show-mode="fixed"]'); await want("Fixed", (l) => l.mode === "fixed/fixed");
  }
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message.slice(0, 400)}`); failed++; console.log(((await b.contexts()[0]?.pages()[0]?.evaluate(() => window.__log).catch(() => null)) ?? []).slice(-16).join("\n")); await b.contexts()[0]?.pages()[0]?.screenshot({ path: `/tmp/m47/fail-${part}.png` }).catch(() => {}); }
await b.close(); process.exit(failed ? 1 : 0);
