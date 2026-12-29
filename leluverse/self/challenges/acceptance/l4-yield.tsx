import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { useThree } from "@react-three/fiber";
import { useLayoutEffect } from "react";
import { Vector3, type PerspectiveCamera } from "three";
import { cameraFlightActive, cancelCameraFlight, flyCameraTo } from "../src/app/scene/genesis/cameraFlight";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import { followBody } from "../src/core/cosmos/motion/follow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const target = new Vector3(), controls = { target, update() {} };
function Controls() { const set = useThree((s) => s.set); useLayoutEffect(() => set({ controls: controls as never }), [set]); return null; }
const HOME = new Vector3(0, 0, 6.8), ZERO = new Vector3();
async function scene(run: (s: { d: () => number; camera: Vector3; fly: (seconds: number) => void; go: (frames: number, ms?: number) => Promise<void> }) => Promise<void>) {
  const store = new MotionStore({ storage: null, now: () => 0 }); store.body("sun", { x: 60, y: -5, z: -50 }); store.body("core", { x: 0, y: 0, z: -25 });
  followBody(null); cancelCameraFlight(); target.set(0, 0, 0); let next: (() => void) | null = null, clock = 0;
  const stage = await mount(<><Controls /><MotionFollow store={store} /></>); stage.camera.position.set(4, 3, -2);
  try { await run({ d: () => stage.camera.position.distanceTo(target), camera: stage.camera.position, fly: (s) => flyCameraTo(stage.camera as unknown as PerspectiveCamera, controls, HOME, ZERO, s, (cb) => { next = cb; }, () => clock),
    go: async (n, ms = 1000 / 60) => { for (let i = 0; i < n; i += 1) { clock += ms; const f = next; next = null; f?.(); await stage.frames(1, ms / 1000); } } }); }
  finally { followBody(null); cancelCameraFlight(); await stage.unmount(); }
}
test("a flight under way does not take the camera back from following", async () => scene(async ({ d, fly, go }) => {
  fly(6); await go(20); followBody("sun", 45); await go(600);
  assert.ok(Math.abs(d() - 45) < 0.6, `asked for 45, stands at ${d().toFixed(1)}`); assert.ok(target.distanceTo(new Vector3(60, -5, -50)) < 0.1, "the sun is not in the middle"); assert.equal(cameraFlightActive(), false);
}));
test("not on a slow machine either, with less than one picture a second", async () => scene(async ({ d, fly, go }) => {
  fly(12); await go(1, 800); followBody("sun", 45); await go(30, 1200);
  assert.ok(Math.abs(d() - 45) < 0.6, `asked for 45, stands at ${d().toFixed(1)}`);
}));
test("changing to another body does the same", async () => scene(async ({ d, fly, go }) => {
  followBody("sun", 45); await go(300); fly(6); await go(5); followBody("core", 12); await go(600);
  assert.ok(Math.abs(d() - 12) < 0.2, `asked for 12, stands at ${d().toFixed(1)}`); assert.ok(target.distanceTo(new Vector3(0, 0, -25)) < 0.1);
}));
test("a flight without following, and one that begins as following ends, both arrive", async () => scene(async ({ camera, fly, go }) => {
  fly(1); await go(90); assert.ok(camera.distanceTo(HOME) < 1e-6, "nobody followed: it must arrive");
  followBody("sun", 45); await go(300); followBody(null); fly(1); await go(90); assert.ok(camera.distanceTo(HOME) < 1e-6, "Camera home must arrive");
  followBody("sun", 45); await go(300); fly(1); followBody(null); await go(90); assert.ok(camera.distanceTo(HOME) < 1e-6, "the other order, as when flying to a region");
}));
test("it is not called in every frame", async () => scene(async ({ fly, go }) => { followBody("sun", 45); await go(200); fly(5); await go(30); assert.equal(cameraFlightActive(), true, "a later flight is somebody's wish"); }));
test("the flights themselves are untouched", () => assert.match(readFileSync("src/app/scene/genesis/cameraFlight.ts", "utf8"), /if \(id !== activeFlight\) return;[\s\S]*cameraOwner\(\) === "user"/));
