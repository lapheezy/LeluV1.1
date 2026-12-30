/**
 * LÉLU — does the interface hold together? A real browser, real taps.
 *
 *   node scripts/verify-operational-ux.mjs <url> [--out dir] [--only iphone,desktop]
 *
 * Walks the app the way a person does, on phones (upright and on the side) and a
 * desktop, with a saved history in the browser: open and close the zodiac, minimize
 * and restore the Core, lower and raise the chat, open and dismiss unfinished work,
 * come back later, switch conversations, reload. After every step it measures what is
 * on screen: the message box must be reachable, and nothing may lie over it or over
 * another control. Model requests are answered here, so it spends nothing.
 *
 * Emulated Chromium, not a physical phone. Exits 1 when a check fails.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const args = process.argv.slice(2);
const url = args[0];
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
if (!url || url.startsWith("--")) { console.error("usage: node scripts/verify-operational-ux.mjs <url> [--out dir] [--only name,…]"); process.exit(2); }
const out = flag("--out", null);
const only = flag("--only", null)?.split(",");
if (out) mkdirSync(out, { recursive: true });

const DEVICES = {
  iphone: { width: 390, height: 844, touch: true },
  "android-narrow": { width: 360, height: 640, touch: true },
  android: { width: 412, height: 915, touch: true },
  landscape: { width: 844, height: 390, touch: true },
  desktop: { width: 1440, height: 900, touch: false },
};

const H = 3_600_000;
function history(now) {
  const m = (id, role, text, ago) => ({ id, role, text, timestamp: now - ago, source: role === "user" ? "local" : "ai" });
  const c = (id, title, messages) => ({ id, title, messages, createdAt: now - 90 * H, updatedAt: messages.at(-1).timestamp, pinned: false, archived: false, linkedIds: [], projectId: null, tags: [], topic: "", unread: 0, processing: false });
  return {
    "lelu.multichat.workspace.v1": { conversations: [
      c("c-now", "Weekend plan", [m("n1", "user", "What should I cook on Saturday?", H), m("n2", "assistant", "A tomato and basil risotto would suit the evening, and it leaves you leftovers for Sunday.", H - 5000)]),
      c("c-vest", "Vest pattern", [m("v1", "user", "The vest hem needs a wider drip line.", 30 * H), m("v2", "assistant", "I widened the drip line to 14 mm. Shall I carry the same width around the armholes?", 30 * H - 5000), m("v3", "user", "We still need to finish the armholes, let's come back to the armhole drip later.", 30 * H - 9000)]),
      c("c-voice", "Voice latency", [m("a1", "user", "Compare the two speech backends for me.", 50 * H), m("a2", "assistant", "The streaming backend starts sooner. Which one do you want as the default?", 50 * H - 5000)]),
      c("c-pend", "Pendant casting", [m("p1", "user", "How thick should the pendant bail be for silver?", 70 * H)]),
      c("c-old", "Holiday photos", [m("o1", "user", "Sort these by place.", 900 * H), m("o2", "assistant", "Sorted into four places.", 900 * H - 5000)]),
    ], activeId: "c-now" },
    "lelu.h1.21e.continuity.v1": { version: 1, items: [{ id: "l1", kind: "objective", text: "finish the armholes", status: "open", conversationId: "c-vest", createdAt: now - 30 * H, updatedAt: now - 30 * H, deferred: true }], active: {}, dismissed: {} },
    "lelu.presence.visit.v1": { lastActiveAt: now - 8 * H },
  };
}

/** Every control on screen that a finger cannot reach at its own centre, and what lies on it. */
const covered = () => {
  const found = [];
  for (const el of document.querySelectorAll("[data-core-chat] button, [data-core-chat] textarea, [data-core-status] button, [data-zodiac-chip] button, [data-surface-sheet] .lsf-head button, .lsn-orb-control, .cw-pill")) {
    const style = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    if (b.width < 4 || b.height < 4 || style.visibility === "hidden" || style.display === "none") continue;
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { found.push(`off screen: ${el.getAttribute("aria-label") ?? el.className}`); continue; }
    const top = document.elementFromPoint(x, y);
    if (top && top !== el && !el.contains(top) && !top.contains(el)) found.push(`${el.getAttribute("aria-label") ?? el.textContent.trim().slice(0, 30)} is under ${top.getAttribute("aria-label") ?? top.className ?? top.tagName}`);
  }
  // Panels may not lie over each other or over her last words.
  const panels = [...document.querySelectorAll("[data-surface-sheet], .ccx-last, .ccx .lpv, .ccx-bar, .ccx-ticker, .lcs-status, .lcs-open, .lzc, .cw-pill, [data-testid='cosmos-dock']")]
    .map((el) => ({ name: el.dataset.surfaceSheet ?? el.className.toString().split(" ")[0] ?? "?", b: el.getBoundingClientRect(), el })).filter((p) => p.b.width > 4 && p.b.height > 4 && getComputedStyle(p.el).display !== "none");
  for (let i = 0; i < panels.length; i += 1) for (let j = i + 1; j < panels.length; j += 1) {
    const a = panels[i], b = panels[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.b.right, b.b.right) - Math.max(a.b.left, b.b.left), h = Math.min(a.b.bottom, b.b.bottom) - Math.max(a.b.top, b.b.top);
    if (w > 3 && h > 3) found.push(`${a.name} overlaps ${b.name} by ${Math.round(w)}×${Math.round(h)}`);
  }
  return found;
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--enable-unsafe-swiftshader"] });
const results = [];

async function walk(name, device) {
  const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, deviceScaleFactor: out ? 2 : 1, isMobile: device.touch, hasTouch: device.touch, serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = [];
  const modelCalls = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));
  const answer = (route) => { if (route.request().method() === "POST") modelCalls.push(route.request().postData() ?? ""); return route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"no model in this check"}' }); };
  await page.route(/\/api\/(model|ai|proxy)/, answer);
  await page.route((u) => u.origin !== new URL(url).origin, (route) => route.abort());
  await page.addInitScript((entries) => {
    if (localStorage.getItem("ux-seeded")) return;
    localStorage.setItem("ux-seeded", "1");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value));
  }, history(Date.now()));

  let last = "";
  const check = (id, what, ok, detail = "") => { results.push({ device: name, id, what, ok, ...(ok ? {} : { detail: String(detail).slice(0, 400) }) }); if (!ok) console.log(`  FAIL ${name} ${id} ${what}: ${detail}`); };
  const box = page.locator("[data-lelu-composer] textarea");
  const step = async (id, label, wait = 700) => {
    await page.waitForTimeout(wait);
    const problems = await page.evaluate(covered);
    check("J", `${label}: nothing covers another control or her words`, problems.length === 0, problems.join("; "));
    const b = await box.boundingBox();
    check("I", `${label}: the message box is reachable`, Boolean(b) && b.y > 0 && b.y + b.height <= device.height + 1, JSON.stringify(b));
    if (out) await page.screenshot({ path: `${out}/${name}-${id}.png` });
    last = label;
  };
  const press = (selector) => (device.touch ? page.locator(selector).first().tap({ timeout: 6000 }) : page.locator(selector).first().click({ timeout: 6000 }));
  const sheet = (id) => page.locator(`[data-surface-sheet="${id}"]`).count();
  const outside = () => (device.touch ? page.touchscreen.tap(name === "landscape" ? 100 : 40, name === "landscape" ? 150 : device.height - 60) : page.mouse.click(device.width * 0.3, 300));

  try {
    await page.goto(url);
    await box.waitFor({ timeout: 60_000 });
    await box.fill("typed before anything else has loaded");
    check("M", "a letter can be typed while the rest still loads", (await box.inputValue()).startsWith("typed"));
    await box.fill("");
    await page.waitForFunction(() => performance.getEntriesByName("lelu:STAGE_WORLD").length > 0, null, { timeout: 40_000 });
    await step("01-returning", "coming back after 8 hours", 3500);
    const voiced = await page.locator(".lpv").count();
    check("E", "at most one thing is offered, once", voiced <= 1, voiced);
    check("C", "no popup offers old work", (await page.locator('[data-testid="previous-work-restore"]').count()) === 0);
    if (voiced && !(await page.locator("[data-core-chat][data-lowered]").count())) {
      await press(".lpv .lpv-later");
      await page.waitForTimeout(900);
      check("E", "Not now is an answer about all of it", (await page.locator(".lpv").count()) === 0);
    }

    // The chat, lowered to its strip and raised.
    await step("02-chat-raised", "the chat raised");
    await press('[data-testid="chat-lower"]');
    await step("03-chat-lowered", "the chat lowered");
    const strip = await page.locator('[data-testid="chat-ticker"]').boundingBox();
    check("chat", "lowered, it is one thin strip above the message box", Boolean(strip) && strip.height <= 40 && (await page.locator(".ccx-last").count()) === 0, JSON.stringify(strip));
    check("chat", "the strip carries her latest reply", (await page.locator('[data-testid="chat-ticker"]').textContent()).includes("risotto"));
    await press('[data-testid="chat-ticker"]');
    await page.waitForTimeout(500);
    check("chat", "a tap brings the conversation back", (await page.locator(".ccx-last").count()) === 1);

    // A — the zodiac, over and over.
    for (let i = 0; i < 5; i += 1) {
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
      await page.waitForTimeout(350);
      if (i === 0) await step("04-zodiac", "the zodiac open", 1600);
      if (i === 0) {
        check("zodiac", "it shows nobody's birth chart until one is entered", (await page.locator('[data-testid="zodiac-natal"]').count()) === 0);
        await page.locator('[data-testid="zodiac-no-natal"] button').click();
        const fill = (label, value) => page.locator(`[data-testid="zodiac-birth-form"] [aria-label="${label}"]`).fill(value);
        for (const [label, value] of [["Birth date", "2000-01-01"], ["Birth time", "12:00"], ["Birth place", "Greenwich"], ["Latitude", "51.4779"], ["Longitude (east +)", "0"], ["Time zone", "UTC"]]) await fill(label, value);
        await page.locator("text=Save birth data").click();
        await page.waitForTimeout(400);
        check("zodiac", "an entered chart is shown", (await page.locator('[data-testid="zodiac-natal"]').textContent()).includes("Greenwich"));
        await page.locator('[data-testid="zodiac-natal"]').scrollIntoViewIfNeeded();
        await page.locator('[data-surface-sheet="zodiac"] [aria-label="Place, houses and natal chart"]').click();
        await page.locator("text=Edit birth data").click();
        await page.locator("text=Remove birth data").click();
        await page.waitForTimeout(300);
        check("zodiac", "and can be removed", (await page.locator('[data-testid="zodiac-natal"]').count()) === 0);
      }
      check("A", `zodiac opens (${i + 1})`, (await sheet("zodiac")) === 1);
      await press('[data-surface-sheet="zodiac"] [aria-label="Close Zodiac"]');
      await page.waitForTimeout(250);
      check("A", `zodiac closes and stays closed (${i + 1})`, (await sheet("zodiac")) === 0 && (await page.locator("[data-zodiac-chip]").count()) === 0);
    }
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open")));
    await page.waitForTimeout(400);
    await press('[data-surface-sheet="zodiac"] [aria-label="Minimize Zodiac"]');
    await step("05-zodiac-chip", "the zodiac folded to a line");
    check("A", "folded, it is one line that opens again", (await page.locator("[data-zodiac-chip]").count()) === 1);
    await press("[data-zodiac-chip] .lzc-open");
    await page.waitForTimeout(400);
    check("A", "restored from the line", (await sheet("zodiac")) === 1);
    if (device.touch) {
      const head = await page.locator('[data-surface-sheet="zodiac"] h2').boundingBox();
      await page.locator('[data-surface-sheet="zodiac"] .lsf-head').dispatchEvent("pointerdown", { clientX: head.x, clientY: head.y, bubbles: true });
      await page.locator('[data-surface-sheet="zodiac"] .lsf-head').dispatchEvent("pointerup", { clientX: head.x, clientY: head.y + 120, bubbles: true });
      await page.waitForTimeout(300);
      check("A", "a swipe down folds it", (await sheet("zodiac")) === 0);
    }
    if (await page.locator("[data-zodiac-chip]").count()) await press("[data-zodiac-chip] .lzc-x");
    else await press('[data-surface-sheet="zodiac"] [aria-label="Close Zodiac"]');

    // B — the Core sheet; the Core minimized and restored.
    await press('[data-testid="core-status"]');
    await step("06-core", "the Core sheet open", 1200);
    check("B", "Eagle Eye's readout is on the Core sheet", (await page.locator('[data-surface-sheet="core"] [data-testid="eagle-eye-readout"]').count()) === 1);
    await press('[data-surface-sheet="core"] >> text=Minimize the Core');
    await step("07-core-minimized", "the Core minimized");
    check("B", "minimized, the message box stays", await box.isVisible());
    await press('[data-testid="core-restore"]');
    await page.waitForTimeout(700);
    check("B", "restored", (await page.locator('[data-testid="core-status"]').count()) === 1);

    // C, D — unfinished work, looked for and answered.
    await press('[data-testid="recovery-open"]');
    await step("08-work", "your work open");
    const count = (id) => page.locator(`[data-recovery-section="${id}"]`).getAttribute("data-count").then(Number);
    check("C", "five separate lists", (await page.locator("[data-recovery-section]").count()) === 5);
    const before = await count("suggested");
    check("D", "unfinished conversations are there to pick up", before >= 2, before);
    // The one she offered and they waved off is kept, readable, and can come back.
    await page.locator('li[data-conversation-id="c-vest"] summary').first().click();
    check("C", "what is still open can be read", await page.locator("text=finish the armholes").first().isVisible());
    if (await page.locator('[data-recovery-section="history"] li[data-conversation-id="c-vest"]').count()) {
      await press('li[data-conversation-id="c-vest"] >> text=Bring back');
      await page.waitForTimeout(400);
      check("C", "bring back puts it in the list again", (await count("suggested")) === before + 1, await count("suggested"));
    }
    const listed = await count("suggested");
    await press('[data-recovery-section="suggested"] li[data-conversation-id="c-voice"] >> text=Set aside');
    await page.waitForTimeout(400);
    check("C", "set aside leaves the list", (await count("suggested")) === listed - 1, await count("suggested"));
    check("C", "and is kept in the history", (await page.locator('[data-recovery-section="history"] li[data-conversation-id="c-voice"]').count()) === 1);
    await outside();
    await page.waitForTimeout(400);
    check("C", "a tap outside closes it", (await sheet("recovery")) === 0);

    // F — several conversations.
    for (const [id, words] of [["c-voice", "streaming backend"], ["c-pend", "pendant bail"]]) {
      await press('[data-testid="recovery-open"]');
      await page.waitForTimeout(300);
      await page.locator(`[data-surface-sheet="recovery"] li[data-conversation-id="${id}"] button`).first().click();
      await page.waitForTimeout(700);
      check("F", `switched to ${id}`, (await page.locator(".ccx-last").textContent()).includes(words), await page.locator(".ccx-last").textContent());
    }
    await step("09-switched", "another conversation");

    // H — sheets while typing.
    await box.fill("half a sentence");
    await press('[data-testid="core-status"]');
    await page.waitForTimeout(300);
    await press('[data-testid="recovery-open"]');
    await page.waitForTimeout(300);
    check("H", "one sheet at a time", (await page.locator("[data-surface-sheet]").count()) === 1);
    await (device.touch ? box.tap() : box.click());
    await page.waitForTimeout(400);
    check("H", "the message box takes the screen back, words intact", (await page.locator("[data-surface-sheet]").count()) === 0 && (await box.inputValue()) === "half a sentence");
    await box.fill("");

    // G, E — lowered, then the page is loaded again.
    await press('[data-testid="chat-lower"]');
    await page.waitForTimeout(1200);
    await page.reload();
    await box.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(6500);
    await step("10-reloaded", "after a reload");
    check("G", "the chat is still lowered", (await page.locator("[data-core-chat][data-lowered]").count()) === 1);
    await press('[data-testid="chat-ticker"]');
    await page.waitForTimeout(1500);
    check("G", "the same conversation is open", (await page.locator(".ccx-last").textContent().catch(() => "")).includes("pendant bail"), await page.locator("[data-core-chat]").textContent());
    check("E", "what was set aside is not raised again", !(await page.locator("[data-core-chat]").textContent()).includes("speech backends"));
    check("spend", "no model is asked to word an offer of old work", !modelCalls.some((body) => body.includes("opening a conversation that already exists")));
  } catch (error) {
    check("run", `after “${last}”`, false, error);
    if (out) await page.screenshot({ path: `${out}/${name}-stopped.png` }).catch(() => {});
  }
  check("errors", "no page errors", errors.length === 0, errors.join(" | "));
  await context.close();
}

/** Every optional service accepts the request and never answers. She must still be there to talk to. */
async function silence() {
  const context = await browser.newContext({ viewport: DEVICES.iphone, isMobile: true, hasTouch: true, serviceWorkers: "block" });
  const page = await context.newPage();
  const check = (what, ok, detail = "") => { results.push({ device: "all-silent", id: "M", what, ok, ...(ok ? {} : { detail: String(detail).slice(0, 400) }) }); if (!ok) console.log(`  FAIL all-silent ${what}: ${detail}`); };
  await page.route((u) => u.pathname.startsWith("/api/") || u.origin !== new URL(url).origin, () => {});
  // Persistence and sign-in look configured, and hang.
  await page.addInitScript(() => { window.__LELU_SUPABASE_URL__ = "https://silent.supabase.co"; window.__LELU_SUPABASE_PUBLISHABLE_KEY__ = "sb_publishable_silent"; });
  try {
    const started = Date.now();
    await page.goto(url, { waitUntil: "commit" });
    const box = page.locator("[data-lelu-composer] textarea");
    await box.waitFor({ timeout: 30_000 });
    await box.fill("Are you there?");
    check("the message box works while every service hangs", (await box.inputValue()) === "Are you there?");
    await page.locator("[data-lelu-composer] button", { hasText: "Send" }).tap();
    await page.waitForFunction(() => document.querySelector("[data-core-chat]")?.textContent.includes("Are you there?"), null, { timeout: 30_000 });
    check("a sent message is on screen", true);
    await page.waitForFunction(() => performance.getEntriesByName("lelu:STAGE_WORLD").length > 0, null, { timeout: 40_000 });
    check("the rest of her still arrives", true);
    if (out) { await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/all-silent.png` }); }
    console.log(`all-silent        done in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (error) { check("run", false, error); }
  await context.close();
}

await Promise.all([...(!only || only.includes("all-silent") ? [silence()] : []), ...Object.entries(DEVICES).filter(([name]) => !only || only.includes(name)).map(([name, device]) => walk(name, device))]);
await browser.close();
const failed = results.filter((r) => !r.ok);
if (out) writeFileSync(`${out}/results.json`, JSON.stringify({ at: new Date().toISOString(), engine: "Chromium, emulated devices", devices: DEVICES, results }, null, 1));
for (const name of new Set(results.map((r) => r.device))) { const mine = results.filter((r) => r.device === name); console.log(`${name.padEnd(16)} ${mine.filter((r) => r.ok).length}/${mine.length}`); }
process.exit(failed.length ? 1 : 0);
