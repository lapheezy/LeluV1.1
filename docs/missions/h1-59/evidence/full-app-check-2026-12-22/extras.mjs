/** Extra checks on the home core: voice mic and the creative objects dock. */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const OUT = "docs/missions/h1-59/evidence/full-app-check-2026-12-22";
const BASE = "http://127.0.0.1:4173/";
const sizes = [
  { id: "360x780", w: 360, h: 780, mobile: true, dpr: 3 },
  { id: "390x844", w: 390, h: 844, mobile: true, dpr: 3 },
  { id: "430x932", w: 430, h: 932, mobile: true, dpr: 3 },
  { id: "1024x659", w: 1024, h: 659, mobile: false, dpr: 1 },
];
const browser = await chromium.launch({ args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"] });
const results = [];
for (const s of sizes) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, isMobile: s.mobile, hasTouch: s.mobile, deviceScaleFactor: s.dpr });
  const page = await ctx.newPage();
  const errs = [];
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 160)); });
  page.on("pageerror", (e) => errs.push("PAGEERROR " + String(e).slice(0, 160)));
  await page.addInitScript(() => {
    const gl = { created: 0, lost: 0 }; window.__gl = gl;
    const o = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...r) { const c = o.call(this, t, ...r); if (c && /webgl/i.test(String(t))) { gl.created++; this.addEventListener("webglcontextlost", () => gl.lost++); } return c; };
  });
  const rec = { size: s.id, errors: [] };
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => (document.querySelector("#root")?.children.length ?? 0) > 0, { timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(9000);
  // close any restored panel, then go to LÉLU CORE via Environments
  for (const lbl of ["Close", "Close panel", "Close Projects"]) {
    const b = page.locator(`button[aria-label^="${lbl}"]`).first();
    if (await b.isVisible().catch(() => false)) await b.click({ force: true }).catch(() => {});
  }
  await page.keyboard.press("Escape").catch(() => {});
  await page.locator('button[aria-label^="Environments"]').first().click({ force: true }).catch(() => {});
  await page.waitForTimeout(900);
  const core = page.locator('[data-lelu-radial-menu] button[aria-label="LÉLU CORE"]').first();
  if (await core.count()) { await core.click({ force: true }).catch(() => {}); await page.waitForTimeout(3000); }
  await page.screenshot({ path: `${OUT}/${s.id}-core-home.png` });
  rec.homeLabels = await page.evaluate(() => [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /Talk to|Send|mic|voice|creative/i.test(l)));
  rec.coreText = await page.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 200));
  // voice mic
  const e0 = errs.length;
  const mic = page.locator('button[aria-label^="Talk to LÉLU"]').first();
  rec.micFound = await mic.count();
  if (rec.micFound) {
    await mic.click({ force: true });
    await page.waitForTimeout(4000);
    rec.voiceAfterTap = await page.evaluate(() => ({
      labels: [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /voice|mic|listen|stop|speak|talk|end/i.test(l)).slice(0, 8),
      status: [...document.querySelectorAll("[role=status],[role=alert]")].map((e) => e.innerText.replace(/\s+/g, " ").slice(0, 180)).slice(0, 4),
      body: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 220),
    }));
    await page.screenshot({ path: `${OUT}/${s.id}-voice-mic-on.png` });
    await mic.click({ force: true }).catch(() => {});
    await page.waitForTimeout(800);
  }
  rec.voiceErrors = [...new Set(errs.slice(e0))].slice(0, 6);
  rec.voiceServer = {
    status: await fetch(BASE + "api/voice/status").then((r) => r.json()).catch((e) => ({ error: String(e) })),
    vox: await fetch(BASE + "api/voice/vox/health").then((r) => r.json()).then((v) => ({ available: v.available, chosen: v.chosen, worker: v.snapshot?.workers?.[0]?.last ?? null })).catch((e) => ({ error: String(e) })),
    models: await fetch(BASE + "api/model/status").then((r) => r.json()).then((v) => v.providers).catch((e) => ({ error: String(e) })),
  };
  // creative objects dock: via Chat controls button -> Creative objects
  const controls = page.locator('button[aria-label="Chat controls"]').first();
  if (await controls.count()) {
    await controls.click({ force: true }).catch(() => {});
    await page.waitForTimeout(900);
    const cos = page.locator('button[data-open="creative"]').first();
    rec.chatControlsOpen = await cos.count();
    if (rec.chatControlsOpen) { await cos.click({ force: true }).catch(() => {}); await page.waitForTimeout(2500); }
  }
  rec.dock = await page.evaluate(() => ({
    text: [...document.querySelectorAll("[class*=creative],[class*=dock],[class*=drawer]")].map((e) => (e.innerText || "").replace(/\s+/g, " ").slice(0, 500)).filter(Boolean).slice(0, 5),
    stores: Object.keys(localStorage).filter((k) => /creative|cosmos|object/i.test(k)),
    creativeRaw: (() => { try { return localStorage.getItem("lelu.creative.objects.v1")?.slice(0, 400) ?? null; } catch { return null; } })(),
    cosmosKeys: Object.keys(localStorage).filter((k) => /cosmos/i.test(k)),
  }));
  await page.screenshot({ path: `${OUT}/${s.id}-creative-dock.png` });
  rec.gl = await page.evaluate(() => window.__gl);
  rec.allErrors = [...new Set(errs)].slice(0, 10);
  results.push(rec);
  console.log(`[${s.id}] mic=${rec.micFound} voiceState=${JSON.stringify(rec.voiceAfterTap?.status ?? [])} dockText=${JSON.stringify(rec.dock.text).slice(0, 120)} gl=${JSON.stringify(rec.gl)}`);
  await ctx.close();
}
writeFileSync(`${OUT}/extras.json`, JSON.stringify(results, null, 2));
await browser.close();
