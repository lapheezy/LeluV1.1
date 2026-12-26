import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionEngine, type MotionSnapshot } from "../src/core/cosmos/motion/MotionEngine.ts";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore.ts";
import { orbitPosition } from "../src/core/cosmos/motion/kinematics.ts";

const HOME = { x: 60, y: -5, z: -50 };
const ORBIT = { semiMajor: 20, eccentricity: 0.2, inclination: 0.4, node: 0.3, periapsis: 0.1, period: 30, phase: 0.5 };
const made = () => { const e = new MotionEngine(); e.add("a", HOME); return e; };
const gap = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const run = (e: MotionEngine, seconds: number, dt = 1 / 60) => { for (let i = 0; i < Math.round(seconds / dt); i += 1) e.step(dt); };

test("a body turns on its axis in every mode, by its own rate", () => {
  const e = made();
  assert.deepEqual(e.get("a")!.spin, { axis: { x: 0, y: 1, z: 0 }, rate: 0 });
  assert.equal(e.get("a")!.angle, 0);
  assert.equal(e.setSpin("a", { axis: { x: 0, y: 3, z: 4 }, rate: 0.5 }).ok, true);
  assert.ok(gap(e.get("a")!.spin.axis, { x: 0, y: 0.6, z: 0.8 }) < 1e-9, "the axis has length 1");
  run(e, 4);
  assert.ok(Math.abs(e.get("a")!.angle - 2) < 1e-6, "still, and turning");
  e.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 3 });
  run(e, 2);
  assert.ok(Math.abs(e.get("a")!.angle - 3) < 1e-6, "drifting, and turning");
  assert.ok(Math.abs(e.get("a")!.position.x - 66) < 1e-6, "turning does not disturb the way");
  e.pause("a"); run(e, 2);
  assert.ok(Math.abs(e.get("a")!.angle - 3) < 1e-6, "paused");
  e.resume("a"); e.setTimeScale("a", 2); run(e, 1);
  assert.ok(Math.abs(e.get("a")!.angle - 4) < 1e-6, "time scale");
});

test("the angle stays within one turn, both ways round", () => {
  const e = made();
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 7 });
  for (let i = 0; i < 500; i += 1) { e.step(0.1); const a = e.get("a")!.angle; assert.ok(a >= 0 && a < Math.PI * 2, String(a)); }
  e.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: -7 });
  for (let i = 0; i < 500; i += 1) { e.step(0.1); const a = e.get("a")!.angle; assert.ok(a >= 0 && a < Math.PI * 2, String(a)); }
});

test("a bad spin is refused and changes nothing", () => {
  const e = made();
  for (const spin of [{ axis: { x: 0, y: 0, z: 0 }, rate: 1 }, { axis: { x: NaN, y: 1, z: 0 }, rate: 1 }, { axis: { x: 0, y: 1, z: 0 }, rate: Infinity }]) {
    const r = e.setSpin("a", spin); assert.equal(r.ok, false); assert.ok(r.reason);
  }
  assert.equal(e.setSpin("nobody", { axis: { x: 0, y: 1, z: 0 }, rate: 1 }).ok, false);
  assert.equal(e.get("a")!.spin.rate, 0);
});

test("a body glides onto its orbit without a jump", () => {
  const e = made();
  e.command("a", { mode: "drift", direction: { x: 0, y: 1, z: 0 }, speed: 2 });
  run(e, 5);
  assert.equal(e.command("a", { mode: "orbit", orbit: ORBIT, entry: 3 }).ok, true);
  let last = e.get("a")!.position;
  for (let i = 0; i < 600; i += 1) {
    e.step(1 / 60);
    const s = e.get("a")!;
    assert.ok(gap(s.position, last) < 0.45, `step ${i} jumped ${gap(s.position, last)}`);
    assert.ok(Math.abs(s.speed * (1 / 60) - gap(s.position, last)) < 0.02, `the speed at step ${i} is the real one`);
    last = s.position;
    if (i > 181) { const o = orbitPosition(ORBIT, s.elapsed); assert.ok(gap(s.position, { x: HOME.x + o.x, y: HOME.y + o.y, z: HOME.z + o.z }) < 1e-9, "on the orbit"); assert.equal(s.glide, undefined); }
  }
});

test("without entry an orbit is what it was; a bad entry is refused; another command ends the glide", () => {
  const e = made();
  for (const entry of [-1, NaN, Infinity]) assert.equal(e.command("a", { mode: "orbit", orbit: ORBIT, entry }).ok, false);
  e.command("a", { mode: "orbit", orbit: ORBIT }); e.step(0.5);
  const o = orbitPosition(ORBIT, 0.5);
  assert.ok(gap(e.get("a")!.position, { x: HOME.x + o.x, y: HOME.y + o.y, z: HOME.z + o.z }) < 1e-9);
  const f = made();
  f.command("a", { mode: "orbit", orbit: ORBIT, entry: 3 }); f.step(1);
  assert.ok(f.get("a")!.glide);
  f.command("a", { mode: "still" });
  assert.equal(f.get("a")!.glide, undefined);
});

test("a snapshot in the middle of a glide goes on the same; older snapshots still load; broken ones do not", () => {
  const e = made();
  e.setSpin("a", { axis: { x: 1, y: 1, z: 0 }, rate: 1.3 });
  e.command("a", { mode: "orbit", orbit: ORBIT, entry: 3 }); run(e, 1);
  const saved = JSON.parse(JSON.stringify(e.snapshot())) as MotionSnapshot;
  const f = new MotionEngine();
  assert.equal(f.restore(saved).ok, true);
  run(e, 5); run(f, 5);
  assert.deepEqual(f.get("a"), e.get("a"));
  const old = JSON.parse(JSON.stringify(made().snapshot())) as { version: number; bodies: Record<string, unknown>[] };
  delete old.bodies[0].spin; delete old.bodies[0].angle;
  const g = new MotionEngine();
  assert.equal(g.restore(old as unknown as MotionSnapshot).ok, true);
  assert.deepEqual([g.get("a")!.spin, g.get("a")!.angle], [{ axis: { x: 0, y: 1, z: 0 }, rate: 0 }, 0]);
  for (const bad of [{ spin: { axis: null, rate: 1 } }, { spin: { axis: { x: 0, y: 1, z: 0 }, rate: "1" } }, { angle: "x" }, { glide: { from: null, since: 0 } }]) {
    const s = JSON.parse(JSON.stringify(saved)) as { bodies: object[] };
    Object.assign(s.bodies[0], bad);
    assert.equal(new MotionEngine().restore(s as unknown as MotionSnapshot).ok, false, JSON.stringify(bad));
  }
  const got = f.get("a")!; got.spin.axis.x = 99;
  assert.notEqual(f.get("a")!.spin.axis.x, 99, "what get() returns is a copy");
});

test("the store saves a spin", () => {
  const box = new Map<string, string>();
  const storage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
  const a = new MotionStore({ storage, now: () => 0 });
  a.body("a", HOME);
  let told = 0; a.subscribe(() => { told += 1; });
  assert.equal(a.setSpin("a", { axis: { x: 0, y: 1, z: 0 }, rate: 0.25 }).ok, true);
  assert.equal(told, 1);
  const b = new MotionStore({ storage, now: () => 4000 });
  b.body("a", HOME); b.tick(4000);
  assert.ok(Math.abs(b.engine.get("a")!.angle - 1) < 1e-6);
});
