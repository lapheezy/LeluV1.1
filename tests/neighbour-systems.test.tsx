import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import SolarSystem from "../src/app/scene/genesis/cosmos/SolarSystem";
import NeighbourSystems, { NEIGHBOUR_SYSTEMS } from "../src/app/scene/genesis/cosmos/NeighbourSystems";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";

const HOMES = [
  { x: 60, y: -5, z: -50 },
  { x: 0, y: 0, z: -25 },
  { x: 100, y: 10, z: -90 },
];

const dist = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function freshStore(): MotionStore {
  return new MotionStore({ storage: null, now: () => 1_700_000_000_000 });
}

test("NEIGHBOUR_SYSTEMS: three systems, well apart, scaled and tilted", () => {
  assert.equal(NEIGHBOUR_SYSTEMS.length, 3);
  assert.deepEqual(
    NEIGHBOUR_SYSTEMS.map((s) => s.id).sort(),
    ["solar-system-2", "solar-system-3", "solar-system-4"],
  );

  for (const system of NEIGHBOUR_SYSTEMS) {
    // within 400 units of the origin
    assert.ok(dist(system.home, { x: 0, y: 0, z: 0 }) <= 400, `${system.id} within 400 of origin`);
    // at least 120 from the existing homes
    for (const home of HOMES) {
      assert.ok(dist(system.home, home) >= 120, `${system.id} at least 120 from ${JSON.stringify(home)}`);
    }
    // scale between 0.3 and 1
    assert.ok(system.scale >= 0.3 && system.scale <= 1, `${system.id} scale ${system.scale}`);
    // tilt not zero
    assert.notEqual(system.tilt, 0, `${system.id} tilt is not 0`);
  }

  // at least 120 from each other
  for (let i = 0; i < NEIGHBOUR_SYSTEMS.length; i += 1) {
    for (let j = i + 1; j < NEIGHBOUR_SYSTEMS.length; j += 1) {
      const d = dist(NEIGHBOUR_SYSTEMS[i].home, NEIGHBOUR_SYSTEMS[j].home);
      assert.ok(d >= 120, `${NEIGHBOUR_SYSTEMS[i].id} vs ${NEIGHBOUR_SYSTEMS[j].id}: ${d}`);
    }
  }

  // tilts all different
  const tilts = new Set(NEIGHBOUR_SYSTEMS.map((s) => s.tilt));
  assert.equal(tilts.size, NEIGHBOUR_SYSTEMS.length, "tilts are all different");
});

test("each neighbour is a MotionBody holding a scaled, tilted, unlit SolarSystem", async () => {
  const store = freshStore();
  const clock = () => 1_700_000_000_000;
  const stage = await mount(<NeighbourSystems store={store} clock={clock} />);

  for (const system of NEIGHBOUR_SYSTEMS) {
    const state = store.engine.get(system.id);
    assert.ok(state, `${system.id} is registered in the store`);
    assert.ok(Math.abs(state.position.x - system.home.x) < 1e-6, `${system.id} home x`);
    assert.ok(Math.abs(state.position.y - system.home.y) < 1e-6, `${system.id} home y`);
    assert.ok(Math.abs(state.position.z - system.home.z) < 1e-6, `${system.id} home z`);

    // the scaled group and the tilted inner group exist under the body
    const scaled = stage.scene.getObjectByName(`system:${system.id}`) as THREE.Group | undefined;
    assert.ok(scaled, `system:${system.id} group exists`);
    assert.ok(Math.abs(scaled.scale.x - system.scale) < 1e-6, `${system.id} scale`);

    // the system's own planets are drawn inside it
    const earth = scaled.getObjectByName("planet:Earth") as THREE.Group | undefined;
    assert.ok(earth, `${system.id} draws its own Earth`);
  }

  // no point lights from the neighbours: light={false}
  let lights = 0;
  stage.scene.traverse((o) => {
    if ((o as THREE.PointLight).isPointLight) lights += 1;
  });
  assert.equal(lights, 0, "neighbour systems add no point lights");

  await stage.unmount();
});

test("a neighbour travels only by its own command, and its planets keep orbiting", async () => {
  const store = freshStore();
  let now = 1_700_000_000_000;
  const clock = () => now;
  const stage = await mount(<NeighbourSystems store={store} clock={clock} />);
  // MotionBody ticks the store from the real clock, so drive it by hand here.
  const advance = async (ms: number) => {
    now += ms;
    store.tick(Date.now() + ms);
    await stage.frames(2, 0.5);
  };

  const target = NEIGHBOUR_SYSTEMS[0];
  const other = NEIGHBOUR_SYSTEMS[1];

  const bodyGroup = (id: string) => {
    const scaled = stage.scene.getObjectByName(`system:${id}`) as THREE.Group;
    return scaled.parent as THREE.Group;
  };

  // The store's very first tick only records the time (lastTick was null) and
  // advances nothing, so prime it before commanding: the next tick then has a
  // gap to travel over.
  store.tick(Date.now());
  await stage.frames(1, 0.5);

  const before = bodyGroup(target.id).position.clone();
  const otherBefore = bodyGroup(other.id).position.clone();

  // move only the first neighbour
  const res = store.command(target.id, {
    mode: "cruise",
    destination: { x: 0, y: 0, z: 0 },
    speed: 20,
    acceleration: 10,
  });
  assert.ok(res.ok, `command accepted: ${res.reason}`);

  await advance(400);

  const moved = bodyGroup(target.id).position;
  assert.ok(moved.distanceTo(before) > 1e-3, "the commanded neighbour moved");
  const otherAfter = bodyGroup(other.id).position;
  assert.ok(otherAfter.distanceTo(otherBefore) < 1e-6, "the other neighbour stayed home");

  // its planets kept orbiting while it travelled
  const earth = stage.scene
    .getObjectByName(`system:${target.id}`)!
    .getObjectByName("planet:Earth") as THREE.Group;
  const p1 = earth.position.clone();
  now += 5000;
  await stage.frames(2, 0.5);
  assert.ok(earth.position.distanceTo(p1) > 1e-4, "Earth kept orbiting while travelling");

  await stage.unmount();
});

test("SolarSystem light={false} leaves out the point light, tilt rotates the whole system", async () => {
  const clock = () => 1_700_000_000_000;

  const lit = await mount(<SolarSystem clock={clock} />);
  let litLights = 0;
  lit.scene.traverse((o) => {
    if ((o as THREE.PointLight).isPointLight) litLights += 1;
  });
  assert.equal(litLights, 1, "the default system has its sun light");
  await lit.unmount();

  const dark = await mount(<SolarSystem clock={clock} light={false} tilt={0.5} />);
  let darkLights = 0;
  dark.scene.traverse((o) => {
    if ((o as THREE.PointLight).isPointLight) darkLights += 1;
  });
  assert.equal(darkLights, 0, "light={false} leaves out the point light");

  // the tilt is the x rotation of a group around everything
  const earth = dark.scene.getObjectByName("planet:Earth") as THREE.Group;
  assert.ok(earth, "Earth is drawn");
  let tilted: THREE.Object3D | null = earth.parent;
  let found = false;
  while (tilted) {
    if (Math.abs(tilted.rotation.x - 0.5) < 1e-9) found = true;
    tilted = tilted.parent;
  }
  assert.ok(found, "a group around the whole system is rotated by tilt on x");
  await dark.unmount();
});
