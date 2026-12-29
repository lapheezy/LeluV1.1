/** Many threads and workspaces on a phone size: state isolation and switch timing. */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const OUT = "docs/missions/h1-59/evidence/full-app-check-2026-12-22";
const BASE = "http://127.0.0.1:4173/";
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e).slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 140)); });
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => (document.querySelector("#root")?.children.length ?? 0) > 0, { timeout: 45000 }).catch(() => {});
await page.waitForTimeout(9000);
const out = { errors: [], chats: [], switches: [], projects: {}, actions: {} };
const env = async (label) => {
  for (let i = 0; i < 3; i++) { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(120); }
  let b = page.locator('button[aria-label^="Environments"]').first();
  if (!(await b.isVisible().catch(() => false))) { await page.locator('button[aria-label="Minimize Genesis"]').first().click({ force: true }).catch(() => {}); await page.waitForTimeout(400); b = page.locator('button[aria-label^="Environments"]').first(); }
  await b.click({ force: true });
  await page.waitForTimeout(800);
  const item = page.locator(`[data-lelu-radial-menu] button[aria-label="${label}"]`).first();
  if (!(await item.count())) throw new Error("no radial item " + label);
  await item.click({ force: true });
  await page.waitForTimeout(2500);
};
await env("Chat Universe");
const marks = ["ALPHA-ONE-7731", "BRAVO-TWO-8842", "CHARLIE-THREE-9953"];
for (let i = 0; i < marks.length; i++) {
  const t0 = Date.now();
  const nw = page.locator('button[aria-label="New chat"]').first();
  if (await nw.count()) { await nw.click({ force: true }); await page.waitForTimeout(1200); }
  const box = page.locator("[data-lelu-composer] textarea").first();
  await box.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  await box.click({ force: true }).catch(() => {});
  await box.fill(marks[i]).catch(async () => { await page.keyboard.type(marks[i]); });
  out.chats.push({ draft: await box.inputValue().catch(() => "?"), disabled: await box.isDisabled().catch(() => null) });
  await box.press("Enter").catch(() => {});
  await page.waitForTimeout(5000);
  const state = await page.evaluate(() => ({
    text: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 600),
    cards: [...document.querySelectorAll(".lcu-card, .lcu-orbit, .lcu-dock-item")].map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 40)),
  }));
  out.chats.push({ mark: marks[i], sendWallMs: Date.now() - t0, ownMarkVisible: state.text.includes(marks[i]), otherMarksVisible: marks.filter((m) => m !== marks[i]).filter((m) => state.text.includes(m)), cards: state.cards });
  await page.screenshot({ path: `${OUT}/threads-${i + 1}-chat.png` });
}
// switch between chats by clicking each dock/card entry and measure time to see the right mark
const count = await page.locator(".lcu-dock-item, .lcu-card, .lcu-orbit").count();
for (let pass = 0; pass < 2; pass++) {
  for (let i = 0; i < Math.min(count, 8); i++) {
    const item = page.locator(".lcu-dock-item, .lcu-card, .lcu-orbit").nth(i);
    const label = (await item.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 30);
    const t = Date.now();
    await item.click({ force: true }).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector("[data-lelu-composer]"), { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(350);
    const ms = Date.now() - t;
    const body = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));
    out.switches.push({ pass, entry: i, label, ms, marksShown: marks.filter((m) => body.includes(m)) });
  }
}
await page.screenshot({ path: `${OUT}/threads-switch-end.png` });
// workspaces/projects: Work > Projects
try {
  await env("Work");
  const sub = page.locator('[data-lelu-radial-menu] button[aria-label="Workspace"], [data-lelu-radial-menu] button[aria-label="Projects"]').first();
  if (await sub.count()) { await sub.click({ force: true }); await page.waitForTimeout(2500); }
  out.projects.text = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 400));
  const create = page.getByText(/Create project|\+ Create project|New project/i).first();
  out.projects.createButton = await create.count();
  const names = ["WORKSPACE-RED-11", "WORKSPACE-BLUE-22"];
  out.projects.created = [];
  for (const n of names) {
    const inp = page.locator('input[type=text]:not([hidden]), input:not([type]):not([hidden])').first();
    if (await inp.count()) { await inp.fill(n).catch(() => {}); await page.waitForTimeout(300); }
    if (await create.count()) { await create.click({ force: true }).catch(() => {}); await page.waitForTimeout(2500); }
    out.projects.created.push({ name: n, visible: (await page.evaluate(() => document.body.innerText)).includes(n) });
    await page.screenshot({ path: `${OUT}/workspace-${n}.png` });
  }
  out.projects.afterText = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 500));
} catch (e) { out.projects.error = String(e).slice(0, 200); }
out.actions = {
  engineerStatus: await fetch(BASE + "api/engineer/status").then((r) => r.status).catch(() => null),
  modelProviders: await fetch(BASE + "api/model/status").then((r) => r.json()).then((v) => v.providers).catch(() => null),
};
out.errors = [...new Set(errs)].slice(0, 15);
writeFileSync(`${OUT}/threads.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ chats: out.chats, switchCount: out.switches.length, switchMs: out.switches.map((s) => s.ms), mixups: out.switches.filter((s) => s.marksShown.length > 1).length, projects: out.projects.created, actions: out.actions, errors: out.errors }, null, 1));
await browser.close();
