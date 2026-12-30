import test from "node:test";
import assert from "node:assert/strict";
import React, { useEffect } from "react";
import { Vector3, type PerspectiveCamera } from "three";
import { useThree } from "@react-three/fiber";
import { mount } from "./support/fiberStage";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { followBody } from "../src/core/cosmos/motion/follow";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import { resetCameraOwnershipForTests } from "../src/app/scene/genesis/cameraOwnership";
import {
  cameraFlightActive,
  cancelCameraFlight,
  flyCameraTo,
} from "../src/app/scene/genesis/cameraFlight";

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

/** A frame function a test drives by hand, and a clock it sets itself. */
function handDriven() {
  const queue: Array<() => void> = [];
  const clock = { t: 0 };
  return {
    clock,
    frame: (cb: () => void) => {
      queue.push(cb);
    },
    now: () => clock.t,
    /** Run whatever the flight asked for next, once. */
    step() {
      const due = queue.splice(0);
      for (const cb of due) cb();
    },
    pending: () => queue.length,
  };
}

async function stageWithBody(id: string) {
  resetCameraOwnershipForTests();
  cancelCameraFlight();
  followBody(null);
  const store = freshStore();
  store.body(id, { x: 0, y: 0, z: 0 });
  const target = new Vector3(0, 0, 0);
  const stage = await mount(
    <>
      <MotionFollow store={store} />
      <ControlsProbe target={target} />
    </>,
  );
  stage.camera.position.set(0, 0, 10);
  return { stage, target, store };
}

test("a flight already running stops when following begins", async () => {
  const { stage, target } = await stageWithBody("a");
  const hand = handDriven();

  flyCameraTo(
    stage.camera as PerspectiveCamera,
    { target, update() {} },
    new Vector3(0, 0, 45),
    new Vector3(0, 0, 0),
    1.5,
    hand.frame,
    hand.now,
  );
  assert.equal(cameraFlightActive(), true);

  // The flight is under way: it has moved the camera once.
  hand.step();
  hand.clock.t = 500;
  hand.step();
  const moved = stage.camera.position.z;
  assert.ok(moved > 10, `the flight should have moved the camera, got ${moved}`);

  // Somebody presses "Follow": the old flight must not pull it back.
  followBody("a");
  assert.equal(cameraFlightActive(), false);

  hand.clock.t = 1000;
  hand.step();
  assert.equal(stage.camera.position.z, moved);
  assert.equal(hand.pending(), 0, "the old flight must not ask for another frame");

  await stage.unmount();
  followBody(null);
});

test("a flight already running stops when following changes to another body", async () => {
  const { stage, target, store } = await stageWithBody("a");
  store.body("b", { x: 0, y: 0, z: 0 });
  followBody("a");
  await stage.frames(1, 0.1);

  const hand = handDriven();
  flyCameraTo(
    stage.camera as PerspectiveCamera,
    { target, update() {} },
    new Vector3(0, 0, 45),
    new Vector3(0, 0, 0),
    1.5,
    hand.frame,
    hand.now,
  );
  hand.step();
  hand.clock.t = 500;
  hand.step();
  const moved = stage.camera.position.z;
  assert.ok(moved > 10, `the flight should have moved the camera, got ${moved}`);

  followBody("b");
  assert.equal(cameraFlightActive(), false);

  hand.clock.t = 1000;
  hand.step();
  assert.equal(stage.camera.position.z, moved);
  assert.equal(hand.pending(), 0);

  await stage.unmount();
  followBody(null);
});

test("a flight begun after following ended arrives as before", async () => {
  const { stage, target } = await stageWithBody("a");
  followBody("a");
  await stage.frames(1, 0.1);
  followBody(null);
  await stage.frames(1, 0.1);

  const hand = handDriven();
  flyCameraTo(
    stage.camera as PerspectiveCamera,
    { target, update() {} },
    new Vector3(0, 0, 45),
    new Vector3(0, 0, 0),
    1.5,
    hand.frame,
    hand.now,
  );
  hand.step();
  hand.clock.t = 1500;
  hand.step();

  assert.ok(Math.abs(stage.camera.position.z - 45) < 1e-6, `arrived at ${stage.camera.position.z}`);
  assert.equal(cameraFlightActive(), false);

  await stage.unmount();
  followBody(null);
});

test("a flight begun while nobody is followed arrives as before", async () => {
  const { stage, target } = await stageWithBody("a");
  const hand = handDriven();
  flyCameraTo(
    stage.camera as PerspectiveCamera,
    { target, update() {} },
    new Vector3(0, 0, 45),
    new Vector3(0, 0, 0),
    1.5,
    hand.frame,
    hand.now,
  );
  hand.step();
  hand.clock.t = 1500;
  hand.step();
  assert.ok(Math.abs(stage.camera.position.z - 45) < 1e-6, `arrived at ${stage.camera.position.z}`);

  await stage.unmount();
  followBody(null);
});

test("a flight begun later, while following goes on, is somebody's wish and arrives", async () => {
  const { stage, target } = await stageWithBody("a");
  followBody("a");
  await stage.frames(1, 0.1);

  const hand = handDriven();
  flyCameraTo(
    stage.camera as PerspectiveCamera,
    { target, update() {} },
    new Vector3(0, 0, 45),
    new Vector3(0, 0, 0),
    1.5,
    hand.frame,
    hand.now,
  );
  // Frames of following go by: they must not cancel this newer flight.
  await stage.frames(3, 0.1);
  assert.equal(cameraFlightActive(), true);

  hand.step();
  hand.clock.t = 1500;
  hand.step();
  assert.ok(Math.abs(stage.camera.position.z - 45) < 1e-6, `arrived at ${stage.camera.position.z}`);

  await stage.unmount();
  followBody(null);
});
