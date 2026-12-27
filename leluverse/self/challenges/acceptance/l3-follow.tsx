import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import { Vector3 } from "three";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import { followBody, followedBody, subscribeFollow } from "../src/core/cosmos/motion/follow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const target = new Vector3();
function Controls() { const set = useThree((s) => s.set); useLayoutEffect(() => set({ controls: { target, update() {} } as never }), [set]); return null; }
async function clocked(run: (at: (ms: number) => void) => Promise<void>) { const real = Date.now; let now = 1_000_000; Date.now = () => now; try { await run((ms) => { now += ms; }); } finally { Date.now = real; followBody(null); } }
test("follow remembers one body and tells only changes", () => { let n = 0; const off = subscribeFollow(() => { n += 1; }); followBody("a"); followBody("a"); assert.equal(followedBody(), "a"); assert.equal(n, 1); followBody(null); assert.equal(n, 2); off(); followBody("b"); assert.equal(n, 2); followBody(null); assert.equal(followedBody(), null); });
test("the camera travels with the body and keeps the chosen view", async () => clocked(async (pass) => {
  const store = new MotionStore({ storage: null, now: () => Date.now() }); store.body("ship", { x: 0, y: 0, z: 0 }); store.body("other", { x: 500, y: 0, z: 0 }); target.set(0, 0, 0);
  const stage = await mount(<><Controls /><MotionFollow store={store} /></>); stage.camera.position.set(3, 4, 12); await stage.frames(2); assert.deepEqual(stage.camera.position.toArray(), [3, 4, 12], "without following nothing moves");
  followBody("ship"); await stage.frames(1); assert.ok(store.command("ship", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 200 }).ok);
  for (let i = 0; i < 120; i += 1) { pass(1000 / 60); await stage.frames(1); const at = store.engine.get("ship")!.position; assert.ok(Math.abs(target.x - at.x) < 0.01, `frame ${i}: the target is ${(target.x - at.x).toFixed(2)} away from the body`); }
  const view = stage.camera.position.clone().sub(target); assert.ok(view.distanceTo(new Vector3(3, 4, 12)) < 1e-3, `the view changed to ${view.toArray()}`);
  followBody("other"); await stage.frames(1); const jump = target.x; assert.ok(jump < 460, "changing the body must be smooth"); for (let i = 0; i < 300; i += 1) await stage.frames(1); assert.ok(Math.abs(target.x - 500) < 0.01, `target ${target.x} did not arrive`);
  followBody("nobody"); await stage.frames(2); followBody(null); const still = stage.camera.position.clone(); pass(500); await stage.frames(3); assert.ok(still.distanceTo(stage.camera.position) < 1e-9); await stage.unmount();
}));
test("mounted once in each scene", () => { const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8"); const cut = src.indexOf("<CosmosCameraBlend />"); assert.match(src.slice(src.indexOf("if (lean)"), cut), /<MotionFollow ?\/>/); assert.match(src.slice(cut), /<MotionFollow ?\/>/); });
