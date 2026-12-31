/**
 * The generative environment engine (Mission 47.1): definition, registry, one authority, transitions,
 * persistence, rollback and approval. All against the real orchestrator, engine and world store.
 */
import assert from "node:assert/strict";
import test from "node:test";
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, clear: () => { for (const k of Object.keys(store)) delete store[k]; }, key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; } };
}
if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;

import { contrastRatio } from "../src/core/interface/DesignTokens";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";
import { compositionFor, languageFor } from "../src/core/interface/CosmosLanguages";
import { activate, activeWorld, applyEdit, createWorld } from "../src/core/worlds/WorldStore";
import EnvironmentEngine from "../src/core/environment/EnvironmentEngine";
import EnvironmentRegistry from "../src/core/environment/EnvironmentRegistry";
import { environmentTokens, validateEnvironment, type EnvironmentDefinition } from "../src/core/environment/EnvironmentSchema";
import { environmentStyle } from "../src/core/environment/EnvironmentStyle";
import { FORMS, formPoints, morphPoints } from "../src/core/environment/forms";
import TransitionCoordinator from "../src/core/environment/TransitionCoordinator";
import { BUILTIN_ENVIRONMENTS, WORLD_ORDER } from "../src/core/environment/worlds";

const env = (id: string) => BUILTIN_ENVIRONMENTS.find((d) => d.id === id)!;

/** A fresh app over the same storage: what a reload sees. The clock is ours. */
function boot(clear = false) {
  if (clear) { InterfaceOrchestrator.resetForTests(); localStorage.clear(); }
  EnvironmentEngine.resetForTests();
  InterfaceOrchestrator.resetForTests();
  EnvironmentRegistry.resetForTests();
  const engine = EnvironmentEngine.getInstance();
  const clock = { t: 1000, queue: [] as Array<() => void> };
  engine.now = () => clock.t;
  engine.schedule = (fn) => clock.queue.push(fn);
  const run = (ms: number) => { for (const end = clock.t + ms; clock.t < end; ) { clock.t += 50; clock.queue.splice(0).forEach((f) => f()); } };
  return { engine, o: InterfaceOrchestrator.getInstance(), run };
}

test("the six worlds are complete definitions and differ in structure, not only in colour", () => {
  assert.deepEqual(BUILTIN_ENVIRONMENTS.map((d) => d.id), [...WORLD_ORDER]);
  for (const pick of [(d: EnvironmentDefinition) => d.geometry.form, (d: EnvironmentDefinition) => d.geometry.corner, (d: EnvironmentDefinition) => d.windows.composition, (d: EnvironmentDefinition) => d.browser.form, (d: EnvironmentDefinition) => d.browser.tabs, (d: EnvironmentDefinition) => d.notifications.entry, (d: EnvironmentDefinition) => d.interaction, (d: EnvironmentDefinition) => d.typography.heading, (d: EnvironmentDefinition) => d.world.layers.map((l) => l.kind).join()])
    assert.equal(new Set(BUILTIN_ENVIRONMENTS.map(pick)).size, 6);
  for (const d of BUILTIN_ENVIRONMENTS) {
    const p = d.palette;
    for (const [fg, bg] of [[p.ink, p.paper], [p.ink, p.paper2], [p.ink2, p.paper], [p.barInk, p.bar]]) assert.ok(contrastRatio(fg, bg) >= 4.5, `${d.id} ${fg} on ${bg}: ${contrastRatio(fg, bg).toFixed(2)}`);
    assert.ok(d.world.layers.filter((l) => l.slot === "objects3d").length >= 2, `${d.id} has real geometry`);
  }
});

test("schema: refuses what is not an environment, clamps numbers, repairs contrast, blocks remote assets", () => {
  assert.equal(validateEnvironment(null).definition, null);
  assert.match(validateEnvironment({ name: "Blue", palette: {} }).issues.join(), /only a colour theme/);
  assert.match(validateEnvironment({ ...env("ocean"), schema: 99 }).issues.join(), /newer version/);
  const { definition: d, issues } = validateEnvironment({ ...env("ocean"), palette: { ...env("ocean").palette, ink: "#0a2a3a", accent: "url(evil)" }, geometry: { form: "nonsense", radius: 9999 }, assets: { texture: "https://example.com/x.png", relief: "img:abcd1234" }, motifs: ["M0 0L1 1Z", "<script>"] });
  assert.ok(d);
  assert.ok(contrastRatio(d.palette.ink, d.palette.paper) >= 4.5);
  assert.equal(d.geometry.form, "neutral");
  assert.equal(d.geometry.radius, 48);
  assert.deepEqual(d.assets, { relief: "img:abcd1234" });
  assert.deepEqual(d.motifs, ["M0 0L1 1Z"]);
  assert.match(issues.join("|"), /contrast repaired.*|palette.accent/);
});

test("style: every surface colour is a reference to one variable, so a morph moves them all together", () => {
  for (const d of BUILTIN_ENVIRONMENTS) {
    const s = environmentStyle(d);
    for (const k of ["--lelu-color-text", "--lelu-surface-bg", "--cl-paper", "--w-tint", "--lelu-window-bg"]) assert.match(s.structure[k], /var\(--env-/, `${d.id} ${k}`);
    assert.equal(s.colours["--env-paper"], d.palette.paper);
    assert.equal(environmentStyle(d, { reducedMotion: true }).structure["--env-dur"], "0ms");
  }
  assert.equal(new Set(BUILTIN_ENVIRONMENTS.map((d) => environmentStyle(d).structure["--env-radius"])).size, 6);
});

test("forms: the same points in every form, and a morph ends exactly on the new form", () => {
  const n = 600;
  for (const f of FORMS) {
    const p = formPoints(f, n);
    assert.equal(p.length, n * 3);
    assert.ok(p.every((v) => Number.isFinite(v) && Math.abs(v) < 3), f);
  }
  const a = formPoints("fluid", n), b = formPoints("branching", n);
  const gap = (x: Float32Array, y: Float32Array) => Math.max(...x.map((v, i) => Math.abs(v - y[i])));
  assert.ok(gap(morphPoints(a, b, 0), a) < 1e-5);
  assert.ok(gap(morphPoints(a, b, 1), b) < 1e-5);
  const half = morphPoints(a, b, 0.5);
  assert.ok(gap(half, a) > 0.1 && gap(half, b) > 0.1, "half way it is neither");
});

test("transition: phases in order, one swap, cancel plays back, history kept", () => {
  const swaps: Array<string | undefined> = [];
  const c = new TransitionCoordinator({ onSwap: (d) => swaps.push(d?.id), onEnd: () => {} });
  const phases = new Set<string>();
  c.start(env("ocean"), env("forest"), "animated", 0);
  for (let t = 0; c.state.running; t += 50) phases.add(c.tick(t).phase);
  assert.deepEqual([...phases], ["gather", "morph", "grow", "settled"]);
  assert.deepEqual(swaps, ["forest"]);
  c.start(env("forest"), env("flower"), "animated", 0);
  for (let t = 0; c.state.progress < 0.6; t += 50) c.tick(t);
  assert.equal(c.cancel(), true);
  for (let t = 5000; c.state.running; t += 50) c.tick(t);
  assert.deepEqual(swaps, ["forest", "flower", "forest"]);
  assert.deepEqual(c.history.map((h) => h.outcome), ["cancelled", "completed"]);
  c.start(env("forest"), env("crystal"), "immediate", 0);
  assert.equal(c.state.running, false);
  assert.equal(swaps.at(-1), "crystal");
});

test("one authority: applying an environment moves tokens, window language and world together", () => {
  const { engine, o, run } = boot(true);
  assert.equal(engine.getView().shown, null);
  assert.equal(engine.apply(env("ocean")).ok, true);
  assert.equal(o.getLive().environment?.id, "ocean");
  assert.deepEqual(o.getLive().tokens, environmentTokens(env("ocean")));
  assert.equal(engine.getView().shown, null, "surfaces are not rebuilt before the front reaches them");
  run(4000);
  assert.equal(engine.getView().shown?.id, "ocean");
  assert.equal(activeWorld()?.id, "env-ocean");
  assert.equal(compositionFor(engine.languageId()).id, "current");
  assert.equal(languageFor(engine.languageId()).name, "Ocean Galaxy");
});

test("persistence: a reload restores the approved environment at once; undo and restore go back through versions", () => {
  boot(true).engine.apply(env("ocean"), "immediate");
  EnvironmentEngine.getInstance().apply(env("forest"), "immediate");
  const again = boot();
  assert.equal(again.engine.getView().shown?.id, "forest");
  assert.equal(again.engine.coordinator.state.running, false);
  assert.equal(again.engine.restorePrevious(), true);
  again.run(4000);
  assert.equal(again.engine.getView().shown?.id, "ocean");
  assert.equal(boot().engine.getView().shown?.id, "ocean");
});

test("cancel: the morph plays back and the stored environment goes back with it", () => {
  const { engine, o, run } = boot(true);
  engine.apply(env("ocean"), "immediate");
  engine.apply(env("crystal"));
  run(1500);
  assert.equal(engine.getView().shown?.id, "crystal", "already swapped");
  assert.equal(engine.cancel(), true);
  run(5000);
  assert.equal(engine.getView().shown?.id, "ocean");
  assert.equal(o.getLive().environment?.id, "ocean");
  assert.equal(engine.coordinator.history[0].outcome, "cancelled");
  assert.equal(engine.coordinator.history.length, 2, "going back is not a third journey");
});

test("approval: LÉLU's proposal previews, and changes nothing until it is approved; rejecting restores", () => {
  const { engine, o, run } = boot(true);
  engine.apply(env("ocean"), "immediate");
  const p = o.propose({ description: "Try the forest", definition: env("forest") });
  assert.ok(p.ok);
  run(4000);
  assert.equal(engine.getView().shown?.id, "forest");
  assert.equal(engine.getView().previewing, true);
  assert.equal(o.getLive().environment?.id, "ocean", "live is untouched");
  assert.equal(boot().engine.getView().shown?.id, "ocean", "a reload shows what was approved");
  const b = boot();
  const q = b.o.propose({ description: "Try the forest again", definition: env("forest") });
  b.o.decide(q.proposal!.id, "rejected");
  b.run(4000);
  assert.equal(b.engine.getView().shown?.id, "ocean");
  assert.equal(b.o.propose({ description: "Broken", definition: { name: "x" } }).ok, false);
});

test("no second theme state: a world theme lets the environment go, world edits revise it, tokens fold into it", () => {
  const { engine, o, run } = boot(true);
  engine.apply(env("ocean"), "immediate");
  applyEdit("env-ocean", { op: "world", changes: { motion: 0.4 } });
  assert.equal(o.getLive().environment?.world.motion, 0.4);
  assert.equal(o.getLive().environment?.version, 2);
  o.applyDirect({ description: "Pink accent", tokens: { palette: { accent: "#ff88cc" } } });
  assert.equal(o.getLive().environment?.palette.accent, "#ff88cc");
  assert.equal(o.getLive().tokens.palette.accent, "#ff88cc");
  createWorld(["volcano"]);
  run(4000);
  assert.equal(o.getLive().environment, null);
  assert.equal(activeWorld()?.families[0], "volcano");
  activate(null);
  assert.equal(activeWorld(), null);
});

test("registry: saving versions, a damaged entry does not lose the rest", () => {
  boot(true);
  const a = EnvironmentRegistry.save({ ...env("ocean"), id: "tide", name: "Tide", origin: "user" });
  const b = EnvironmentRegistry.save({ ...a.definition!, concept: "Lower water" });
  assert.deepEqual([a.definition!.version, b.definition!.version], [1, 2]);
  assert.equal(EnvironmentRegistry.save(b.definition).definition!.version, 2, "saving the same thing again is not a new version");
  assert.equal(EnvironmentRegistry.get("tide", 1)!.concept, env("ocean").concept);
  const raw = JSON.parse(JSON.stringify([...EnvironmentRegistry.versions("tide"), { broken: true }]));
  assert.equal(raw.map((d: unknown) => validateEnvironment(d).definition).filter(Boolean).length, 2);
  assert.equal(EnvironmentRegistry.save({ name: "no world" }).definition, null);
  assert.equal(EnvironmentRegistry.list().filter((d) => d.id === "tide").length, 1);
});
