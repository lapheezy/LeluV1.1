/**
 * Round 10: one phone picture and phone frame time for a chosen world, one desktop picture, and for Boondocks,
 * Peacock and Graffiti the controls sheet naming the world on the phone. Run only against a clean export build.
 * 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/round10.mjs <world> [phone|desktop]
 */
import { launch, open, settled, shot, state } from "./lib.mjs";
const [id, device = "phone"] = process.argv.slice(2);
if (!id) throw new Error("usage: round10.mjs <world> [phone|desktop]");
const desktop = device === "desktop", b = await launch(), SHEET = "[data-core-controls]";
const NAMED = ["boondocks", "peacock", "graffiti"];
const NAMES = { graffiti: "Graffiti Cosmos", peacock: "Peacock Cosmos", boondocks: "Boondocks Cosmos" };
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
/** Puts the control on the glass inside the sheet and touches it where a thumb would land. */
async function tapControl(page, sel) {
  const at = await page.evaluate(async (s) => {
    const e = document.querySelector(s); if (!e) return null;
    const sheet = e.closest("[data-core-controls]");
    if (sheet && !e.closest(".ccx-sheet-head, .ccx-sheet-foot")) {
      const q = sheet.getBoundingClientRect();
      for (let i = 0; i < 6; i++) {
        const r = e.getBoundingClientRect();
        if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break;
        sheet.scrollTop += r.top - q.top - q.height / 2; await new Promise((ok) => setTimeout(ok, 160));
      }
    }
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, free: hit === e || e.contains(hit), over: hit?.outerHTML?.slice(0, 100) };
  }, sel);
  if (!at) throw new Error(`no ${sel}`);
  if (desktop) await page.mouse.click(at.x, at.y);
  else if (at.free) await page.touchscreen.tap(at.x, at.y);
  else throw new Error(`${sel} lies under ${at.over}`);
  await page.waitForTimeout(200);
}
const frames = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], t0 = performance.now(); let l = t0;
  const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { a.shift(); const over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y); ok({ n: a.length, over100: over, middle: Math.round(a[a.length >> 1]), p95: Math.round(a[Math.floor(a.length * 0.95)]), worst: Math.round(a.at(-1)) }); } };
  requestAnimationFrame(f);
}), ms);
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
const GALAXY = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
try {
  const { page, errors } = await open(b, { desktop });
  await page.click(".ccx-plus");
  await page.waitForSelector(SHEET, { timeout: 15000 });
  await tapControl(page, `[data-core-controls] [data-environment="${id}"]`);
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  const s = await settled(page, id, 70000);
  check("chosen by hand", s.shown?.split("@")[0] === id && s.galaxy?.startsWith(GALAXY[id] ?? id) && s.form === FORMS[id], JSON.stringify({ shown: s.shown, galaxy: s.galaxy, form: s.form, tier: s.tier, errors: (s.errors ?? []).join(" | ").slice(0, 200) }));
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  if (!desktop) {
    // Frame time on the settled world: wait for the app's own quality choice to stop moving, then time six seconds.
    await page.waitForTimeout(2000);
    let last = (await state(page)).tier, steady = 0;
    for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
    const f = await frames(page, 6000);
    const after = await state(page);
    console.log(JSON.stringify({ world: id, device, frameMs: f.middle, p95Ms: f.p95, worstMs: f.worst, over100ms: f.over100, frames: f.n, tier: after.tier, stageMs: after.ms }));
  } else {
    await page.waitForTimeout(2600);
  }
  await shot(page, `r10-${id}-${device}`);
  if (!desktop && NAMED.includes(id)) {
    // The same world with the controls open, so the list and its name are in the picture.
    await page.click(".ccx-plus");
    await page.waitForSelector(SHEET, { timeout: 15000 });
    await page.evaluate((x) => { const e = document.querySelector(`[data-core-controls] [data-environment="${x}"]`), sheet = e?.closest("[data-core-controls]"); if (!e || !sheet) return; const q = sheet.getBoundingClientRect(); for (let i = 0; i < 6; i++) { const r = e.getBoundingClientRect(); if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break; sheet.scrollTop += r.top - q.top - q.height / 2; } }, id);
    await page.waitForTimeout(700);
    const seen = await page.evaluate((x) => { const h = document.querySelector("[data-core-controls]"), e = h?.querySelector(`[data-environment="${x}"]`); return { text: h?.innerText ?? "", on: e?.getAttribute("aria-pressed") ?? e?.getAttribute("data-on") ?? null, label: e?.innerText ?? null }; }, id);
    check("the sheet names the world and shows its button chosen", seen.text.includes(NAMES[id]) && /true/.test(String(seen.on)), JSON.stringify({ label: seen.label, on: seen.on }));
    await shot(page, `r10-${id}-name-phone`);
  }
  check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
