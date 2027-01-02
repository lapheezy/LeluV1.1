/**
 * LÉLU — every screen and every button, on an iPhone 16e (390×844, 3x).
 *
 *   node scripts/proof/ui-sweep.mjs <base-url> <out-dir> [--engine webkit|chromium] [--shard 1/4] [--desktop]
 *
 * It opens every entry of the command palette (that list IS the app's list of
 * screens) and the home screen, presses every visible control it finds there,
 * and records for each one: did the page answer, did anything change, did
 * anything throw. A control that changes nothing is reported as "no visible
 * effect", never as a pass: some (a tab already open) are right to do nothing,
 * and a person has to judge those.
 *
 * Exit 1 when a press crashed the page, threw, or froze it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as pw from "playwright";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const BASE = args[0] ?? "http://127.0.0.1:4173";
const OUT = path.resolve(args[1] ?? "ui-sweep");
const ENGINE = opt("engine", "webkit");
const [SHARD, SHARDS] = opt("shard", "1/1").split("/").map(Number);
const DESKTOP = args.includes("--desktop");
const PER_SCREEN = Number(opt("limit", 70));
const ONLY = opt("only", "");
const SCREEN_MS = Number(opt("screen-ms", 150_000));
mkdirSync(OUT, { recursive: true });

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const profile = DESKTOP ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA };
// These end the run or leave the page; each is checked by name in the report instead of pressed.
const SKIP = /^(restart lélu|reload|sign out|log ?out|delete account|print|open in (a )?new (tab|window))/i;

const browser = await pw[ENGINE].launch();
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "x";

/** Visible controls that a finger could really hit, with a stable name for each. */
const controls = () => {
  const seen = new Map();
  const out = [];
  for (const el of document.querySelectorAll('button, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="option"], a[href], select, input[type="checkbox"], input[type="range"], summary')) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (r.width < 4 || r.height < 4 || s.visibility === "hidden" || s.display === "none" || Number(s.opacity) < 0.05) continue;
    const label = (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || el.getAttribute("placeholder") || el.id || el.className?.toString?.() || el.tagName).trim().replace(/\s+/g, " ").slice(0, 70);
    const base = `${el.tagName.toLowerCase()}:${label}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const key = `${base}#${n}`;
    el.setAttribute("data-sweep", key);
    out.push({ key, label, disabled: Boolean(el.disabled) || el.getAttribute("aria-disabled") === "true", small: r.width < 24 || r.height < 24, w: Math.round(r.width), h: Math.round(r.height), href: el.getAttribute("href") });
  }
  return out;
};
/** What a press can change that a person would notice. */
const fingerprint = () => {
  const active = document.activeElement;
  return [document.body.innerText.length, document.body.innerText.slice(0, 4000), document.getElementsByTagName("*").length, location.href, active?.tagName, active?.getAttribute?.("aria-label"),
    [...document.querySelectorAll("[aria-pressed],[aria-expanded],[aria-selected],[aria-checked],[data-state]")].map((e) => `${e.ariaPressed}${e.ariaExpanded}${e.ariaSelected}${e.ariaChecked}${e.dataset.state ?? ""}`).join(""),
    [...document.querySelectorAll("input,select,textarea")].map((e) => `${e.value}${e.checked ?? ""}`).join("|"), document.body.className, JSON.stringify(document.body.dataset), JSON.stringify(document.documentElement.dataset)].join("¦");
};
const answers = (page, ms = 6000) => Promise.race([
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(true), 0)))).catch(() => false),
  new Promise((r) => setTimeout(() => r(false), ms)),
]);

async function fresh(errors) {
  const context = await browser.newContext(profile);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e.message ?? e).slice(0, 240)));
  page.on("crash", () => errors.push("PAGE CRASHED"));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  context.on("page", (p) => { if (p !== page) p.close().catch(() => {}); });
  await page.addInitScript(() => { window.__mut = 0; document.addEventListener("DOMContentLoaded", () => new MutationObserver((l) => { window.__mut += l.length; }).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })); });
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForFunction(() => document.querySelectorAll("#root button").length > 0, null, { timeout: 30_000 });
  await page.waitForTimeout(3500);
  return { context, page };
}
const palette = 'input[placeholder^="Type a command"]';
// The palette shows its input first and fills the command list a moment later; wait for the list itself.
const paletteReady = (page, sel) => page.waitForFunction((s) => {
  const input = document.querySelector(s);
  if (!input) return false;
  let root = input;
  for (let i = 0; i < 6 && root && root.querySelectorAll("button,[role=option]").length < 10; i += 1) root = root.parentElement;
  return Boolean(root && root.querySelectorAll("button,[role=option]").length >= 10);
}, sel, { timeout: 15_000 }).then(() => true).catch(() => false);
async function openPalette(page) {
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Control+k");
    if (await page.waitForSelector(palette, { state: "visible", timeout: 1500 }).catch(() => null) && await paletteReady(page, palette)) return true;
    await page.waitForTimeout(700);
  }
  return false;
}
async function openScreen(page, label) {
  if (!label) return true;
  if (!(await openPalette(page))) return false;
  await page.fill(palette, label);
  await page.waitForTimeout(250);
  const ok = await page.evaluate((l) => { const el = [...document.querySelectorAll("button,[role=option],li")].find((e) => e.innerText?.trim().startsWith(l) && e.getBoundingClientRect().width > 0); if (!el) return false; el.click(); return true; }, label);
  await page.waitForTimeout(1800);
  return ok;
}

// The app's own list of screens.
let list;
{
  const errors = [];
  const { context, page } = await fresh(errors);
  if (!(await openPalette(page))) throw new Error("the command palette did not open");
  await page.screenshot({ path: path.join(OUT, "palette.png") });
  list = await page.evaluate((sel) => {
    let root = document.querySelector(sel);
    for (let i = 0; i < 6 && root.querySelectorAll("button,[role=option]").length < 10; i += 1) root = root.parentElement;
    return [...root.querySelectorAll("button,[role=option]")].map((e) => (e.querySelector("span,div")?.innerText || e.innerText).split("\n")[0].trim()).filter(Boolean);
  }, palette);
  await context.close();
}
// Destructive entries are never opened without the owner: clearing the
// conversation history stays out of the sweep and is reported by name.
const DESTRUCTIVE = /^clear conversation history$/i;
const skippedEntries = [...new Set(list.filter((l) => DESTRUCTIVE.test(l)))];
const safeList = list.filter((l) => !DESTRUCTIVE.test(l));
const all = ["", ...new Set(safeList)];
const mine = ONLY ? all.filter((label) => label === ONLY) : all.filter((_, i) => i % SHARDS === SHARD - 1);
console.log(`${all.length} screens in the app, ${mine.length} in this shard (${ENGINE}${DESKTOP ? " desktop" : " iPhone 16e"})${skippedEntries.length ? `; skipped: ${skippedEntries.join(", ")}` : ""}`);

const report = [];
for (const label of mine) {
  const name = label || "Home";
  const errors = [];
  const screen = { screen: name, opened: false, controls: 0, pressed: 0, changed: 0, quiet: [], disabled: [], skipped: [], unreachable: [], small: [], failures: [], errors, capped: false, seconds: 0 };
  const t0 = Date.now();
  let session = null;
  try {
    session = await fresh(errors);
    screen.opened = await openScreen(session.page, label);
    await session.page.screenshot({ path: path.join(OUT, `${slug(name)}.png`) });
    const done = new Set();
    let reopened = 0;
    while (screen.pressed < PER_SCREEN && Date.now() - t0 < SCREEN_MS) {
      const found = await session.page.evaluate(controls);
      for (const c of found) {
        if (c.disabled && !done.has(c.key)) { done.add(c.key); screen.disabled.push(c.label); }
        else if (!done.has(c.key) && (SKIP.test(c.label) || /^https?:|^mailto:/.test(c.href ?? ""))) { done.add(c.key); screen.skipped.push(c.label); }
        if (c.small && !screen.small.includes(`${c.label} ${c.w}×${c.h}`)) screen.small.push(`${c.label} ${c.w}×${c.h}`);
      }
      const next = found.find((c) => !done.has(c.key));
      if (!next) break;
      done.add(next.key);
      const before = errors.length;
      const was = await session.page.evaluate(fingerprint);
      await session.page.evaluate(() => { window.__mut = 0; });
      const target = session.page.locator(`[data-sweep="${next.key.replace(/["\\]/g, "\\$&")}"]`).first();
      const hit = await (DESKTOP ? target.click({ timeout: 1500 }) : target.tap({ timeout: 1500 })).then(() => "", (e) => String(e.message).split("\n")[0]);
      if (hit) { screen.unreachable.push(next.label); continue; }
      screen.pressed += 1;
      await session.page.waitForTimeout(220);
      const alive = await answers(session.page);
      const recovery = alive && (await session.page.locator("[data-lelu-recovery]").count());
      if (!alive || recovery || errors.length > before) {
        const why = !alive ? "the page stopped answering" : recovery ? "a part of the screen failed" : errors.slice(before).join(" / ");
        screen.failures.push({ control: next.label, why });
        await session.page.screenshot({ path: path.join(OUT, `FAIL-${slug(name)}-${slug(next.label)}.png`), timeout: 4000 }).catch(() => {});
        if (!alive || recovery) { await session.context.close().catch(() => {}); session = await fresh(errors); await openScreen(session.page, label); continue; }
      }
      const now = await session.page.evaluate(() => window.__mut).catch(() => 0);
      const changed = (await session.page.evaluate(fingerprint).catch(() => "")) !== was;
      if (changed) screen.changed += 1; else screen.quiet.push(now ? next.label : `${next.label} (nothing moved)`);
      // A press that closed the screen: put it back and carry on with what is left.
      const left = (await session.page.evaluate(controls).catch(() => [])).filter((c) => !done.has(c.key) && !c.disabled).length;
      if (!left && reopened < 6 && found.filter((c) => !done.has(c.key)).length) { reopened += 1; await session.page.keyboard.press("Escape").catch(() => {}); await openScreen(session.page, label); }
    }
    screen.controls = done.size;
    screen.capped = screen.pressed >= PER_SCREEN || Date.now() - t0 >= SCREEN_MS;
  } catch (e) {
    screen.failures.push({ control: "(screen)", why: String(e.message ?? e).split("\n")[0] });
  }
  await session?.context.close().catch(() => {});
  screen.seconds = Math.round((Date.now() - t0) / 1000);
  report.push(screen);
  console.log(`${screen.opened && !screen.failures.length ? "PASS" : "FAIL"} ${name} — ${screen.pressed} pressed, ${screen.changed} changed something, ${screen.quiet.length} quiet, ${screen.unreachable.length} covered, ${screen.failures.length} failed${screen.capped ? " (capped)" : ""} ${screen.seconds}s`);
  for (const f of screen.failures) console.log(`   ✗ ${f.control}: ${f.why}`);
}
await browser.close();
writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ base: BASE, engine: ENGINE, desktop: DESKTOP, at: new Date().toISOString(), all, report }, null, 1));
process.exit(report.some((s) => s.failures.length || !s.opened) ? 1 : 0);
