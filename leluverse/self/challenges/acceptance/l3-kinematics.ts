import assert from "node:assert/strict";
import { test } from "node:test";
import { brakingDistance, lightSpeed, orbitPosition, SIM_C, stepSpeed, travelTime, type Orbit } from "../src/core/cosmos/motion/kinematics.ts";

const near = (a: number, b: number, e = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} expected ${b}, got ${a}`);
const O: Orbit = { semiMajor: 10, eccentricity: 0, inclination: 0, node: 0, periapsis: 0, period: 40, phase: 0 };
const len = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

test("speed moves towards its target and never passes it", () => {
  near(stepSpeed(0, 10, 2, 1), 2);
  near(stepSpeed(9.5, 10, 2, 1), 10);
  near(stepSpeed(10, 0, 4, 1), 6);
  near(stepSpeed(1, 0, 4, 1), 0);
  near(stepSpeed(5, 5, 4, 1), 5);
  near(brakingDistance(10, 5), 10);
  near(brakingDistance(0, 5), 0);
});
test("a circular orbit: starts on +x, moves towards +z, comes back", () => {
  const at = (t: number) => orbitPosition(O, t);
  near(at(0).x, 10); near(at(0).z, 0); near(at(0).y, 0);
  near(at(10).x, 0); near(at(10).z, 10);
  near(at(20).x, -10);
  near(at(40).x, 10);
  near(at(-30).z, 10, 1e-6, "negative time:");
  near(at(40 * 1e6 + 10).z, 10, 1e-3, "a very long time:");
  near(orbitPosition({ ...O, phase: 0.25 }, 0).z, 10, 1e-6, "phase 0.25:");
});
test("an ellipse has the right periapsis and apoapsis and obeys Kepler's equation", () => {
  for (const e of [0.1, 0.5, 0.9, 0.95]) {
    const o = { ...O, eccentricity: e };
    near(orbitPosition(o, 0).x, 10 * (1 - e), 1e-6, `periapsis, e=${e}:`);
    near(orbitPosition(o, 20).x, -10 * (1 + e), 1e-6, `apoapsis, e=${e}:`);
    for (let t = 0; t < 40; t += 1.7) {
      const p = orbitPosition(o, t);
      const cosE = p.x / 10 + e;
      const sinE = p.z / (10 * Math.sqrt(1 - e * e));
      near(cosE * cosE + sinE * sinE, 1, 1e-6, `on the ellipse, e=${e}, t=${t}:`);
      const M = Math.atan2(sinE, cosE) - e * sinE;
      const want = (2 * Math.PI * t) / 40;
      near(Math.cos(M), Math.cos(want), 1e-6, `Kepler's equation, e=${e}, t=${t}:`);
      near(Math.sin(M), Math.sin(want), 1e-6, `Kepler's equation, e=${e}, t=${t}:`);
    }
  }
});
test("inclination, node and periapsis turn the orbit without changing its shape", () => {
  const tilted = { ...O, inclination: Math.PI / 2 };
  near(Math.abs(orbitPosition(tilted, 10).y), 10, 1e-6, "tilted a quarter turn, y at a quarter period:");
  near(orbitPosition(tilted, 10).z, 0, 1e-6);
  near(orbitPosition(tilted, 0).x, 10, 1e-6, "the x axis stays where it is under inclination:");
  const all = { ...O, eccentricity: 0.4, inclination: 0.5, node: 1.1, periapsis: 0.7 };
  for (let t = 0; t < 40; t += 3) near(len(orbitPosition(all, t)), len(orbitPosition({ ...O, eccentricity: 0.4 }, t)), 1e-6, `distance to the focus at t=${t}:`);
  near(orbitPosition({ ...O, periapsis: Math.PI / 2 }, 0).z, 10, 1e-6, "periapsis turned a quarter:");
  near(Math.abs(orbitPosition({ ...O, node: Math.PI / 2 }, 0).z), 10, 1e-6, "node turned a quarter:");
});
test("light speed keeps its limit", () => {
  assert.equal(SIM_C, 300);
  near(lightSpeed(0.6).speed, 180); near(lightSpeed(0.6).gamma, 1.25); near(lightSpeed(0).gamma, 1);
  for (const b of [1, 1.5, -0.1, NaN, Infinity]) assert.throws(() => lightSpeed(b), RangeError, `beta ${b}`);
  near(travelTime(600, 300), 2);
  assert.equal(travelTime(5, 0), Infinity);
});
// Added in review: a first solution turned the node before it tilted, which only shows when both are set.
test("the orbit is tilted first and turned by its node afterwards", () => {
  const both = { ...O, inclination: Math.PI / 2, node: Math.PI / 2 };
  near(orbitPosition(both, 0).y, 0, 1e-6, "with inclination and node both a quarter turn, y at t = 0 (on the line of nodes):");
  near(Math.abs(orbitPosition(both, 10).y), 10, 1e-6, "and |y| a quarter period later:");
});
test("periapsis is turned within the plane of the orbit, before the tilt", () => {
  const p = orbitPosition({ ...O, eccentricity: 0.4, inclination: Math.PI / 2, periapsis: Math.PI / 2 }, 0);
  near(Math.abs(p.y), 6, 1e-6, "an upright orbit with its periapsis a quarter turn on has |y| = a(1-e) at t = 0;");
});
