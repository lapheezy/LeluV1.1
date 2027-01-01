import { test } from "node:test";
import assert from "node:assert/strict";
import { MotionStore, MOTION_KEY } from "../src/core/cosmos/motion/MotionStore";
import type { KeyValue } from "../src/core/cosmos/motion/MotionStore";

function mem(): KeyValue {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => { map.set(k, v); },
  };
}

// Two windows: one storage, one clock.
function twoWindows() {
  const storage = mem();
  const clock = { t: 0 };
  const now = () => clock.t;
  const a = new MotionStore({ storage, now });
  const b = new MotionStore({ storage, now });
  return { storage, clock, a, b };
}

test("adopt takes over a newer save from the other window", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  clock.t = 2000;
  const text = storage.getItem(MOTION_KEY)!;
  assert.equal(b.adopt(text), true);
  const body = b.engine.get("x")!;
  assert.equal(body.mode, "drift");
  // moved forward from savedAt (1000) to now (2000): 10 units
  assert.ok(body.position.x > 5, `expected the body to have moved, got ${body.position.x}`);
});

test("adopt refuses text that is not newer than the last save or adoption", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 2000;
  assert.equal(b.adopt(text), true);
  // the same text again is not newer than the adoption we just made
  assert.equal(b.adopt(text), false);
  // and an older save is refused too
  clock.t = 500;
  a.save();
  const older = storage.getItem(MOTION_KEY)!;
  clock.t = 3000;
  assert.equal(b.adopt(older), false);
});

test("adopt refuses unreadable text and changes nothing", () => {
  const { clock, a, b } = twoWindows();
  a.body("x", { x: 3, y: 4, z: 5 });
  b.body("x", { x: 3, y: 4, z: 5 });
  clock.t = 1000;
  assert.equal(b.adopt(null), false);
  assert.equal(b.adopt(""), false);
  assert.equal(b.adopt("{"), false);
  assert.equal(b.adopt("not json at all"), false);
  assert.equal(b.adopt(JSON.stringify({ savedAt: 5000 })), false);
  assert.equal(b.adopt(JSON.stringify({ savedAt: 5000, snapshot: { version: 2, bodies: [] } })), false);
  assert.deepEqual(b.engine.get("x")!.home, { x: 3, y: 4, z: 5 });
});

test("adopt does not save again", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 2000;
  assert.equal(b.adopt(text), true);
  assert.equal(storage.getItem(MOTION_KEY), text);
});

test("adopt keeps bodies only this window knows", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  b.body("mine", { x: 7, y: 8, z: 9 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 2000;
  assert.equal(b.adopt(text), true);
  const mine = b.engine.get("mine");
  assert.ok(mine, "the body only this window knows must stay");
  assert.deepEqual(mine!.home, { x: 7, y: 8, z: 9 });
  assert.equal(b.engine.get("x")!.mode, "drift");
});

test("adopt tells the subscribers", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  let calls = 0;
  b.subscribe(() => { calls++; });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 2000;
  assert.equal(b.adopt(text), true);
  assert.equal(calls, 1);
  // a refused adoption tells nobody
  assert.equal(b.adopt(text), false);
  assert.equal(calls, 1);
});

test("the regular save adopts newer work instead of overwriting it", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 2000;
  b.tick(2000); // first tick only sets the clock
  clock.t = 7000;
  b.tick(7000); // five seconds later: the regular save would fire
  assert.equal(storage.getItem(MOTION_KEY), text, "the newer save must not be overwritten");
  assert.equal(b.engine.get("x")!.mode, "drift");
});

test("a command adopts newer work first, so it never undoes the other window", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  a.body("y", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  b.body("y", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  clock.t = 2000;
  const res = b.command("y", { mode: "still" });
  assert.equal(res.ok, true);
  const saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  const byId = new Map<string, any>(saved.snapshot.bodies.map((body: any) => [body.id, body]));
  assert.equal(byId.get("x").mode, "drift", "the other window's command must survive");
  assert.ok(byId.get("y"), "this window's body must be saved too");
  assert.equal(saved.savedAt, 2000);
});

test("pause, resume, setTimeScale and setSpin adopt newer work first", () => {
  const { storage, clock, a, b } = twoWindows();
  for (const id of ["x", "y"]) {
    a.body(id, { x: 0, y: 0, z: 0 });
    b.body(id, { x: 0, y: 0, z: 0 });
  }
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  clock.t = 2000;
  assert.equal(b.pause("y").ok, true);
  let saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  let x = saved.snapshot.bodies.find((body: any) => body.id === "x");
  assert.equal(x.mode, "drift");

  clock.t = 3000;
  a.command("x", { mode: "drift", direction: { x: 0, y: 1, z: 0 }, speed: 20 });
  clock.t = 4000;
  assert.equal(b.resume("y").ok, true);
  saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  x = saved.snapshot.bodies.find((body: any) => body.id === "x");
  assert.equal(x.command.direction.y, 1);

  clock.t = 5000;
  a.command("x", { mode: "drift", direction: { x: 0, y: 0, z: 1 }, speed: 30 });
  clock.t = 6000;
  assert.equal(b.setTimeScale("y", 2).ok, true);
  saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  x = saved.snapshot.bodies.find((body: any) => body.id === "x");
  assert.equal(x.command.direction.z, 1);

  clock.t = 7000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 1, z: 0 }, speed: 5 });
  clock.t = 8000;
  assert.equal(b.setSpin("y", { axis: { x: 0, y: 1, z: 0 }, rate: 1 }).ok, true);
  saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  x = saved.snapshot.bodies.find((body: any) => body.id === "x");
  assert.equal(x.command.direction.x, 1);
});

test("a journey adopted from the other window arrives where it would have", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  const text = storage.getItem(MOTION_KEY)!;
  clock.t = 4000;
  assert.equal(b.adopt(text), true);
  // 3 seconds of drift at 10 units/s
  assert.ok(Math.abs(b.engine.get("x")!.position.x - 30) < 1e-6, `got ${b.engine.get("x")!.position.x}`);
});

test("a later save with an older order for a body does not undo that body's command", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  // b saves later without ever having been told about x
  clock.t = 2000;
  b.save();
  const bText = storage.getItem(MOTION_KEY)!;
  clock.t = 3000;
  a.adopt(bText);
  assert.equal(a.engine.get("x")!.mode, "drift", "the newer order for x must win over the later save");
});

test("orders survive a restart", () => {
  const { storage, clock, a } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  // a fresh window restores from the same storage
  const c = new MotionStore({ storage, now: () => clock.t });
  clock.t = 2000;
  // an older text from another window must not undo the restored order
  const older = JSON.stringify({ savedAt: 1500, snapshot: { version: 1, bodies: [] }, orders: {} });
  assert.equal(c.adopt(older), false);
  assert.equal(c.engine.get("x")!.mode, "drift");
});

test("a regular save writes when this window holds an order the stored text lacks", () => {
  const { storage, clock, a, b } = twoWindows();
  a.body("x", { x: 0, y: 0, z: 0 });
  b.body("x", { x: 0, y: 0, z: 0 });
  clock.t = 1000;
  a.command("x", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  // b hears about it late, then commands x itself at a later time
  clock.t = 2000;
  b.adopt(storage.getItem(MOTION_KEY)!);
  clock.t = 3000;
  b.command("x", { mode: "still" });
  const saved = JSON.parse(storage.getItem(MOTION_KEY)!);
  assert.equal(saved.savedAt, 3000);
  assert.equal(saved.snapshot.bodies.find((body: any) => body.id === "x").mode, "still");
  assert.equal(saved.orders.x, 3000);
});
