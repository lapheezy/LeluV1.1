/**
 * Job 2 — self-engineering change immediately visible: LÉLU switches the
 * Cosmos theme through her own deterministic tool path (theme.set, no model).
 * Same view before and after at 390x844 and 1024x659.
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/self-engineering-2026-12-22";
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const SIZES = [
  { id: "390x844", width: 390, height: 844, mobile: true, dpr: 2 },
  { id: "1024x659", width: 1024, height: 659, mobile: false, dpr: 1 },
];
const result = { sizes: {}, errors: [] };
const browser = await chromium.launch({
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
});

for (const s of SIZES) {
  const ctx = await browser.newContext({
    viewport: { width: s.width, height: s.height },
    deviceScaleFactor: s.dpr,
    isMobile: s.mobile,
    hasTouch: s.mobile,
    ...(s.mobile
      ? { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" }
      : {}),
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6500);
  const worldState = () =>
    page.evaluate(() => {
      const raw = localStorage.getItem("lelu.worlds.v1");
      const parsed = raw ? JSON.parse(raw) : null;
      const worlds = parsed?.worlds ?? [];
      const active = parsed?.active ?? null;
      const activeWorld = worlds.find((w) => w.id === active) ?? null;
      return {
        activeId: active,
        activeFamilies: activeWorld?.families ?? null,
        activeName: activeWorld?.name ?? null,
        worldCount: worlds.length,
        rawWorlds: raw,
      };
    });
  const before = await worldState();
  const labelsBefore = await page.evaluate(() => ({
    title: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 120),
    themeWords: [...document.querySelectorAll("[data-cosmos-theme],[data-world-family]")].map((e) => e.getAttribute("data-cosmos-theme") || e.getAttribute("data-world-family")).slice(0, 5),
  }));
  await page.screenshot({ path: `${OUT}/job2-before-${s.id}.png`, timeout: 15000 }).catch(() => {});
  // LÉLU's own chat: deterministic DirectCompiler route (theme.set, no provider).
  const ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
  let replyText = null;
  if (await ta.count()) {
    await ta.click({ force: true });
    await ta.fill("switch the cosmos to the volcanic core theme");
    await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
    await page.waitForTimeout(6500);
    replyText = await page.evaluate(() => {
      const text = document.body.innerText || "";
      const i = text.indexOf("volcanic");
      return i >= 0 ? text.slice(Math.max(0, i - 120), i + 260).replace(/\s+/g, " ") : text.replace(/\s+/g, " ").slice(-260);
    });
  }
  const after = await worldState();
  const ledger = await page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((k) => /execut|evidence|dispatch|tool/i.test(k));
    const out = {};
    for (const k of keys) out[k] = (localStorage.getItem(k) || "").slice(0, 4000);
    let themeStat = null;
    try {
      const stats = JSON.parse(localStorage.getItem("lelu.lelu.toolstats.v1") || "[]");
      themeStat = stats.find((t) => t.tool === "theme.set") ?? null;
    } catch {}
    return { out, themeStat };
  });
  await page.screenshot({ path: `${OUT}/job2-after-${s.id}.png`, timeout: 15000 }).catch(() => {});
  result.sizes[s.id] = { before, after, composerFound: (await ta.count()) > 0, replyText, labelsBefore, ledgerKeys: Object.keys(ledger.out), themeStat: ledger.themeStat, ledgerSample: Object.fromEntries(Object.entries(ledger.out).map(([k, v]) => [k, v.slice(0, 300)])), errors: errs.slice(0, 5) };
  log(s.id, "before", JSON.stringify(before.activeFamilies), "after", JSON.stringify(after.activeFamilies), "reply", JSON.stringify(replyText).slice(0, 140));
  await ctx.close();
}
writeFileSync(`${OUT}/job2-theme.json`, JSON.stringify(result, null, 2));
log("JOB2 DONE");
await browser.close();
