/**
 * Round 4 + 5: the new worlds in Cycle and in Random on the phone profile, by real taps, with the chosen transition
 * time held. 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/cycle4.mjs [phone|desktop] [cycle|random]
 */
import { launch, open, state } from "./lib.mjs";
const device = process.argv[2] ?? "phone", only = process.argv[3] ?? "both", desktop = device === "desktop", b = await launch(), SHEET = "[data-core-controls]";
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const NEW = ["graffiti", "peacock", "chromium", "boondocks", "mirror"];
/** Puts the control on the glass inside the sheet and touches it where a thumb would land. */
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
/** Waits until the sheet has stopped sliding, so a tap lands where the thumb sees it. */
const calmSheet = async (page) => { for (let was = NaN, i = 0; i < 20; i++) { await page.waitForTimeout(160); const top = await page.evaluate(() => document.querySelector("[data-core-controls]")?.getBoundingClientRect().top ?? null); if (top === was) return; was = top; } };
const openSheet = async (page) => { if (!(await page.$(SHEET))) await tapControl(page, ".ccx-plus"); await page.waitForSelector(SHEET, { timeout: 15000 }); await calmSheet(page); };
const closeSheet = async (page) => { if (await page.$(SHEET)) { await tapControl(page, "[data-sheet-close]"); await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300); } };
/** The page itself times each change: from the first sample it runs to the first sample it is done. */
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
/** Waits until the log has n more changes and the transition is done. */
async function waitChanges(page, n, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const r = await readLog(page); if (r.log.length >= n && !r.running) return r.log; await page.waitForTimeout(70); }
  return (await readLog(page)).log;
}
try {
  const { page, errors } = await open(b, { desktop });
  await startLog(page);
  await openSheet(page);
  for (let i = 0; i < 6; i++) {
    if (await page.$(`[data-core-controls] [data-environment="graffiti"]`)) break;
    await tapControl(page, `[data-theme-where="cosmos"]`);
    await page.waitForTimeout(350);
  }
  await tapControl(page, `[data-environment="graffiti"]`);
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  for (let i = 0; i < 120; i++) { const s = await state(page); if (!s.running && s.shown?.startsWith("graffiti@")) break; await page.waitForTimeout(120); }
  check("starts on Graffiti by a tap", (await state(page)).shown?.startsWith("graffiti@"), (await state(page)).shown);
  // Cycle: every 10 s, transition Quick 1.2 s. From Graffiti the next three worlds in order are Peacock, Chromium, Boondocks.
  if (only !== "random") {
  await openSheet(page);
  await resetLog(page);
  await tapControl(page, `[data-show-mode="cycle"]`);
  await tapControl(page, `[data-show-every="10"]`);
  await tapControl(page, `[data-transition="quick"]`);
  const setCycle = await live(page);
  check("Cycle, every 10 s, Quick 1.2 s by taps", setCycle.mode === "cycle/fixed" && setCycle.every === 10 && setCycle.time === 1.2, JSON.stringify(setCycle));
  await closeSheet(page);
  const cyc = await waitChanges(page, 4, 75000);
  check("Cycle visits the new worlds in turn", cyc.length >= 4 && cyc.slice(0, 4).map((c) => c.to).join() === "peacock,chromium,boondocks,mirror", cyc.map((c) => c.to).join(" → "));
  check("each cycle change ran at the chosen Quick 1.2 s", cyc.length >= 4 && cyc.slice(0, 4).every((c) => c.dur === 1200 && c.ms >= 650 && c.ms <= 4000), cyc.map((c) => `${c.to} ${c.ms} ms of ${c.dur}`).join(", "));
  }
  // Random: every 5 min so only "Next theme now" moves it; transition Natural 2.4 s. Ten jumps.
  if (only !== "cycle") {
  await openSheet(page);
  // Taps can land while the sheet is still gliding on a slow renderer: read the live settings and tap again until they stick.
  // The "every" row only shows in Cycle: choose Cycle first when this run starts in Fixed or Random.
  for (let i = 0; i < 5; i++) { if (await page.$(`[data-core-controls] [data-show-every="300"]`)) break; await tapControl(page, `[data-show-mode="cycle"]`); await page.waitForTimeout(350); }
  for (let i = 0; i < 5; i++) { const l = await live(page); if (l.every === 300) break; await tapControl(page, `[data-show-every="300"]`); await page.waitForTimeout(320); }
  for (let i = 0; i < 5; i++) { const l = await live(page); if (l.time === 2.4) break; await tapControl(page, `[data-transition="natural"]`); await page.waitForTimeout(320); }
  for (let i = 0; i < 5; i++) { const l = await live(page); if (l.mode === "random/fixed") break; await tapControl(page, `[data-show-mode="random"]`); await page.waitForTimeout(320); }
  const setRandom = await live(page);
  check("Random, Natural 2.4 s by taps", setRandom.mode === "random/fixed" && setRandom.time === 2.4, JSON.stringify(setRandom));
  const rnd = []; let from = (await state(page)).shown?.split("@")[0] ?? null;
  for (let i = 0; i < 10; i++) {
    let got = null;
    for (let attempt = 0; attempt < 3 && !got; attempt++) {
      await resetLog(page);
      const how = await tapControl(page, `[data-show-next]`);
      if (how === "disabled") { await page.waitForTimeout(700); continue; }
      const log = await waitChanges(page, 1, 30000);
      if (log.length) got = log[0];
    }
    if (!got) { console.log(`jump ${i + 1}: no change seen`); break; }
    rnd.push(got); from = got.to; console.log(`jump ${i + 1}: ${got.from} → ${got.to} took ${got.ms} ms`);
  }
  await closeSheet(page);
  const seq = rnd.map((c) => c.to);
  check("Random made 10 changes and each settled", rnd.length === 10 && seq.every((x) => typeof x === "string"), seq.join(" → "));
  check("Random never repeated the same world twice in a row", seq.every((x, i) => i === 0 || x !== seq[i - 1]), seq.join(" → "));
  check("Random brought in the new worlds with the others", seq.some((x) => NEW.includes(x)), `new: ${[...new Set(seq.filter((x) => NEW.includes(x)))].join(",")}`);
  // The engine runs every change at the chosen 2400 ms. Wall-clock time can run over when this software renderer stalls (see REPORT.md, round 3).
  check("each random change ran at the chosen Natural 2.4 s", rnd.length === 10 && rnd.every((c) => c.dur === 2400), rnd.map((c) => `${c.to} ${c.ms} ms of ${c.dur}`).join(", "));
  const fin = await live(page);
  check("the chosen settings are kept", fin.mode === "random/fixed" && fin.time === 2.4 && [...NEW, "ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix"].includes(fin.cosmos), JSON.stringify({ cosmos: fin.cosmos, mode: fin.mode, time: fin.time }));
  check("no page errors", !errors.length, errors.join(" | "));
  }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
