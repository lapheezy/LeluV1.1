import test from "node:test";
import assert from "node:assert/strict";
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, clear: () => { for (const k of Object.keys(store)) delete store[k]; }, key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; } };
}
if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;
import EnvironmentEngine from "../src/core/environment/EnvironmentEngine";
import { VISUAL_EXECUTORS, VISUAL_TOOLS } from "../src/core/environment/VisualTools";
import { BUILTIN_ENVIRONMENTS } from "../src/core/environment/worlds";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";
import { compileDirect } from "../src/core/creative/kit/DirectCompiler";
import { capabilityFamiliesFor } from "../src/core/tools/CapabilityFamilies";
import { THEME_EXECUTORS } from "../src/core/worlds/ThemeTools";
import { activeWorld } from "../src/core/worlds/WorldStore";

const run = (id: string, args = {}) => VISUAL_EXECUTORS.find((e) => e.id === id)!.run(args);

test("a sentence reaches her design tools without a model", () => {
  const a = compileDirect("Design a new universe: a coral library at dusk")!;
  assert.deepEqual([a.steps[0].tool, a.steps[0].args], ["visual.design", { concept: "a coral library at dusk" }]);
  assert.equal(compileDirect("create a new environment")!.steps[0].tool, "visual.design");
  for (const other of ["set up a python environment", "build a test environment", "make a 3D environment of a beach"]) assert.notEqual(compileDirect(other)?.steps[0].tool, "visual.design", other);
});

test("there is no visual tool that approves, applies or deletes", () => {
  assert.deepEqual(VISUAL_TOOLS.map((t) => t.id), ["visual.study", "visual.design", "visual.revise"]);
  assert.deepEqual(VISUAL_EXECUTORS.map((e) => e.id), VISUAL_TOOLS.map((t) => t.id));
  assert.ok(capabilityFamiliesFor({ id: "visual.design" } as never).includes("creative"), "the Forge's designers can use them");
});

test("the report says it is a preview, what was tried and what was only judged on paper", async () => {
  const r = await run("visual.design", { concept: "an amber hive" });
  assert.ok(r.ok, r.content);
  assert.match(r.content, /nothing is changed until you choose Approve/);
  assert.match(r.content, /Variants tried/);
  assert.match(r.content, /on paper only/);
  assert.match((await run("visual.study")).content, /My designs: Amber Hive/);
});

test("with an environment on, asking for a theme is a proposal, not a switch underneath it", async () => {
  EnvironmentEngine.resetForTests(); InterfaceOrchestrator.resetForTests(); localStorage.clear();
  const o = InterfaceOrchestrator.getInstance(), engine = EnvironmentEngine.getInstance();
  engine.schedule = () => {};
  engine.apply(BUILTIN_ENVIRONMENTS[0], "immediate");
  assert.equal(activeWorld()?.id, "env-ocean");
  const theme = THEME_EXECUTORS[0], v = o.view().live.version, r = await theme.run({ theme: "volcano" });
  assert.ok(r.ok, r.content);
  assert.match(r.content, /until you choose Approve/);
  assert.equal(o.view().live.version, v);
  assert.equal(o.view().live.environment?.id, "ocean");
  assert.equal(o.view().effective.environment?.id, "theme-volcano");
  const back = await theme.run({ theme: "primary cosmos" });
  assert.ok(back.ok, back.content);
  assert.equal(o.view().live.environment?.id, "ocean");
});
