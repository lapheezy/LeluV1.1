import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { MotionEngine } from "../src/core/cosmos/motion/MotionEngine";
import {
  DEFAULT_FORM,
  commandFromForm,
  describeArrival,
} from "../src/core/cosmos/motion/motionForm";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function freshStore() {
  return new MotionStore({ storage: null, now: () => Date.now() });
}

test("commandFromForm gives an orbit an entry of 3", () => {
  const engine = new MotionEngine();
  engine.add("a", { x: 0, y: 0, z: 0 });
  const state = engine.get("a")!;
  const cmd = commandFromForm({ ...DEFAULT_FORM, mode: "orbit" }, state);
  assert.equal(cmd.mode, "orbit");
  assert.equal(cmd.entry, 3);
});

test("describeArrival says how far and how long, Arrived, or nothing", () => {
  const engine = new MotionEngine();
  engine.add("a", { x: 0, y: 0, z: 0 });
  const base = engine.get("a")!;

  // no destination: nothing to say
  assert.equal(describeArrival(base), "");

  // a destination with movement: distance and seconds
  engine.command("a", {
    mode: "cruise",
    destination: { x: 120, y: 0, z: 0 },
    speed: 10,
    acceleration: 10,
  });
  const moving = engine.get("a")!;
  const line = describeArrival(moving);
  assert.match(line, /units left/);
  assert.match(line, /seconds at this speed/);
  assert.ok(line.startsWith("120"), `expected 120 units left, got ${line}`);

  // arrived
  const arrived = { ...moving, arrived: true };
  assert.equal(describeArrival(arrived), "Arrived");

  // still mode has no movement
  const still = { ...moving, mode: "still" as const };
  assert.equal(describeArrival(still), "");
});

test("MotionBody turns the group by state.angle around state.spin.axis", async () => {
  const store = freshStore();
  const home = { x: 0, y: 0, z: 0 };
  const stage = await mount(
    <MotionBody id="probe" home={home} store={store}>
      <mesh />
    </MotionBody>,
  );
  const group = stage.scene.getObjectByName("motion:probe") as THREE.Group;
  assert.ok(group);
  store.setSpin("probe", { axis: { x: 0, y: 1, z: 0 }, rate: Math.PI / 2 });
  await stage.frames(1); // the store starts its clock on the first tick
  await sleep(60);
  await stage.frames(1); // the second tick turns the body
  const state = store.engine.get("probe")!;
  assert.ok(state.angle > 0, `angle ${state.angle}`);
  const expected = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    state.angle,
  );
  assert.ok(group.quaternion.angleTo(expected) < 1e-5);
  await stage.unmount();
});

test("MotionBody with offset keeps the home point at the body position while turning", async () => {
  const store = freshStore();
  const home = { x: 60, y: -5, z: -50 };
  const stage = await mount(
    <MotionBody id="probe" home={home} offset store={store}>
      <mesh />
    </MotionBody>,
  );
  const group = stage.scene.getObjectByName("motion:probe") as THREE.Group;
  store.setSpin("probe", { axis: { x: 0, y: 1, z: 0 }, rate: Math.PI / 2 });
  await stage.frames(1);
  await sleep(60);
  await stage.frames(1);
  const state = store.engine.get("probe")!;
  assert.ok(state.angle > 0, `angle ${state.angle}`);
  // the home point, turned by the group and moved by its position, is the body
  const drawn = new THREE.Vector3(home.x, home.y, home.z)
    .applyQuaternion(group.quaternion)
    .add(group.position);
  assert.ok(Math.abs(drawn.x - state.position.x) < 1e-4);
  assert.ok(Math.abs(drawn.y - state.position.y) < 1e-4);
  assert.ok(Math.abs(drawn.z - state.position.z) < 1e-4);
  await stage.unmount();
});

test("MotionPanel shows the arrival line and a turning slider", () => {
  const store = freshStore();
  const html = renderToStaticMarkup(<MotionPanel store={store} />);
  assert.match(html, /aria-label="Arrival"/);
  assert.match(html, /aria-label="Turning"/);
  assert.match(html, /min="-180"/);
  assert.match(html, /max="180"/);
  assert.doesNotMatch(html, />Beta</);
  assert.match(html, /rgba\(255,255,255,0\.08\)/);
  assert.match(html, /color:#111/);
});