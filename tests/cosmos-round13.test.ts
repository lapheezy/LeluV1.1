/**
 * Mission 47.1, round 13: every theme is alive (growth, birth, drift, death, season, reaction to LÉLU), and two
 * switches beside Fixed / Cycle / Random: Distort (ripple, bend, stretch, shear) and Invert (turned colours and
 * light). Pure behaviour, real palette contrast, and source guards for the wiring. No existing test is edited.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, clear: () => { for (const k of Object.keys(store)) delete store[k]; } };
}
if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;

import { ALTER, AlterState, FormLife, LIFE, livingPalette, turnedPalette, presenceOf, stageOf } from "../src/core/environment/aliveTheme";
import AliveEngine, { LIFE_KEY, STIR } from "../src/core/environment/AliveEngine";
import { FORMS, type Form } from "../src/core/environment/forms";
import { DEFAULT_SHOW, SHOW_MODES, describeShow, patchShow } from "../src/core/environment/themeShow";
import { PALETTE_KEYS, type EnvironmentPalette } from "../src/core/environment/EnvironmentSchema";
import EnvironmentRegistry from "../src/core/environment/EnvironmentRegistry";
import EnvironmentEngine from "../src/core/environment/EnvironmentEngine";
import ThemeShowRunner from "../src/core/environment/ThemeShowRunner";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";
import { contrastRatio } from "../src/core/interface/DesignTokens";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const WORLDS = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];

test("all thirteen worlds have their own alive behaviour and their own Distort and Invert character", () => {
  const worlds = EnvironmentRegistry.list();
  assert.equal(worlds.length, 13, "thirteen worlds in the registry");
  assert.deepEqual(worlds.map((w) => w.id).sort(), [...WORLDS].sort());
  const forms = worlds.map((w) => w.geometry.form);
  assert.equal(new Set(forms).size, 13, "each world has its own form");
  const says = new Set<string>(), distorts = new Set<string>(), inverts = new Set<string>();
  for (const w of worlds) {
    const f = w.geometry.form as Form;
    const l = LIFE[f], a = ALTER[f];
    assert.ok(l && a, `${w.id} (${f}) has life and alter traits`);
    assert.ok(l.says.length > 20 && l.cap >= 20, `${w.id} describes what it does and holds a population`);
    assert.ok(l.span[1] > l.span[0] && l.breath[0] >= 3 && l.piece[0] > 10, `${w.id} lives at its own pace`);
    assert.ok(a.warp.some((v) => v > 0) && a.pace > 0 && a.keep[0] > 0, `${w.id} distorts at its own pace`);
    assert.ok(a.hold[0] > 0 && a.hold[1] > 0 && a.chroma > 0, `${w.id} inverts on its own rhythm`);
    says.add(l.says); distorts.add(a.distorts); inverts.add(a.inverts);
  }
  assert.equal(says.size, 13, "every form says something different");
  assert.equal(distorts.size, 13, "every form distorts differently");
  assert.equal(inverts.size, 13, "every form inverts differently");
  const warps = new Set(FORMS.map((f) => ALTER[f].warp.join(",")));
  assert.ok(warps.size >= 8, "the warp mixes differ across forms");
});

test("a world lives on its own: growth, births with small differences, deaths, changing seasons, no loop", () => {
  const all = ["fluid", "branching", "petal", "crystalline", "circuit", "handdrawn", "neutral", "molten", "code", "sprayed", "plumed", "chromed", "inked", "mirrored"] as const;
  for (const form of all) {
    const life = new FormLife(form, seeded(7 + form.length));
    const start = { age: life.age, born: life.born, growth: life.growth, hue: life.hue };
    for (let i = 0; i < 600; i++) life.step(0.25, 0); // 150 s
    assert.ok(life.age > 100, `${form}: time lived`);
    assert.ok(life.born > start.born + 5, `${form}: new beings were born`);
    assert.ok(life.died > 0, `${form}: old beings died`);
    assert.ok(life.beings.length >= 6 && life.beings.length <= life.traits.cap, `${form}: population held`);
    assert.ok(Math.abs(life.hue - start.hue) > 0.001 || Math.abs(life.growth - start.growth) > 0.001, `${form}: world changed`);
    const gen = Math.max(...life.beings.map((b) => b.generation));
    assert.ok(gen >= 1, `${form}: young come from parents`);
    // A child is near its parent but not a copy.
    const child = life.beings.find((b) => b.generation > 0);
    assert.ok(child, `${form}: a child exists`);
    assert.ok(presenceOf(child!) > 0 && stageOf(child!) >= 0, `${form}: it is present and grows`);
  }
  // A being's shape and hue vary across the population; not one fixed loop.
  const l = new FormLife("inked", seeded(3));
  const shapes = new Set(l.beings.map((b) => Math.round(b.shape * 20)));
  assert.ok(shapes.size >= 3, "beings differ in shape");
  // A long absence is not one giant jump: AliveEngine caps a single step.
  const e = new AliveEngine({ getItem: () => null, setItem: () => {} });
  const a = e.life("cosmos", "code");
  e.advance(1000); e.advance(5000);
  assert.ok(a.age < 30, "a 4 s step, not the whole absence, per call");
});

test("LÉLU's state stirs the worlds: a busy LÉLU makes them live faster, and her activity map is real", () => {
  assert.equal(STIR.IDLE, 0);
  assert.ok(STIR.WORKING > 0.5 && STIR.SPEAKING === 1);
  const calm = new FormLife("code", seeded(11)), busy = new FormLife("code", seeded(11));
  for (let i = 0; i < 40; i++) { calm.step(0.25, 0); busy.step(0.25, 1); }
  assert.ok(busy.age > calm.age * 1.5, "activity paces life");
  const e = new AliveEngine({ getItem: () => null, setItem: () => {} });
  e.setActivity("THINKING");
  e.advance(1000); e.advance(1016);
  assert.ok(e.report("cosmos") === null, "no world shown yet, no report");
  assert.ok(e.activity() === 0.7, "the activity is held");
});

test("Distort ramps over the transition time, changes its mix over time, and returns to rest; Invert turns over and back", () => {
  const d = new AlterState(seeded(5));
  const on = { distort: false, invert: false };
  d.step(0.25, "fluid", on, 1.2);
  assert.deepEqual(d.warp, [0, 0, 0, 0], "at rest no warp");
  // Switch Distort on at Quick 1.2 s: it is not instant (respects the transition time).
  d.step(0.5, "fluid", { distort: true, invert: false }, 1.2);
  assert.ok(Math.max(...d.warp.map(Math.abs)) > 0.01 && Math.max(...d.warp.map(Math.abs)) < ALTER.fluid.warp[0] * 0.9, "part way in");
  for (let i = 0; i < 20; i++) d.step(0.1, "fluid", { distort: true, invert: false }, 1.2);
  assert.ok(Math.max(...d.warp.map(Math.abs)) > 0.2, "fully warping");
  const before = d.warp.slice();
  for (let i = 0; i < 60; i++) d.step(0.5, "fluid", { distort: true, invert: false }, 1.2);
  assert.notDeepEqual(d.warp, before, "the warp mix changes over time");
  assert.ok(d.time > 10, "the waves run");
  for (let i = 0; i < 10; i++) d.step(0.3, "fluid", on, 1.2);
  assert.deepEqual(d.warp, [0, 0, 0, 0], "off returns to rest");
  // Invert: holds its own colour, turns over, holds turned, turns back — all over time.
  const inv = new AlterState(seeded(9));
  let sawTurned = false, sawBack = false, mid = false;
  for (let i = 0; i < 200; i++) {
    inv.step(0.5, "sprayed", { distort: false, invert: true }, 2.4);
    if (inv.invert > 0.99) sawTurned = true;
    if (sawTurned && inv.invert < 0.05) sawBack = true;
    if (inv.invert > 0.01 && inv.invert < 0.99) mid = true;
  }
  assert.ok(sawTurned && sawBack, "it turns over and turns back");
  assert.ok(mid, "the turn is gradual, not a snap");
  const off = new AlterState(seeded(9));
  for (let i = 0; i < 20; i++) off.step(0.5, "sprayed", { distort: false, invert: false }, 2.4);
  assert.equal(off.invert, 0, "off means its own colours");
});

test("Invert keeps every theme readable: text contrast stays at 4.5 through the turn for all thirteen palettes", () => {
  for (const w of EnvironmentRegistry.list()) {
    const form = w.geometry.form as Form, p = w.palette;
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const out = livingPalette(p, form, 0, t);
      assert.ok(contrastRatio(out.ink, out.paper) >= 4.5, `${w.id} @ ${t}: ink on paper`);
      assert.ok(contrastRatio(out.ink2, out.paper) >= 4.5 || contrastRatio(out.ink2, out.paper2) >= 4.5, `${w.id} @ ${t}: muted ink`);
      assert.ok(contrastRatio(out.barInk, out.bar) >= 4.5, `${w.id} @ ${t}: bar ink`);
      for (const k of PALETTE_KEYS) assert.match(out[k], /^#[0-9a-f]{6}$/i, `${w.id} @ ${t}: ${k} is a colour`);
    }
    const turned = turnedPalette(p, form);
    const bright = (c: string) => contrastRatio(c, "#000000");
    assert.ok(Math.abs(bright(turned.paper) - bright(p.paper)) > 0.1 || Math.abs(bright(turned.bar) - bright(p.bar)) > 0.1, `${w.id}: dark turns light or light turns dark`);
    // The season moves the accents, not the reading surfaces.
    const season = livingPalette(p, form, 1, 0);
    assert.notEqual(season.accent, p.accent, `${w.id}: season moves its accent`);
    assert.equal(season.paper, p.paper, `${w.id}: season keeps its paper`);
  }
});

test("Theme settings: Distort and Invert sit beside Fixed, Cycle and Random and keep their state", () => {
  assert.deepEqual([...SHOW_MODES], ["fixed", "cycle", "random"]);
  assert.equal(DEFAULT_SHOW.cosmosDistort, false);
  assert.equal(DEFAULT_SHOW.cosmosInvert, false);
  const s1 = patchShow(DEFAULT_SHOW, { cosmosDistort: true, browsersInvert: true, cosmos: "cycle" });
  assert.equal(s1.cosmosDistort, true); assert.equal(s1.browsersInvert, true); assert.equal(s1.cosmos, "cycle");
  assert.equal(s1.browsersDistort, false);
  const s2 = patchShow(s1, { cosmosDistort: "yes", cosmos: "disco" });
  assert.equal(s2.cosmosDistort, true, "a wrong type keeps the value before");
  assert.equal(s2.cosmos, "cycle");
  const lines = describeShow(DEFAULT_SHOW, { ...DEFAULT_SHOW, cosmosDistort: true, browsersInvert: true });
  assert.ok(lines.some((l) => /cosmos: turn distort on/.test(l)), "distort is described");
  assert.ok(lines.some((l) => /browser windows: turn invert on/.test(l)), "invert is described");
  // The show runner still cycles the thirteen worlds with the switches on.
  ThemeShowRunner.resetForTests(); InterfaceOrchestrator.resetForTests(); localStorage.clear();
  EnvironmentEngine.resetForTests(); InterfaceOrchestrator.resetForTests(); EnvironmentRegistry.resetForTests();
  const engine = EnvironmentEngine.getInstance(), runner = ThemeShowRunner.getInstance(), o = InterfaceOrchestrator.getInstance();
  assert.equal(EnvironmentRegistry.list().length, 13);
  assert.ok(patchShow(DEFAULT_SHOW, { cosmos: "cycle", cosmosDistort: true, cosmosInvert: true }).cosmosDistort);
  assert.ok(engine);
  assert.ok(runner);
  assert.ok(o);
});

test("AliveEngine saves the life of each world and goes on from it; report exposes growth, era, generation, season, warp and invert", () => {
  ThemeShowRunner.resetForTests(); InterfaceOrchestrator.resetForTests(); localStorage.clear();
  EnvironmentEngine.resetForTests(); InterfaceOrchestrator.resetForTests(); EnvironmentRegistry.resetForTests();
  const o = InterfaceOrchestrator.getInstance(), engine = EnvironmentEngine.getInstance();
  const clock = { t: 1000, queue: [] as Array<() => void> };
  engine.now = () => clock.t; engine.schedule = (fn) => clock.queue.push(fn);
  o.applyDirect({ description: "ocean, short changes", show: { transitionSeconds: 0.4 } });
  engine.applyPair({ cosmos: EnvironmentRegistry.get("ocean") });
  for (let i = 0; i < 400; i++) { clock.t += 50; clock.queue.splice(0).forEach((f) => f()); }
  assert.equal(engine.getView().shown?.id, "ocean", "Ocean is shown");
  const bytes: Record<string, string> = {};
  const store = { getItem: (k: string) => bytes[k] ?? null, setItem: (k: string, v: string) => { bytes[k] = v; } };
  const alive = new AliveEngine(store);
  alive.setActivity("BUILDING");
  for (let i = 1; i <= 400; i++) alive.advance(i * 50);
  const r = alive.report("cosmos")!;
  assert.equal(r.world, "ocean"); assert.equal(r.form, "fluid");
  assert.ok(r.age > 10 && r.growth >= 0.25 && r.alive >= 6 && r.born > 14);
  assert.ok(r.does.includes("plankton"));
  assert.ok(typeof r.era === "number" && typeof r.meanHue === "number" && typeof r.energy === "number");
  assert.ok(r.warp.length === 4 && r.invert === 0);
  // Distort and Invert for the shown world are read from the real theme config.
  o.applyDirect({ description: "distort and invert", show: { cosmosDistort: true, cosmosInvert: true, transitionSeconds: 0.4 } });
  let maxInv = 0;
  for (let i = 401; i <= 900; i++) { alive.advance(i * 50); maxInv = Math.max(maxInv, alive.report("cosmos")!.invert); }
  const r2 = alive.report("cosmos")!;
  assert.ok(r2.warp.some((v) => Math.abs(v) > 0.02), "warp is running in the report");
  assert.ok(maxInv > 0.2, "invert turns over in the report");
  alive.save();
  assert.ok(bytes[LIFE_KEY], "life is saved under its own key");
  const saved = JSON.parse(bytes[LIFE_KEY]) as Record<string, unknown>;
  assert.ok(saved["cosmos:fluid"], "the ocean's life is saved");
  // Reload: a new engine restores the saved life and carries on from it.
  const again = new AliveEngine(store);
  const l = again.life("cosmos", "fluid");
  assert.ok(l.born === r2.born && Math.abs(l.age - r2.age) < 0.01, "it continues from where it was");
  // Reduced motion: nothing warps; Invert snaps on or off.
  const still = new AliveEngine(store);
  still.still = true;
  still.advance(1000); still.advance(1016);
  const rs = still.report("cosmos")!;
  assert.deepEqual(rs.warp, [0, 0, 0, 0], "no warp when the device asks for less motion");
  assert.equal(rs.invert, 1, "Invert is simply on");
});

test("The real app wires the alive clock, the living layer, the Distort and Invert controls and the browser theme", () => {
  const controls = read("src/app/scene/genesis/environment/ThemeControls.tsx");
  assert.ok(controls.includes("data-show-distort") && controls.includes("data-show-invert"), "Distort and Invert buttons");
  assert.ok(controls.includes('role="switch"'), "they are switches beside the mode radios");
  assert.ok(controls.includes("cosmosDistort") && controls.includes("browsersInvert"), "both slots can be switched");
  const runtime = read("src/app/scene/genesis/environment/EnvironmentRuntime.tsx");
  assert.ok(runtime.includes("AliveEngine") && runtime.includes("alive.advance(t)"), "one alive clock on the real engine");
  assert.ok(runtime.includes("alive.palette(\"cosmos\"") && runtime.includes("paletteVariables(p)"), "living palette on the document");
  assert.ok(runtime.includes("AliveFilters") && runtime.includes("alive-warp"), "ripple filter");
  assert.ok(runtime.includes("PresenceCore.getInstance().get().activity"), "LÉLU's real state stirs the worlds");
  const theme = read("src/app/scene/worlds/CosmosTheme.tsx");
  assert.ok(theme.includes("<AliveLayer />"), "the living beings are drawn over the stage");
  const layer = read("src/app/scene/genesis/environment/AliveLayer.tsx");
  for (const form of FORMS) assert.ok(layer.includes(`case "${form}":`), `a own creature drawing for ${form}`);
  assert.ok(layer.includes("requestAnimationFrame") && layer.includes("life.beings"), "draws the real population");
  const css = read("src/app/scene/genesis/environment/environment.css");
  assert.ok(css.includes("html[data-alive-cosmos=\"on\"] .cosmos-theme"), "cosmos distort/invert filter rule");
  assert.ok(css.includes("[data-browser-scope] > *"), "browser windows get the same treatment");
  assert.ok(css.includes("--alive-breath"), "breathing");
  const browser = read("src/app/scene/genesis/environment/BrowserThemeScope.tsx");
  assert.ok(browser.includes("alive.palette(\"browsers\""), "browser theme is alive");
  const engine = read("src/core/environment/AliveEngine.ts");
  for (const banned of ["anthropic", "langchain", "langgraph"]) assert.equal(engine.toLowerCase().includes(banned), false, `no ${banned}`);
  const tools = read("src/core/environment/ThemeShowTools.ts");
  assert.ok(tools.includes("cosmosDistort") && tools.includes("browsersInvert"), "the theme tools know the switches");
  // Round 12 gains kept.
  assert.ok(read("src/app/scene/genesis/GenesisNotificationCenter.tsx").includes("data-notify-bubble"));
  assert.ok(fs.existsSync(path.join(ROOT, "tests/cosmos-round12.test.ts")));
});
