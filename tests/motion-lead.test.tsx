import test from "node:test";
import assert from "node:assert/strict";
import React, { useEffect } from "react";
import { Vector3 } from "three";
import { useThree } from "@react-three/fiber";
import { mount } from "./support/fiberStage";
import { withWindow } from "./support/pageWindow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import {
  followBody,
  followedBody,
  followedDistance,
  subscribeFollow,
} from "../src/core/cosmos/motion/follow";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import { resetCameraOwnershipForTests } from "../src/app/scene/genesis/cameraOwnership";

function navigate(detail: unknown) {
  window.dispatchEvent(new CustomEvent("cosmos-navigate", { detail }));
}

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

test("follow distance: remembered, cleared, and null when nothing is followed", () => {
  followBody(null);
  assert.equal(followedDistance(), null);

  followBody("a", 8);
  assert.equal(followedBody(), "a");
  assert.equal(followedDistance(), 8);

  // Same id, no distance: the wish is dropped.
  followBody("a");
  assert.equal(followedBody(), "a");
  assert.equal(followedDistance(), null);

  followBody("a", 12);
  assert.equal(followedDistance(), 12);

  followBody(null);
  assert.equal(followedDistance(), null);

  // A distance with no body is not remembered.
  followBody(null, 30);
  assert.equal(followedDistance(), null);
});

test("follow distance: listeners hear a change of distance too", () => {
  followBody(null);
  let calls = 0;
  const off = subscribeFollow(() => {
    calls += 1;
  });
  followBody("a", 8);
  assert.equal(calls, 1);
  followBody("a", 8);
  assert.equal(calls, 1);
  followBody("a", 9);
  assert.equal(calls, 2);
  off();
  followBody(null);
});

test("camera closes smoothly to the asked distance, then lets the person zoom", async () => {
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
  followBody("a", 4);
  await stage.frames(1, 0.1);

  // One frame: the distance moved by the same factor as the rest of the way.
  const k = 1 - Math.exp(-4 * 0.1);
  const expected = 10 + (4 - 10) * k;
  const got = stage.camera.position.distanceTo(target);
  assert.ok(Math.abs(got - expected) < 1e-6, `expected ${expected}, got ${got}`);
  // and it stayed on the same side of the target
  assert.ok(stage.camera.position.z > 0);

  // Many frames: it settles on 4 and stops.
  await stage.frames(60, 0.1);
  const settled = stage.camera.position.distanceTo(target);
  assert.ok(Math.abs(settled - 4) < 0.04, `settled at ${settled}`);

  // The person may now zoom: the camera keeps the distance they choose.
  stage.camera.position.set(0, 0, 25);
  await stage.frames(10, 0.1);
  assert.ok(Math.abs(stage.camera.position.distanceTo(target) - 25) < 1e-6);

  await stage.unmount();
  followBody(null);
});

test("without a distance the camera keeps the distance the person chose", async () => {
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
  await stage.frames(20, 0.1);
  assert.ok(Math.abs(stage.camera.position.distanceTo(target) - 10) < 1e-6);
  await stage.unmount();
  followBody(null);
});

test("cosmos-navigate ends following, and the listener goes on unmount", async () => {
  await withWindow(async (page) => {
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
    followBody("a", 5);
    await stage.frames(1, 0.1);
    // now navigate
    page.dispatchEvent(new CustomEvent("cosmos-navigate", { detail: { pos: { x: 0, y: 0, z: 6.8 }, lookAt: { x: 0, y: 0, z: 0 } } }));
    await stage.frames(1, 0.1);
    // after navigate, following should be cleared
    assert.equal(followedBody(), null);
    // listener should have been removed, so no error on further frames
    await stage.frames(1, 0.1);
    await stage.unmount();
  });
});