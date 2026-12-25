/** iPhone (emulated 390×844): a Freestyle chat window beside other windows in Split, the pyramid (Tile) and Stack — does Freestyle scroll and take taps at those sizes? */
import { chromium } from "playwright";
const OUT = "docs/missions/wp21_4/shots";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
const errors = []; p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 180000 });
for (let i = 0; i < 80; i++) { if (await p.locator("[data-lelu-signin-gate]").count()) await p.evaluate(() => { const b = [...document.querySelectorAll("[data-lelu-signin-gate] button")]; (b.find((e) => /continue/i.test(e.textContent || "")) ?? b.at(-1))?.click(); }); if (await p.locator("[data-core-chat]").count()) break; await p.waitForTimeout(500); }
await p.waitForTimeout(2000);
const pick = async (m) => {
  if (!(await p.locator('[data-lelu-workspace-bar="compact"] [data-lelu-layout]').count())) await p.evaluate(() => document.querySelector('[data-lelu-workspace-bar="compact"] [aria-label="Layout"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await p.waitForTimeout(500);
  const ok = await p.evaluate(async (m) => { const { arrangeWorkspace } = await import("/src/app/scene/genesis/layout/stewardActions.ts"); const b = document.querySelector(`[data-lelu-layout="${m}"]`); if (b) { b.dispatchEvent(new MouseEvent("click", { bubbles: true })); return "button"; } return "none"; }, m);
  await p.waitForTimeout(1500);
  return ok;
};
// Each window at pyramid size: does its content scroll, and do taps reach it?
const use = () => p.evaluate(async () => {
  const res = [];
  for (const w of [...document.querySelectorAll("[data-lelu-module-window]")].filter((e) => e.getBoundingClientRect().height > 0)) {
    const scrollers = [...w.querySelectorAll("*")].filter((e) => { const cs = getComputedStyle(e); return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 4; });
    const sc = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    let scrolled = null;
    if (sc) { const t0 = sc.scrollTop; sc.scrollTop = t0 + 150; await new Promise((r) => setTimeout(r, 200)); scrolled = sc.scrollTop - t0; }
    const btn = [...w.querySelectorAll("button")].find((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top > w.getBoundingClientRect().top + 60; });
    let tap = null;
    if (btn) { const r = btn.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); tap = btn === top || btn.contains(top) ? "reachable" : "covered by " + (top?.className?.toString().slice(0, 40) ?? "?"); }
    const clipped = [...w.querySelectorAll("*")].filter((e) => { const cs = getComputedStyle(e); return cs.overflowY === "hidden" && e.scrollHeight > e.clientHeight + 8 && e.clientHeight > 80; }).map((e) => String(e.className).slice(0, 30) + ":" + (e.scrollHeight - e.clientHeight)).slice(0, 3);
    res.push({ clipped, win: w.getAttribute("data-lelu-module-window"), scrollable: !!sc, scrolledBy: scrolled, tap });
  }
  return res;
});
const title = `Freestyle phone ${Date.now() % 1e5}`;
const cid = await p.evaluate(async (title) => {
  const MC = (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance();
  const T = await import("/src/core/thread/ThreadObjects.ts");
  const c = MC.create(title);
  for (let k = 0; k < 24; k++) MC.addMessage(c.id, { id: `m${k}-${Date.now()}`, role: k % 2 ? "assistant" : "user", text: `Line ${k}: freestyle at phone window size, scroll test.`, timestamp: Date.now() - (30 - k) * 1000, source: "local" });
  const s = (o) => T.summon({ conversationId: c.id, by: "lelu", ...o });
  s({ kind: "neural-map", title: "V2 · Cognitive architecture", map: { aspect: "v2", view: "force-directed", dim: "2d", highlight: [], selected: null } });
  s({ kind: "youtube", title: "But what is a neural network?", video: { id: "aircAruvnKk", title: "But what is a neural network?", channel: "3Blue1Brown" } });
  return c.id;
}, title);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
await p.waitForSelector(`button[aria-label="Open ${title}"]`, { state: "attached", timeout: 30000 });
await p.evaluate((t) => document.querySelector(`button[aria-label="Open ${t}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), title);
await p.waitForTimeout(1500);
for (let i = 0; i < 20 && !(await p.locator("[data-thread-stage]").count()); i++) { await p.evaluate(() => document.querySelector('[data-lelu-universe-window] [data-lelu-stage="thread"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))); await p.waitForTimeout(1200); }
await p.evaluate(() => document.querySelector('[data-variant-tab="freestyle"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
await p.waitForTimeout(2500);
for (const panel of ["notifications", "settings"]) { await p.evaluate((panel) => window.dispatchEvent(new CustomEvent("genesis-show-surface", { detail: { panel } })), panel); await p.waitForTimeout(1800); }
const fs = () => p.evaluate(async () => {
  const st = document.querySelector("[data-thread-stage]"); const win = st?.closest("[data-lelu-module-window]");
  const r = (e) => e ? (({ x, y, width, height }) => `${Math.round(x)},${Math.round(y)} ${Math.round(width)}x${Math.round(height)}`)(e.getBoundingClientRect()) : null;
  const sc = document.querySelector("[data-freestyle-scroll]");
  let scrolledBy = null; if (sc && sc.scrollHeight > sc.clientHeight + 4) { const t0 = sc.scrollTop; sc.scrollTop = t0 + 150; await new Promise((x) => setTimeout(x, 200)); scrolledBy = sc.scrollTop - t0; }
  const tab = document.querySelector('[data-variant-tab]'); let tap = null; tab?.parentElement?.scrollTo?.({ left: 0 }); tab?.closest(".tx-row")?.scrollTo?.({ left: 0 }); await new Promise((x) => setTimeout(x, 150));
  if (tab) { const b = tab.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); tap = tab === top || tab.contains(top) ? "reachable" : "covered by " + String(top?.className ?? "?").slice(0, 40); }
  const obj = document.querySelector("[data-thread-stage] [data-thread-object], .fs-stage [data-object-id], .fs-stage > *");
  return { freestyle: !!document.querySelector(".fs-stage"), window: win?.getAttribute("data-lelu-module-window"), windowRect: r(win), stage: r(st), scroller: sc ? { h: sc.clientHeight, content: sc.scrollHeight, scrolledBy } : null, variantTab: tap, object: r(obj) };
});
const out = {};
// Every variant tab at phone window size: does each one take the tap and render?
const tabsCheck = async () => {
  const ids = await p.evaluate(() => [...document.querySelectorAll("[data-variant-tab]")].map((b) => b.getAttribute("data-variant-tab")));
  const res = {};
  for (const id of ids) {
    const r = await p.evaluate(async (id) => {
      const b = document.querySelector(`[data-variant-tab="${id}"]`); b.scrollIntoView({ inline: "center", block: "nearest" });
      await new Promise((x) => setTimeout(x, 250));
      const q = b.getBoundingClientRect(); const top = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
      const reachable = b === top || b.contains(top);
      b.click(); await new Promise((x) => setTimeout(x, 1200));
      const on = document.querySelector(`[data-variant-tab="${id}"]`)?.getAttribute("data-on") === "true";
      const st = document.querySelector("[data-thread-stage]"); const sr = st?.getBoundingClientRect();
      const win = st?.closest("[data-lelu-module-window]")?.getBoundingClientRect();
      return { reachable, selected: on, rendered: !!st && sr.width > 0 && sr.height > 0, insideWindow: !!win && sr.left >= win.left - 2 && sr.right <= win.right + 2 && sr.top >= win.top - 2 };
    }, id);
    res[id] = r;
  }
  await p.evaluate(() => document.querySelector('[data-variant-tab="freestyle"]')?.click());
  await p.waitForTimeout(1500);
  return res;
};
for (const [m, shot] of [["split", "fs-phone-1-split"], ["tile", "fs-phone-2-pyramid"], ["stack", "fs-phone-3-stack"]]) {
  out[m] = { ok: await pick(m), freestyle: await fs(), windows: await use() };
  if (m === "split") out[m].tabs = await tabsCheck();
  out[m].reasons = await p.evaluate(async () => (await import("/src/core/interface/WorkspaceStewardStore.ts")).default.get().log.at(-1)?.reasons);
  out[m].probe = await p.evaluate(async () => {
    const S = (await import("/src/core/interface/WorkspaceStewardStore.ts")).default;
    const st = S.get?.() ?? S.state?.() ?? S.getState?.(); const last = st?.log?.at?.(-1) ?? st?.log?.[0];
    const w = document.querySelector('[data-lelu-module-window^="chat:"]');
    const chain = []; for (let e = w; e && chain.length < 5; e = e.parentElement) chain.push(`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 24)} ${e.getAttribute("style")?.slice(0, 90) ?? ""}`);
    return { mode: st?.mode, focusIds: st?.focusIds, last: last && { what: last.what, reasons: last.reasons }, chain, count: document.querySelectorAll('[data-lelu-module-window^="chat:"]').length };
  });
  await p.screenshot({ path: `${OUT}/${shot}.png` });
}
// Tap the Freestyle title bar → it becomes the big window; hold Settings' title bar → preview; release → back.
const chatId = await p.evaluate(() => document.querySelector('[data-lelu-module-window^="chat:"]')?.getAttribute("data-lelu-module-window"));
const hOf = (id) => p.evaluate((id) => Math.round(document.querySelector(`[data-lelu-module-window="${id}"]`)?.getBoundingClientRect().height ?? 0), id);
// A plain spot of the title bar (not one of its buttons), found by asking the page what is under each point.
const centreOfChrome = (id) => p.evaluate((id) => { const c = document.querySelector(`[data-lelu-module-chrome="${id}"]`); const r = c.getBoundingClientRect(); for (let x = r.x + r.width * 0.3; x < r.right - 20; x += 8) { const y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); if (t && c.contains(t) && !t.closest("button")) return [x, y]; } return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
await pick("split"); await p.waitForTimeout(800);
const g = { before: await hOf(chatId) };
let [cx, cy] = await centreOfChrome(chatId); await p.touchscreen.tap(cx, cy); await p.waitForTimeout(1500);
g.afterTap = await hOf(chatId);
await p.screenshot({ path: `${OUT}/fs-phone-4-tap-expanded.png` });
const other = await p.evaluate(() => [...document.querySelectorAll("[data-lelu-module-window]")].map((e) => e.getAttribute("data-lelu-module-window")).find((id) => !id.startsWith("chat:") && document.querySelector(`[data-lelu-module-window="${id}"]`).getBoundingClientRect().height > 0));
g.other = other; g.otherBefore = await hOf(other);
[cx, cy] = await centreOfChrome(other);
await p.mouse.move(cx, cy); await p.mouse.down(); await p.waitForTimeout(800);
g.otherWhileHeld = await hOf(other);
await p.screenshot({ path: `${OUT}/fs-phone-5-hold-preview.png` });
await p.mouse.up(); await p.waitForTimeout(600);
g.otherAfterRelease = await hOf(other);
// Expands as you use it: focus the message box of a short window.
setTimeout(() => {}, 0);
await p.evaluate(async () => { const { setPhoneRatio } = await import("/src/core/interface/WorkspaceSteward.ts"); setPhoneRatio(0.25); });
await pick("split"); await p.waitForTimeout(1200);
g.chatShort = await hOf(chatId);
await p.evaluate((id) => document.querySelector(`[data-lelu-module-window="${id}"] textarea, [data-lelu-module-window="${id}"] input[type="text"], [data-lelu-module-window="${id}"] input:not([type])`)?.focus(), chatId);
await p.waitForTimeout(1500);
g.chatAfterTyping = await hOf(chatId);
out.gestures = g;
console.log(JSON.stringify({ ...out, errors }, null, 1));
await b.close();
