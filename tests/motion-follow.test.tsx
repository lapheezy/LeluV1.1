import test from "node:test";
import assert from "node:assert/strict";
import React, { useEffect } from "react";
import { Vector3 } from "three";
import { useThree } from "@react-three/fiber";
import { mount } from "./support/fiberStage";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { followBody, followedBody, subscribeFollow } from "../src/core/cosmos/motion/follow";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import { cameraOwner, resetCameraOwnershipForTests } from "../src/app/scene/genesis/cameraOwnership";

function freshStore(): MotionStore {
  return new MotionStore({ storage: null, now: () => 0 });
}

function ControlsProbe({ target }: { target: Vector3 }) {
  const state = useThree();
  useEffect(() => {
    (state as unknown as { controls: unknown }).controls = { target, update() {} };
    return () => {
      (state as unknown as { controls: unknown }).controls = null;
    };
  }, [state, target]);
  return null;
}

test("follow state: listeners hear only real changes", () => {
  followBody(null);
  let calls = 0;
  const off = subscribeFollow(() => {
    calls += 1;
  });
  followBody(null);
  assert.equal(calls, 0);
  followBody("a");
  assert.equal(followedBody(), "a");
  assert.equal(calls, 1);
  followBody("a");
  assert.equal(calls, 1);
  followBody("b");
  assert.equal(calls, 2);
  followBody(null);
  assert.equal(followedBody(), null);
  assert.equal(calls, 3);
  off();
  followBody("c");
  assert.equal(calls, 3);
  followBody(null);
});

test("camera carries the body's step and keeps its distance", async () => {
  resetCameraOwnershipForTests();
  followBody(null);
  const store = freshStore();
  store.body("a", { x: 0, y: 0, z: 0 });
  const target = new Vector3(0, 0, 0);
  const stage = await mount(
    <>
      <MotionFollow store={store} />
      <ControlsProbe target={target} />
    </>,
  );
  stage.camera.position.set(0, 0, 10);
  followBody("a");
  await stage.frames(1, 0.1);
  assert.equal(cameraOwner(), "cinematic");

  // Move the body a long way in one step: the camera must go with it.
  store.engine.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 1000 });
  store.engine.step(1);
  await stage.frames(1, 0.1);
  const body = store.engine.get("a")!;
  assert.ok(Math.abs(stage.camera.position.x - body.position.x) < 1e-6);
  assert.ok(Math.abs(target.x - body.position.x) < 1e-6);
  assert.ok(Math.abs(stage.camera.position.z - 10) < 1e-6);
  await stage.unmount();
  followBody(null);
});

test("smooth part closes the miss without changing distance or angle", async () => {
  resetCameraOwnershipForTests();
  followBody(null);
  const store = freshStore();
  store.body("a", { x: 0, y: 0, z: 0 });
  const target = new Vector3(0, 0, 0);
  const stage = await mount(
    <>
      <MotionFollow store={store} />
      <ControlsProbe target={target} />
    </>,
  );
  stage.camera.position.set(0, 0, 10);
  followBody("a");
  await stage.frames(1, 0.1);

  // Body jumps 10 units sideways; no first step on the frame it appears
  // (it is the same body, so the step IS applied) — check the invariant
  // instead: camera-target vector never changes.
  const before = stage.camera.position.clone().sub(target);
  store.engine.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  store.engine.step(1);
  await stage.frames(1, 0.1);
  const after = stage.camera.position.clone().sub(target);
  assert.ok(before.distanceTo(after) < 1e-6);
  // and the target has moved toward the body
  assert.ok(target.x > 0);
  await stage.unmount();
  followBody(null);
});

test("unknown body does nothing and does not throw; null stops at once", async () => {
  resetCameraOwnershipForTests();
  followBody(null);
  const store = freshStore();
  const target = new Vector3(0, 0, 0);
  const stage = await mount(
    <>
      <MotionFollow store={store} />
      <ControlsProbe target={target} />
    </>,
  );
  stage.camera.position.set(0, 0, 10);
  followBody("ghost");
  await stage.frames(2, 0.1);
  assert.ok(Math.abs(stage.camera.position.x) < 1e-9);
  assert.ok(Math.abs(stage.camera.position.z - 10) < 1e-9);

  store.body("a", { x: 5, y: 0, z: 0 });
  followBody("a");
  await stage.frames(1, 0.1);
  const x = stage.camera.position.x;
  followBody(null);
  await stage.frames(2, 0.1);
  assert.equal(stage.camera.position.x, x);
  await stage.unmount();
});
