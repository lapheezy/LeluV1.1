import test from "node:test";
import assert from "node:assert/strict";
import { MotionEngine } from "../src/core/cosmos/motion/MotionEngine.ts";
import { motionStore } from "../src/core/cosmos/motion/MotionStore.ts";
import { orbitPosition } from "../src/core/cosmos/motion/kinematics.ts";
import type { Orbit } from "../src/core/cosmos/motion/kinematics.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);

const orbit: Orbit = { semiMajor: 10, eccentricity: 0.2, inclination: 0.3, node: 0.4, periapsis: 0.5, period: 20, phase: 0 };

test("a new body has no spin and angle 0", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  const s = e.get("a")!;
  assert.deepEqual(s.spin, { axis: { x: 0, y: 1, z: 0 }, rate: 0 });
  assert.equal(s.angle, 0);
});

test("setSpin stores a unit axis and refuses bad input", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  const r = e.setSpin("a", { axis: { x: 0, y: 2, z: 0 }, rate: 1 });
  assert.equal(r.ok, true);
  const s = e.get("a")!;
  near(s.spin.axis.y, 1);
  near(s.spin.axis.x, 0);
  assert.equal(s.spin.rate, 1);
  assert.equal(e.setSpin("nope", { axis: { x: 0, y: 1, z: 0 }, rate: 1 }).ok, false);
  assert.equal(e.setSpin("a", { axis: { x: 0, y: 0, z: 0 }, rate: 1 }).ok, false);
  assert.equal(e.setSpin("a", { axis: { x: NaN, y: 1, z: 0 }, rate: 1 }).ok, false);
  assert.equal(e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: NaN }).ok, false);
  assert.equal(e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: Infinity }).ok, false);
  // unchanged after refusals
  assert.equal(e.get("a")!.spin.rate, 1);
});

test("a body turns in every mode, also while still, but not while paused", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 1 });
  e.step(1);
  near(e.get("a")!.angle, 1);
  // still mode keeps turning
  e.step(1);
  near(e.get("a")!.angle, 2);
  // cruise mode turns too
  e.command("a", { mode: "cruise", destination: { x: 100, y: 0, z: 0 }, speed: 1, acceleration: 1 });
  e.step(1);
  near(e.get("a")!.angle, 3);
  // drift turns too
  e.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 1 });
  e.step(1);
  near(e.get("a")!.angle, 4);
  // paused: no turn
  e.pause("a");
  e.step(1);
  near(e.get("a")!.angle, 4);
  e.resume("a");
  e.step(1);
  near(e.get("a")!.angle, 5);
});

test("angle stays in [0, 2*PI)", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 10 });
  e.step(1);
  const a = e.get("a")!.angle;
  assert.ok(a >= 0 && a < Math.PI * 2, `angle ${a}`);
  near(a, 10 - Math.PI * 2);
  // negative rate wraps into range too
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: -1 });
  e.step(1);
  const b = e.get("a")!.angle;
  assert.ok(b >= 0 && b < Math.PI * 2, `angle ${b}`);
});

test("entry is validated", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  assert.equal(e.command("a", { mode: "orbit", orbit, entry: -1 }).ok, false);
  assert.equal(e.command("a", { mode: "orbit", orbit, entry: NaN }).ok, false);
  assert.equal(e.command("a", { mode: "orbit", orbit, entry: Infinity }).ok, false);
  assert.equal(e.command("a", { mode: "orbit", orbit, entry: 0 }).ok, true);
  assert.equal(e.get("a")!.glide, undefined);
});

test("glide eases from the old position onto the orbit, then is exactly the orbit", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "orbit", orbit, entry: 2 });
  const s0 = e.get("a")!;
  assert.ok(s0.glide);
  assert.deepEqual(s0.glide!.from, { x: 0, y: 0, z: 0 });
  assert.equal(s0.glide!.since, 0);

  // at s = 0.5, k = 0.5*0.5*(3-1) = 0.5
  e.step(1);
  const s1 = e.get("a")!;
  const p1 = orbitPosition(orbit, 1);
  near(s1.position.x, 0 + p1.x * 0.5);
  near(s1.position.y, 0 + p1.y * 0.5);
  near(s1.position.z, 0 + p1.z * 0.5);
  assert.ok(s1.glide);

  // velocity is the real derivative of the glided position
  const h = 1e-4;
  const kAt = (t: number) => {
    const s = t / 2;
    return s * s * (3 - 2 * s);
  };
  const gAt = (t: number) => {
    const p = orbitPosition(orbit, t);
    const k = kAt(t);
    return { x: p.x * k, y: p.y * k, z: p.z * k };
  };
  const g1 = gAt(1 + h);
  const g0 = gAt(1 - h);
  near(s1.velocity.x, (g1.x - g0.x) / (2 * h), 1e-3);
  near(s1.velocity.y, (g1.y - g0.y) / (2 * h), 1e-3);
  near(s1.velocity.z, (g1.z - g0.z) / (2 * h), 1e-3);

  // after entry the position is exactly the orbit and glide is gone
  e.step(1);
  const s2 = e.get("a")!;
  const p2 = orbitPosition(orbit, 2);
  near(s2.position.x, p2.x);
  near(s2.position.y, p2.y);
  near(s2.position.z, p2.z);
  assert.equal(s2.glide, undefined);
});

test("another command removes the glide", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "orbit", orbit, entry: 2 });
  assert.ok(e.get("a")!.glide);
  e.command("a", { mode: "still" });
  assert.equal(e.get("a")!.glide, undefined);
});

test("cloneState copies spin and glide", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 2 });
  e.command("a", { mode: "orbit", orbit, entry: 5 });
  const s = e.get("a")!;
  assert.equal(s.spin.rate, 2);
  assert.ok(s.glide);
  s.spin.axis.y = 99;
  s.glide!.from.x = 99;
  const t = e.get("a")!;
  assert.equal(t.spin.axis.y, 1);
  assert.equal(t.glide!.from.x, 0);
});

test("restore accepts old snapshots without spin and angle, and refuses broken ones", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  const snap = JSON.parse(JSON.stringify(e.snapshot()));
  delete snap.bodies[0].spin;
  delete snap.bodies[0].angle;
  const e2 = new MotionEngine();
  const r = e2.restore(snap);
  assert.equal(r.ok, true);
  const s = e2.get("a")!;
  assert.deepEqual(s.spin, { axis: { x: 0, y: 1, z: 0 }, rate: 0 });
  assert.equal(s.angle, 0);

  const broken = (mutate: (b: any) => void) => {
    const copy = JSON.parse(JSON.stringify(e.snapshot()));
    mutate(copy.bodies[0]);
    const eng = new MotionEngine();
    return eng.restore(copy).ok;
  };
  assert.equal(broken((b) => { b.spin = { axis: { x: 0, y: 0, z: 0 }, rate: 1 }; }), false);
  assert.equal(broken((b) => { b.spin = { axis: { x: 0, y: 1, z: 0 }, rate: NaN }; }), false);
  assert.equal(broken((b) => { b.spin = null; }), false);
  assert.equal(broken((b) => { b.angle = NaN; }), false);
  assert.equal(broken((b) => { b.angle = -1; }), false);
  assert.equal(broken((b) => { b.angle = Math.PI * 2; }), false);
  assert.equal(broken((b) => { b.glide = { from: null, since: 0 }; }), false);
  assert.equal(broken((b) => { b.glide = { from: { x: 0, y: 0, z: 0 }, since: NaN }; }), false);
  assert.equal(broken((b) => { b.glide = "nope"; }), false);
});

test("a snapshot in the middle of a glide goes on the same", () => {
  const e = new MotionEngine();
  e.add("a", { x: 0, y: 0, z: 0 });
  e.command("a", { mode: "orbit", orbit, entry: 4 });
  e.step(1);
  const snap = JSON.parse(JSON.stringify(e.snapshot()));
  const e2 = new MotionEngine();
  assert.equal(e2.restore(snap).ok, true);
  for (let i = 0; i < 10; i++) {
    e.step(0.5);
    e2.step(0.5);
  }
  assert.deepEqual(e2.get("a"), e.get("a"));
});

test("the store saves a spin", () => {
  const store = motionStore();
  store.body("a", { x: 0, y: 0, z: 0 });
  const r = store.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 3 });
  assert.equal(r.ok, true);
  assert.equal(store.engine.get("a")!.spin.rate, 3);
  assert.equal(store.setSpin("nope", { axis: { x: 0, y: 1, z: 0 }, rate: 1 }).ok, false);
});
