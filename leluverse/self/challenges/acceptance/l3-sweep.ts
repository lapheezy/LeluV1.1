import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionEngine, type MotionSnapshot } from "../src/core/cosmos/motion/MotionEngine.ts";
import { firstContact } from "../src/core/cosmos/motion/sweep.ts";

const v = (x: number, y = 0, z = 0) => ({ x, y, z });
const near = (a: number | null, b: number, m = "") => assert.ok(a !== null && Math.abs(a - b) < 1e-6, `${m} expected ${b}, got ${a}`);
const gap = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test("the first contact on the way is found", () => {
  near(firstContact(v(-100), v(100), 2, v(0), v(0), 3), 0.475, "straight through:");
  near(firstContact(v(0), v(100), 1, v(100), v(0), 1), 0.49, "towards each other:");
  near(firstContact(v(-100, 3), v(100, 3), 2, v(0), v(0), 3), 0.48, "off the middle:");
  assert.equal(firstContact(v(-100, 5.1), v(100, 5.1), 2, v(0), v(0), 3), null, "just past");
  assert.equal(firstContact(v(-100), v(-10), 2, v(0), v(0), 3), null, "stops before");
  assert.equal(firstContact(v(10), v(100), 2, v(0), v(0), 3), null, "it is behind");
  assert.equal(firstContact(v(0, 10), v(50, 10), 1, v(0), v(50), 1), null, "side by side");
});
test("balls that touch already may part, not come closer", () => {
  assert.equal(firstContact(v(4), v(3), 2, v(0), v(0), 3), 0);
  assert.equal(firstContact(v(4), v(9), 2, v(0), v(0), 3), null);
  assert.equal(firstContact(v(4), v(4), 2, v(0), v(0), 3), null);
});

const engine = (radiusA = 2, radiusB = 6) => {
  const e = new MotionEngine();
  e.add("ship", v(-1000)); e.add("sun", v(0));
  assert.equal(e.get("ship")!.radius, 0);
  assert.equal(e.setRadius("ship", radiusA).ok, true); assert.equal(e.setRadius("sun", radiusB).ok, true);
  return e;
};
test("light speed does not pass through a sun, however long the step", () => {
  for (const dt of [1 / 60, 0.25, 1, 5]) {
    const e = engine();
    e.command("ship", { mode: "lightspeed", direction: v(1), beta: 0.99 });
    for (let t = 0; t < 10; t += dt) e.step(dt);
    const s = e.get("ship")!;
    near(gap(s.position, v(0)), 8, `step ${dt}:`);
    assert.ok(s.position.x < 0, "on the side it came from");
    assert.deepEqual([s.mode, s.speed, s.arrived, s.touching], ["still", 0, false, "sun"]);
    assert.deepEqual(e.get("sun")!.position, v(0)); assert.equal(e.get("sun")!.touching, undefined);
  }
});
test("without a radius nothing changes, and it can leave again", () => {
  const free = engine(0);
  free.command("ship", { mode: "lightspeed", direction: v(1), beta: 0.99 }); free.step(5);
  near(free.get("ship")!.position.x, 485);
  const e = engine();
  e.command("ship", { mode: "cruise", destination: v(100), speed: 50, acceleration: 20 });
  for (let i = 0; i < 60 * 60; i += 1) e.step(1 / 60);
  assert.equal(e.get("ship")!.touching, "sun");
  e.command("ship", { mode: "drift", direction: v(-1), speed: 5 });
  assert.equal(e.get("ship")!.touching, undefined);
  e.step(2);
  near(e.get("ship")!.position.x, -18);
  assert.equal(e.get("ship")!.mode, "drift");
});
test("two travellers stop each other; a body in orbit is not stopped; the earliest contact counts", () => {
  const e = new MotionEngine();
  for (const [id, x] of [["a", 0], ["b", 100], ["far", 200]] as const) { e.add(id, v(x)); e.setRadius(id, 5); }
  e.command("a", { mode: "drift", direction: v(1), speed: 10 }); e.command("b", { mode: "drift", direction: v(-1), speed: 10 });
  e.step(20);
  near(e.get("a")!.position.x, 45); near(e.get("b")!.position.x, 55); assert.equal(e.get("a")!.touching, "b"); assert.equal(e.get("b")!.touching, "a");
  const f = new MotionEngine();
  for (const [id, x] of [["ship", -100], ["second", 50], ["first", 0]] as const) { f.add(id, v(x)); f.setRadius(id, 1); }
  f.command("ship", { mode: "drift", direction: v(1), speed: 1000 }); f.step(1);
  assert.equal(f.get("ship")!.touching, "first"); near(f.get("ship")!.position.x, -2);
  const g = new MotionEngine();
  g.add("moon", v(0)); g.add("rock", v(20)); g.setRadius("moon", 1); g.setRadius("rock", 1);
  g.command("moon", { mode: "orbit", orbit: { semiMajor: 20, eccentricity: 0, inclination: 0, node: 0, periapsis: 0, period: 10, phase: 0 } });
  for (let i = 0; i < 600; i += 1) g.step(1 / 60);
  assert.equal(g.get("moon")!.mode, "orbit"); assert.equal(g.get("rock")!.mode, "still"); assert.deepEqual(g.get("rock")!.position, v(20));
  e.command("a", { mode: "drift", direction: v(1), speed: 10 }); e.pause("a"); e.step(1);
  near(e.get("a")!.position.x, 45);
});
test("a radius is checked, saved, and missing in older snapshots", () => {
  const e = engine();
  for (const r of [-1, NaN, Infinity]) assert.equal(e.setRadius("ship", r).ok, false);
  assert.equal(e.setRadius("nobody", 1).ok, false);
  const s = JSON.parse(JSON.stringify(e.snapshot())) as { bodies: Record<string, unknown>[] };
  const f = new MotionEngine(); assert.equal(f.restore(s as unknown as MotionSnapshot).ok, true); assert.equal(f.get("sun")!.radius, 6);
  s.bodies[0].radius = "2"; assert.equal(new MotionEngine().restore(s as unknown as MotionSnapshot).ok, false);
  delete s.bodies[0].radius; const g = new MotionEngine(); assert.equal(g.restore(s as unknown as MotionSnapshot).ok, true); assert.equal(g.get("ship")!.radius, 0);
});
