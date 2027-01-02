// Prove Heru's phone order on an iPhone 16e in WebKit, Safari's own engine:
// the browser beside several widgets, one tap large and one tap small, and smart scroll.
//   node scripts/prove-phone-board.mjs [base-url] [output-dir]
// Writes iphone16e-*.jpg and iphone16e.json with what was measured.
import { mkdirSync, writeFileSync } from "node:fs";
import { devices, webkit } from "playwright";

const BASE = process.argv[2] ?? "http://127.0.0.1:3002/";
const OUT = process.argv[3] ?? "docs/missions/mission-47.2-widgets";
mkdirSync(OUT, { recursive: true });
const device = devices["iPhone 16e"];
const browser = await webkit.launch();
const page = await (await browser.newContext({ ...device, viewport: device.screen })).newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(String(error).slice(0, 200)));
const checks = [];
const times = {};
const check = (name, ok, seen) => { checks.push({ name, ok: Boolean(ok), seen }); console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(seen)); };
const shot = (name) => page.screenshot({ path: `${OUT}/iphone16e-${name}.jpg`, type: "jpeg", quality: 88 });
const until = (test, arg, timeout = 30000) => page.waitForFunction(test, arg, { timeout, polling: 50 }).then(() => true).catch(() => false);
const pause = (ms) => page.waitForTimeout(ms);

/** Every card on the board: is it whole, clear of the others, and is its name whole? */
const board = () => page.evaluate(() => {
  const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
  const area = document.querySelector("[data-widget-area]").getBoundingClientRect();
  const chat = [...document.querySelectorAll("[data-lelu-composer]")].map((item) => item.getBoundingClientRect()).find((r) => r.width > 40);
  const all = [...document.querySelectorAll("[data-widget-id]")].map((card) => {
    const r = card.getBoundingClientRect();
    const title = card.querySelector("[data-widget-title]");
    // The last visible line must be a whole one: nothing of a line may stick out above the cover.
    const body = card.querySelector("[data-widget-body]");
    const cover = card.querySelector("[data-widget-more]")?.getBoundingClientRect().top ?? body?.getBoundingClientRect().bottom ?? 0;
    let cutLine = false;
    for (const item of body?.querySelectorAll("li") ?? []) {
      const words = document.createRange();
      words.selectNodeContents(item);
      for (const line of words.getClientRects()) if (line.top < cover - 2 && line.bottom > cover + 2) cutLine = true;
    }
    return { kind: card.dataset.widgetKind, ...round(r), whole: r.top >= area.top - 1 && r.bottom <= area.bottom + 1, seen: r.bottom > area.top + 1 && r.top < area.bottom - 1, title: title.scrollWidth <= title.clientWidth + 1 && title.scrollHeight <= title.clientHeight + 2, cutLine };
  });
  const seen = all.filter((card) => card.seen);
  const overlaps = seen.flatMap((a, i) => seen.slice(i + 1).filter((b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1).map((b) => `${a.kind}/${b.kind}`));
  const offScreen = [...document.querySelectorAll("[data-widget-board-bar] button, [data-widget-id] button, [data-lelu-composer] button")].filter((item) => { const r = item.getBoundingClientRect(); return r.width > 0 && !item.closest(".wg-tabstrip") && (r.left < 0 || r.right > innerWidth); }).map((item) => item.getAttribute("aria-label") ?? item.textContent);
  return { seen, overlaps, offScreen, chatTop: Math.round(chat.top), chatBottom: Math.round(chat.bottom), areaBottom: Math.round(area.bottom), screen: innerHeight };
});
const fine = (state, least) => state.seen.length >= least && state.seen.some((card) => card.kind === "browser") && state.seen.every((card) => card.whole && card.title && !card.cutLine) && state.overlaps.length === 0 && state.offScreen.length === 0 && state.areaBottom <= state.chatTop && state.chatBottom <= state.screen;
const brief = (state) => ({ widgets: state.seen.map((card) => `${card.kind} ${card.w}x${card.h} at ${card.y}`), notWhole: state.seen.filter((card) => !card.whole || card.cutLine || !card.title).map((card) => card.kind), overlaps: state.overlaps, buttonsOffScreen: state.offScreen, boardEnds: state.areaBottom, chatBegins: state.chatTop });
/** Time from the finger to the first painted frame that shows the result, inside the page. */
const timed = async (selector, done, tap) => {
  await page.evaluate(([target, test]) => {
    const ready = new Function(`return (${test})()`);
    window.__took = null;
    window.addEventListener("click", () => {
      const from = performance.now();
      const look = () => (ready() ? requestAnimationFrame(() => { window.__took = performance.now() - from; }) : setTimeout(look, 4));
      look();
    }, { once: true, capture: true });
    void target;
  }, [selector, String(done)]);
  await tap();
  await until(() => window.__took !== null, null, 15000);
  return Math.round(await page.evaluate(() => window.__took));
};
const text = '[data-reading-text]';
const at = (selector) => page.locator(selector).first().evaluate((view) => Math.round(view.scrollTop));
/** A finger put down, or lifted. WebKit here has no raw touch input, so the page gets the event a finger sends. */
const finger = (selector, type) => page.locator(selector).first().evaluate((view, name) => {
  const event = new Event(name, { bubbles: true, cancelable: true });
  const point = { identifier: 1, target: view, clientX: 190, clientY: 400, pageX: 190, pageY: 400, screenX: 190, screenY: 400 };
  Object.defineProperty(event, "touches", { value: name === "touchstart" ? [point] : [] });
  Object.defineProperty(event, "changedTouches", { value: [point] });
  view.dispatchEvent(event);
}, type);

await page.goto(BASE, { waitUntil: "domcontentloaded" });
times.loadToWidgetsButtonMs = Math.round(await page.waitForFunction(() => (document.querySelector("[data-lelu-widgets-toggle]") ? performance.now() : 0), null, { polling: 20 }).then((value) => value.jsonValue()));
check("LÉLU is there in under 4 seconds", times.loadToWidgetsButtonMs < 4000, times.loadToWidgetsButtonMs);
await page.locator("[data-lelu-widgets-toggle]").tap();
const picture = await until(() => { const img = document.querySelector('[data-widget-kind="browser"] [data-page-miniature] [data-neko-tab-picture]'); return img?.complete && img.naturalWidth > 0; }, null, 45000);
await until(() => [...document.querySelectorAll("[data-widget-id]")].every((item) => item.dataset.widgetLiveStatus === "live"), null, 45000);
await pause(400);

const stamp = (await page.locator("body").innerText()).match(/LÉLU [0-9a-f]{7,}\S* · [^\n]+/)?.[0];

// 1. The browser and several others, at once.
const first = await board();
await shot("01-browser-with-five-others");
check("390x844: browser and five others, all whole, none on another, names and lines whole", picture && fine(first, 6), brief(first));
const small = await page.locator("[data-page-miniature]").evaluate((box) => { const a = box.getBoundingClientRect(); const b = box.querySelector("img").getBoundingClientRect(); return { page: `${Math.round(a.width)}x${Math.round(a.height)}`, wholeWidth: Math.abs(a.width - b.width) < 2, wholeHeight: b.bottom >= a.bottom - 2 && b.bottom <= a.bottom + 3 }; });
check("the page in the widget is the whole page, small", small.wholeWidth && small.wholeHeight, small);

// 2. Safari with its bars showing: the same phone with less height.
await page.setViewportSize(device.viewport);
await pause(900);
const short = await board();
await shot("02-safari-bars-showing");
check("390x651: browser and three others, all whole", fine(short, 4), brief(short));
await page.locator("[data-widget-board-more]").tap();
await pause(1200);
const next = await board();
await shot("03-next-page");
check("390x651: the next page shows the rest, all whole", next.seen.length >= 2 && next.seen.every((card) => card.whole) && !next.overlaps.length && !next.offScreen.length, brief(next));
await page.setViewportSize(device.screen);
await page.locator("[data-widget-area]").evaluate((area) => area.scrollTo(0, 0));
await pause(900);

// 3. One tap large, one tap small.
const isLarge = () => document.querySelector('[data-widget-kind="browser"]')?.dataset.focused === "true";
const isSmall = () => document.querySelectorAll('[data-mini]').length >= 6;
const before = brief(await board());
times.tapToLargeMs = await timed("", isLarge, () => page.locator("[data-page-miniature]").tap());
await until(() => document.querySelector("[data-reading-text] h4, [data-reading-text] p:nth-of-type(2)"));
await until(() => document.querySelector('.wg-page-phone [data-neko-tab-state="live"]'));
await pause(300);
await shot("04-one-tap-large");
const large = await page.evaluate(() => { const card = document.querySelector('[data-widget-kind="browser"]').getBoundingClientRect(); const area = document.querySelector("[data-widget-area]").getBoundingClientRect(); return { fills: card.width >= area.width - 2 && card.height >= area.height - 2, card: `${Math.round(card.width)}x${Math.round(card.height)}`, live: document.querySelector(".wg-page-phone [data-neko-tab]")?.dataset.nekoTabState, words: document.querySelector("[data-reading-text]").textContent.length }; });
check("one tap shows the page large, live, with its words", large.fills && large.live === "live" && large.words > 400, large);
const sign = await page.evaluate(() => { const view = document.querySelector("[data-reading-text]"); return { says: document.querySelector(".wg-reading-bar span").textContent, below: Math.round(view.scrollHeight - view.clientHeight - view.scrollTop) }; });
check("the sign under the page does not say it ended while there is more below", sign.below > 1 && !/end of the page/i.test(sign.says), sign);

// 4. She scrolls the reading view; a finger stops her; she carries on.
await until(() => document.querySelector("[data-reading-text]").dataset.smartScroll === "moving", null, 8000);
const a = await at(text);
await pause(2000);
const b = await at(text);
await shot("05-reading-view-scrolls-by-itself");
check("the reading view moves down by itself", b - a >= 30, { from: a, to: b, inMs: 2000 });
await finger(text, "touchstart");
const c = await at(text);
await pause(1500);
const d = await at(text);
check("a finger on the screen stops it at once", d === c, { atTouch: c, after1500Ms: d });
await shot("06-stopped-by-a-finger");
await finger(text, "touchend");
await pause(1200);
const e = await at(text);
const carriedOn = await until((was) => document.querySelector("[data-reading-text]").scrollTop > was + 8, e, 6000);
check("it waits a moment, then carries on from there", e === d && carriedOn, { stillAt: e, later: await at(text) });
const field = page.locator("[data-lelu-composer] textarea:visible").first();
await field.tap();
await field.pressSequentially("wait", { delay: 40 });
const f = await at(text);
await pause(1800);
const g = await at(text);
check("writing to her stops it too", g === f, { atLastKey: f, after1800Ms: g });
await field.fill("");

times.tapToSmallMs = await timed("", isSmall, () => page.locator('[data-widget-kind="browser"][data-focused="true"] [data-widget-action="focus"]').tap());
await pause(700);
const after = brief(await board());
await shot("07-one-tap-small-again");
check("one tap brings the board back as it was", JSON.stringify(after.widgets) === JSON.stringify(before.widgets), { before: before.widgets, after: after.widgets });
check("both taps answer in under 300 ms", times.tapToLargeMs < 300 && times.tapToSmallMs < 300, { large: times.tapToLargeMs, small: times.tapToSmallMs });

// 5. The chat follows her, stops for him, and carries on.
await field.fill("list my widgets");
times.answerMs = await page.evaluate(() => new Promise((resolve) => {
  const from = performance.now();
  const had = document.querySelector(".ccx-her")?.textContent ?? "";
  document.querySelector("[data-lelu-composer] .ccx-send").click();
  const look = () => ((document.querySelector(".ccx-her")?.textContent ?? had) !== had ? resolve(Math.round(performance.now() - from)) : performance.now() - from > 20000 ? resolve(-1) : setTimeout(look, 10));
  look();
}));
check("she answers an instruction in under 4 seconds", times.answerMs >= 0 && times.answerMs < 4000, times.answerMs);
await pause(900);
const answered = await board();
await shot("08-her-answer-above-the-chat-box");
check("with her answer showing, the browser and five others still fit", fine(answered, 6), brief(answered));
const answerMoves = await until(() => document.querySelector(".ccx-last").scrollTop > 6, null, 8000);
check("her answer moves past by itself in its box", answerMoves, await at(".ccx-last"));
await page.locator(".ccx-link").evaluate((link) => link.click());
const thread = "[data-lelu-universe-thread]";
await page.locator(thread).first().waitFor({ timeout: 15000 });
const talk = async (words) => {
  const had = await page.locator(`${thread} [data-role="assistant"]`).count();
  await page.locator(".lcu-win-composer textarea").first().fill(words);
  await page.locator(".lcu-win-composer .lcu-send").first().evaluate((button) => button.click());
  return until(([count, where]) => document.querySelectorAll(`${where} [data-role="assistant"]`).length > count, [had, thread], 20000);
};
const gap = () => page.locator(thread).first().evaluate((view) => Math.round(view.scrollHeight - view.clientHeight - view.scrollTop));
for (let turn = 0; turn < 3; turn += 1) await talk("list my widgets");
await pause(1500);
const long = await page.locator(thread).first().evaluate((view) => view.scrollHeight - view.clientHeight);
check("the chat is at her newest words by itself", long > 200 && (await gap()) <= 2, { chatIsLongerBy: long, fromTheEnd: await gap() });
await shot("09-chat-follows-her");
// He puts a finger on it and looks further up while something new arrives.
await finger(thread, "touchstart");
await page.locator(thread).first().evaluate((view) => { view.scrollTop = 40; });
await page.evaluate((where) => { const line = document.querySelector(`${where} [data-role="assistant"]:last-of-type .lcu-bubble`); const more = document.createElement("p"); more.textContent = "More words arriving while his finger is on the screen. ".repeat(12); line.append(more); }, thread);
await pause(1500);
const held = await at(thread);
check("new words do not pull the chat away from under his finger", Math.abs(held - 40) <= 2, { leftAt: 40, now: held });
await finger(thread, "touchend");
await until((where) => { const view = document.querySelector(where); return view.scrollHeight - view.clientHeight - view.scrollTop <= 2; }, thread, 7000);
check("when he is done the chat carries on to the newest words", (await gap()) <= 2, { fromTheEnd: await gap() });
await talk("stop scrolling");
const offSaid = await page.locator(`${thread} [data-role="assistant"]`).last().innerText();
check("\"stop scrolling\" turns it off", /stopped scrolling/i.test(offSaid), offSaid.slice(0, 120));

check("the build stamp is clean", stamp && !stamp.includes("dirty"), stamp);
check("no page errors", pageErrors.length === 0, pageErrors);
writeFileSync(`${OUT}/iphone16e.json`, `${JSON.stringify({ device: "iPhone 16e, WebKit, touch", screen: device.screen, build: stamp, at: new Date().toISOString(), times, passed: checks.filter((item) => item.ok).length, of: checks.length, checks }, null, 2)}\n`);
await browser.close();
console.log(`${checks.filter((item) => item.ok).length} of ${checks.length}`, JSON.stringify(times));
process.exitCode = checks.every((item) => item.ok) ? 0 : 1;
