import assert from "node:assert/strict";
import { test } from "node:test";
import { MOTION_KEY, motionStore, MotionStore } from "../src/core/cosmos/motion/MotionStore.ts";

const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const near = (a: number, b: number, e = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} expected ${b}, got ${a}`);
class Box { data = new Map<string, string>(); writes = 0; getItem = (k: string) => this.data.get(k) ?? null; setItem = (k: string, v: string) => { this.writes += 1; this.data.set(k, v); }; }
const T = 1_700_000_000_000;
const drift = { mode: "drift", direction: at(1), speed: 1 } as const;
const fresh = (storage: Box | null = new Box(), start = T) => { const clock = { now: start }; const s = new MotionStore({ storage, now: () => clock.now }); return { s, clock, go: (ms: number) => { clock.now += ms; s.tick(clock.now); } }; };

test("many ticks in one frame move things once", () => {
  const { s, clock, go } = fresh();
  s.body("a", at()); go(0); assert.ok(s.command("a", drift).ok);
  for (let i = 0; i < 100; i += 1) { go(100); s.tick(clock.now); s.tick(clock.now - 50); }
  near(s.engine.get("a")!.position.x, 10);
});
test("the first tick only sets the clock", () => {
  const { s, go } = fresh(null);
  s.body("a", at()); s.command("a", drift); go(5000);
  near(s.engine.get("a")!.position.x, 0); go(500); near(s.engine.get("a")!.position.x, 0.5);
});
test("a long gap is made up for, up to 600 seconds", () => {
  const { s, go } = fresh();
  s.body("a", at()); go(0); s.command("a", drift); go(90_000);
  near(s.engine.get("a")!.position.x, 90, 1e-6, "90 seconds asleep:"); go(86_400_000);
  near(s.engine.get("a")!.position.x, 690, 1e-6, "a day asleep:");
});
test("after a restart every body is where it would have been by now, and keeps moving", () => {
  const box = new Box();
  const { s, go } = fresh(box);
  s.body("a", at()); s.body("b", at(5)); go(0); s.command("a", drift); s.command("b", { mode: "drift", direction: at(0, 1), speed: 2 }); s.pause("b"); go(10_000); s.save();
  const next = fresh(box, T + 10_000 + 30_000);
  assert.equal(next.s.body("a", at(1000)).mode, "drift", "the saved motion wins over the home it is asked with");
  next.go(0);
  near(next.s.engine.get("a")!.position.x, 40, 1e-3, "after 10 s running and 30 s closed:");
  assert.equal(next.s.engine.get("b")!.paused, true); near(next.s.engine.get("b")!.position.x, 5);
  next.go(1000); near(next.s.engine.get("a")!.position.x, 41, 1e-3);
});
test("commands save at once and tell subscribers; ticks save rarely; refusals do neither", () => {
  const box = new Box(); const { s, go } = fresh(box); s.body("a", at()); go(0);
  let told = 0; const off = s.subscribe(() => { told += 1; });
  let w = box.writes; s.command("a", drift);
  assert.ok(box.writes > w && told === 1, `writes ${box.writes - w}, told ${told}`);
  assert.equal(JSON.parse(box.data.get(MOTION_KEY)!).snapshot.bodies[0].mode, "drift");
  w = box.writes; s.command("a", { mode: "lightspeed", direction: at(1), beta: 2 }); s.pause("nobody");
  assert.equal(box.writes, w); assert.equal(told, 1);
  for (let i = 0; i < 600; i += 1) go(16);
  assert.ok(box.writes - w >= 1 && box.writes - w <= 3, `${box.writes - w} saves in 10 seconds`);
  s.pause("a"); s.resume("a"); s.setTimeScale("a", 2); assert.equal(told, 4);
  off(); s.pause("a"); assert.equal(told, 4);
});
test("storage that is broken, foreign, full or missing never stops it", () => {
  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("full"); } };
  const foreign = ["{", "null", "[]", "7", '{"savedAt":"x"}', '{"savedAt":1,"snapshot":{"version":1,"bodies":[{"id":3}]}}', '{"savedAt":1,"snapshot":{"version":9}}', '{"savedAt":1,"snapshot":{"version":1,"bodies":[{"id":"q","home":{"x":0,"y":0,"z":0},"mode":"orbit","position":{"x":0,"y":0,"z":0},"velocity":{"x":0,"y":0,"z":0},"speed":0,"command":{"mode":"orbit"},"paused":false,"timeScale":1,"elapsed":0,"arrived":false,"physical":true}]}}'].map((v) => { const b = new Box(); b.data.set(MOTION_KEY, v); return b; });
  for (const storage of [broken, null, ...foreign]) {
    let now = T; const s = new MotionStore({ storage, now: () => now });
    assert.equal(s.engine.list().length, 0); s.body("a", at(1)); s.tick(now); assert.ok(s.command("a", drift).ok); now += 1000; s.tick(now); s.save();
    near(s.engine.get("a")!.position.x, 2);
  }
});
test("there is one shared store, also where there is no window", () => { assert.equal(motionStore(), motionStore()); motionStore().body("x", at()); });
