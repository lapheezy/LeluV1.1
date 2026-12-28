import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import SolarSystem, { PLANET_ORBITS } from "../src/app/scene/genesis/cosmos/SolarSystem";
import { orbitPosition } from "../src/core/cosmos/motion/kinematics";

const NAMES = [
  "Mercury",
  "Venus",
  "Earth",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
];

const ECCENTRICITY: Record<string, number> = {
  Mercury: 0.206,
  Venus: 0.007,
  Earth: 0.017,
  Mars: 0.093,
  Jupiter: 0.049,
  Saturn: 0.057,
  Uranus: 0.046,
  Neptune: 0.01,
};

const INCLINATION_DEG: Record<string, number> = {
  Mercury: 7,
  Venus: 3.4,
  Earth: 0,
  Mars: 1.85,
  Jupiter: 1.3,
  Saturn: 2.49,
  Uranus: 0.77,
  Neptune: 1.77,
};

const ORBIT_RADIUS: Record<string, number> = {
  Mercury: 5.5,
  Venus: 8,
  Earth: 11,
  Mars: 14,
  Jupiter: 20,
  Saturn: 27,
  Uranus: 33,
  Neptune: 38,
};

const ORBIT_SPEED: Record<string, number> = {
  Mercury: 4.15,
  Venus: 1.62,
  Earth: 1.0,
  Mars: 0.53,
  Jupiter: 0.084,
  Saturn: 0.034,
  Uranus: 0.012,
  Neptune: 0.006,
};

function planetGroup(scene: THREE.Scene, name: string): THREE.Group {
  const group = scene.getObjectByName(`planet:${name}`) as THREE.Group | undefined;
  assert.ok(group, `planet:${name} group exists`);
  return group;
}

function orbitLine(scene: THREE.Scene, name: string): THREE.LineLoop {
  const line = scene.getObjectByName(`orbit:${name}`) as THREE.LineLoop | undefined;
  assert.ok(line, `orbit:${name} line exists`);
  return line;
}

/** Undo node, inclination and periapsis, then check the point is on the ellipse. */
function assertOnEllipse(
  orbit: { semiMajor: number; eccentricity: number; inclination: number; node: number; periapsis: number },
  p: { x: number; y: number; z: number },
  label: string,
) {
  const rotY = (v: { x: number; y: number; z: number }, theta: number) => {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return { x: v.x * c - v.z * s, y: v.y, z: v.x * s + v.z * c };
  };
  const rotX = (v: { x: number; y: number; z: number }, phi: number) => {
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
  };
  let v = rotY(p, -orbit.node);
  v = rotX(v, -orbit.inclination);
  v = rotY(v, -orbit.periapsis);
  const r = Math.hypot(v.x, v.z);
  const nu = Math.atan2(v.z, v.x);
  const a = orbit.semiMajor;
  const e = orbit.eccentricity;
  const expected = (a * (1 - e * e)) / (1 + e * Math.cos(nu));
  assert.ok(
    Math.abs(r - expected) < 1e-3 * a,
    `${label}: r=${r} expected ${expected} on the ellipse`,
  );
}

test("PLANET_ORBITS has one real orbit for each of the eight planets", () => {
  assert.deepEqual(Object.keys(PLANET_ORBITS).sort(), [...NAMES].sort());
  for (const name of NAMES) {
    const orbit = PLANET_ORBITS[name];
    assert.ok(orbit, `${name} orbit exists`);
    assert.equal(orbit.semiMajor, ORBIT_RADIUS[name], `${name} semiMajor`);
    assert.ok(
      Math.abs(orbit.eccentricity - ECCENTRICITY[name]) < 1e-9,
      `${name} eccentricity`,
    );
    assert.ok(
      Math.abs(orbit.inclination - (INCLINATION_DEG[name] * Math.PI) / 180) < 1e-9,
      `${name} inclination`,
    );
    const period = (2 * Math.PI) / (ORBIT_SPEED[name] * 0.3);
    assert.ok(Math.abs(orbit.period - period) < 1e-9, `${name} period`);
  }
  // Every planet has its own phase, node and periapsis.
  const phases = new Set(NAMES.map((n) => PLANET_ORBITS[n].phase));
  const nodes = new Set(NAMES.map((n) => PLANET_ORBITS[n].node));
  const peris = new Set(NAMES.map((n) => PLANET_ORBITS[n].periapsis));
  assert.equal(phases.size, NAMES.length);
  assert.equal(nodes.size, NAMES.length);
  assert.equal(peris.size, NAMES.length);
});

test("each planet sits at orbitPosition(orbit, clock() / 1000)", async () => {
  const clock = () => 1_700_000_000_000;
  const stage = await mount(<SolarSystem clock={clock} />);
  for (const name of NAMES) {
    const group = planetGroup(stage.scene, name);
    const expected = orbitPosition(PLANET_ORBITS[name], clock() / 1000);
    assert.ok(Math.abs(group.position.x - expected.x) < 1e-6, `${name} x`);
    assert.ok(Math.abs(group.position.y - expected.y) < 1e-6, `${name} y`);
    assert.ok(Math.abs(group.position.z - expected.z) < 1e-6, `${name} z`);
  }
  await stage.unmount();
});

test("planets move with the clock, and a reload puts them back in the same place", async () => {
  let now = 1_700_000_000_000;
  const clock = () => now;
  const stage = await mount(<SolarSystem clock={clock} />);
  const before = planetGroup(stage.scene, "Mercury").position.clone();

  now += 60_000;
  await stage.frames(1);
  const moved = planetGroup(stage.scene, "Mercury").position.clone();
  assert.ok(moved.distanceTo(before) > 1e-3, "Mercury moved with the clock");
  const expected = orbitPosition(PLANET_ORBITS.Mercury, now / 1000);
  assert.ok(Math.abs(moved.x - expected.x) < 1e-6);
  assert.ok(Math.abs(moved.z - expected.z) < 1e-6);
  await stage.unmount();

  // A fresh mount at the same time lands in exactly the same place.
  const reloaded = await mount(<SolarSystem clock={clock} />);
  const again = planetGroup(reloaded.scene, "Mercury").position;
  assert.ok(Math.abs(again.x - moved.x) < 1e-6);
  assert.ok(Math.abs(again.y - moved.y) < 1e-6);
  assert.ok(Math.abs(again.z - moved.z) < 1e-6);
  await reloaded.unmount();
});

test("the drawn orbit line is the true ellipse and the planet is on it", async () => {
  const clock = () => 1_700_000_000_000;
  const stage = await mount(<SolarSystem clock={clock} />);
  for (const name of NAMES) {
    const orbit = PLANET_ORBITS[name];
    const line = orbitLine(stage.scene, name);
    const position = line.geometry.getAttribute("position");
    assert.ok(position.count > 64, `${name} line has enough points`);
    for (let i = 0; i < position.count; i += 1) {
      assertOnEllipse(
        orbit,
        { x: position.getX(i), y: position.getY(i), z: position.getZ(i) },
        `${name} line point ${i}`,
      );
    }
    const group = planetGroup(stage.scene, name);
    assertOnEllipse(
      orbit,
      { x: group.position.x, y: group.position.y, z: group.position.z },
      `${name} planet`,
    );
  }
  await stage.unmount();
});

test("the orbit line is built once and not rebuilt every frame", async () => {
  const clock = () => 1_700_000_000_000;
  const stage = await mount(<SolarSystem clock={clock} />);
  const line = orbitLine(stage.scene, "Earth");
  const geometry = line.geometry;
  const uuid = geometry.uuid;
  const count = geometry.getAttribute("position").count;
  await stage.frames(5, 0.1);
  const after = orbitLine(stage.scene, "Earth");
  assert.equal(after.geometry.uuid, uuid, "same geometry object after frames");
  assert.equal(after.geometry.getAttribute("position").count, count);
  await stage.unmount();
});

test("the Moon still circles the Earth", async () => {
  let now = 1_700_000_000_000;
  const clock = () => now;
  const stage = await mount(<SolarSystem clock={clock} />);
  const earth = planetGroup(stage.scene, "Earth");
  const moon = earth.getObjectByName("planet:Earth-moon") as THREE.Group | undefined;
  assert.ok(moon, "the Moon is a child of the Earth group");
  const r = Math.hypot(moon.position.x, moon.position.z);
  assert.ok(Math.abs(r - 0.6) < 1e-6, `moon radius ${r}`);
  const first = moon.position.clone();
  // advance clock by 0.5 seconds
  now += 500;
  await stage.frames(1, 0.5);
  assert.ok(moon.position.distanceTo(first) > 1e-3, "the Moon moved");
  const r2 = Math.hypot(moon.position.x, moon.position.z);
  assert.ok(Math.abs(r2 - 0.6) < 1e-6, "the Moon stays on its circle");
  await stage.unmount();
});
