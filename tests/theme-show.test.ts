/**
 * Mission 47.1, round 2: the cosmos and the browser windows each wear their own theme; both can stay, go round or be
 * random; a change takes as long as was chosen and can be cancelled. Against the real orchestrator and engines.
 */
import assert from "node:assert/strict";
import test from "node:test";
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, clear: () => { for (const k of Object.keys(store)) delete store[k]; } };
}
if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;

import BrowserThemeEngine from "../src/core/environment/BrowserThemeEngine";
import EnvironmentEngine from "../src/core/environment/EnvironmentEngine";
import EnvironmentRegistry from "../src/core/environment/EnvironmentRegistry";
import ThemeShowRunner from "../src/core/environment/ThemeShowRunner";
import { DEFAULT_SHOW, nextTheme, patchShow, transitionLabel } from "../src/core/environment/themeShow";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";
import { languageFor } from "../src/core/interface/CosmosLanguages";
import { EVERY_WORLD, MORE_WORLDS } from "../src/core/environment/moreWorlds";
import { contrastRatio } from "../src/core/interface/DesignTokens";
import { FORMS, formPoints } from "../src/core/environment/forms";
import type { EnvironmentDefinition } from "../src/core/environment/EnvironmentSchema";
import { THEME_SHOW_EXECUTORS } from "../src/core/environment/ThemeShowTools";
import { compileDirect } from "../src/core/creative/kit/DirectCompiler";
import { scopeSelector } from "../plugins/themeScope";

const env = (id: string) => EnvironmentRegistry.get(id)!;
function boot(clear = true) {
  ThemeShowRunner.resetForTests();
  if (clear) { InterfaceOrchestrator.resetForTests(); localStorage.clear(); }
  EnvironmentEngine.resetForTests(); InterfaceOrchestrator.resetForTests(); EnvironmentRegistry.resetForTests();
  const engine = EnvironmentEngine.getInstance(), browsers = BrowserThemeEngine.getInstance(), runner = ThemeShowRunner.getInstance();
  const clock = { t: 1000, queue: [] as Array<() => void>, timers: [] as Array<{ at: number; fn: () => void }> };
  engine.now = browsers.now = () => clock.t;
  engine.schedule = browsers.schedule = (fn) => clock.queue.push(fn);
  runner.setTimer = (fn, ms) => { const t = { at: clock.t + ms, fn }; clock.timers.push(t); return t; };
  runner.clearTimer = (t) => { clock.timers = clock.timers.filter((x) => x !== t); };
  const run = (ms: number) => { for (const end = clock.t + ms; clock.t < end; ) { clock.t += 50; clock.queue.splice(0).forEach((f) => f()); for (const t of clock.timers.filter((x) => x.at <= clock.t)) { clock.timers = clock.timers.filter((x) => x !== t); t.fn(); } } };
  const on = () => [engine.getView().shown?.id ?? null, browsers.getView().shown?.id ?? null];
  return { engine, browsers, runner, o: InterfaceOrchestrator.getInstance(), clock, run, on };
}

test("any pair: the cosmos and the browsers change alone, together, and survive a reload", () => {
  const a = boot();
  a.engine.applyPair({ cosmos: env("forest"), browsers: env("ocean") }); a.run(9000);
  assert.deepEqual(a.on(), ["forest", "ocean"]);
  assert.equal(languageFor(a.browsers.languageId())?.name, "Ocean Galaxy");
  assert.equal(languageFor(a.engine.languageId())?.name, env("forest").name);
  a.engine.applyPair({ cosmos: env("doodle") }); a.run(9000);
  assert.deepEqual(a.on(), ["doodle", "ocean"], "the browsers kept their own");
  a.engine.applyPair({ browsers: null }); a.run(9000);
  assert.deepEqual(a.on(), ["doodle", null], "follow the cosmos again");
  a.engine.applyPair({ browsers: env("crystal") }); a.run(9000);
  assert.deepEqual(boot(false).on(), ["doodle", "crystal"]);
});

test("cancel puts both slots back, and what is stored goes back with them", () => {
  const a = boot();
  a.engine.applyPair({ cosmos: env("forest"), browsers: env("ocean") }); a.run(9000);
  a.engine.applyPair({ cosmos: env("circuit"), browsers: env("flower") }); a.run(300);
  assert.equal(a.engine.cancel(), true); a.run(9000);
  assert.deepEqual(a.on(), ["forest", "ocean"]);
  assert.deepEqual([a.o.getLive().environment?.id, a.o.getLive().browserEnvironment?.id], ["forest", "ocean"]);
});

test("the transition time is real seconds, the same for both slots", () => {
  const a = boot();
  a.o.applyDirect({ description: "slow", show: { transitionSeconds: 5 } });
  a.engine.applyPair({ cosmos: env("forest"), browsers: env("ocean") });
  assert.deepEqual([a.engine.coordinator.durationMs, a.browsers.coordinator.durationMs], [5000, 5000]);
  a.run(4700); assert.ok(a.engine.coordinator.state.running && a.browsers.coordinator.state.running);
  a.run(500); assert.ok(!a.engine.coordinator.state.running && !a.browsers.coordinator.state.running);
  a.o.applyDirect({ description: "flash", show: { transitionSeconds: 0.6 } });
  a.engine.applyPair({ cosmos: env("doodle") }); a.run(700);
  assert.ok(!a.engine.coordinator.state.running);
});

test("cycle visits every theme once before any comes back, without filling the history", () => {
  const a = boot(); a.runner.start();
  a.engine.applyPair({ cosmos: env("ocean") }); a.run(9000);
  a.o.applyDirect({ description: "cycle", show: { cosmos: "cycle", everySeconds: 10, transitionSeconds: 1.2 } });
  const version = a.o.getLive().version, all = EnvironmentRegistry.list().length, seen = ["ocean"], fonts = new Set<string>();
  for (let i = 0; i < all; i++) { a.run(11600); seen.push(a.on()[0]!); fonts.add(a.o.getLive().tokens.typography.headingFont); }
  assert.equal(new Set(seen.slice(0, all)).size, all, seen.join());
  assert.equal(seen[all], "ocean");
  assert.equal(a.o.getLive().version, version);
  assert.ok(fonts.size >= all - 1, `the type moved with the world: ${[...fonts].join()}`);
  assert.equal(a.on()[1], null, "the browsers were not asked to move");
});

test("random never repeats at once; the slots move apart; stop keeps the look", () => {
  const a = boot(); a.runner.start();
  let n = 0; const seq = [0.9, 0.1, 0.4, 0.99, 0.0, 0.6, 0.3]; a.runner.random = () => seq[n++ % seq.length];
  a.o.applyDirect({ description: "random", show: { cosmos: "random", browsers: "random", everySeconds: 5, transitionSeconds: 0.6 } });
  let was = a.on(), apart = 0;
  for (let i = 0; i < 25; i++) { a.run(5700); const now = a.on(); assert.notEqual(now[0], was[0]); assert.notEqual(now[1] ?? "-", was[1]); if (now[0] !== now[1]) apart++; was = now; }
  assert.ok(apart > 5);
  a.o.applyDirect({ description: "stop", show: { cosmos: "fixed", browsers: "fixed" } });
  a.run(60000); assert.deepEqual(a.on(), was);
});

test("the show waits while a decision is open, and a theme chosen by hand stays", () => {
  const a = boot(); a.runner.start();
  a.engine.applyPair({ cosmos: env("ocean") }); a.run(9000);
  a.o.applyDirect({ description: "cycle", show: { cosmos: "cycle", everySeconds: 5, transitionSeconds: 0.6 } });
  const p = a.o.propose({ description: "try", definition: env("crystal") }, { origin: "lelu" }); a.run(20000);
  assert.equal(a.o.getLive().environment?.id, "ocean", "nothing moved under the question");
  a.o.resolve(p.proposal!.id, "rejected"); a.run(6000);
  assert.notEqual(a.on()[0], "ocean");
  a.engine.applyPair({ cosmos: env("doodle") }); a.run(30000);
  assert.deepEqual([a.on()[0], a.o.getLive().show.cosmos], ["doodle", "fixed"]);
});

test("settings are clamped, and unknown values keep what was", () => {
  assert.deepEqual(patchShow(DEFAULT_SHOW, { cosmos: "disco", everySeconds: 0, transitionSeconds: 900 }), { ...DEFAULT_SHOW, everySeconds: 5, transitionSeconds: 20 });
  assert.equal(transitionLabel(5), "Slow, 5 s");
  assert.equal(nextTheme("random", [env("ocean")], "ocean"), null);
});

test("a window rule gets a twin for the browsers' scope and leaves it itself", () => {
  assert.deepEqual(scopeSelector(':root[data-env-form="fluid"] .cl-chrome::before'), [':root[data-env-form="fluid"] .cl-chrome:where(:not([data-theme-scope] *))::before', ':root :where([data-theme-scope])[data-env-form="fluid"] .cl-chrome::before']);
  assert.deepEqual(scopeSelector(".cl-chrome"), [".cl-chrome"]);
  assert.deepEqual(scopeSelector(":root[data-lelu-environment] .ccx-bar", false), [":root[data-lelu-environment] .ccx-bar"]);
});

test("all thirteen worlds differ in structure and in type, are readable, and can be chosen", () => {
  assert.deepEqual(MORE_WORLDS.map((d) => d.id), ["volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"]);
  assert.deepEqual(EnvironmentRegistry.list().slice(0, 13).map((d) => d.id), EVERY_WORLD.map((d) => d.id));
  const picks: Array<(d: EnvironmentDefinition) => string> = [(d) => d.geometry.form, (d) => d.geometry.corner, (d) => d.windows.composition, (d) => d.browser.form, (d) => d.browser.tabs, (d) => d.notifications.entry, (d) => d.interaction, (d) => d.typography.heading, (d) => `${d.typography.heading}/${d.typography.body}`];
  for (const pick of picks) assert.equal(new Set(EVERY_WORLD.map(pick)).size, 13, EVERY_WORLD.map(pick).join());
  for (const { id, palette: p, world } of MORE_WORLDS) {
    for (const [a, b] of [[p.ink, p.paper], [p.ink, p.paper2], [p.ink2, p.paper], [p.ink2, p.paper2], [p.barInk, p.bar], [p.paper, p.accent]]) assert.ok(contrastRatio(a, b) >= 4.5, `${id} ${a} on ${b}`);
    assert.ok(world.layers.filter((l) => l.slot === "objects3d").length >= 3, `${id} kept its geometry`);
  }
  for (const f of FORMS) { const pts = formPoints(f, 900); assert.ok(pts.every((v) => Number.isFinite(v) && Math.abs(v) < 1.8), f); }
});

test("the mirror cosmos is a corridor of parallel facing mirrors, not chromium", () => {
  const m = MORE_WORLDS.find((d) => d.id === "mirror"), c = MORE_WORLDS.find((d) => d.id === "chromium");
  assert.ok(m && c);
  assert.equal(m.geometry.form, "mirrored"); assert.notEqual(m.geometry.form, c.geometry.form);
  assert.equal(m.geometry.corner, "miter"); assert.equal(m.windows.composition, "corridor"); assert.equal(m.browser.form, "corridor"); assert.equal(m.browser.tabs, "frames");
  assert.equal(m.notifications.entry, "echo"); assert.equal(m.interaction, "glide");
  assert.notEqual(m.typography.heading, c.typography.heading); assert.notEqual(m.typography.body, c.typography.body);
  assert.notEqual(m.world.palette.sky.join(), c.world.palette.sky.join());
  const kinds = m.world.layers.map((l) => l.kind);
  for (const k of ["mirror-corridor", "mirror-shards", "form-galaxy", "motes", "fog"]) assert.ok((kinds as string[]).includes(k), k);
  assert.ok(m.world.layers.some((l) => l.kind === "form-galaxy" && l.params.form === "mirrored" && l.params.form !== c.world.layers.find((x) => x.kind === "form-galaxy")?.params.form));
  assert.ok(m.world.layers.filter((l) => l.slot === "objects3d").length >= 3);
  const pts = formPoints("mirrored", 900); assert.ok(pts.every((v) => Number.isFinite(v) && Math.abs(v) < 1.8));
  assert.equal(m.transition.durationMs, 2400);
});

test("LÉLU does it from a sentence, without a model: she proposes, the person approves, stopping is immediate", async () => {
  const args = (s: string) => { const p = compileDirect(s); return p ? [p.steps[0].tool, p.steps[0].args] : null; };
  assert.deepEqual(args("volcano cosmos with crystal browsers"), ["visual.themes", { cosmos: "volcano", browsers: "crystal" }]);
  assert.deepEqual(args("Give me the forest cosmos and ocean browsers"), ["visual.themes", { cosmos: "forest", browsers: "ocean" }]);
  assert.deepEqual(args("cycle through all the themes every 20 seconds"), ["visual.themes", { cosmosMode: "cycle", browsersMode: "cycle", everySeconds: 20 }]);
  assert.deepEqual(args("random browser themes"), ["visual.themes", { browsersMode: "random" }]);
  assert.deepEqual(args("fiesta style please"), ["visual.themes", { cosmosMode: "random", browsersMode: "random" }]);
  assert.deepEqual(args("make the transitions 5 seconds"), ["visual.themes", { transitionSeconds: 5 }]);
  assert.deepEqual(args("dream transitions"), ["visual.themes", { transitionSeconds: 10 }]);
  assert.deepEqual(args("stop the cycle"), ["visual.stop", { slot: "both" }]);
  for (const other of ["open a random website in the browser", "explain the life cycle of a star", "write a css transition of 3 seconds", "what is a volcano", "I rode my motorcycle around the world", "open the browser", "create a volcano world", "tell me about the ocean"]) assert.ok(!String(args(other)?.[0]).match(/visual\.(themes|stop)/), other);

  const a = boot(), run = (id: string, x = {}) => THEME_SHOW_EXECUTORS.find((e) => e.id === id)!.run(x);
  const r = await run("visual.themes", { cosmos: "volcano", browsers: "crystal", browsersMode: "cycle" });
  assert.match(r.content, /when you choose Approve/); a.run(9000);
  assert.deepEqual([a.o.getLive().environment, a.o.getLive().show.browsers], [null, "fixed"], "nothing is stored yet");
  assert.deepEqual(a.on(), ["volcano", "crystal"], "but it is shown");
  a.o.resolve((r.data as { proposalId: string }).proposalId, "approved"); a.run(9000);
  assert.deepEqual([a.o.getLive().environment?.id, a.o.getLive().show.browsers], ["volcano", "cycle"]);
  assert.match((await run("visual.stop")).content, /Stopped/);
  assert.equal(a.o.getLive().show.browsers, "fixed"); assert.equal(a.o.getLive().browserEnvironment?.id, "crystal");
  assert.equal((await run("visual.themes", { cosmos: "disco" })).ok, false);
  assert.match((await run("visual.themes")).content, /Volcano Cosmos.*Choices: .*Matrix/s);
});
