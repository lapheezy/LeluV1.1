import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import type { AdditiveBlending as _, BufferGeometry, Line, LineBasicMaterial } from "three";
import { AdditiveBlending } from "three";
import MotionTrail, { trailColor } from "../src/app/scene/genesis/cosmos/MotionTrail";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
type L = Line<BufferGeometry, LineBasicMaterial>;
const world = async () => { let now = 1.7e12; mock.method(Date, "now", () => now); const store = new MotionStore({ storage: null, now: () => now }); store.body("a", at()); const stage = await mount(<MotionTrail id="a" store={store} points={32} />);
  const line = () => { const l = stage.scene.getObjectByName("trail:a") as L | undefined; assert.ok(l, "there is no trail:a"); return l; };
  return { store, stage, line, go: async (n: number, s = 0.1) => { for (let i = 0; i < n; i += 1) { now += s * 1000; await stage.frames(1, s); } }, count: () => line().geometry.drawRange.count, point: (i: number) => { const p = line().geometry.getAttribute("position"); return at(p.getX(i), p.getY(i), p.getZ(i)); } }; };
test("the trail follows, is bounded, and its buffers are never replaced", async () => {
  const w = await world(); await w.go(2); assert.ok(w.count() === 0 || !w.line().visible, "nothing to see at rest");
  const pos = w.line().geometry.getAttribute("position"), col = w.line().geometry.getAttribute("color"), geo = w.line().geometry; assert.equal(pos.count, 32); assert.equal(col.count, 32);
  w.store.command("a", { mode: "highspeed", direction: at(1), speed: 40, acceleration: 400 }); await w.go(10); assert.ok(w.line().visible && w.count() >= 8 && w.count() <= 11, `${w.count()} points after ten frames`);
  await w.go(400); assert.equal(w.count(), 32); assert.equal(w.line().geometry, geo); assert.equal(geo.getAttribute("position"), pos); assert.equal(geo.getAttribute("color"), col);
  const x = w.store.engine.get("a")!.position.x; assert.ok(Math.abs(w.point(31).x - x) < 5, `newest point ${w.point(31).x}, body ${x}`); for (let i = 1; i < 32; i += 1) assert.ok(w.point(i).x > w.point(i - 1).x, `order at ${i}`);
  const c = (i: number) => col.getX(i) + col.getY(i) + col.getZ(i); assert.ok(c(0) < 0.05, `oldest ${c(0)}`); const [r, g, b] = trailColor("highspeed"); assert.ok(Math.abs(c(31) - (r + g + b)) < 0.05); assert.ok(c(15) > c(3) && c(15) < c(30));
  w.store.command("a", { mode: "still" }); await w.go(10); assert.ok(w.count() >= 20 && w.count() <= 23, `${w.count()} left after ten frames at rest`); await w.go(30); assert.equal(w.count(), 0); assert.equal(w.line().visible, false);
  assert.equal(w.line().frustumCulled, false); assert.equal(w.line().material.blending, AdditiveBlending); assert.equal(w.line().material.vertexColors, true); assert.equal(w.line().material.depthWrite, false, "the line hides see-through things behind it");
  let gone = 0; geo.addEventListener("dispose", () => { gone += 1; }); w.line().material.addEventListener("dispose", () => { gone += 1; }); await w.stage.unmount(); assert.ok(gone >= 2, "geometry and material disposed"); mock.restoreAll();
});
test("slow bodies, drifting and orbiting leave no trail; an unknown body is no error", async () => {
  const w = await world(); w.store.command("a", { mode: "drift", direction: at(1), speed: 50 }); await w.go(10); assert.equal(w.count(), 0); w.store.command("a", { mode: "still" }); w.store.command("a", { mode: "highspeed", direction: at(1), speed: 3, acceleration: 9 }); await w.go(10); assert.equal(w.count(), 0); await w.stage.unmount();
  const s = await mount(<MotionTrail id="nobody" store={w.store} />); await s.frames(3); await s.unmount(); mock.restoreAll();
});
test("light speed is blue, cinematic is magenta, the rest is warm", () => {
  const [lr, , lb] = trailColor("lightspeed"), [cr, cg, cb] = trailColor("cinematic"), [hr, , hb] = trailColor("highspeed"); assert.ok(lb > lr && cr > cg && cb > cg && hr > hb); for (const m of ["lightspeed", "cinematic", "cruise"] as const) assert.ok(trailColor(m).every((v) => v >= 0 && v <= 1));
});
test("the Cosmos draws three trails, in the full scene only", () => {
  const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8"); const lean = src.slice(src.indexOf("if (lean)"), src.indexOf("<CosmosCameraBlend />")); assert.doesNotMatch(lean, /<MotionTrail/); for (const id of ["core", "solar-system", "zodiac"]) assert.match(src, new RegExp(`<MotionTrail[^>]*id="${id}"`)); assert.doesNotMatch(src.replace(/\s+/g, " "), /<MotionBody [^>]*> ?<MotionTrail/);
});
