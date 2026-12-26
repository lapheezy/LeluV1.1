import test from "node:test";
import assert from "node:assert/strict";
import { MotionEngine } from "../src/core/cosmos/motion/MotionEngine.ts";
import { orbitPosition, lightSpeed, SIM_C } from "../src/core/cosmos/motion/kinematics.ts";
import type { Orbit } from "../src/core/cosmos/motion/kinematics.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);

test("add, get, list and copies", () => {
  const e = new MotionEngine();
  e.add("a", { x: 1, y: 2, z: 3 });
  e.add("a", { x: 9, y: 9, z: 9 });
  const s = e.get("a")!;
  assert.deepEqual(s.position, { x: 1, y: 2, z: 3 });
  s.position.x = 100;
  assert.equal(e.get("a")!.position.x, 1);
  const l = e.list();
  assert.equal(l.length, 1);
  l[0].position.y = 100;
  assert.equal(e.get("a")!.position.y, 2);
  e.remove("a");
  assert.equal(e.get("a"), undefined);
});

test("cruise arrives exactly for any dt", () => {
  for (const dt of [0.001, 0.01, 0.1, 1, 5]) {
    const e = new MotionEngine();
    e.add("a", { x: 0, y: 0, z: 0 });
    const r = e.command("a", { mode: "cruise", destination: { x: 10, y: 0, z: 0 }, speed: 5, acceleration: 2 });
    assert.equal(r.ok, true);
    for (let i = 0; i < 10000; i++) {
      e.step(dt);
      const s = e.get("a")!;
      assert.ok(s.position.x <= 10 + 1e-9, "must not pass destination");
      if (s.arrived) break;
    }
    const s = e.get("a")!;
    assert.equal(s.arrived, true);
    assert.equal(s.mode, "still");
    assert.equal(s.speed, 0);
    near(s.position.x, 10);
  }
});

test("drift moves at constant speed at once", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "drift", direction: { x: 0, y: 1, z: 0 }, speed: 4 });
  e.step(2);
  const s = e.get("a")!;
  near(s.position.y, 8);
  near(s.speed, 4);
  near(s.velocity.y, 4);
});

test("orbit is exact around home or centre and speed is real", () => {
  const orbit: Orbit = { semiMajor: 10, eccentricity: 0.2, inclination: 0.3, node: 0.4, periapsis: 0.5, period: 20, phase: 0 };
  const e = new MotionEngine();
  e.add("a", { x: 1, y: 2, z: 3 });
  e.command("a", { mode: "orbit", orbit });
  e.step(3);
  const s = e.get("a")!;
  const p = orbitPosition(orbit, 3);
  near(s.position.x, 1 + p.x);
  near(s.position.y, 2 + p.y);
  near(s.position.z, 3 + p.z);
  // speed matches finite difference of position
  const h = 1e-4;
  const p1 = orbitPosition(orbit, 3 + h);
  const p0 = orbitPosition(orbit, 3 - h);
  const vx = (p1.x - p0.x) / (2 * h);
  const vy = (p1.y - p0.y) / (2 * h);
  const vz = (p1.z - p0.z) / (2 * h);
  near(s.speed, Math.hypot(vx, vy, vz), 1e-3);
  near(s.velocity.x, vx, 1e-3);

  const e2 = new MotionEngine();
  e2.add("b", { x: 0, y: 0, z: 0 });
  e2.command("b", { mode: "orbit", orbit, center: { x: 5, y: 0, z: 0 } });
  e2.step(3);
  const s2 = e2.get("b")!;
  near(s2.position.x, 5 + p.x);
});

test("lightspeed and cinematic", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "lightspeed", destination: { x: 1000, y: 0, z: 0 }, beta: 0.5 });
  e.step(1);
  const s = e.get("a")!;
  near(s.speed, lightSpeed(0.5).speed);
  near(s.position.x, lightSpeed(0.5).speed);
  e.step(100);
  const s2 = e.get("a")!;
  assert.equal(s2.arrived, true);
  near(s2.position.x, 1000);
  assert.equal(s2.speed, 0);

  const e2 = new MotionEngine();
  e2.add("c", { x: 0, y: 0, z: 0 });
  e2.command("c", { mode: "cinematic", direction: { x: 1, y: 0, z: 0 }, multiplier: 2 });
  e2.step(1);
  const sc = e2.get("c")!;
  assert.equal(sc.physical, false);
  near(sc.speed, SIM_C * 2);
  near(sc.position.x, SIM_C * 2);
});

test("pause and timeScale affect only one body", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.add("b", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 1 });
  e.command("b", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 1 });
  e.pause("a");
  e.setTimeScale("b", 2);
  e.step(1);
  near(e.get("a")!.position.x, 0);
  near(e.get("a")!.elapsed, 0);
  near(e.get("b")!.position.x, 2);
  e.resume("a");
  e.step(1);
  near(e.get("a")!.position.x, 1);
});

test("bad commands are refused and change nothing", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  const before = JSON.stringify(e.get("a"));
  const bad: any[] = [
    { mode: "cruise", destination: { x: 1, y: 0, z: 0 }, speed: 1 },
    { mode: "cruise", destination: { x: 1, y: 0, z: 0 }, acceleration: 1 },
    { mode: "cruise", speed: 1, acceleration: 1 },
    { mode: "drift", direction: { x: 0, y: 0, z: 0 }, speed: 1 },
    { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: -1 },
    { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: NaN },
    { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: Infinity },
    { mode: "cruise", destination: { x: 1, y: 0, z: 0 }, speed: 1, acceleration: 0 },
    { mode: "lightspeed", destination: { x: 1, y: 0, z: 0 }, beta: 1 },
    { mode: "lightspeed", destination: { x: 1, y: 0, z: 0 }, beta: -0.1 },
    { mode: "orbit", orbit: { semiMajor: 1, eccentricity: 0.96, inclination: 0, node: 0, periapsis: 0, period: 1, phase: 0 } },
    { mode: "orbit", orbit: { semiMajor: 1, eccentricity: 0, inclination: 0, node: 0, periapsis: 0, period: 0, phase: 0 } },
    { mode: "orbit", orbit: { semiMajor: 0, eccentricity: 0, inclination: 0, node: 0, periapsis: 0, period: 1, phase: 0 } },
    { mode: "cinematic", direction: { x: 1, y: 0, z: 0 }, multiplier: 1001 },
    { mode: "cinematic", direction: { x: 1, y: 0, z: 0 }, multiplier: -1 },
  ];
  for (const cmd of bad) {
    const r = e.command("a", cmd);
    assert.equal(r.ok, false, JSON.stringify(cmd));
    assert.equal(JSON.stringify(e.get("a")), before);
  }
  assert.equal(e.command("nope", { mode: "still" }).ok, false);
  assert.equal(e.pause("nope").ok, false);
  assert.equal(e.resume("nope").ok, false);
  assert.equal(e.setTimeScale("nope", 1).ok, false);
  assert.equal(e.setTimeScale("a", 101).ok, false);
  assert.equal(e.setTimeScale("a", -1).ok, false);
  assert.equal(e.setTimeScale("a", NaN).ok, false);
  assert.equal(e.get("a")!.timeScale, 1);
});

test("snapshot and restore continue identically", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.add("b", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "cruise", destination: { x: 50, y: 0, z: 0 }, speed: 10, acceleration: 3 });
  e.command("b", { mode: "drift", direction: { x: 0, y: 1, z: 0 }, speed: 2 });
  e.step(1.5);
  const snap = JSON.parse(JSON.stringify(e.snapshot()));
  const e2 = new MotionEngine();
  const r = e2.restore(snap);
  assert.equal(r.ok, true);
  for (let i = 0; i < 20; i++) {
    e.step(0.25);
    e2.step(0.25);
  }
  assert.deepEqual(e2.get("a"), e.get("a"));
  assert.deepEqual(e2.get("b"), e.get("b"));
  assert.equal(e2.restore({ version: 1, bodies: "nope" } as any).ok, false);
  assert.equal(e2.restore({ version: 2, bodies: [] } as any).ok, false);
  assert.equal(e2.restore({ version: 1, bodies: [{ id: "x" }] } as any).ok, false);
  // failed restore changed nothing
  assert.deepEqual(e2.get("a"), e.get("a"));
});

test("changing mode starts from present position and speed", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 5 });
  e.step(1);
  e.command("a", { mode: "cruise", destination: { x: 100, y: 0, z: 0 }, speed: 10, acceleration: 1 });
  const s = e.get("a")!;
  near(s.position.x, 5);
  near(s.speed, 5);
  e.step(1);
  assert.ok(e.get("a")!.speed > 5);
});
