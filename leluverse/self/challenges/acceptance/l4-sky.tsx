import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Vector3 } from "three";
import AroundCamera from "../src/app/scene/genesis/environment/AroundCamera";
import { mount, type Stage } from "./support/fiberStage";
const at = (stage: Stage) => stage.scene.getObjectByName("around-camera")!.getWorldPosition(new Vector3());
test("it stands at the camera, near and far", async () => {
  const stage = await mount(<AroundCamera><mesh name="sky" /></AroundCamera>);
  try { for (const p of [[0, 0, 8], [-3000, 20, 40], [9e4, -7, 1]]) { stage.camera.position.set(p[0], p[1], p[2]); stage.camera.rotation.set(0.3, 1, 0); await stage.frames(2); assert.ok(at(stage).distanceTo(stage.camera.position) < 0.01, `${at(stage).toArray()} for a camera at ${p}`); }
    const q = stage.scene.getObjectByName("sky")!.matrixWorld.elements; assert.ok(Math.abs(q[0] - 1) < 1e-6 && Math.abs(q[5] - 1) < 1e-6, "it must not turn with the camera"); } finally { await stage.unmount(); }
});
test("also below groups that are moved, turned and scaled, from the first frame on", async () => {
  const stage = await mount(<group position={[5, -3, 2]} rotation={[0.2, 1.1, -0.4]} scale={2}><group position={[1, 1, 1]} rotation={[0, 0, 0.5]}><AroundCamera><mesh /></AroundCamera></group></group>);
  try { for (const x of [100, -2500]) { stage.camera.position.set(x, 30, -60); await stage.frames(1); assert.ok(at(stage).distanceTo(stage.camera.position) < 0.01, `${at(stage).toArray()} for a camera at ${x},30,-60`); } } finally { await stage.unmount(); }
});
test("the sky and the dark shell are in it", () => {
  const inside = (file: string) => [...readFileSync(file, "utf8").matchAll(/<AroundCamera>([\s\S]*?)<\/AroundCamera>/g)].map((m) => m[1]);
  const cosmos = inside("src/app/scene/genesis/environment/Cosmos.tsx"); assert.equal(cosmos.length, 1); assert.match(cosmos[0], /<CosmicBackdrop ?\/>/); assert.doesNotMatch(cosmos[0], /AuroraCosmos/);
  const layer = inside("src/app/scene/genesis/cosmos/CosmosLayer.tsx"); assert.equal(layer.length, 1); assert.match(layer[0], /scale=\{\[(?:80|1399), (?:80|1399), (?:80|1399)\]\}[\s\S]*BackSide/); assert.doesNotMatch(layer[0], /MotionBody/);
});
