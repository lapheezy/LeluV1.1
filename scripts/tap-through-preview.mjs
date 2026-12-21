// Standalone tap-through on the signed preview host (390x844, dpr 3, touch, reduced motion).
// Run: nohup node scripts/tap-through-preview.mjs > docs/.../tap-through.log 2>&1 &
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const PV = process.env.PV_URL || "https://pv-da78e39ad7f1-agent37-a59285ba-3186-4631-8940-dfa889987e37.freebuff.site/";
const OUT = process.env.OUT_DIR || "docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21";
const STATE = process.env.PV_STATE || "/tmp/pv-state.json";
const BUDGET_MS = 240000;
const started = Date.now();
const rows = [];
const log = (...a) => console.log(new Date().toISOString(), ...a);
const jsonPath = path.join(OUT, "tap-through.json");
function save() {
  fs.writeFileSync(jsonPath, JSON.stringify({ startedAt: new Date(started).toISOString(), budgetMs: BUDGET_MS, done: false, rows }, null, 2));
}
const left = () => BUDGET_MS - (Date.now() - started);

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({
  storageState: STATE,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  reducedMotion: "reduce",
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
const cdp = await context.newCDPSession(page);
await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await context.addInitScript(() => {
  const css = "*{animation:none!important;transition:none!important;scroll-behavior:auto!important;caret-color:transparent!important} html{scroll-behavior:auto!important}";
  const add = () => { const s = document.createElement("style"); s.id = "tap-no-motion"; s.textContent = css; (document.head || document.documentElement).appendChild(s); };
  if (document.head) add(); else document.addEventListener("DOMContentLoaded", add, { once: true });
});

const shot = async (name) => {
  try {
    const b64 = await page.screenshot({ type: "png", animations: "disabled", timeout: 6000 });
    fs.writeFileSync(path.join(OUT, name), b64);
    return name;
  } catch (e) {
    try {
      const s = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(s.data, "base64"));
      return name;
    } catch (e2) {
      log("shot failed", name, String(e).slice(0, 80), String(e2).slice(0, 80));
      return null;
    }
  }
};

async function tapPoint(x, y) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

// Find a visible clickable by text and tap its centre for real.
async function tapText(texts, opts = {}) {
  const list = Array.isArray(texts) ? texts : [texts];
  const found = await page.evaluate(({ list, exact, scope }) => {
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      const st = getComputedStyle(e);
      return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && st.visibility !== "hidden" && st.display !== "none" && st.opacity !== "0";
    };
    const root = scope ? document.querySelector(scope) : document;
    if (!root) return null;
    const els = [...root.querySelectorAll('button,[role="tab"],[role="option"],[role="button"],a,[data-thread-id],[data-conversation-id],li,div')];
    for (const want of list) {
      const w = want.trim().toLowerCase();
      const cands = els.filter((e) => {
        if (!vis(e)) return false;
        const t = (e.textContent || "").trim().replace(/\s+/g, " ").toLowerCase();
        if (!t) return false;
        return exact ? t === w : (t === w || t.startsWith(w) || t.includes(w));
      });
      // prefer the deepest/smallest matching hit target
      cands.sort((a, b) => (a.textContent || "").length - (b.textContent || "").length);
      for (const e of cands) {
        e.scrollIntoView({ block: "center", inline: "center" });
        const r = e.getBoundingClientRect();
        if (r.width > 2 && r.height > 2 && r.top >= 0 && r.bottom <= innerHeight) {
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40), tag: e.tagName, cls: String(e.className || "").slice(0, 50), scope };
        }
      }
    }
    return null;
  }, { list, exact: !!opts.exact, scope: opts.scope || null });
  if (!found) return { ok: false, selector: `text:${list.join("|")}` };
  await page.waitForTimeout(120);
  const again = await page.evaluate(({ x, y }) => ({ x, y }), { x: found.x, y: found.y });
  await tapPoint(again.x, again.y);
  return { ok: true, selector: `text:${found.text} (${found.tag}.${found.cls}) @${Math.round(found.x)},${Math.round(found.y)}` };
}

async function tapSel(sel) {
  const loc = page.locator(sel).filter({ visible: true }).first();
  const box = await loc.boundingBox({ timeout: 4000 }).catch(() => null);
  if (!box) return { ok: false, selector: sel };
  await tapPoint(box.x + box.width / 2, box.y + box.height / 2);
  return { ok: true, selector: sel };
}

async function waitFor(fnBody, arg = {}, timeout = 20000) {
  const t0 = Date.now();
  const limit = Math.min(timeout, Math.max(0, left() - 2000));
  let ok = false;
  while (Date.now() - t0 < limit) {
    try {
      if (await page.evaluate(fnBody, arg)) { ok = true; break; }
    } catch { /* navigation/render in progress */ }
    await page.waitForTimeout(250);
  }
  return { ok, ms: Date.now() - t0 };
}

// 9-point elementFromPoint table for visible tabs and thread rows.
async function hitTable() {
  return await page.evaluate(() => {
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      const st = getComputedStyle(e);
      return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && st.visibility !== "hidden" && st.display !== "none";
    };
    const seen = new Set();
    const els = [...document.querySelectorAll('[role="tab"], [data-variant-tab], [data-thread-id], [data-conversation-id], [class*="thread-row"], [class*="threadRow"], [class*="tab"], [class*="row"]')]
      .filter((e) => vis(e) && !e.closest(".ccx-controls") && !e.closest("#lelu-boot"))
      .filter((e) => {
        const tag = e.tagName;
        if (tag !== "BUTTON" && tag !== "A" && e.getAttribute("role") !== "tab" && !e.hasAttribute("data-variant-tab") && !e.hasAttribute("data-thread-id") && !e.hasAttribute("data-conversation-id")) return false;
        const t = (e.textContent || "").trim();
        return t.length > 0 && t.length < 80;
      });
    for (const e of els) {
      const t = (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
      if (seen.has(t)) continue;
      seen.add(t);
      const r = e.getBoundingClientRect();
      const pts = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75], [0.5, 0.25], [0.75, 0.5], [0.25, 0.5], [0.5, 0.75]];
      const results = [];
      let hits = 0;
      for (const [fx, fy] of pts) {
        const x = r.x + r.width * fx, y = r.y + r.height * fy;
        const h = document.elementFromPoint(x, y);
        const hit = !!(h && (h === e || e.contains(h) || h.contains(e)));
        if (hit) hits++;
        results.push({ x: Math.round(x), y: Math.round(y), hit, got: h ? `${h.tagName}.${String(h.className || "").split(" ")[0]}` : "null" });
      }
      // store via marker on array object
      if (!window.__tapHits) window.__tapHits = [];
      window.__tapHits.push({ label: t, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], hits, total: 9, pass: hits === 9, results });
    }
    const out = window.__tapHits || [];
    window.__tapHits = [];
    return out;
  }).catch(() => []);
}

let currentRow = null;
async function step(name, fn) {
  if (left() < 12000) {
    const row = { step: name, clicked: null, msWaited: 0, picture: null, pass: false, error: "budget exhausted", hits: [] };
    rows.push(row); save(); log("STEP", name, "BUDGET"); return row;
  }
  const row = { step: name, clicked: null, msWaited: 0, picture: null, pass: false, error: null, hits: [] };
  currentRow = row;
  rows.push(row);
  const t0 = Date.now();
  try {
    log("START", name, "budgetLeft", Math.round(left() / 1000) + "s");
    await fn(row);
  } catch (e) {
    row.error = String(e && e.message ? e.message : e).slice(0, 300);
    log("ERROR", name, row.error);
  }
  row.msTotal = Date.now() - t0;
  if (row.msTotal > 20000 && row.pass) row.note = "slow screen";
  save();
  log("END", name, row.pass ? "PASS" : "FAIL", "msWaited", row.msWaited, "total", row.msTotal, row.error || "");
  return row;
}

async function gotoHome() {
  await page.goto(PV, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
  await page.waitForSelector(".ccx-plus", { state: "attached", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
}
async function openSheet(row) {
  const t = row || currentRow;
  const plus = await tapSel(".ccx-plus");
  t.clicked = plus.selector;
  const w = await waitFor(() => !!document.querySelector(".ccx-controls") && document.querySelector(".ccx-controls").getBoundingClientRect().height > 20, {}, 12000);
  t.msWaited += w.ms;
  return w.ok;
}

// 1 home
await step("home", async (row) => {
  await page.goto(PV, { waitUntil: "domcontentloaded", timeout: 25000 }).catch((e) => { row.error = String(e).slice(0, 120); });
  row.clicked = "page.goto(preview host)";
  const w = await waitFor(() => !!document.querySelector(".ccx-plus") && !document.getElementById("lelu-boot"), {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(600);
  row.picture = await shot("14-home-preview-390x844.png");
  row.hits = await hitTable();
  row.pass = w.ok;
});

// 2 + sheet at bottom
await step("plus-sheet-bottom", async (row) => {
  const opened = await openSheet(row);
  await page.evaluate(() => { const c = document.querySelector(".ccx-controls"); if (c) c.scrollTop = c.scrollHeight; });
  await page.waitForTimeout(250);
  row.picture = await shot("15-plus-sheet-bottom-run2.png");
  row.hits = await hitTable();
  row.pass = opened;
});

// 3 Chat workspace
await step("chat-workspace", async (row) => {
  const tap = await tapText(["Chat workspace"]);
  row.clicked = tap.selector;
  row.tapOk = tap.ok;
  const w = await waitFor(() => {
    const body = document.body.innerText || "";
    const windows = [...document.querySelectorAll("[data-lelu-module-window], .hc, [class*='workspace'], [class*='window']")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 100 && r.height > 100 && getComputedStyle(e).display !== "none";
    });
    return windows.length > 0 || /\b(Thread|Threads|Research)\b/.test(body.slice(0, 3000));
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(500);
  row.picture = await shot("16-chat-workspace-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
  if (w.ms > 20000) row.note = "too slow";
});

// 4 thread list
await step("thread-list", async (row) => {
  const tap = await tapText(["Threads", "Thread", "All chats", "Chats"]);
  row.clicked = tap.selector;
  row.tapOk = tap.ok;
  const w = await waitFor(() => {
    const els = [...document.querySelectorAll("[data-thread-id], [data-conversation-id], [class*='thread-row'], [class*='threadRow'], [class*='thread-item'], [class*='conversation']")];
    return els.some((e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 20; });
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(400);
  row.picture = await shot("17-thread-list-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
});

// 5 one thread opened
await step("thread-opened", async (row) => {
  const picked = await page.evaluate(() => {
    const cands = [...document.querySelectorAll("[data-thread-id], [data-conversation-id], [class*='thread-row'], [class*='threadRow'], [class*='thread-item'], [class*='conversation']")]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 20 && r.top > 0 && r.bottom < innerHeight; });
    const e = cands[0];
    if (!e) return null;
    e.scrollIntoView({ block: "center" });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40) };
  });
  if (picked) { await tapPoint(picked.x, picked.y); row.clicked = `thread-row:${picked.text}`; }
  else row.clicked = "no thread row";
  const w = await waitFor(() => {
    const stage = document.querySelector("[data-thread-stage], [data-thread-chat], [data-thread-header]");
    if (stage) { const r = stage.getBoundingClientRect(); return r.width > 1 && r.height > 1; }
    return (document.querySelectorAll('[class*="bubble"], [class*="message"], [data-message-id]').length > 2);
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(500);
  row.picture = await shot("18-thread-opened-run2.png");
  row.hits = await hitTable();
  row.pass = !!picked && w.ok;
});

// 6 Chat Universe
await step("chat-universe", async (row) => {
  await gotoHome();
  const opened = await openSheet(row);
  const tap = await tapText(["Chat Universe"]);
  row.clicked = [row.clicked, tap.selector].filter(Boolean).join(" -> ");
  const w = await waitFor(() => {
    const el = document.querySelector(".lcu, [data-chat-universe], [class*='universe'], [data-thread-id], [data-conversation-id]");
    return !!el && el.getBoundingClientRect().width > 40;
  }, {}, 20000);
  row.msWaited = (row.msWaited || 0) + w.ms;
  await page.waitForTimeout(600);
  row.picture = await shot("19-chat-universe-run2.png");
  row.hits = await hitTable();
  row.pass = opened && tap.ok && w.ok;
});

// 7 one chat variant (Raindrop) with its thread list
await step("chat-variant-thread-list", async (row) => {
  await gotoHome();
  const opened = await openSheet(row);
  const tap = await tapText(["Raindrop", "Ribbon thread", "Live workspace"]);
  row.clicked = [row.clicked, tap.selector].filter(Boolean).join(" -> ");
  const w = await waitFor(() => {
    const stage = document.querySelector("[data-thread-stage], [data-variant-tab], [data-base]");
    const rowsEls = [...document.querySelectorAll("[data-thread-id], [data-conversation-id], [class*='thread-row'], [class*='thread-item']")].filter((e) => e.getBoundingClientRect().width > 40);
    return (stage && stage.getBoundingClientRect().width > 1) || rowsEls.length > 0;
  }, {}, 20000);
  row.msWaited = (row.msWaited || 0) + w.ms;
  await page.waitForTimeout(600);
  row.picture = await shot("20-chat-variant-thread-list-run2.png");
  row.hits = await hitTable();
  row.pass = opened && tap.ok && w.ok;
});

// 8 Cosmos
await step("cosmos", async (row) => {
  await gotoHome();
  // Cosmos is a home tab/nav; try tab text first, then sheet option.
  let tap = await tapText(["Cosmos", "Cosmos workspace"]);
  if (!tap.ok) { await openSheet(row); tap = await tapText(["Cosmos", "Cosmos workspace"]); }
  row.clicked = tap.selector;
  const w = await waitFor(() => {
    const el = document.querySelector(".cw, [class*='cosmos'], [data-format]");
    return !!el && el.getBoundingClientRect().width > 80;
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(600);
  row.picture = await shot("21-cosmos-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
  if (!w.ok) row.note = "too slow or not found";
});

// 9 workspace
await step("workspace", async (row) => {
  const tap = await tapText(["Workspace", "Live workspace", "Liquid workspace", "Studio"]);
  row.clicked = tap.selector;
  const w = await waitFor(() => {
    const el = document.querySelector(".cw, .hs, [data-lelu-module-window], [class*='workspace']");
    return !!el && el.getBoundingClientRect().width > 80;
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(500);
  row.picture = await shot("22-workspace-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
});

// 10 Browser panel with Neko live
await step("browser-panel-neko", async (row) => {
  let tap = await tapText(["Browser", "Chat + browser", "Chat + Browser"]);
  if (!tap.ok) { await gotoHome(); await openSheet(row); tap = await tapText(["Chat + browser", "Browser"]); }
  row.clicked = [row.clicked, tap.selector].filter(Boolean).join(" -> ");
  const w = await waitFor(() => {
    const imgs = [...document.querySelectorAll("img")].filter((e) => /neko\/frame|neko/i.test(e.src || (e.getAttribute("src") || "")));
    const ifr = [...document.querySelectorAll("iframe")].filter((e) => /neko/i.test(e.src || ""));
    return imgs.some((e) => e.getBoundingClientRect().width > 80) || ifr.length > 0;
  }, {}, 20000);
  row.msWaited = w.ms;
  const st = await page.evaluate(async () => { try { const r = await fetch("/api/neko/status"); return { s: r.status, body: (await r.text()).slice(0, 160) }; } catch (e) { return { s: 0, err: String(e) }; } });
  row.nekoStatus = st;
  await page.waitForTimeout(500);
  row.picture = await shot("23-browser-panel-neko-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
});

// 11 back to chat
await step("back-to-chat", async (row) => {
  const tap = await tapText(["Chat", "Back to chat", "Close", "✕"]);
  row.clicked = tap.selector;
  const w = await waitFor(() => {
    return !!(document.querySelector("textarea, [contenteditable='true'], input[type='text']"));
  }, {}, 20000);
  row.msWaited = w.ms;
  await page.waitForTimeout(400);
  row.picture = await shot("24-back-to-chat-run2.png");
  row.hits = await hitTable();
  row.pass = tap.ok && w.ok;
});

// 12 chat run: type "open freebuff in neko"
await step("chat-open-freebuff-in-neko", async (row) => {
  const composer = await page.evaluate(() => {
    const cands = [...document.querySelectorAll("textarea, [contenteditable='true'], input[type='text']")].filter((e) => {
      const r = e.getBoundingClientRect();
      const st = getComputedStyle(e);
      return r.width > 80 && r.height > 16 && r.top > 0 && r.bottom < innerHeight && st.visibility !== "hidden" && st.display !== "none";
    });
    cands.sort((a, b) => (a.getAttribute("placeholder") || "").length - (b.getAttribute("placeholder") || "").length);
    const e = cands[cands.length - 1] || cands[0];
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, tag: e.tagName, ph: e.getAttribute("placeholder") || "", ce: e.isContentEditable };
  });
  if (!composer) { row.clicked = "no composer"; row.error = "no visible composer"; return; }
  await tapPoint(composer.x, composer.y);
  await page.waitForTimeout(250);
  await page.keyboard.type("open freebuff in neko", { delay: 15 });
  row.clicked = `composer(${composer.tag}:${composer.ph})`;
  const sendTap = await tapSel(".ccx-send").catch(() => ({ ok: false }));
  if (sendTap.ok) { row.clicked += " -> .ccx-send"; await tapPoint(...(await (async () => { const b = await page.locator(".ccx-send").first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; })())); }
  else { await page.keyboard.press("Enter"); row.clicked += " -> Enter"; }
  const w = await waitFor(() => {
    const body = document.body.innerText || "";
    return /Opened\b.*neko/i.test(body) || /opened in neko/i.test(body);
  }, {}, 25000);
  row.msWaited = w.ms;
  const reply = await page.evaluate(() => {
    const body = document.body.innerText || "";
    const i = body.search(/Opened\b[^\n]{0,120}neko|opened in neko/i);
    return i >= 0 ? body.slice(Math.max(0, i - 60), i + 180).replace(/\s+/g, " ") : body.slice(-260).replace(/\s+/g, " ");
  });
  row.replyText = reply;
  row.picture = await shot("25-chat-neko-reply-run2.png");
  let insp = null;
  try { const r = await page.evaluate(async () => { const x = await fetch("/api/neko/inspect"); return { status: x.status, body: await x.text() }; }); insp = r; } catch (e) { insp = { status: 0, error: String(e) }; }
  row.nekoInspect = insp;
  // capture the Browser panel with Neko live if it opened; otherwise try the panel text.
  await page.waitForTimeout(1200);
  row.picture2 = await shot("26-browser-panel-neko-live-run2.png");
  const hasNekoFrame = await page.evaluate(() => [...document.querySelectorAll("img,iframe")].some((e) => /neko/i.test(e.src || "")));
  row.nekoFrameVisible = hasNekoFrame;
  row.pass = w.ok && !!(insp && insp.status === 200 && /freebuff\.com/i.test(insp.body || ""));
});

await browser.close().catch(() => {});
fs.writeFileSync(jsonPath, JSON.stringify({ startedAt: new Date(started).toISOString(), finishedAt: new Date().toISOString(), budgetMs: BUDGET_MS, done: true, totalMs: Date.now() - started, rows }, null, 2));
log("DONE", rows.filter((r) => r.pass).length + "/" + rows.length, "passed in", Date.now() - started, "ms");
process.exit(0);
