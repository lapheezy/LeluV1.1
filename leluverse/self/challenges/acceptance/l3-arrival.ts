import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionEngine, type MotionCommand } from "../src/core/cosmos/motion/MotionEngine.ts";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore.ts";
const D = { x: 30, y: -40, z: -120 }, HOME = { x: 0, y: 0, z: 0 };
const make = (cmd: MotionCommand) => { const e = new MotionEngine(); e.add("a", HOME); assert.deepEqual(e.command("a", cmd), { ok: true, reason: "" }); return e; };
const finite = (e: MotionEngine, where: string) => { const s = e.get("a")!; for (const v of [s.position, s.velocity]) for (const c of ["x", "y", "z"] as const) assert.ok(Number.isFinite(v[c]), `${where}: ${c} is ${v[c]}`); assert.ok(Number.isFinite(s.speed), `${where}: speed ${s.speed}`); };
const GO: MotionCommand[] = [{ mode: "lightspeed", beta: 0.5 }, { mode: "lightspeed", beta: 0.99 }, { mode: "cruise", speed: 50, acceleration: 40 }, { mode: "highspeed", speed: 250, acceleration: 250 }];
test("a body that has arrived stays arrived", () => {
  for (const go of GO) for (const dt of [1 / 60, 0.1, 1, 5]) {
    const e = make({ ...go, destination: D });
    for (let t = 0; t < 30; t += dt) { e.step(dt); finite(e, `${go.mode} dt ${dt}`); }
    for (let i = 0; i < 5; i += 1) { e.step(dt); const s = e.get("a")!; assert.deepEqual([s.mode, s.arrived, s.speed, s.position], ["still", true, 0, D], `${go.mode} dt ${dt}, ${i + 1} steps later`); assert.equal(Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z), 0); }
  }
});
test("sent to where it is, it has arrived", () => {
  for (const go of GO) { const e = make({ ...go, destination: { ...HOME } }); e.step(1 / 60); const s = e.get("a")!; assert.deepEqual([s.mode, s.arrived, s.speed], ["still", true, 0], go.mode); finite(e, go.mode); }
});
test("a state can be loaded at any moment, also after another command", () => {
  for (const go of GO) {
    const e = make({ ...go, destination: D });
    for (let i = 0; i < 300; i += 1) { e.step(1 / 30); if (i === 200) e.command("a", { mode: "orbit", orbit: { semiMajor: 20, eccentricity: 0.1, inclination: 0, node: 0, periapsis: 0, period: 60, phase: 0 }, entry: 3 }); const r = new MotionEngine().restore(JSON.parse(JSON.stringify(e.snapshot()))); assert.equal(r.ok, true, `${go.mode}, step ${i}: ${r.reason}`); }
  }
});
test("the store brings everything back after an arrival at light speed", () => {
  const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }; let t = 1e6;
  const a = new MotionStore({ storage, now: () => t }); a.body("a", HOME); a.body("b", HOME); a.tick(t); a.setSpin("b", { axis: { x: 0, y: 1, z: 0 }, rate: 0.5 }); a.command("a", { mode: "lightspeed", beta: 0.8, destination: D });
  for (let i = 0; i < 100; i += 1) a.tick((t += 100)); a.save();
  const b = new MotionStore({ storage, now: () => t }); b.body("a", HOME); b.body("b", HOME); b.tick(t); assert.deepEqual(b.engine.get("a")!.position, D); assert.equal(b.engine.get("b")!.spin.rate, 0.5);
});
test("a broken state is still refused", () => {
  const s = JSON.parse(JSON.stringify(make({ mode: "still" }).snapshot())); s.bodies[0].velocity = { x: null, y: null, z: null }; assert.equal(new MotionEngine().restore(s).ok, false);
});
