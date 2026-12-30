import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Color, type Line, type Mesh, type Object3D } from "three";
import AuroraPathwayMesh from "../src/app/scene/genesis/cosmos/AuroraPathway";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const entity = (id: string, x: number, y: number, z: number) => ({ id, position: { x, y, z } }) as never;
const path = (energy: number, type = "memory") => ({ id: "p1", fromId: "lelu-core", toId: "far", type, energy }) as never;
const line = (s: Object3D) => s.getObjectByName("pathway-line") as Line;
const ends = (s: Object3D) => [...(line(s).geometry.getAttribute("position").array as Float32Array)].map((v) => Math.round(v * 100) / 100);
const store = () => new MotionStore({ storage: null, now: () => Date.now() });
test("a hundred renders keep one buffer", async () => {
  const s = store(); const at = [entity("lelu-core", 0, 0, 0), entity("far", 10, 4, -6)]; const stage = await mount(<AuroraPathwayMesh pathway={path(0.5)} entities={at} store={s} />); await stage.frames(1); assert.ok(stage.scene.getObjectByName("pathway:p1")); assert.deepEqual(ends(stage.scene), [0, 0, -25, 10, 4, -31]);
  const g = line(stage.scene).geometry, a = g.getAttribute("position"), arr = a.array; let version = (a as { version: number }).version; for (let i = 0; i < 100; i += 1) { await stage.update(<AuroraPathwayMesh pathway={path(i / 100)} entities={[...at]} store={s} />); await stage.frames(1); }
  assert.equal(line(stage.scene).geometry, g, "the geometry was replaced"); assert.equal(g.getAttribute("position"), a, "the attribute was replaced"); assert.equal(a.array, arr, "the array was replaced"); assert.equal((a as { version: number }).version, version, "needsUpdate was set although nothing moved");
  await stage.update(<AuroraPathwayMesh pathway={path(0.4)} entities={[at[0], entity("far", 20, 4, -6)]} store={s} />); await stage.frames(1); assert.deepEqual(ends(stage.scene), [0, 0, -25, 20, 4, -31]); version = (a as { version: number }).version; assert.ok(version > 0); let freed = 0; g.addEventListener("dispose", () => { freed += 1; }); await stage.unmount(); await new Promise((r) => setTimeout(r, 60)); assert.equal(freed, 1, "the geometry is not freed on unmount");
});
test("the end at the Core travels with it, the other stays", async () => {
  const s = store(); s.body("core", { x: 0, y: 0, z: -25 }); s.command("core", { mode: "drift", direction: { x: 0, y: 1, z: 0 }, speed: 10 }); const stage = await mount(<AuroraPathwayMesh pathway={path(0.5)} entities={[entity("lelu-core", 0, 0, 0), entity("far", 10, 0, 0)]} store={s} />); s.engine.step(2); await stage.frames(1); const e = ends(stage.scene); assert.ok(Math.abs(e[1] - 20) < 0.5, `the Core's end is at y = ${e[1]}, the Core at 20`); assert.deepEqual(e.slice(3), [10, 0, -25]);
  const p = stage.scene.getObjectByName("pathway-particle")!; const q = p.position; const t = q.x / 10; assert.ok(Math.abs(q.y - e[1] * (1 - t)) < 0.5, "the particle is not on the line"); assert.ok(p.visible); await stage.unmount();
});
test("the look stays, missing ends draw nothing", async () => {
  const at = [entity("lelu-core", 0, 0, 0), entity("far", 1, 0, 0)]; const stage = await mount(<AuroraPathwayMesh pathway={path(0.4)} entities={at} store={store()} />); await stage.frames(1); const m = line(stage.scene).material as unknown as { color: string; opacity: number; transparent: boolean; blending: number }; assert.equal(new Color(m.color).getHexString(), "fbbf24"); assert.ok(Math.abs(m.opacity - 0.14) < 1e-6); assert.equal(m.blending, 2); assert.equal((m as unknown as { depthWrite: boolean }).depthWrite, false, "the line hides see-through layers behind it"); assert.equal(line(stage.scene).frustumCulled, false);
  let glow = 0; stage.scene.getObjectByName("pathway-particle")!.traverse((o) => { const mat = (o as Mesh).material as { blending: number; opacity: number } | undefined; if (mat) { glow += 1; assert.equal(mat.blending, 2, "the travelling light no longer adds light as the old one did"); assert.ok(Math.abs(mat.opacity - 0.7) < 1e-6); } }); assert.equal(glow, 1);
  await stage.update(<AuroraPathwayMesh pathway={path(0.01, "hierarchy")} entities={at} store={store()} />); await stage.frames(1); assert.equal(stage.scene.getObjectByName("pathway-particle")!.visible, false); assert.equal(new Color((line(stage.scene).material as unknown as { color: string }).color).getHexString(), "7dd3fc"); await stage.update(<AuroraPathwayMesh pathway={path(0.4)} entities={[at[0]]} store={store()} />); await stage.frames(1); let meshes = 0; stage.scene.traverse((o) => { if ((o as Mesh).geometry) meshes += 1; }); assert.equal(meshes, 0); await stage.unmount();
});
test("the layer uses the new one", () => { const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8"); assert.doesNotMatch(src, /function AuroraPathwayMesh/); assert.match(src, /import AuroraPathwayMesh from "\.\/AuroraPathway"/); assert.match(src, /<AuroraPathwayMesh /); assert.match(src, /^const CORE_HOME = /m, "something else in the layer was changed"); });
