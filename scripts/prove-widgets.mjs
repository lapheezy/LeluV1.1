// Prove the widget board in the running app with real touches, real chat and the real Neko browser.
//   node scripts/prove-widgets.mjs <desktop|phone> [base-url] [output-dir]
// Writes numbered pictures and <device>.json with what was measured at each step.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, devices, webkit } from "playwright";

const DEVICE = process.argv[2] === "phone" ? "phone" : "desktop";
const BASE = process.argv[3] ?? "http://127.0.0.1:3002/";
const OUT = process.argv[4] ?? "docs/missions/mission-47.2-widgets";
const phone = DEVICE === "phone";
mkdirSync(OUT, { recursive: true });

// The phone is an iPhone 16e in WebKit, Safari's own engine. The desktop is Chromium.
const browser = phone ? await webkit.launch() : await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext(phone ? { ...devices["iPhone 16e"], viewport: devices["iPhone 16e"].screen } : { viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(String(error).slice(0, 240)));
const checks = [];
const check = (name, ok, seen) => { checks.push({ name, ok: Boolean(ok), seen }); console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(seen)); };

const card = (kind) => page.locator(`[data-widget-kind="${kind}"]`).first();
const press = (locator) => (phone ? locator.tap() : locator.click());
const boxOf = (locator) => locator.evaluate((element) => { const r = element.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
const until = (test, arg, timeout = 30000) => page.waitForFunction(test, arg, { timeout }).then(() => true).catch(() => false);
const inNeko = (kind) => until((k) => document.querySelector(`[data-widget-kind="${k}"] [data-neko-tab-state="live"] [data-neko-tab-picture]`), kind);
const shot = async (name) => {
  // No picture counts if a card lies over the chat bar in it.
  const over = await page.evaluate(() => {
    const chat = [...document.querySelectorAll("[data-lelu-composer]")].map((item) => item.getBoundingClientRect()).find((r) => r.width > 40);
    const area = document.querySelector("[data-widget-area]")?.getBoundingClientRect();
    return chat && area ? { chatTop: Math.round(chat.top), chatBottom: Math.round(chat.bottom), boardBottom: Math.round(area.bottom), screen: innerHeight } : null;
  });
  await page.screenshot({ path: `${OUT}/${DEVICE}-${name}.jpg`, type: "jpeg", quality: 88 });
  check(`${name}: the chat bar is whole and uncovered`, over && over.boardBottom <= over.chatTop && over.chatBottom <= over.screen, over);
};
/** A finger on the phone, the mouse on the desktop. */
async function drag(from, dx, dy) {
  const at = (n) => ({ x: from.x + (dx * n) / 8, y: from.y + (dy * n) / 8 });
  if (phone) {
    // WebKit has no raw touch input here, so the page gets the pointer events a finger sends.
    const send = (type, point) => page.evaluate(([name, p]) => {
      const target = name === "pointerdown" ? document.elementFromPoint(p.x, p.y) : window;
      target.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, button: name === "pointermove" ? -1 : 0, clientX: p.x, clientY: p.y }));
    }, [type, point]);
    await send("pointerdown", at(0));
    for (let n = 1; n <= 8; n += 1) await send("pointermove", at(n));
    await send("pointerup", at(8));
  } else {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let n = 1; n <= 8; n += 1) await page.mouse.move(at(n).x, at(n).y);
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
}
async function tell(words) {
  const field = page.locator("[data-lelu-composer] textarea:visible").first();
  await field.fill(words);
  await press(page.locator("[data-lelu-composer] .ccx-send:visible").first());
}
const showAll = async () => { if (await page.locator('[data-focused="true"][data-widget-id]').count()) await press(page.locator('[data-widget-id][data-focused="true"] [data-widget-action="focus"]')); };

await page.goto(BASE, { waitUntil: "domcontentloaded" });
await press(page.locator("[data-lelu-widgets-toggle]"));
await page.evaluate(() => { window.__sameLoad = true; });

// 1. Several widgets, all live.
const allLive = await until(() => { const all = [...document.querySelectorAll("[data-widget-id]")]; return all.length >= 6 && all.every((item) => item.dataset.widgetLiveStatus === "live"); }, null, 45000);
const clockAt = await card("calendar").locator("[data-widget-lines] li").first().innerText();
await shot("01-several-widgets");
check("six widgets are live at once", allLive, await page.locator("[data-widget-id]").evaluateAll((all) => all.map((item) => `${item.dataset.widgetKind}: ${item.dataset.widgetLiveStatus}`)));
const cutCards = await page.evaluate(() => [...document.querySelectorAll('[data-widget-id][data-widget-minimized="false"]')].map((card) => {
  const body = card.querySelector("[data-widget-body]");
  return { kind: card.dataset.widgetKind, overflow: body ? body.scrollHeight - body.clientHeight : 0, hint: Boolean(card.querySelector("[data-widget-more]")) };
}));
check("a card whose text is cut off shows a scroll hint", cutCards.length >= 6 && cutCards.every((item) => item.overflow <= 4 || item.hint), cutCards);
// A news card with no headline in it is an empty card, whatever its scroll hint says.
const firstHeadlines = await page.evaluate(() => {
  const view = document.querySelector('[data-widget-kind="news"] [data-widget-body]');
  const end = view.getBoundingClientRect().bottom;
  return [...view.querySelectorAll("[data-news-headline]")].filter((item) => item.getBoundingClientRect().bottom <= end).map((item) => item.innerText.replace(/\s+/g, " "));
});
check("the small news card shows a whole headline at once", firstHeadlines.length >= 1, firstHeadlines);
const boardCut = await page.evaluate(() => { const area = document.querySelector("[data-widget-area]"); return { scrolls: area ? area.scrollHeight - area.clientHeight : 0, hint: Boolean(document.querySelector("[data-widget-board-more]")) }; });
check("a board that goes on below the edge shows a scroll hint", boardCut.scrolls <= 8 || boardCut.hint, boardCut);

// 2. Edited, moved and resized by hand.
const system = card("system");
const systemId = await system.getAttribute("data-widget-id");
const mine = page.locator(`[data-widget-id="${systemId}"]`);
await mine.scrollIntoViewIfNeeded();
if (phone) await press(mine.locator('[data-widget-action="focus"]'));
await press(mine.locator('[data-widget-action="edit"]'));
await mine.locator("[data-widget-edit-title]").fill("Heru's desk");
await mine.locator("[data-widget-edit-source]").fill("tasks, memory");
await mine.locator("[data-widget-edit-skin]").selectOption("neon");
await shot("02-editing-a-widget");
const saveButton = await mine.evaluate((card) => {
  const button = card.querySelector("[data-widget-edit-save]").getBoundingClientRect();
  const panel = card.querySelector("[data-widget-edit-form]").getBoundingClientRect();
  const over = document.elementFromPoint(button.x + button.width / 2, button.bottom - 3);
  return { whole: button.top >= panel.top && button.bottom <= panel.bottom + 1, uncovered: Boolean(over?.closest("[data-widget-edit-save]")) };
});
check("the Save button of the form is whole and uncovered", saveButton.whole && saveButton.uncovered, saveButton);
await press(mine.locator("[data-widget-edit-save]"));
await until((id) => /— Memory —/.test(document.querySelector(`[data-widget-id="${id}"] [data-widget-body]`)?.textContent ?? ""), systemId);
const edited = { title: await mine.locator("[data-widget-title]").innerText(), look: await mine.getAttribute("data-skin"), lines: (await mine.locator("[data-widget-body]").innerText()).split("\n").slice(0, 7) };
check("the edited card has its new title, look and sources", edited.title === "Heru's desk" && edited.look === "neon" && ["— Tasks & Missions —", "— Memory —"].every((line) => edited.lines.includes(line)), edited);
await showAll();
await mine.scrollIntoViewIfNeeded();
const before = await boxOf(mine);
const title = await boxOf(mine.locator(phone ? "[data-widget-drag-handle]" : "[data-widget-title]"));
await drag({ x: title.x + (phone ? 16 : 20), y: title.y + (phone ? 16 : 8) }, phone ? 20 : -210, phone ? -110 : -120);
const moved = await boxOf(mine);
const handle = await boxOf(mine.locator("[data-widget-resize]"));
await drag({ x: handle.x + handle.w - 10, y: handle.y + handle.h - 10 }, phone ? 0 : 150, phone ? 60 : 90);
const resized = await boxOf(mine);
await shot("03-moved-and-resized");
check("dragging a card does not open the workspace over the board", (await page.locator("[data-cosmos-workspace]").count()) === 0, null);
// A phone card already fills the screen width, so its width stays and its height grows.
check("it moved and grew under the hand", (moved.x !== before.x || moved.y !== before.y) && resized.h > moved.h && resized.w >= moved.w, { before, moved, resized });

// 3. Removed, then added back.
await press(mine.locator('[data-widget-action="focus"]'));
await press(mine.locator('[data-widget-action="remove"]'));
await page.waitForTimeout(300);
const gone = await page.locator('[data-widget-kind="system"]').count();
await shot("04-system-widget-removed");
await press(page.locator('[data-widget-action="add"]'));
await press(page.locator('[data-widget-add="system"]'));
await until(() => document.querySelector('[data-widget-kind="system"]')?.dataset.widgetLiveStatus === "live");
await page.waitForTimeout(700);
await shot("05-system-widget-added-back");
check("removed, then back and live", gone === 0 && (await card("system").getAttribute("data-widget-live-status")) === "live", { afterRemove: gone, afterAdd: await page.locator('[data-widget-kind="system"]').count() });

// 4. News from a real page in Neko.
const news = card("news");
await news.scrollIntoViewIfNeeded();
await press(news.locator('[data-widget-action="focus"]'));
await press(news.locator('[data-widget-action="reload"]'));
await inNeko("news");
await page.waitForTimeout(2500);
await shot("06-news-live-in-neko");
const headlines = await news.locator("[data-news-headline]").evaluateAll((all) => all.slice(0, 5).map((item) => ({ title: item.firstElementChild.textContent, source: item.querySelector("[data-news-source]").textContent, time: item.querySelector("[data-news-time]").textContent })));
const nekoTabs = await page.evaluate(() => fetch("/api/neko/tabs").then((response) => response.json()));
check("current headlines with source and time, beside the page open in Neko", headlines.length >= 3 && headlines.every((item) => item.source && item.time) && nekoTabs.tabs.some((tab) => /news\.google\.com/.test(tab.url)), { headlines, neko: nekoTabs.tabs.filter((tab) => tab.front).map((tab) => ({ title: tab.title, url: tab.url })) });
await showAll();

// 5. One widget, several tabs and browsers, and back.
const web = card("browser");
await web.scrollIntoViewIfNeeded();
await press(web.locator('[data-widget-action="focus"]'));
const seenTabs = [];
const noteTab = async () => seenTabs.push({ tab: await web.locator('.wg-tab[data-active="true"]').innerText(), address: await web.locator("[data-browser-address]").inputValue() });
await press(web.locator("[data-widget-view]", { hasText: "Wikipedia" }));
await until(() => /wikipedia/.test(document.querySelector('[data-widget-kind="browser"] [data-browser-url]')?.dataset.browserUrl ?? ""));
await inNeko("browser");
await page.waitForTimeout(1800);
await noteTab();
await shot("07-browser-tab-one");
await press(web.locator('[data-widget-action="add-view"]'));
await web.locator("[data-widget-new-view-url]").fill("https://www.nasa.gov/");
await press(web.locator("[data-widget-new-view-open]"));
await until(() => /nasa/.test(document.querySelector('[data-widget-kind="browser"] [data-neko-tab-state="live"]')?.closest("[data-browser-url]")?.dataset.browserUrl ?? ""));
await page.waitForTimeout(2500);
await noteTab();
await shot("08-browser-new-tab");
await press(web.locator('[data-widget-action="back"]'));
await inNeko("browser");
await page.waitForTimeout(700);
await noteTab();
await web.locator("[data-widget-engine]").selectOption("reader");
await until(() => !document.querySelector('[data-widget-kind="browser"] [data-neko-tab]'));
await until(() => document.querySelector('[data-widget-kind="browser"] [data-browser-view="reader"] h3')?.textContent);
await shot("09-same-page-in-the-reader");
check("the widget went to a new tab, came back, and changed browser", /wikipedia/.test(seenTabs[0].address) && /nasa/.test(seenTabs[1].address) && /wikipedia/.test(seenTabs[2].address), { seenTabs, reader: (await web.locator('[data-browser-view="reader"]').innerText()).slice(0, 120) });
await web.locator("[data-widget-engine]").selectOption("neko");
await showAll();

// 6. LÉLU does it herself: Heru only speaks to her.
await tell("make a widget called Morning Desk with tasks and memory and notifications");
await page.waitForTimeout(2500); // a second copy, if one were made, would be here by now
const made = await until(() => document.querySelector('[data-widget-kind="morning-desk"]')?.dataset.widgetLiveStatus === "live");
await card("morning-desk").scrollIntoViewIfNeeded().catch(() => undefined);
await page.waitForTimeout(600);
await shot("10-lelu-made-a-new-kind");
const copies = await page.locator('[data-widget-kind="morning-desk"]').count();
check("LÉLU made a kind of widget that did not exist, once", made && copies === 1, made && { copies, by: await card("morning-desk").getAttribute("data-widget-updated-by"), body: (await card("morning-desk").locator("[data-widget-body]").innerText()).slice(0, 160) });
await tell("switch the news widget to the BBC headlines tab");
const switched = await until(() => /bbc\.com/.test(document.querySelector('[data-widget-kind="news"] [data-news-source]')?.textContent ?? ""), null, 60000);
await card("news").scrollIntoViewIfNeeded();
if (phone) await press(card("news").locator('[data-widget-action="focus"]'));
await inNeko("news");
await page.waitForTimeout(1500);
await shot("11-lelu-switched-the-news-tab");
check("LÉLU switched the News widget to another page", switched, { by: await card("news").getAttribute("data-widget-updated-by"), tab: await card("news").locator('.wg-tab[data-active="true"]').innerText(), first: await card("news").locator("[data-news-headline]").first().innerText().catch(() => "") });
await showAll();
await tell("show me the briefings, usage and voice widgets");
await until(() => ["briefings", "usage", "voice"].every((kind) => document.querySelector(`[data-widget-kind="${kind}"]`)?.dataset.widgetLiveStatus === "live"));
await page.locator("[data-widget-area]").evaluate((area) => area.scrollTo(0, 0));
await page.waitForTimeout(600);
await shot("12-lelu-presents-several");
const old = await page.locator('[data-widget-minimized="true"]').evaluateAll((all) => all.map((item) => ({ kind: item.dataset.widgetKind, top: item.offsetTop, h: item.offsetHeight })));
const openBottom = await page.locator('[data-widget-minimized="false"]').evaluateAll((all) => Math.max(...all.map((item) => item.offsetTop + item.offsetHeight)));
check("older widgets are minimized below the new ones", old.length >= 6 && old.every((item) => item.h < 60 && item.top >= openBottom), old);
const presented = await page.locator('[data-widget-id][data-widget-updated-by="lelu"]').evaluateAll((all) => all.map((item) => `${item.dataset.widgetKind}: ${item.dataset.widgetLiveStatus}`));
check("LÉLU presents several widgets at once", ["briefings: live", "usage: live", "voice: live"].every((item) => presented.includes(item)), presented);
const openBoxes = await page.locator('[data-widget-minimized="false"][data-widget-manual="false"]').evaluateAll((all) => all.map((item) => { const r = item.getBoundingClientRect(); return { kind: item.dataset.widgetKind, x: r.x, y: r.y, w: r.width, h: r.height }; }));
const onEachOther = openBoxes.some((a, i) => openBoxes.slice(i + 1).some((b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));
check("open cards do not sit on top of each other", openBoxes.length >= 3 && !onEachOther, openBoxes);
const openTitles = await page.locator('[data-widget-minimized="false"] [data-widget-title]').evaluateAll((all) => all.map((item) => ({ title: item.textContent, fits: item.scrollWidth <= item.clientWidth + 1 })));
check("open card titles are not cut with dots", openTitles.length >= 2 && openTitles.every((item) => item.fits), openTitles);

// 7. Old information is one tap away, and folds again.
await tell("minimize the briefings widget");
await until(() => document.querySelector('[data-widget-kind="briefings"]')?.dataset.widgetMinimized === "true");
await card("memory").scrollIntoViewIfNeeded();
await press(card("memory").locator('[data-widget-action="restore"]'));
await until(() => document.querySelector('[data-widget-kind="memory"]')?.dataset.widgetMinimized === "false");
await page.waitForTimeout(700);
await page.locator("[data-widget-area]").evaluate((area) => area.scrollTo(0, area.scrollHeight));
await page.waitForTimeout(400);
const barsSeen = await page.locator("[data-widget-area]").evaluate((area) => { const view = area.getBoundingClientRect(); return [...area.querySelectorAll('[data-widget-minimized="true"]')].filter((item) => { const r = item.getBoundingClientRect(); return r.top >= view.top && r.bottom <= view.bottom + 1; }).length; });
check("the minimized bars are whole in the picture", barsSeen >= 4, barsSeen);
const barTitles = await page.locator('[data-widget-minimized="true"] [data-widget-title]').evaluateAll((all) => all.map((item) => ({ title: item.textContent, fits: item.scrollWidth <= item.clientWidth + 1 })));
check("folded bar titles are not cut with dots", barTitles.length >= 4 && barTitles.every((item) => item.fits), barTitles);
await shot("13-old-info-minimized-one-opened");
check("LÉLU minimized one widget and a tap opened an older one", (await card("briefings").getAttribute("data-widget-minimized")) === "true" && (await card("memory").getAttribute("data-widget-minimized")) === "false", { stillMinimized: await page.locator('[data-widget-minimized="true"]').evaluateAll((all) => all.map((item) => item.dataset.widgetKind)) });

await press(card("calendar").locator('[data-widget-action="restore"]'));
const clockNow = await card("calendar").locator("[data-widget-lines] li").first().textContent();
check("the clock card kept itself current with no page reload", clockNow !== clockAt && (await page.evaluate(() => window.__sameLoad === true)), { atStart: clockAt, atEnd: clockNow });
// 8. Tidy: the stacked phone layout and whole folded bars.
await press(page.locator('[data-widget-action="tidy"]'));
await page.waitForTimeout(500);
await page.locator("[data-widget-area]").evaluate((area) => area.scrollTo(0, 0));
await page.waitForTimeout(300);
await shot("14-tidy-layout");
const tidyBoxes = await page.locator('[data-widget-minimized="false"]').evaluateAll((all) => all.map((item) => { const r = item.getBoundingClientRect(); return { kind: item.dataset.widgetKind, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }));
const tidyOverlap = tidyBoxes.some((a, i) => tidyBoxes.slice(i + 1).some((b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));
const tidyStacked = !phone || tidyBoxes.every((box) => box.x === tidyBoxes[0].x && box.w === tidyBoxes[0].w);
check("tidy lays the cards out with no card on another", tidyBoxes.length >= 2 && !tidyOverlap && tidyStacked, tidyBoxes);
await page.locator("[data-widget-area]").evaluate((area) => area.scrollTo(0, area.scrollHeight));
await page.waitForTimeout(300);
await shot("15-folded-bars-whole");
const stamp = (await page.locator("body").innerText()).match(/LÉLU [0-9a-f]{7,}\S* · [^\n]+/)?.[0];
check("the build stamp is clean", stamp && !stamp.includes("dirty"), stamp);
check("no page errors", pageErrors.length === 0, pageErrors);
writeFileSync(`${OUT}/${DEVICE}.json`, `${JSON.stringify({ device: DEVICE, build: stamp, at: new Date().toISOString(), passed: checks.filter((item) => item.ok).length, of: checks.length, checks }, null, 2)}\n`);
await browser.close();
process.exitCode = checks.every((item) => item.ok) ? 0 : 1;
