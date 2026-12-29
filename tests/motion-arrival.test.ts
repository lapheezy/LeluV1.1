import test from "node:test";
import assert from "node:assert/strict";
import { MotionEngine } from "../src/core/cosmos/motion/MotionEngine.ts";

const finiteVec = (v: { x: number; y: number; z: number }) => {
  assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z), `vec ${JSON.stringify(v)}`);
};

test("arriving at light speed rests in every later step", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  const dest = { x: 30, y: 0, z: 0 };
  assert.equal(e.command("a", { mode: "lightspeed", destination: dest, beta: 0.5 }).ok, true);
  e.step(1); // speed 150, distance 30 -> arrives
  let s = e.get("a")!;
  assert.equal(s.arrived, true);
  assert.equal(s.mode, "still");
  assert.deepEqual(s.position, dest);
  assert.deepEqual(s.velocity, { x: 0, y: 0, z: 0 });
  assert.equal(s.speed, 0);
  for (let i = 0; i < 5; i++) {
    e.step(0.1);
    s = e.get("a")!;
    assert.equal(s.mode, "still");
    assert.equal(s.arrived, true);
    assert.deepEqual(s.position, dest);
    assert.deepEqual(s.velocity, { x: 0, y: 0, z: 0 });
    assert.equal(s.speed, 0);
    finiteVec(s.position);
    finiteVec(s.velocity);
    assert.ok(Number.isFinite(s.speed));
  }
  const snap = JSON.parse(JSON.stringify(e.snapshot()));
  const e2 = new MotionEngine();
  assert.equal(e2.restore(snap).ok, true);
  assert.deepEqual(e2.get("a")!.position, dest);
});

test("a body sent to where it already is arrives with the first step", () => {
  for (const cmd of [
    { mode: "lightspeed" as const, destination: { x: 0, y: 0, z: 0 }, beta: 0.5 },
    { mode: "cruise" as const, destination: { x: 0, y: 0, z: 0 }, speed: 10, acceleration: 1 },
    { mode: "highspeed" as const, destination: { x: 0, y: 0, z: 0 }, speed: 10, acceleration: 1 },
  ]) {
    const e = new MotionEngine();
    e.add("a", { x: 0, y: 0, z: 0 });
    assert.equal(e.command("a", cmd).ok, true);
    e.step(0.1);
    const s = e.get("a")!;
    assert.equal(s.arrived, true, cmd.mode);
    assert.equal(s.mode, "still", cmd.mode);
    assert.deepEqual(s.position, { x: 0, y: 0, z: 0 });
    assert.deepEqual(s.velocity, { x: 0, y: 0, z: 0 });
    assert.equal(s.speed, 0);
  }
});

test("no position, velocity or speed is ever non-finite, in any mode, at any dt", () => {
  const modes: any[] = [
    { mode: "still" },
    { mode: "drift", direction: { x: 1, y: 2, z: 3 }, speed: 5 },
    { mode: "cruise", destination: { x: 40, y: 0, z: 0 }, speed: 10, acceleration: 2 },
    { mode: "highspeed", destination: { x: 40, y: 0, z: 0 }, speed: 10, acceleration: 2 },
    { mode: "lightspeed", destination: { x: 40, y: 0, z: 0 }, beta: 0.9 },
    { mode: "lightspeed", destination: { x: 0, y: 0, z: 0 }, beta: 0.9 },
    { mode: "cinematic", direction: { x: 0, y: 1, z: 0 }, multiplier: 2 },
  ];
  for (const cmd of modes) {
    for (const dt of [1e-6, 0.016, 0.1, 1, 10]) {
      const e = new MotionEngine();
      e.add("a", { x: 0, y: 0, z: 0 });
      assert.equal(e.command("a", cmd).ok, true);
      for (let i = 0; i < 4; i++) {
        e.step(dt);
        const s = e.get("a")!;
        finiteVec(s.position);
        finiteVec(s.velocity);
        assert.ok(Number.isFinite(s.speed), `${cmd.mode} dt=${dt} speed=${s.speed}`);
        const snap = JSON.parse(JSON.stringify(e.snapshot()));
        const e2 = new MotionEngine();
        assert.equal(e2.restore(snap).ok, true, `${cmd.mode} dt=${dt} step=${i}`);
      }
    }
  }
});
