/**
 * The theme show on the real app with the real controls: modes, pace, transition time, a change half way, cancel,
 * and that the letters change with the theme.
 *   node scripts/environment/show.mjs [phone|desktop]
 */
import { atRest, closeControls, launch, open, shot, state } from "./lib.mjs";
const device = process.argv[2] ?? "phone", b = await launch();
/** Heading and reading letters of each world. */
const FACES = { ocean: ["Comfortaa", "Nunito"], forest: ["Fraunces", "Lora"], flower: ["Cormorant Garamond", "Quicksand"], crystal: ["Syne", "Inter"], circuit: ["Space Mono", "Space Grotesk"], doodle: ["Caveat", "Nunito"], volcano: ["Unbounded", "Exo 2"], matrix: ["JetBrains Mono", "IBM Plex Mono"], graffiti: ["Sedgwick Ave Display", "Rubik"], peacock: ["Playfair Display", "Manrope"], chromium: ["Orbitron", "Sora"], boondocks: ["Lilita One", "Outfit"], mirror: ["Cinzel", "Space Grotesk"] };
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const controls = async (page) => { await page.evaluate(() => { const p = document.querySelector(".ccx-plus"); if (p.getAttribute("aria-expanded") !== "true") p.click(); }); await page.waitForSelector("[data-core-controls] [data-theme-controls]", { state: "attached" }); };
const tap = async (page, sel) => { await controls(page); await page.evaluate((s) => { const e = document.querySelector(`[data-core-controls] ${s}`); if (!e) throw new Error(`no ${s}`); e.click(); }, sel); await page.waitForTimeout(120); };
const live = (page) => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const { default: B } = await import("/src/core/environment/BrowserThemeEngine.ts"); const l = O.getInstance().getLive(); return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, show: l.show, version: l.version, ms: B.getInstance().coordinator.durationMs }; });
const letters = (page) => page.evaluate(() => { const s = getComputedStyle(document.documentElement); return { head: s.getPropertyValue("--cl-font-head").split(",")[0].replace(/"/g, ""), body: s.getPropertyValue("--cl-font").split(",")[0].replace(/"/g, ""), chat: getComputedStyle(document.querySelector(".ccx textarea, .ccx input")).fontFamily.split(",")[0].replace(/"/g, "") }; });
const until = async (page, test, ms) => { const t0 = Date.now(); for (;;) { const s = await state(page); if (test(s)) return { s, ms: Date.now() - t0 }; if (Date.now() - t0 > ms) throw new Error(`waited ${ms} ms: ${JSON.stringify(s)}`); await page.waitForTimeout(60); } };
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  await controls(page);
  const seen = await page.evaluate(() => [...document.querySelectorAll("[data-core-controls] [data-environment]")].map((e) => { const r = e.getBoundingClientRect(); return `${e.dataset.environment}:${Math.round(r.height)}`; }));
  check("every world has a button", ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks"].every((id) => seen.some((s) => s.startsWith(id))), seen.join(" "));
  // Doodle by a real tap where a finger would land, not by a script click.
  const doodle = page.locator('[data-core-controls] [data-environment="doodle"]');
  await doodle.scrollIntoViewIfNeeded(); await (device === "phone" ? doodle.tap({ timeout: 15000 }) : doodle.click({ timeout: 15000 }));
  await until(page, (s) => !s.running && s.shown?.startsWith("doodle"), 40000);
  check("Doodle by a real tap", true, JSON.stringify(await letters(page)));
  await tap(page, '[data-theme-where="both"]'); await tap(page, '[data-show-mode="cycle"]'); await tap(page, '[data-show-every="60"]'); await tap(page, '[data-transition="slow"]');
  const l = await live(page);
  check("the settings are stored", l.show.cosmos === "cycle" && l.show.browsers === "cycle" && l.show.everySeconds === 60 && l.show.transitionSeconds === 5, JSON.stringify(l.show));
  await page.evaluate(() => document.querySelector('[data-core-controls] [data-section="environment"] h4').scrollIntoView({ block: "start" })); await atRest(page);
  await shot(page, `r2-controls-modes-${device}`);
  await page.evaluate(() => document.querySelector('[data-core-controls] [data-transition="dream"]').scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
  await shot(page, `r2-controls-transition-${device}`);
  // Ten seconds for the change, so the picture is of the middle of it.
  await tap(page, '[data-transition="dream"]'); await tap(page, '[data-show-every="10"]');
  await closeControls(page);
  const clean = () => page.evaluate(() => !/failure|failed|unreachable/i.test(document.body.innerText));
  let at = await until(page, (s) => s.running && s.progress > 0.4 && s.progress < 0.62, 25000);
  // The status bar may be speaking of an old failure she is studying: then the next change is the one in the picture.
  for (let i = 0; i < 3 && !(await clean()); i++) { await until(page, (s) => !s.running, 40000); at = await until(page, (s) => s.running && s.progress > 0.4 && s.progress < 0.62, 25000); }
  await page.screenshot({ path: `docs/missions/mission-47-1/pictures/r2-cycle-mid-change-${device}.png`, scale: "css", timeout: 60000 });
  const after = await state(page); check("a cycle was caught half way, by its own timer", after.running, `${at.s.progress} to ${after.progress}, ${at.s.shown} on its way`);
  await tap(page, '[data-show-every="300"]'); // hold it here: a slow machine would already be at the world after this one
  await until(page, (s) => !s.running, 40000); await page.waitForTimeout(300);
  const next = await live(page), type = await letters(page);
  check("the cosmos and its letters moved on together", next.cosmos !== "doodle" && FACES[next.cosmos]?.join() === [type.head, type.chat].join(), JSON.stringify({ ...next, type }));
  // cancel half way
  await tap(page, '[data-transition="dream"]'); await tap(page, "[data-show-next]"); await until(page, (s) => s.running && s.progress > 0.12, 20000);
  await tap(page, "[data-environment-cancel]"); await until(page, (s) => !s.running, 40000);
  check("cancel returns to the look before", (await live(page)).cosmos === next.cosmos && (await state(page)).shown.startsWith(next.cosmos), next.cosmos);
  await tap(page, '[data-theme-where="both"]'); await tap(page, '[data-show-mode="random"]'); await tap(page, '[data-transition="flash"]');
  let was = (await live(page)).cosmos; const { version } = await live(page);
  for (let i = 0; i < 4; i++) { await tap(page, "[data-show-next]"); await until(page, (s) => !s.running, 20000); await page.waitForTimeout(200); const n = await live(page), f = await letters(page); check(`random ${i + 1}`, n.cosmos !== was && FACES[n.cosmos]?.join() === [f.head, f.chat].join(), `${n.cosmos} + ${n.browsers}, letters ${f.head}/${f.chat}`); was = n.cosmos; }
  check("steps are not versions of their own", (await live(page)).version === version);
  await tap(page, "[data-show-stop]"); const s1 = await live(page); check("stop keeps the look", s1.show.cosmos === "fixed" && s1.cosmos === was);
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message}`); await b.contexts()[0]?.pages()[0]?.screenshot({ path: "/tmp/m47/fail.png" }).catch(() => {}); failed++; }
await b.close(); process.exit(failed ? 1 : 0);
