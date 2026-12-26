/**
 * INFINITE COSMOS ON IPHONE — every layout, measured on real iPhone profiles
 *
 * For every layout (the 27 in TEMPLATES) on iPhone SE, iPhone 15 and
 * iPhone 15 Pro Max (Playwright's device profiles: viewport, scale, touch,
 * mobile UA), this opens Browser, Settings and Files as phone sheets and
 * measures, in the live DOM:
 *
 *   fit          every sheet lies inside the screen; nothing spills sideways
 *                (content wider than its window, controls cut off at an edge)
 *   proportion   text is readable (≥ 11 px) and headings stay in proportion
 *                to the screen (no heading wider than its frame)
 *   reach        every control in the sheet's bar is a real touch target
 *                (≥ 32 px; 44 px recommended) and is what a tap lands on
 *   tabs         the bar lists every open window; tapping a tab brings that
 *                window up; "Open windows" previews them all; minimise and
 *                restore work from the sheet; the window's own actions open
 *
 * Screenshots: artifacts/infinite-cosmos/iphone/<device>/<layout>--*.jpg
 * Report:      artifacts/infinite-cosmos/iphone/report.json
 *
 * Run (dev server up):  npx tsx scripts/verify-cosmos-iphone.mjs
 *   ONLY=retro-terminal,swiss-international  DEVICES="iPhone 15"
 */

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const { TEMPLATES } = await import("../src/app/scene/genesis/home/homeComposition.ts");
const { languageOfLayout, compositionFor } = await import("../src/core/interface/CosmosLanguages.ts");

const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:5173/";
const OUT = process.env.OUT ?? "artifacts/infinite-cosmos/iphone";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const DEVICES = (process.env.DEVICES ?? "iPhone SE,iPhone 15,iPhone 15 Pro Max").split(",").map((s) => s.trim());
const SHOTS = process.env.SHOTS !== "0";
// The infinite-strip layouts show a swipeable strip on phones, not sheets:
// scripts/verify-infinite-strip.mjs covers them.
const LAYOUTS = TEMPLATES.filter((t) => (!ONLY || ONLY.includes(t.id)) && !t.params?.pager);

const results = [];
let failures = 0;
const check = (scope, name, ok, note = "") => {
  if (!ok) failures += 1;
  results.push({ scope, name, ok, note });
  console.log(`  ${ok ? "PASS" : "FAIL"}  [${scope}] ${name}${note ? "  — " + note : ""}`);
};

async function boot(device) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const context = await browser.newContext({ ...devices[device] });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 120000 });
  const gate = await page.waitForSelector("[data-lelu-signin-gate]", { timeout: 40000, state: "attached" }).catch(() => null);
  if (gate) await page.evaluate(() => [...document.querySelector("[data-lelu-signin-gate]").querySelectorAll("button")].find((b) => /Continue/.test(b.textContent ?? ""))?.click());
  await page.waitForTimeout(5000);
  return { browser, page, errors };
}

async function palette(page, query) {
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  const input = 'input[placeholder="Type a command or workspace…"]';
  const ok = await page.waitForSelector(input, { timeout: 6000 }).then(() => true).catch(() => false);
  if (!ok) return false;
  await page.fill(input, query);
  await page.waitForTimeout(250);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
  return true;
}

/** Close every window so each layout starts from its Home. */
async function closeAll(page) {
  for (let i = 0; i < 8; i++) {
    const closed = await page.evaluate(() => {
      const bar = document.querySelector('[data-lelu-workspace-bar="compact"]');
      const btn = bar?.querySelector('button[aria-label^="Close "]') ?? document.querySelector('[data-lelu-module-window] [data-cl-control="close"], [data-lelu-module-window] button[aria-label^="Close "]');
      if (!btn) return false;
      btn.click();
      return true;
    });
    if (!closed) break;
    await page.waitForTimeout(500);
  }
}

/** Open a window the way a person does on a phone (the Home's app row, else ⌘K). */
async function open(page, id) {
  const viaHome = { browser: "Browser", projects: "Files" }[id];
  let done = false;
  if (viaHome) {
    done = await page.evaluate((label) => {
      const b = [...document.querySelectorAll("button")].find((x) => (x.textContent ?? "").trim() === label && x.getBoundingClientRect().width > 0);
      b?.click();
      return Boolean(b);
    }, viaHome);
  }
  if (!done) await palette(page, { settings: "Open Settings", projects: "Open Projects", browser: "Open Browser" }[id]);
  await page.waitForTimeout(1400);
}

/** Every fit, proportion and reach measurement for the window on screen. */
const measure = (page, id) =>
  page.evaluate((wid) => {
    const W = innerWidth;
    const H = innerHeight;
    const w = document.querySelector(`[data-lelu-module-window="${wid}"]`);
    if (!w || getComputedStyle(w).display === "none") return { missing: true };
    const r = w.getBoundingClientRect();
    const content = w.querySelector("[data-lelu-module-content]");
    const cr = content.getBoundingClientRect();
    const visible = (el) => {
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0;
    };
    const name = (el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""}${el.getAttribute("aria-label") ? `[${el.getAttribute("aria-label")}]` : ""}`;
    // Sideways spill: an element painted past the window's right edge that no
    // scroller of its own contains (a horizontal strip that scrolls is fine).
    const scrollsX = (el) => {
      for (let p = el.parentElement; p && p !== content; p = p.parentElement) {
        const s = getComputedStyle(p);
        if ((s.overflowX === "auto" || s.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };
    const spill = [];
    for (const el of content.querySelectorAll("*")) {
      if (!visible(el) || el.closest("iframe, svg, canvas")) continue;
      const b = el.getBoundingClientRect();
      if ((b.right > cr.right + 2 || b.left < cr.left - 2) && !scrollsX(el)) spill.push(`${name(el)} ${Math.round(b.left)}–${Math.round(b.right)}`);
      if (spill.length > 5) break;
    }
    // Text in proportion: readable size, and no heading wider than its frame.
    let small = [];
    const headings = [];
    for (const el of content.querySelectorAll("p, span, li, label, small, strong, b, a, button, input, h1, h2, h3, h4, .clh-title, .lbr-mast strong, .lbr-idle h2")) {
      if (!visible(el) || !(el.textContent ?? "").trim()) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs > 0 && fs < 10.5 && el.children.length === 0) small.push(`${name(el)} ${fs}px`);
      if (/^H[1-4]$/.test(el.tagName) || el.matches(".clh-title, .lbr-mast strong, .lbr-idle h2")) {
        headings.push({ el: name(el), fs, over: el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== "visible" ? true : el.getBoundingClientRect().right > cr.right + 2 });
      }
    }
    small = [...new Set(small)].slice(0, 6);
    // The sheet's bar: every control a real touch target, and the one a tap lands on.
    const bar = w.querySelector('[data-lelu-workspace-bar="compact"]') ?? w.querySelector("[data-lelu-module-chrome]");
    const targets = bar ? [...bar.querySelectorAll("button")].filter(visible).map((b) => {
      // A tab strip scrolls: a tab is reachable once it is scrolled into view.
      if (b.classList.contains("lws-tab")) b.scrollIntoView({ block: "nearest", inline: "nearest" });
      const br = b.getBoundingClientRect();
      const hit = document.elementFromPoint(Math.min(W - 1, Math.max(0, br.left + br.width / 2)), Math.min(H - 1, Math.max(0, br.top + br.height / 2)));
      return { el: name(b), w: Math.round(br.width), h: Math.round(br.height), reach: Boolean(hit && (hit === b || b.contains(hit))), inside: br.left >= -1 && br.right <= W + 1 };
    }) : [];
    const tabs = bar ? [...bar.querySelectorAll(".lws-tab")].map((t) => ({ label: t.getAttribute("aria-label") ?? t.textContent?.trim(), on: t.getAttribute("data-on") === "true", w: Math.round(t.getBoundingClientRect().width), clipped: t.querySelector(".lws-tab-label")?.scrollWidth > (t.querySelector(".lws-tab-label")?.clientWidth ?? 0) + 1 })) : [];
    return {
      W, H,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
      inside: r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1,
      fills: r.width >= W - 2,
      contentWide: content.scrollWidth > content.clientWidth + 2,
      spill,
      small,
      headings: headings.filter((h) => h.over || h.fs > W * 0.13).map((h) => `${h.el} ${h.fs}px${h.over ? " (wider than its frame)" : ""}`),
      maxHeading: Math.max(0, ...headings.map((h) => h.fs)),
      targets,
      tabs,
      composition: w.querySelector(".lbr")?.getAttribute("data-cl-browser") ?? w.querySelector("[data-cl-settings]")?.getAttribute("data-cl-settings") ?? "-",
    };
  }, id);

for (const device of DEVICES) {
  const slug = device.toLowerCase().replace(/\s+/g, "-");
  mkdirSync(`${OUT}/${slug}`, { recursive: true });
  console.log(`\n${device} (${devices[device].viewport.width}×${devices[device].viewport.height} @${devices[device].deviceScaleFactor}x)`);
  const { browser, page, errors } = await boot(device);
  for (const layout of LAYOUTS) {
    const scope = `${slug}/${layout.id}`;
    const lang = languageOfLayout(layout);
    const comp = compositionFor(lang);
    await closeAll(page);
    await palette(page, `Layout: ${layout.name}`);
    await page.waitForTimeout(900);
    const home = await page.evaluate(() => {
      // A deck or carousel swipes sideways on purpose: a card in a strip that
      // scrolls horizontally may sit past the edge; anything else may not.
      const inStrip = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if ((s.overflowX === "auto" || s.overflowX === "scroll") && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
      const spill = [...document.querySelectorAll(".hc .hc-module")].filter((m) => { const b = m.getBoundingClientRect(); return b.width > 0 && (b.right > innerWidth + 2 || b.left < -2) && !inStrip(m); }).length;
      // The header: the brand never runs under its buttons.
      const brand = document.querySelector(".lch-brand");
      const right = document.querySelector(".lch-header-right");
      const headerOverlap = brand && right ? brand.getBoundingClientRect().right > right.getBoundingClientRect().left + 1 && brand.scrollWidth <= brand.clientWidth : false;
      const brandRuns = brand ? [...brand.querySelectorAll("span")].some((s) => s.getBoundingClientRect().right > (right?.getBoundingClientRect().left ?? innerWidth) + 1 && getComputedStyle(brand).overflow === "visible") : false;
      const offscreen = right ? [...right.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).map((b) => b.getAttribute("aria-label")) : [];
      return { spill, overflowX: document.documentElement.scrollWidth > innerWidth + 2, header: headerOverlap || brandRuns ? "brand under buttons" : offscreen.length ? `off-screen: ${offscreen.join(", ")}` : "ok", active: document.documentElement.getAttribute("data-cosmos-language") ?? "cosmic" };
    });
    check(scope, `Home is in "${lang}" and fits the width`, home.active === lang && !home.overflowX && home.spill === 0 && home.header === "ok", JSON.stringify(home));
    if (SHOTS) await page.screenshot({ path: `${OUT}/${slug}/${layout.id}--home.jpg`, type: "jpeg", quality: 70 });

    for (const id of ["browser", "settings", "projects"]) {
      await open(page, id);
      const m = await measure(page, id);
      if (m.missing) {
        check(scope, `${id} opens as a sheet`, false, "window not on screen");
        continue;
      }
      check(scope, `${id}: sheet fills the screen and stays inside it`, m.inside && m.fills, `rect ${m.rect} on ${m.W}×${m.H}`);
      check(scope, `${id}: nothing spills sideways`, !m.contentWide && m.spill.length === 0, m.spill.join("; "));
      check(scope, `${id}: text readable (≥ 10.5 px)`, m.small.length === 0, m.small.join("; "));
      check(scope, `${id}: headings in proportion to the screen`, m.headings.length === 0, `${m.headings.join("; ")} (largest ${m.maxHeading}px)`);
      const tiny = m.targets.filter((t) => Math.min(t.w, t.h) < 32 || !t.reach || !t.inside);
      check(scope, `${id}: every bar control is a reachable touch target`, tiny.length === 0, tiny.map((t) => `${t.el} ${t.w}×${t.h}${t.reach ? "" : " covered"}${t.inside ? "" : " off-screen"}`).join("; "));
      const activeTab = m.tabs.find((t) => t.on);
      check(scope, `${id}: the window on screen names itself in full in the bar`, Boolean(activeTab) && !activeTab.clipped, JSON.stringify(activeTab));
      if (id === "browser") check(scope, `${id}: Browser composed as ${comp.id}`, m.composition === comp.id, m.composition);
      if (SHOTS) await page.screenshot({ path: `${OUT}/${slug}/${layout.id}--${id}.jpg`, type: "jpeg", quality: 70 });
    }

    // Tabs: three windows open → three tabs; each tab brings its window up.
    const tabs = await page.evaluate(() => [...document.querySelectorAll('[data-lelu-workspace-bar="compact"] .lws-tab')].map((t) => t.textContent?.trim()));
    check(scope, "the bar lists every open window as a tab", tabs.length >= 3, tabs.join(" | "));
    const switched = await page.evaluate(async () => {
      const seen = [];
      const bar = () => document.querySelector('[data-lelu-workspace-bar="compact"]');
      for (const label of ["Browser", "Settings", "Projects"]) {
        const tab = [...(bar()?.querySelectorAll(".lws-tab") ?? [])].find((t) => (t.textContent ?? "").toLowerCase().includes(label.toLowerCase()));
        if (!tab) { seen.push(`${label}: no tab`); continue; }
        tab.click();
        await new Promise((r) => setTimeout(r, 600));
        const top = [...document.querySelectorAll("[data-lelu-module-window]")].filter((w) => getComputedStyle(w).display !== "none").sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex))[0];
        seen.push(`${label}→${top?.getAttribute("data-lelu-module-window")}`);
      }
      return seen;
    });
    const want = { Browser: "browser", Settings: "settings", Projects: "projects" };
    check(scope, "tapping a tab brings that window up", switched.every((s) => { const [l, got] = s.split("→"); return want[l] === got; }), switched.join(", "));

    // Preview: the open-windows overview shows every window and opens one.
    const preview = await page.evaluate(async () => {
      const btn = document.querySelector('[data-lelu-workspace-bar="compact"] [data-lelu-window-overview-open]');
      if (!btn) return { ok: false, why: "no overview control" };
      btn.click();
      await new Promise((r) => setTimeout(r, 700));
      const cards = [...document.querySelectorAll("[data-lelu-window-overview] [data-overview-card]")];
      const inside = cards.every((c) => { const b = c.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1; });
      const clipped = cards.map((c) => c.querySelector(".lwo-name")).filter((n) => n && (n.scrollHeight > n.clientHeight + 2 || n.scrollWidth > n.clientWidth + 2)).map((n) => n.textContent);
      return { ok: true, cards: cards.map((c) => c.getAttribute("data-overview-card")), inside, clipped };
    });
    check(scope, "the open-windows preview shows every window, inside the screen", preview.ok && preview.cards.length >= 3 && preview.inside && preview.clipped.length === 0, JSON.stringify(preview));
    if (SHOTS && preview.ok) await page.screenshot({ path: `${OUT}/${slug}/${layout.id}--preview.jpg`, type: "jpeg", quality: 70 });
    const fromPreview = await page.evaluate(async () => {
      const card = document.querySelector('[data-lelu-window-overview] [data-overview-card="browser"] [data-overview-open]');
      if (!card) return "no card";
      card.click();
      await new Promise((r) => setTimeout(r, 700));
      const top = [...document.querySelectorAll("[data-lelu-module-window]")].filter((w) => getComputedStyle(w).display !== "none").sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex))[0];
      return `${top?.getAttribute("data-lelu-module-window")} · overview ${document.querySelector("[data-lelu-window-overview]") ? "open" : "closed"}`;
    });
    check(scope, "a preview card opens its window", fromPreview === "browser · overview closed", fromPreview);

    // An action inside: minimise from the sheet keeps it running; the tab restores it.
    const minimise = await page.evaluate(async () => {
      const bar = document.querySelector('[data-lelu-workspace-bar="compact"]');
      const btn = bar?.querySelector("[data-lelu-sheet-minimize]");
      if (!btn) return "no minimise control";
      btn.click();
      await new Promise((r) => setTimeout(r, 700));
      const shown = [...document.querySelectorAll('[data-lelu-module-window="browser"]')].some((w) => getComputedStyle(w).display !== "none" && !w.hasAttribute("data-lelu-folded"));
      // Bring it back through its tab.
      const tab = [...(document.querySelector('[data-lelu-workspace-bar="compact"]')?.querySelectorAll(".lws-tab") ?? [])].find((t) => /browser/i.test(t.textContent ?? ""));
      tab?.click();
      await new Promise((r) => setTimeout(r, 700));
      const back = [...document.querySelectorAll('[data-lelu-module-window="browser"]')].some((w) => getComputedStyle(w).display !== "none");
      return `${shown ? "still shown" : "minimised"} · ${back ? "restored" : "not restored"}`;
    });
    check(scope, "minimise from the sheet, restore from its tab", minimise === "minimised · restored", minimise);
    const address = await page.evaluate(async () => {
      const input = document.querySelector('[aria-label="Browser address"]');
      if (!input) return "no address";
      const r = input.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit === input || input.contains(hit) ? `reachable ${Math.round(r.width)}px` : `covered by ${hit?.tagName}`;
    });
    check(scope, "the Browser's address line takes a tap", /^reachable/.test(address) && parseInt(address.split(" ")[1]) >= 120, address);
  }
  check(`${slug}`, "no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

writeFileSync(`${OUT}/report.json`, JSON.stringify({ base: BASE, at: new Date().toISOString(), devices: DEVICES, layouts: LAYOUTS.length, failures, results }, null, 2));
console.log(`\n${results.length - failures}/${results.length} checks passed · ${failures} failed · report: ${OUT}/report.json`);
process.exit(failures ? 1 : 0);
