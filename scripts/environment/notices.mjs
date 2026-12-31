/** Notices in every world: mid-arrival and settled pictures, priority, expanding, keeping, dismissing, history. */
import { choose, closeControls, launch, open, settled, shot } from "./lib.mjs";
const [prefix = "n", ...only] = process.argv.slice(2), ids = only.length ? only : ["ocean", "forest", "flower", "crystal", "circuit", "doodle"];
const b = await launch();
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
const notify = (page, p) => page.evaluate(async (q) => { const { default: P } = await import("/src/core/notifications/NotificationProvider.ts"); const { default: M } = await import("/src/core/multichat/MultiChatStore.ts"); P.getInstance().notify({ ...q, conversationId: q.elsewhere ? "another" : M.getInstance().getActiveId() }); }, p);
const cards = (page) => page.evaluate(() => [...document.querySelectorAll("[data-notice-card]")].map((c) => ({ t: c.querySelector("b").textContent, entry: c.dataset.entry, tone: c.dataset.tone, open: c.dataset.open })));
try {
  const { page, errors } = await open(b);
  // Presence Core decides whether a notice may appear at all: one about another conversation does not.
  await notify(page, { type: "reply", title: "Said in another chat", elsewhere: true, tag: "e" });
  await page.waitForTimeout(500);
  check("a notice about another conversation stays off the screen", (await cards(page)).length === 0);
  for (const id of ids) {
    await choose(page, id);
    await closeControls(page);
    await settled(page, id);
    await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 12000 }).catch(() => {});
    await notify(page, { type: "proactive", title: `The orchard study is ready (${id})`, body: "Eleven sources agreed on the grafting dates. Two did not, and I kept both answers with their reasons so you can compare them yourself when you have a moment.", tag: `s-${id}`});
    await page.waitForSelector("[data-notice-card]", { timeout: 6000 });
    // Settled first, with the pointer resting on it (which keeps it, as for a person); then the arrival is wound
    // back and held at a known moment, because a slow software renderer cannot be trusted to be on time.
    const at = (ms) => page.evaluate((t) => { const c = document.querySelector("[data-notice-card]"); for (const a of c?.getAnimations({ subtree: true }) ?? []) if (t === null) a.finish(); else { a.pause(); a.currentTime = t; } const r = c?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height, paper: getComputedStyle(c).backgroundColor }; }, ms);
    await at(null);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const box = await at(null);
    await page.mouse.move(box.x + 60, box.y + box.h / 2);
    // Eagle Eye's text changes while the app runs: the notice has to follow it within a second. Both are read at once.
    let eye = 0;
    for (let k = 0; k < 5; k++) {
      eye = await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('[data-testid="eagle-eye-readout"], [data-testid="eagle-eye-filter"]')].map((e) => e.getBoundingClientRect().bottom)));
      Object.assign(box, await at(null));
      if (box.y >= eye) break;
      await page.waitForTimeout(200);
    }
    check(`${id}: it is made of the environment and covers no control`, !/rgba\(.*, 0\)|transparent/.test(box.paper) && box.y >= eye, JSON.stringify({ ...box, eye }));
    await shot(page, `${prefix}-${id}-2-here`);
    const [c] = await cards(page);
    console.log(JSON.stringify(c));
    check(`${id}: it stays while the pointer rests on it`, !!c);
    await at(430);
    await shot(page, `${prefix}-${id}-1-arriving`);
    await at(null);
    if (id === "ocean" && !(await cards(page)).length) { await notify(page, { type: "proactive", title: "Again", body: "Long enough to be cut short on the card and so worth opening in full. ".repeat(4), tag: "again" }); await page.waitForSelector("[data-notice-card]"); }
    if (id === "ocean") {
      await page.click('[data-notice-card] button[aria-label="Show all"]');
      check("it opens to its full text", (await cards(page))[0].open === "true");
      await page.mouse.move(5, 830);
      await page.waitForTimeout(6500);
      check("being read, it does not leave by itself", (await cards(page)).length === 1);
      await notify(page, { type: "failure", title: "Sample of an urgent notice", body: "Only this check sent it. Nothing is wrong.", tag: "f1" });
      await notify(page, { type: "info", title: "Tides updated", tag: "i1" });
      await page.waitForTimeout(500);
      let now = await cards(page);
      check("the urgent one is first, the trivial one waits", now[0].tone === "danger" && !now.some((x) => /Tides/.test(x.t)) && /waiting/.test(await page.textContent("[data-notice-tray]")), JSON.stringify(now.map((x) => x.t)));
      await page.evaluate(() => { for (const a of document.getAnimations()) if (a.effect?.target?.closest?.("[data-notice-card]")) a.finish(); });
      await shot(page, `${prefix}-${id}-3-priority`);
      await page.click('[data-notice-card][data-tone="danger"] button[aria-label="Keep for later"]');
      await page.waitForTimeout(200);
      check("kept for later", /1 kept/.test(await page.textContent("[data-notice-tray]")));
      await page.click("[data-notice-tray]");
      await page.click(".nt-tray > button:last-child");
      await page.waitForTimeout(800);
      check("dismissed", (await cards(page)).length === 0);
      const hist = await page.evaluate(async () => { const { default: P } = await import("/src/core/notifications/NotificationProvider.ts"); return P.getInstance().history().map((h) => h.title); });
      check("all of them are still in the history", ["Sample of an urgent notice", "Tides updated"].every((t) => hist.includes(t)));
    } else await page.evaluate(() => document.querySelector('[data-notice-card] button[aria-label^="Dismiss"]')?.click());
    await page.waitForTimeout(700);
  }
  check("no page errors", !errors.length, errors.join());
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
