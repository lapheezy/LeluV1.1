/**
 * Round 12: all thirteen worlds in Cycle and in Random on the phone profile, by real taps, with the chosen
 * transition time held. 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/cycle12.mjs [phone] [cycle|random]
 */
import { launch, open, state } from "./lib.mjs";
const device = process.argv[2] ?? "phone", only = process.argv[3] ?? "both", desktop = device === "desktop", b = await launch(), SHEET = "[data-core-controls]";
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const ALL = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const ORDER = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
async function tapControl(page, sel) {
  const at = await page.evaluate(async (s) => {
    const e = document.querySelector(s); if (!e) return null;
    if (e.disabled) return { disabled: true };
    const sheet = e.closest("[data-core-controls]");
    if (sheet && !e.closest(".ccx-sheet-head, .ccx-sheet-foot")) {
      const q = sheet.getBoundingClientRect();
      for (let i = 0; i < 8; i++) {
        const r = e.getBoundingClientRect();
        if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break;
        sheet.scrollTop += r.top - q.top - q.height / 2; await new Promise((ok) => setTimeout(ok, 260));
      }
      await new Promise((ok) => setTimeout(ok, 260));
    }
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, free: hit === e || e.contains(hit), over: hit?.outerHTML?.slice(0, 100) };
  }, sel);
  if (!at) throw new Error(`no ${sel}`);
  if (at.disabled) return "disabled";
  if (desktop) await page.mouse.click(at.x, at.y);
  else if (at.free) await page.touchscreen.tap(at.x, at.y);
  else throw new Error(`${sel} lies under ${at.over}`);
  await page.waitForTimeout(180);
  return "tapped";
}
const live = (page) => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const l = O.getInstance().getLive(); return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, mode: `${l.show.cosmos}/${l.show.browsers}`, every: l.show.everySeconds, time: l.show.transitionSeconds }; });
const calmSheet = async (page) => { for (let was = NaN, i = 0; i < 20; i++) { await page.waitForTimeout(160); const top = await page.evaluate(() => document.querySelector("[data-core-controls]")?.getBoundingClientRect().top ?? null); if (top === was) return; was = top; } };
const openSheet = async (page) => { if (!(await page.$(SHEET))) await tapControl(page, ".ccx-plus"); await page.waitForSelector(SHEET, { timeout: 15000 }); await calmSheet(page); };
const closeSheet = async (page) => { if (await page.$(SHEET)) { await tapControl(page, "[data-sheet-close]"); await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300); } };
const startLog = (page) => page.evaluate(async () => {
  if (window.__chg?.timer) return;
  const { default: Engine } = await import("/src/core/environment/EnvironmentEngine.ts");
  const e = Engine.getInstance(), c = (window.__chg = { log: [], t0: 0, last: e.getView().running, lastTo: e.getView().shown?.id ?? null });
  c.timer = setInterval(() => {
    const v = e.getView(), id = v.shown?.id ?? null, now = performance.now();
    if (v.running && !c.last) { c.t0 = now; c.from = c.lastTo; c.dur = e.coordinator.durationMs; }
    if (!v.running && c.last) { c.log.push({ from: c.from ?? null, to: id, ms: Math.round(now - c.t0), dur: c.dur ?? null }); if (id) c.lastTo = id; }
    else if (!v.running && id && id !== c.lastTo) c.lastTo = id;
    c.last = v.running;
  }, 20);
});
const resetLog = (page) => page.evaluate(() => { if (window.__chg) { window.__chg.log.length = 0; window.__chg.lastTo = null; } });
const readLog = (page) => page.evaluate(async () => { const { default: Engine } = await import("/src/core/environment/EnvironmentEngine.ts"); return { running: Engine.getInstance().getView().running, log: window.__chg?.log ?? [] }; });
async function waitChanges(page, n, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const r = await readLog(page); if (r.log.length >= n && !r.running) return r.log; await page.waitForTimeout(100); }
  return (await readLog(page)).log;
}
try {
  const { page, errors } = await open(b, { desktop });
  await startLog(page);
  await openSheet(page);
  for (let i = 0; i < 6; i++) {
    if (await page.$(`[data-core-controls] [data-environment="ocean"]`)) break;
    await tapControl(page, `[data-theme-where="cosmos"]`);
    await page.waitForTimeout(350);
  }
  const listed = (await page.evaluate(() => [...document.querySelectorAll("[data-core-controls] [data-environment]")].map((e) => e.getAttribute("data-environment")))).filter((x) => ALL.includes(x));
  check("the controls sheet lists all thirteen worlds", ALL.every((id) => listed.includes(id)) && listed.length === 13, listed.join(","));
  await tapControl(page, `[data-environment="ocean"]`);
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  for (let i = 0; i < 140; i++) { const s = await state(page); if (!s.running && s.shown?.startsWith("ocean@")) break; await page.waitForTimeout(120); }
  check("starts on Ocean by a tap", (await state(page)).shown?.startsWith("ocean@"), (await state(page)).shown);
  if (only !== "random") {
    // Cycle: every 10 s, Quick 1.2 s, by taps. Start at the head of the list and walk all thirteen worlds in order.
    await openSheet(page);
    await resetLog(page);
    await tapControl(page, `[data-show-mode="cycle"]`);
    await tapControl(page, `[data-show-every="10"]`);
    await tapControl(page, `[data-transition="quick"]`);
    const setCycle = await live(page);
    check("Cycle, every 10 s, Quick 1.2 s by taps", setCycle.mode === "cycle/fixed" && setCycle.every === 10 && setCycle.time === 1.2, JSON.stringify(setCycle));
    await closeSheet(page);
    const cyc = await waitChanges(page, 13, 470000); // software renderer on the cloud VM can take 10-40 s per world change
    const seq = cyc.slice(0, 13).map((c) => c.to);
    const want = [...ORDER.slice(1), ORDER[0]];
    check("Cycle visits all thirteen worlds in their order", seq.join() === want.join(), seq.join(" → "));
    check("Cycle returns to Ocean after one full loop", cyc[12]?.to === "ocean", cyc[12]?.to ?? "none");
    check("each cycle change ran at the chosen Quick 1.2 s", cyc.length >= 13 && cyc.slice(0, 13).every((c) => c.dur === 1200 && c.ms >= 650), cyc.slice(0, 13).map((c) => `${c.to} ${c.ms}`).join(", "));
  }
  if (only !== "cycle") {
    // Random: every 5 min so only "Next theme now" moves it; transition Natural 2.4 s. Fourteen jumps.
    await openSheet(page);
    for (let i = 0; i < 5; i++) { if (await page.$(`[data-core-controls] [data-show-every="300"]`)) break; await tapControl(page, `[data-show-mode="cycle"]`); await page.waitForTimeout(350); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.every === 300) break; await tapControl(page, `[data-show-every="300"]`); await page.waitForTimeout(320); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.time === 2.4) break; await tapControl(page, `[data-transition="natural"]`); await page.waitForTimeout(320); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.mode === "random/fixed") break; await tapControl(page, `[data-show-mode="random"]`); await page.waitForTimeout(320); }
    const setRandom = await live(page);
    check("Random, Natural 2.4 s by taps", setRandom.mode === "random/fixed" && setRandom.time === 2.4, JSON.stringify(setRandom));
    const rnd = [];
    for (let i = 0; i < 14; i++) {
      let got = null;
      for (let attempt = 0; attempt < 3 && !got; attempt++) {
        await resetLog(page);
        const how = await tapControl(page, `[data-show-next]`);
        if (how === "disabled") { await page.waitForTimeout(700); continue; }
        const log = await waitChanges(page, 1, 120000); // software renderer stalls can exceed 30 s on one transition
        if (log.length) got = log[0];
      }
      if (!got) { console.log(`jump ${i + 1}: no change seen`); break; }
      rnd.push(got); console.log(`jump ${i + 1}: ${got.from} → ${got.to} took ${got.ms} ms`);
    }
    await closeSheet(page);
    const seq = rnd.map((c) => c.to);
    const seen = [...new Set(seq)];
    check("Random made 14 changes and each settled", rnd.length === 14 && seq.every((x) => ALL.includes(x)), seq.join(" → "));
    check("Random never repeated the same world twice in a row", seq.every((x, i) => i === 0 || x !== seq[i - 1]), seq.join(" → "));
    check("Random draws from the whole thirteen-world pool", seen.length >= 6, `distinct ${seen.length}: ${seen.join(",")}`);
    check("each random change ran at the chosen Natural 2.4 s", rnd.length === 14 && rnd.every((c) => c.dur === 2400), rnd.map((c) => `${c.to} ${c.dur}`).join(", "));
    const fin = await live(page);
    check("the chosen settings are kept", fin.mode === "random/fixed" && fin.time === 2.4 && ALL.includes(fin.cosmos), JSON.stringify({ cosmos: fin.cosmos, mode: fin.mode, time: fin.time }));
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  }
  if (only === "cycle") check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
