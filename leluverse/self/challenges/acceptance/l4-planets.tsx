import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Vector3 } from "three";
import SolarSystem, { PLANET_ORBITS } from "../src/app/scene/genesis/cosmos/SolarSystem";
import { orbitPosition } from "../src/core/cosmos/motion/kinematics";
import { mount } from "./support/fiberStage";
const NAMES = ["Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"];
const ECC = [0.206, 0.007, 0.017, 0.093, 0.049, 0.057, 0.046, 0.01], RADII = [5.5, 8, 11, 14, 20, 27, 33, 38], SPEED = [4.15, 1.62, 1, 0.53, 0.084, 0.034, 0.012, 0.006], INC = [7, 3.4, 0, 1.85, 1.3, 2.49, 0.77, 1.77];
const near = (a: number, b: number, e: number, m: string) => assert.ok(Math.abs(a - b) <= e, `${m}: expected ${b}, got ${a}`);
test("eight orbits with the right numbers, each with its own phase", () => {
  assert.deepEqual(Object.keys(PLANET_ORBITS).sort(), [...NAMES].sort());
  NAMES.forEach((n, i) => { const o = PLANET_ORBITS[n]; near(o.semiMajor, RADII[i], 1e-9, `${n} semiMajor`); near(o.eccentricity, ECC[i], 1e-9, `${n} eccentricity`); near(o.inclination, (INC[i] * Math.PI) / 180, 1e-4, `${n} inclination`); near(o.period, (2 * Math.PI) / (SPEED[i] * 0.3), 1e-3, `${n} period`); assert.ok(o.phase >= 0 && o.phase < 1); });
  assert.equal(new Set(NAMES.map((n) => PLANET_ORBITS[n].phase)).size, 8);
});
test("a planet's place depends on the time only, and two starts agree", async () => {
  for (const ms of [1_700_000_000_000, 1_700_000_123_456]) for (let start = 0; start < 2; start += 1) {
    const stage = await mount(<SolarSystem clock={() => ms} />); await stage.frames(1 + start * 7, 0.4);
    const outer = stage.scene.children[0];
    for (const n of NAMES) { const g = stage.scene.getObjectByName(`planet:${n}`); assert.ok(g, `planet:${n}`); const want = orbitPosition(PLANET_ORBITS[n], ms / 1000), got = outer.worldToLocal(g.getWorldPosition(g.position.clone())); for (const a of ["x", "y", "z"] as const) near(got[a], want[a], 1e-3, `${n}.${a} at ${ms}, start ${start}`); }
    await stage.unmount();
  }
});
test("the planet is on its drawn line, and lines are built once", async () => {
  let ms = 1_700_000_000_000; const stage = await mount(<SolarSystem clock={() => ms} />); await stage.frames(1); stage.scene.updateMatrixWorld(true);
  const lines = NAMES.map((n) => stage.scene.getObjectByName(`orbit:${n}`) as never as { geometry: { attributes: { position: { count: number; array: ArrayLike<number> } } }; localToWorld: (v: object) => { distanceTo(o: object): number }; position: { clone(): { set(x: number, y: number, z: number): object } } });
  const before = lines.map((l) => l.geometry);
  for (let i = 0; i < 12; i += 1) { ms += 777; await stage.frames(1);
    NAMES.forEach((n, j) => { const g = stage.scene.getObjectByName(`planet:${n}`)!, w = g.getWorldPosition(g.position.clone()), p = lines[j].geometry.attributes.position; let best = Infinity; for (let v = 0; v < p.count; v += 1) best = Math.min(best, lines[j].localToWorld(lines[j].position.clone().set(p.array[v * 3], p.array[v * 3 + 1], p.array[v * 3 + 2])).distanceTo(w)); assert.ok(best < RADII[j] * 0.04, `${n} is ${best.toFixed(2)} away from its line`); }); }
  assert.ok(lines.every((l, i) => l.geometry === before[i])); await stage.unmount();
});
test("no chance is left in it, and the Moon still circles", async () => {
  assert.doesNotMatch(readFileSync("src/app/scene/genesis/cosmos/SolarSystem.tsx", "utf8"), /Math\.random/);
  let ms = 1.7e12; const stage = await mount(<SolarSystem clock={() => ms} />); const seen = new Set<string>();
  for (let i = 0; i < 5; i += 1) { ms += 150; await stage.frames(1, 0.15); const moon = stage.scene.getObjectByName("planet:Earth")!.children.find((c) => c.type === "Group"); assert.ok(moon); near(moon.position.length(), 0.6, 1e-3, "the Moon's distance"); seen.add(moon.position.toArray().map((v) => v.toFixed(3)).join()); }
  assert.equal(seen.size, 5); await stage.unmount();
});
test("the Moon keeps the pace it had, and its place after a reload", async () => {
    const at = async (ms: number) => { const stage = await mount(<SolarSystem clock={() => ms} />); await stage.frames(3); const earth = stage.scene.getObjectByName("planet:Earth")!; let far: { x: number; z: number } = { x: 0, z: 0 }; const home = earth.getWorldPosition(new Vector3()); earth.traverse((o) => { if (!(o as { geometry?: unknown }).geometry) return; const w = o.getWorldPosition(new Vector3()).sub(home); if (w.length() > Math.hypot(far.x, far.z)) far = { x: w.x, z: w.z }; }); await stage.unmount(); return far; };
  const T = 1_700_000_000_000; const a = await at(T), again = await at(T), b = await at(T + 100); assert.ok(Math.hypot(a.x - again.x, a.z - again.z) < 1e-6, "the Moon stands somewhere else after a reload");
  assert.ok(Math.abs(Math.hypot(a.x, a.z) - 0.6) < 0.02); const turn = Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)) / 0.1; assert.ok(turn > 3 && turn < 5, `the Moon turned ${turn.toFixed(2)} radians a second; before it was 13 × 0.3 = 3.9`);
});
test("the planets keep the surface they had", async () => {
  const stage = await mount(<SolarSystem clock={() => 0} />);
  for (const n of ["Mercury", "Earth", "Neptune"]) { let m: { emissiveIntensity: number; metalness: number; roughness: number } | null = null; stage.scene.getObjectByName(`planet:${n}`)!.traverse((o) => { m ??= ((o as unknown as { material?: typeof m }).material ?? null); }); assert.deepEqual([m!.emissiveIntensity, m!.metalness, m!.roughness], [0.2, 0.2, 0.7], `${n}: emissiveIntensity, metalness, roughness`); } await stage.unmount();
});
