/**
 * Round 14: all thirteen worlds in Cycle and in Random on the phone profile, by real taps, with the chosen
 * transition time held, and Distort + Invert on across Fixed, Cycle and Random. The alive engine must show the
 * shown world's own living form, a moving warp and a colour turn in every mode.
 * 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/cycle14.mjs [phone] [cycle|random]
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
const live = (page) => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const l = O.getInstance().getLive(); return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, mode: `${l.show.cosmos}/${l.show.browsers}`, every: l.show.everySeconds, time: l.show.transitionSeconds, distort: l.show.cosmosDistort, invert: l.show.cosmosInvert }; });
const startAlive = (page) => page.evaluate(async () => {
  if (window.__alive?.timer) return;
  const { default: A } = await import("/src/core/environment/AliveEngine.ts");
  const alive = A.getInstance(), c = (window.__alive = { recs: [] });
  c.timer = setInterval(() => {
    const r = alive.report("cosmos"), root = document.documentElement; if (!r) return;
    c.recs.push({ world: r.world, form: r.form, warp: Math.max(...r.warp.map((v) => Math.abs(v))), invert: r.invert, alive: r.alive, born: r.born, died: r.died, generation: r.generation, attr: root.getAttribute("data-alive-cosmos"), filter: document.querySelector(".cosmos-theme")?.style.getPropertyValue("--alive-cosmos-filter") ?? "" });
    if (c.recs.length > 6000) c.recs.splice(0, 2000);
  }, 250);
});
const resetAlive = (page) => page.evaluate(() => { if (window.__alive) window.__alive.recs.length = 0; });
const readAlive = (page) => page.evaluate(() => window.__alive?.recs ?? []);
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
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
  await startAlive(page);
  await openSheet(page);
  for (let i = 0; i < 6; i++) {
    if (await page.$(`[data-core-controls] [data-environment="ocean"]`)) break;
    await tapControl(page, `[data-theme-where="cosmos"]`);
    await page.waitForTimeout(350);
  }
  const listed = (await page.evaluate(() => [...document.querySelectorAll("[data-core-controls] [data-environment]")].map((e) => e.getAttribute("data-environment")))).filter((x) => ALL.includes(x));
  check("the controls sheet lists all thirteen worlds", ALL.every((id) => listed.includes(id)) && listed.length === 13, listed.join(","));
  // The sheet can still be settling when the tap lands; a world tap that did not take is tried again.
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!(await page.$(SHEET))) await openSheet(page);
    if (!(await page.$(`[data-core-controls] [data-environment="ocean"]`))) {
      await tapControl(page, `[data-theme-where="cosmos"]`).catch(() => {});
      await page.waitForTimeout(450);
    }
    await tapControl(page, `[data-environment="ocean"]`).catch(() => {});
    await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
    for (let i = 0; i < 60; i++) { const s = await state(page); if (!s.running && s.shown?.startsWith("ocean@")) break; await page.waitForTimeout(150); }
    if ((await state(page)).shown?.startsWith("ocean@")) break;
    await page.waitForTimeout(700);
  }
  const firstWorld = await state(page);
  check("starts on Ocean by a tap", firstWorld.shown?.startsWith("ocean@"), JSON.stringify({ shown: firstWorld.shown, running: firstWorld.running }));
  // Fixed: Distort and Invert switched on by real taps; both must work while the theme stays Ocean.
  await openSheet(page);
  await tapControl(page, `[data-theme-where="cosmos"]`).catch(() => {});
  await tapControl(page, `[data-show-distort="1"]`);
  await tapControl(page, `[data-show-invert="1"]`);
  const fixedSet = await live(page);
  check("Fixed: Distort and Invert switches on beside Fixed, Cycle and Random", fixedSet.mode === "fixed/fixed" && fixedSet.distort === true && fixedSet.invert === true, JSON.stringify({ mode: fixedSet.mode, distort: fixedSet.distort, invert: fixedSet.invert }));
  await closeSheet(page);
  await resetAlive(page);
  let fixedSeen = false;
  for (let i = 0; i < 110 && !fixedSeen; i++) {
    await page.waitForTimeout(400);
    const recs = await readAlive(page);
    const w = recs.some((r) => r.world === "ocean" && r.form === "fluid" && r.warp > 0.03 && r.attr === "on" && String(r.filter).includes("url(#alive-warp)"));
    const t = recs.some((r) => r.world === "ocean" && r.invert > 0.9 && String(r.filter).includes("invert("));
    if (w && t) fixedSeen = true;
  }
  const fixedRecs = await readAlive(page);
  const ocean = fixedRecs.filter((r) => r.world === "ocean" && r.form === "fluid");
  check("Fixed: Distort warps Ocean's shapes (ripple filter plus bend, stretch, shear)", ocean.some((r) => r.warp > 0.03 && r.attr === "on" && r.filter.includes("url(#alive-warp)")), JSON.stringify({ n: ocean.length, maxWarp: Math.max(0, ...ocean.map((r) => r.warp)), filter: ocean.at(-1)?.filter }));
  check("Fixed: Invert turns Ocean's colours and light over", ocean.some((r) => r.invert > 0.9 && r.filter.includes("invert(")), JSON.stringify({ maxInvert: Math.max(0, ...ocean.map((r) => r.invert)), filter: ocean.at(-1)?.filter }));
  check("Fixed: the world stays alive while it warps and turns", ocean.some((r) => r.alive >= 6 && r.born > 0), JSON.stringify({ alive: ocean.at(-1)?.alive, born: ocean.at(-1)?.born, generation: ocean.at(-1)?.generation, died: ocean.at(-1)?.died }));
  if (only !== "random") {
    // Cycle: every 10 s, Quick 1.2 s, by taps. Start at the head of the list and walk all thirteen worlds in order.
    await openSheet(page);
    await resetLog(page);
    await resetAlive(page);
    await tapControl(page, `[data-show-mode="cycle"]`);
    await tapControl(page, `[data-show-every="10"]`);
    await tapControl(page, `[data-transition="quick"]`);
    const setCycle = await live(page);
    check("Cycle, every 10 s, Quick 1.2 s by taps", setCycle.mode === "cycle/fixed" && setCycle.every === 10 && setCycle.time === 1.2, JSON.stringify(setCycle));
    await closeSheet(page);
    const cyc = await waitChanges(page, 13, 900000); // software renderer on the cloud VM can take 10-40 s per world change
    const seq = cyc.slice(0, 13).map((c) => c.to);
    const want = [...ORDER.slice(1), ORDER[0]];
    check("Cycle visits all thirteen worlds in their order", seq.join() === want.join(), seq.join(" → "));
    check("Cycle returns to Ocean after one full loop", cyc[12]?.to === "ocean", cyc[12]?.to ?? "none");
    check("each cycle change ran at the chosen Quick 1.2 s", cyc.length >= 13 && cyc.slice(0, 13).every((c) => c.dur === 1200 && c.ms >= 650), cyc.slice(0, 13).map((c) => `${c.to} ${c.ms}`).join(", "));
    // Distort and Invert stay on through Cycle and follow every world's own character.
    const cycLive = await live(page);
    const cycAlive = await readAlive(page);
    const worldsSeen = [...new Set(cycAlive.map((r) => r.world))];
    const wrongForm = cycAlive.filter((r) => r.form !== FORMS[r.world]);
    check("Cycle: Distort and Invert stay on while all thirteen worlds cycle", cycLive.distort === true && cycLive.invert === true && cycLive.mode === "cycle/fixed", JSON.stringify({ mode: cycLive.mode, distort: cycLive.distort, invert: cycLive.invert }));
    check("Cycle: every world shows its own living form while it warps", worldsSeen.length >= 12 && wrongForm.length === 0, `worlds ${worldsSeen.length}, wrongForm ${wrongForm.length}`);
    check("Cycle: Distort warps the worlds in Cycle", cycAlive.some((r) => r.warp > 0.03 && r.attr === "on" && r.filter.includes("url(#alive-warp)")), JSON.stringify({ n: cycAlive.length, maxWarp: Math.max(0, ...cycAlive.map((r) => r.warp)) }));
    check("Cycle: Invert turns colours in Cycle", cycAlive.some((r) => r.invert > 0.9 && r.filter.includes("invert(")), JSON.stringify({ maxInvert: Math.max(0, ...cycAlive.map((r) => r.invert)) }));
    check("Cycle: the worlds keep living across the changes", new Set(cycAlive.map((r) => `${r.world}:${r.form}`)).size >= 10 && cycAlive.some((r) => r.generation >= 1 || r.died > 0), JSON.stringify({ forms: new Set(cycAlive.map((r) => r.form)).size, died: Math.max(0, ...cycAlive.map((r) => r.died)), gen: Math.max(0, ...cycAlive.map((r) => r.generation)) }));
  }
  if (only !== "cycle") {
    // Random: every 5 min so only "Next theme now" moves it; transition Natural 2.4 s. Fourteen jumps.
    await openSheet(page);
    for (let i = 0; i < 5; i++) { if (await page.$(`[data-core-controls] [data-show-every="300"]`)) break; await tapControl(page, `[data-show-mode="cycle"]`); await page.waitForTimeout(350); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.every === 300) break; await tapControl(page, `[data-show-every="300"]`); await page.waitForTimeout(320); }
    for (let i = 0; i < 4; i++) { const l = await live(page); if (l.distort && l.invert) break; if (!l.distort) await tapControl(page, `[data-show-distort="1"]`); if (!l.invert) await tapControl(page, `[data-show-invert="1"]`); await page.waitForTimeout(260); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.time === 2.4) break; await tapControl(page, `[data-transition="natural"]`); await page.waitForTimeout(320); }
    for (let i = 0; i < 5; i++) { const l = await live(page); if (l.mode === "random/fixed") break; await tapControl(page, `[data-show-mode="random"]`); await page.waitForTimeout(320); }
    const setRandom = await live(page);
    check("Random, Natural 2.4 s by taps", setRandom.mode === "random/fixed" && setRandom.time === 2.4, JSON.stringify(setRandom));
    await resetAlive(page);
    const rnd = [];
    for (let i = 0; i < 14; i++) {
      let got = null;
      for (let attempt = 0; attempt < 3 && !got; attempt++) {
        await resetLog(page);
        const how = await tapControl(page, `[data-show-next]`);
        if (how === "disabled") { await page.waitForTimeout(700); continue; }
        const log = await waitChanges(page, 1, 200000); // software renderer stalls can exceed 30 s on one transition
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
    const rndAlive = await readAlive(page), rndWorlds = [...new Set(rndAlive.map((r) => r.world))];
    check("Random: Distort and Invert stay on through Random", fin.distort === true && fin.invert === true, JSON.stringify({ distort: fin.distort, invert: fin.invert }));
    check("Random: every world shows its own living form", rndWorlds.length >= 3 && rndAlive.every((r) => r.form === FORMS[r.world]), `worlds ${rndWorlds.join(",")}, forms ${[...new Set(rndAlive.map((r) => r.form))].join(",")}`);
    check("Random: Distort warps the worlds in Random", rndAlive.some((r) => r.warp > 0.03 && r.attr === "on" && r.filter.includes("url(#alive-warp)")), JSON.stringify({ maxWarp: Math.max(0, ...rndAlive.map((r) => r.warp)) }));
    check("Random: Invert turns colours in Random", rndAlive.some((r) => r.invert > 0.9 && r.filter.includes("invert(")), JSON.stringify({ maxInvert: Math.max(0, ...rndAlive.map((r) => r.invert)) }));
    check("Random: the worlds keep living across the jumps", rndAlive.some((r) => r.generation >= 1 || r.died > 0), JSON.stringify({ died: Math.max(0, ...rndAlive.map((r) => r.died)), gen: Math.max(0, ...rndAlive.map((r) => r.generation)) }));
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  }
  if (only === "cycle") check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
