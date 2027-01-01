import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function freshStore() {
  return new MotionStore({ storage: null, now: () => Date.now() });
}

test("MotionBody registers the body and draws it at its home", async () => {
  const store = freshStore();
  const home = { x: 1, y: 2, z: 3 };
  const stage = await mount(
    <MotionBody id="probe" home={home} store={store}>
      <mesh name="probe-child" />
    </MotionBody>,
  );
  const group = stage.scene.getObjectByName("motion:probe") as THREE.Group;
  assert.ok(group);
  assert.deepEqual(group.position.toArray(), [1, 2, 3]);
  assert.ok(stage.scene.getObjectByName("probe-child"));
  assert.ok(store.engine.get("probe"));
  await stage.unmount();
});

test("MotionBody moves the group to the body's position after a command", async () => {
  const store = freshStore();
  const home = { x: 1, y: 2, z: 3 };
  const stage = await mount(
    <MotionBody id="probe" home={home} store={store}>
      <mesh />
    </MotionBody>,
  );
  const group = stage.scene.getObjectByName("motion:probe") as THREE.Group;
  await stage.frames(1);
  const res = store.command("probe", {
    mode: "cruise",
    destination: { x: 101, y: 2, z: 3 },
    speed: 10,
    acceleration: 10,
  });
  assert.equal(res.ok, true);
  await sleep(80);
  await stage.frames(1);
  const state = store.engine.get("probe")!;
  assert.ok(state.position.x > 1);
  assert.ok(Math.abs(group.position.x - state.position.x) < 1e-5);
  assert.ok(Math.abs(group.position.y - state.position.y) < 1e-5);
  assert.ok(Math.abs(group.position.z - state.position.z) < 1e-5);
  await stage.unmount();
});

test("MotionBody with offset places the group at position minus home", async () => {
  const store = freshStore();
  const home = { x: 60, y: -5, z: -50 };
  const stage = await mount(
    <MotionBody id="probe" home={home} offset store={store}>
      <mesh />
    </MotionBody>,
  );
  const group = stage.scene.getObjectByName("motion:probe") as THREE.Group;
  assert.deepEqual(group.position.toArray(), [0, 0, 0]);
  await stage.frames(1);
  store.command("probe", {
    mode: "cruise",
    destination: { x: 70, y: -5, z: -50 },
    speed: 10,
    acceleration: 10,
  });
  await sleep(80);
  await stage.frames(1);
  const state = store.engine.get("probe")!;
  assert.ok(state.position.x > 60);
  assert.ok(Math.abs(group.position.x - (state.position.x - home.x)) < 1e-5);
  assert.ok(Math.abs(group.position.y - (state.position.y - home.y)) < 1e-5);
  assert.ok(Math.abs(group.position.z - (state.position.z - home.z)) < 1e-5);
  await stage.unmount();
});

test("MotionBody does not re-render its children per frame", async () => {
  let renders = 0;
  function Probe() {
    renders += 1;
    return <mesh name="probe-child" />;
  }
  const store = freshStore();
  const stage = await mount(
    <MotionBody id="probe" home={{ x: 0, y: 0, z: 0 }} store={store}>
      <Probe />
    </MotionBody>,
  );
  assert.equal(renders, 1);
  store.command("probe", {
    mode: "cruise",
    destination: { x: 50, y: 0, z: 0 },
    speed: 10,
    acceleration: 10,
  });
  for (let i = 0; i < 5; i += 1) {
    await sleep(20);
    await stage.frames(1);
  }
  assert.equal(renders, 1);
  await stage.unmount();
});
