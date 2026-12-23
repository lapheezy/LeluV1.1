/** iPhone (emulated 390×844): a Freestyle chat window beside other windows in Split, the pyramid (Tile) and Stack — does Freestyle scroll and take taps at those sizes? */
import { chromium } from "playwright";
const OUT = "docs/missions/wp21_4/shots";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
const errors = []; p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded" });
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
  const tab = document.querySelector('[data-variant-tab]'); let tap = null;
  if (tab) { const b = tab.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); tap = tab === top || tab.contains(top) ? "reachable" : "covered by " + String(top?.className ?? "?").slice(0, 40); }
  const obj = document.querySelector("[data-thread-stage] [data-thread-object], .fs-stage [data-object-id], .fs-stage > *");
  return { freestyle: !!document.querySelector(".fs-stage"), window: win?.getAttribute("data-lelu-module-window"), windowRect: r(win), stage: r(st), scroller: sc ? { h: sc.clientHeight, content: sc.scrollHeight, scrolledBy } : null, variantTab: tap, object: r(obj) };
});
const out = {};
for (const [m, shot] of [["split", "fs-phone-1-split"], ["tile", "fs-phone-2-pyramid"], ["stack", "fs-phone-3-stack"]]) {
  out[m] = { ok: await pick(m), freestyle: await fs(), windows: await use() };
  out[m].probe = await p.evaluate(async () => {
    const S = (await import("/src/core/interface/WorkspaceStewardStore.ts")).default;
    const st = S.get?.() ?? S.state?.() ?? S.getState?.(); const last = st?.log?.at?.(-1) ?? st?.log?.[0];
    const w = document.querySelector('[data-lelu-module-window^="chat:"]');
    const chain = []; for (let e = w; e && chain.length < 5; e = e.parentElement) chain.push(`${e.tagName.toLowerCase()}.${String(e.className).slice(0, 24)} ${e.getAttribute("style")?.slice(0, 90) ?? ""}`);
    return { mode: st?.mode, focusIds: st?.focusIds, last: last && { what: last.what, reasons: last.reasons }, chain, count: document.querySelectorAll('[data-lelu-module-window^="chat:"]').length };
  });
  await p.screenshot({ path: `${OUT}/${shot}.png` });
}
console.log(JSON.stringify({ ...out, errors }, null, 1));
await b.close();
