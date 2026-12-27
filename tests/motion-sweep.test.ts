import test from "node:test";
import assert from "node:assert/strict";
import { firstContact } from "../src/core/cosmos/motion/sweep.ts";
import { MotionEngine } from "../src/core/cosmos/motion/MotionEngine.ts";

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} !~ ${b}`);
const v = (x: number, y: number, z: number) => ({ x, y, z });

test("firstContact: head-on hit in the middle of the step", () => {
  // a goes 0 -> 10, b goes 10 -> 0, radii 1 each: they touch when centres are 2 apart
  const t = firstContact(v(0, 0, 0), v(10, 0, 0), 1, v(10, 0, 0), v(0, 0, 0), 1);
  assert.ok(t !== null);
  near(t!, 0.4);
});

test("firstContact: a fast body does not pass through a still one", () => {
  // a jumps 1000 units in one step, b sits at 500 with radius 1
  const t = firstContact(v(0, 0, 0), v(1000, 0, 0), 1, v(500, 0, 0), v(500, 0, 0), 1);
  assert.ok(t !== null);
  near(t!, 498 / 1000);
});

test("firstContact: a clean miss returns null", () => {
  const t = firstContact(v(0, 0, 0), v(10, 0, 0), 1, v(5, 5, 0), v(5, 5, 0), 1);
  assert.equal(t, null);
});

test("firstContact: touching at the very end of the step counts", () => {
  const t = firstContact(v(0, 0, 0), v(8, 0, 0), 1, v(10, 0, 0), v(10, 0, 0), 1);
  assert.ok(t !== null);
  near(t!, 1);
});

test("firstContact: already overlapping and coming closer gives 0", () => {
  const t = firstContact(v(0, 0, 0), v(1, 0, 0), 2, v(1, 0, 0), v(1, 0, 0), 2);
  assert.equal(t, 0);
});

test("firstContact: already overlapping but moving apart gives null", () => {
  const t = firstContact(v(0, 0, 0), v(-1, 0, 0), 2, v(1, 0, 0), v(1, 0, 0), 2);
  assert.equal(t, null);
});

test("firstContact: already overlapping and keeping the distance gives null", () => {
  const t = firstContact(v(0, 0, 0), v(1, 0, 0), 2, v(1, 0, 0), v(2, 0, 0), 2);
  assert.equal(t, null);
});

test("firstContact: no relative motion and a gap gives null", () => {
  const t = firstContact(v(0, 0, 0), v(0, 0, 0), 1, v(5, 0, 0), v(5, 0, 0), 1);
  assert.equal(t, null);
});

test("firstContact: zero radii touch only at the same point", () => {
  const t = firstContact(v(0, 0, 0), v(10, 0, 0), 0, v(5, 0, 0), v(5, 0, 0), 0);
  assert.ok(t !== null);
  near(t!, 0.5);
});

test("a new body has radius 0 and setRadius validates", () => {
  const e = new MotionEngine();
  e.add("a", v(0, 0, 0));
  assert.equal(e.get("a")!.radius, 0);
  assert.equal(e.setRadius("a", 3).ok, true);
  assert.equal(e.get("a")!.radius, 3);
  assert.equal(e.setRadius("nope", 1).ok, false);
  assert.equal(e.setRadius("a", -1).ok, false);
  assert.equal(e.setRadius("a", NaN).ok, false);
  assert.equal(e.setRadius("a", Infinity).ok, false);
  assert.equal(e.get("a")!.radius, 3);
});

test("a lightspeed traveller stops where it touches a still body", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("sun", v(500, 0, 0));
  e.setRadius("ship", 1);
  e.setRadius("sun", 10);
  e.command("ship", { mode: "lightspeed", destination: v(1000, 0, 0), beta: 0.99 });
  // beta 0.99 -> 297 units per second, so 2 s covers 594 units and passes the sun
  e.step(2);
  const ship = e.get("ship")!;
  const sun = e.get("sun")!;
  // touched when centres are 11 apart, so at x = 489
  near(ship.position.x, 489, 1e-6);
  assert.equal(ship.mode, "still");
  assert.equal(ship.command.mode, "still");
  assert.equal(ship.speed, 0);
  assert.deepEqual(ship.velocity, v(0, 0, 0));
  assert.equal(ship.arrived, false);
  assert.equal(ship.touching, "sun");
  // the sun is not a traveller and is not disturbed
  assert.deepEqual(sun.position, v(500, 0, 0));
  assert.equal(sun.touching, undefined);
  // it rests there on the next step
  e.step(1);
  near(e.get("ship")!.position.x, 489, 1e-6);
});

test("a body without a radius passes through", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("sun", v(500, 0, 0));
  e.setRadius("sun", 10);
  e.command("ship", { mode: "lightspeed", destination: v(1000, 0, 0), beta: 0.99 });
  // 297 units per second, so 4 s covers the whole way and passes the sun
  e.step(4);
  assert.equal(e.get("ship")!.touching, undefined);
  assert.equal(e.get("ship")!.arrived, true);
});

test("a paused traveller is not stopped and does not move", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("sun", v(500, 0, 0));
  e.setRadius("ship", 1);
  e.setRadius("sun", 10);
  e.command("ship", { mode: "lightspeed", destination: v(1000, 0, 0), beta: 0.99 });
  e.pause("ship");
  e.step(1);
  assert.deepEqual(e.get("ship")!.position, v(0, 0, 0));
  assert.equal(e.get("ship")!.touching, undefined);
});

test("a still body is not disturbed by a traveller hitting it", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("rock", v(100, 0, 0));
  e.setRadius("ship", 1);
  e.setRadius("rock", 1);
  e.command("rock", { mode: "still" });
  e.command("ship", { mode: "drift", direction: v(1, 0, 0), speed: 200 });
  e.step(1);
  assert.deepEqual(e.get("rock")!.position, v(100, 0, 0));
  assert.equal(e.get("rock")!.touching, undefined);
  near(e.get("ship")!.position.x, 98, 1e-6);
  assert.equal(e.get("ship")!.touching, "rock");
});

test("the earliest of several contacts counts", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("near", v(100, 0, 0));
  e.add("far", v(300, 0, 0));
  e.setRadius("ship", 1);
  e.setRadius("near", 1);
  e.setRadius("far", 1);
  e.command("ship", { mode: "drift", direction: v(1, 0, 0), speed: 400 });
  e.step(1);
  const ship = e.get("ship")!;
  near(ship.position.x, 98, 1e-6);
  assert.equal(ship.touching, "near");
});

test("two travellers both stop at the contact point", () => {
  const e = new MotionEngine();
  e.add("a", v(0, 0, 0));
  e.add("b", v(100, 0, 0));
  e.setRadius("a", 1);
  e.setRadius("b", 1);
  e.command("a", { mode: "drift", direction: v(1, 0, 0), speed: 100 });
  e.command("b", { mode: "drift", direction: v(-1, 0, 0), speed: 100 });
  e.step(1);
  const a = e.get("a")!;
  const b = e.get("b")!;
  // they close 200 units per step, touch when 2 apart: t = 98/200
  near(a.position.x, 49, 1e-6);
  near(b.position.x, 51, 1e-6);
  assert.equal(a.touching, "b");
  assert.equal(b.touching, "a");
  assert.equal(a.mode, "still");
  assert.equal(b.mode, "still");
});

test("the next command clears touching", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("sun", v(100, 0, 0));
  e.setRadius("ship", 1);
  e.setRadius("sun", 1);
  e.command("ship", { mode: "drift", direction: v(1, 0, 0), speed: 200 });
  e.step(1);
  assert.equal(e.get("ship")!.touching, "sun");
  e.command("ship", { mode: "still" });
  assert.equal(e.get("ship")!.touching, undefined);
});

test("without radii nothing changes", () => {
  const e = new MotionEngine();
  e.add("ship", v(0, 0, 0));
  e.add("sun", v(500, 0, 0));
  e.command("ship", { mode: "lightspeed", destination: v(200, 0, 0), beta: 0.99 });
  e.step(1);
  assert.equal(e.get("ship")!.arrived, true);
  assert.deepEqual(e.get("ship")!.position, v(200, 0, 0));
  assert.equal(e.get("ship")!.touching, undefined);
});

test("restore: old snapshots get radius 0, broken radii are refused", () => {
  const e = new MotionEngine();
  e.add("a", v(0, 0, 0));
  e.setRadius("a", 4);
  const snap = JSON.parse(JSON.stringify(e.snapshot()));
  delete snap.bodies[0].radius;
  const e2 = new MotionEngine();
  assert.equal(e2.restore(snap).ok, true);
  assert.equal(e2.get("a")!.radius, 0);

  const broken = (mutate: (b: any) => void) => {
    const copy = JSON.parse(JSON.stringify(e.snapshot()));
    mutate(copy.bodies[0]);
    const eng = new MotionEngine();
    return eng.restore(copy).ok;
  };
  assert.equal(broken((b) => { b.radius = -1; }), false);
  assert.equal(broken((b) => { b.radius = NaN; }), false);
  assert.equal(broken((b) => { b.radius = Infinity; }), false);
  assert.equal(broken((b) => { b.radius = "big"; }), false);
  assert.equal(broken((b) => { b.radius = 0; }), true);
});
