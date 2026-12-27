import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionEngine, type MotionCommand } from "../src/core/cosmos/motion/MotionEngine.ts";
import { orbitPosition, SIM_C, type Orbit } from "../src/core/cosmos/motion/kinematics.ts";

const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const near = (a: number, b: number, e = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} expected ${b}, got ${a}`);
const O: Orbit = { semiMajor: 10, eccentricity: 0.3, inclination: 0.2, node: 0.1, periapsis: 0, period: 40, phase: 0.1 };
const one = (cmd: MotionCommand, home = at()) => {
  const e = new MotionEngine();
  e.add("a", home);
  const r = e.command("a", cmd);
  assert.ok(r.ok, `refused: ${r.reason}`);
  return e;
};
const run = (e: MotionEngine, seconds: number, dt: number) => { for (let i = 0; i < Math.round(seconds / dt); i += 1) e.step(dt); };

test("cruise speeds up, brakes and stops exactly at its destination, at every step size", () => {
  for (const mode of ["cruise", "highspeed"] as const) for (const dt of [0.001, 0.016, 0.1, 0.7, 5]) {
    const e = one({ mode, destination: at(100, 0, 0), speed: 20, acceleration: 5 });
    let last = 0, top = 0, slowBefore = Infinity;
    for (let t = 0; t < 40; t += dt) {
      e.step(dt);
      const s = e.get("a")!;
      assert.ok(s.position.x <= 100 + 1e-9, `${mode}, dt ${dt}: passed the destination (${s.position.x})`);
      assert.ok(s.position.x >= last - 1e-9, `${mode}, dt ${dt}: went backwards`);
      last = s.position.x;
      top = Math.max(top, s.speed);
      if (!s.arrived) slowBefore = s.speed;
    }
    const s = e.get("a")!;
    near(s.position.x, 100, 1e-6, `${mode}, dt ${dt}:`);
    assert.deepEqual([s.arrived, s.speed, s.mode], [true, 0, "still"], `${mode}, dt ${dt}: arrived, speed, mode`);
    assert.ok(top <= 20 + 1e-9, `${mode}, dt ${dt}: faster than its speed limit (${top})`);
    if (dt <= 0.1) {
      assert.ok(top > 19.4, `${mode}, dt ${dt}: never reached its speed (${top})`);
      assert.ok(slowBefore < 3, `${mode}, dt ${dt}: did not brake, still ${slowBefore} just before arriving`);
    }
  }
});
test("cruise takes the time physics says it takes", () => {
  const e = one({ mode: "cruise", destination: at(0, 0, 100), speed: 20, acceleration: 5 });
  let t = 0;
  while (!e.get("a")!.arrived && t < 60) { e.step(0.01); t += 0.01; }
  near(t, 9, 0.4, "speeding up, cruising and braking over 100 units:");
});
test("a direction goes on for ever, whatever its length", () => {
  const e = one({ mode: "cruise", direction: at(0, 3, 0), speed: 4, acceleration: 4 });
  run(e, 11, 0.01);
  near(e.get("a")!.position.y, 42, 0.1);
  near(e.get("a")!.velocity.y, 4, 1e-6);
  const d = one({ mode: "drift", direction: at(0, 0, -2), speed: 3 });
  run(d, 10, 0.5);
  near(d.get("a")!.position.z, -30);
});
test("an orbit is exact, around its home or a centre, and does not drift with the step size", () => {
  for (const dt of [0.01, 0.5, 5]) {
    const e = one({ mode: "orbit", orbit: O }, at(1, 2, 3));
    run(e, 200, dt);
    const want = orbitPosition(O, 200), s = e.get("a")!;
    near(s.position.x, want.x + 1, 1e-4, `dt ${dt}:`); near(s.position.y, want.y + 2, 1e-4); near(s.position.z, want.z + 3, 1e-4);
    const h = 1e-3, b = orbitPosition(O, 200 + h), c0 = orbitPosition(O, 200 - h), true_ = at((b.x - c0.x) / (2 * h), (b.y - c0.y) / (2 * h), (b.z - c0.z) / (2 * h));
    const real = Math.hypot(true_.x, true_.y, true_.z);
    assert.ok(Math.abs(s.speed - real) < 0.02 * real, `speed on the orbit must be how fast it really moves there: ${real.toFixed(3)} (got ${s.speed})`);
    for (const k of ["x", "y", "z"] as const) assert.ok(Math.abs(s.velocity[k] - true_[k]) < 0.02 * real, `velocity.${k} on the orbit must be the real one: ${true_[k].toFixed(3)} (got ${s.velocity[k]})`);
  }
  const c = one({ mode: "orbit", orbit: O, center: at(50, 0, 0) });
  c.step(1);
  near(c.get("a")!.position.x, orbitPosition(O, 1).x + 50, 1e-6);
});
test("light speed is below SIM_C, stops exactly, and only cinematic is not physical", () => {
  const e = one({ mode: "lightspeed", destination: at(3000, 0, 0), beta: 0.5 });
  e.step(1);
  near(e.get("a")!.position.x, 0.5 * SIM_C); near(e.get("a")!.speed, 150);
  assert.equal(e.get("a")!.physical, true);
  run(e, 25, 1);
  near(e.get("a")!.position.x, 3000); assert.equal(e.get("a")!.arrived, true);
  const c = one({ mode: "cinematic", direction: at(1, 0, 0), multiplier: 10 });
  c.step(1);
  near(c.get("a")!.position.x, 10 * SIM_C); assert.equal(c.get("a")!.physical, false);
  assert.ok(c.command("a", { mode: "drift", direction: at(1), speed: 1 }).ok);
  assert.equal(c.get("a")!.physical, true, "physical again after leaving cinematic");
});
test("bodies are independent: commands, pauses and time scales touch one only", () => {
  const e = new MotionEngine();
  for (const id of ["a", "b", "c"]) { e.add(id, at()); e.command(id, { mode: "drift", direction: at(1), speed: 1 }); }
  e.pause("b"); e.setTimeScale("c", 3);
  run(e, 10, 1);
  assert.deepEqual(["a", "b", "c"].map((id) => Math.round(e.get(id)!.position.x * 1e6) / 1e6), [10, 0, 30]);
  near(e.get("b")!.elapsed, 0); e.resume("b"); run(e, 2, 1);
  near(e.get("b")!.position.x, 2);
  e.add("a", at(99)); near(e.get("a")!.position.x, 12, 1e-6, "adding a known body again:");
  e.remove("a"); assert.equal(e.get("a"), undefined); assert.equal(e.list().length, 2);
});
test("a new command starts from where the body is, at the speed it has", () => {
  const e = one({ mode: "cruise", direction: at(1), speed: 10, acceleration: 5 });
  run(e, 4, 0.01);
  const before = e.get("a")!;
  e.command("a", { mode: "highspeed", direction: at(1), speed: 100, acceleration: 5 });
  near(e.get("a")!.position.x, before.position.x);
  e.step(0.01);
  near(e.get("a")!.speed, 10.05, 0.02, "speed just after the change:");
  e.command("a", { mode: "still" });
  const p = e.get("a")!.position.x; run(e, 2, 1); near(e.get("a")!.position.x, p); near(e.get("a")!.speed, 0);
});
test("bad commands are refused and change nothing", () => {
  const e = one({ mode: "drift", direction: at(1), speed: 1 });
  const before = JSON.stringify(e.snapshot());
  const bad: MotionCommand[] = [
    { mode: "cruise", destination: at(NaN), speed: 1, acceleration: 1 }, { mode: "cruise", destination: at(1), speed: -1, acceleration: 1 }, { mode: "cruise", destination: at(1), speed: 1, acceleration: 0 },
    { mode: "cruise", speed: 1, acceleration: 1 }, { mode: "drift", direction: at(), speed: 1 }, { mode: "lightspeed", direction: at(1), beta: 1 }, { mode: "lightspeed", direction: at(1), beta: NaN },
    { mode: "orbit" }, { mode: "orbit", orbit: { ...O, eccentricity: 0.99 } }, { mode: "orbit", orbit: { ...O, period: 0 } }, { mode: "orbit", orbit: { ...O, semiMajor: -1 } }, { mode: "orbit", orbit: { ...O, phase: Infinity } },
    { mode: "cinematic", direction: at(1), multiplier: 1001 }, { mode: "warp" as never, direction: at(1), speed: 1 }, { mode: "lightspeed", direction: at(1) }, { mode: "highspeed", destination: at(1) }, { mode: "cruise", destination: at(1), acceleration: 1 },
  ];
  for (const b of bad) { const r = e.command("a", b); assert.equal(r.ok, false, `accepted ${JSON.stringify(b)}${b.mode === "lightspeed" && b.beta === undefined ? " although it gives no beta" : ""}`); assert.ok(r.reason.length > 5); }
  for (const r of [e.command("nobody", { mode: "still" }), e.pause("nobody"), e.setTimeScale("a", -1), e.setTimeScale("a", NaN), e.setTimeScale("a", 101), e.restore({ version: 2 } as never), e.restore(null as never), e.restore({ version: 1, bodies: [{ id: "x" }] } as never), e.restore({ version: 1 } as never), e.restore({ version: 1, bodies: [{ ...e.get("a")!, timeScale: null }] } as never)]) assert.equal(r.ok, false);
  assert.equal(JSON.stringify(e.snapshot()), before, "a refused command changed something");
  for (const dt of [NaN, -1, Infinity]) e.step(dt);
  assert.equal(JSON.stringify(e.snapshot()), before, "a step that is not a positive number changed something");
});
test("what it hands out is a copy, and what it is given is copied", () => {
  const dest = at(100), e = one({ mode: "cruise", destination: dest, speed: 5, acceleration: 5 });
  dest.x = -100; e.get("a")!.position.x = 777; e.list()[0].home.x = 777;
  (e.snapshot().bodies[0].position as { x: number }).x = 777;
  e.step(1);
  const s = e.get("a")!;
  assert.ok(s.position.x > 0 && s.position.x < 10, `position ${s.position.x}`); near(s.home.x, 0);
});
test("a saved engine continues exactly like the one it was saved from", () => {
  const e = new MotionEngine();
  const cmds: MotionCommand[] = [{ mode: "cruise", destination: at(500, 20, 3), speed: 20, acceleration: 2 }, { mode: "orbit", orbit: O }, { mode: "drift", direction: at(1, 1), speed: 2 }, { mode: "lightspeed", destination: at(0, 9000), beta: 0.9 }, { mode: "cinematic", direction: at(0, 0, 1), multiplier: 3 }];
  cmds.forEach((c, i) => { e.add(`b${i}`, at(i)); assert.ok(e.command(`b${i}`, c).ok); });
  e.pause("b2"); e.setTimeScale("b1", 2.5);
  run(e, 7, 0.1);
  const f = new MotionEngine();
  assert.ok(f.restore(JSON.parse(JSON.stringify(e.snapshot()))).ok);
  run(e, 13, 0.1); run(f, 13, 0.1);
  assert.deepEqual(f.snapshot(), e.snapshot());
});
