import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import NeighbourSystems, { NEIGHBOUR_SYSTEMS } from "../src/app/scene/genesis/cosmos/NeighbourSystems";
import SolarSystem, { PLANET_ORBITS } from "../src/app/scene/genesis/cosmos/SolarSystem";
import { orbitPosition } from "../src/core/cosmos/motion/kinematics";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
type P = { x: number; y: number; z: number };
const at = (x = 0, y = 0, z = 0): P => ({ x, y, z });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const near = (a: number, b: number, e: number, m: string) => assert.ok(Math.abs(a - b) <= e, `${m}: expected ${b.toFixed(4)}, got ${a.toFixed(4)}`);
const T = 1_700_000_000_000;
test("three neighbours with room around them", () => {
  assert.deepEqual(NEIGHBOUR_SYSTEMS.map((s) => s.id), ["solar-system-2", "solar-system-3", "solar-system-4"]);
  const homes = [at(60, -5, -50), at(0, 0, -25), at(100, 10, -90), ...NEIGHBOUR_SYSTEMS.map((s) => s.home)];
  for (let i = 3; i < homes.length; i += 1) { assert.ok(Math.hypot(homes[i].x, homes[i].y, homes[i].z) <= 400, "within 400 of the origin"); for (let j = 0; j < i; j += 1) assert.ok(dist(homes[i], homes[j]) >= 120, `homes ${i - 3} and ${j} are ${dist(homes[i], homes[j]).toFixed(0)} apart, at least 120 are asked for`); }
  assert.ok(NEIGHBOUR_SYSTEMS.every((s) => s.scale >= 0.3 && s.scale <= 1 && s.tilt !== 0)); assert.equal(new Set(NEIGHBOUR_SYSTEMS.map((s) => s.tilt)).size, 3);
});
test("four systems travel at once, each in its own way, and every planet keeps its orbit", async () => {
  let now = T; mock.method(Date, "now", () => now); const store = new MotionStore({ storage: null, now: () => now });
  const stage = await mount(<><MotionBody id="solar-system" home={at(60, -5, -50)} store={store}><SolarSystem clock={() => now} /></MotionBody><NeighbourSystems store={store} clock={() => now} /></>);
  await stage.frames(1, 0.1); const [a, b, c] = NEIGHBOUR_SYSTEMS;
  assert.ok(store.command("solar-system", { mode: "drift", direction: at(1), speed: 3 }).ok); assert.ok(store.command(a.id, { mode: "drift", direction: at(0, 1), speed: 10 }).ok);
  assert.ok(store.command(b.id, { mode: "lightspeed", direction: at(0, 0, -1), beta: 0.5 }).ok); assert.ok(store.command(c.id, { mode: "orbit", orbit: { semiMajor: 30, eccentricity: 0.2, inclination: 0.3, node: 0, periapsis: 0, period: 40, phase: 0 } }).ok);
  const world = (o: { matrixWorld: { elements: ArrayLike<number> } }) => at(o.matrixWorld.elements[12], o.matrixWorld.elements[13], o.matrixWorld.elements[14]);
  for (let i = 0; i < 20; i += 1) { now += 500; await stage.frames(1, 0.5);
    for (const s of [{ id: "solar-system", scale: 1 }, ...NEIGHBOUR_SYSTEMS]) { const g = stage.scene.getObjectByName(`motion:${s.id}`); assert.ok(g, `motion:${s.id}`); const centre = world(g), where = store.engine.get(s.id)!.position; assert.ok(dist(centre, where) < 1e-2, `${s.id} is drawn where the engine has it`);
      for (const n of ["Mercury", "Earth", "Neptune"]) { const p = g.getObjectByName(`planet:${n}`); assert.ok(p, `planet:${n} in ${s.id}`); const o = orbitPosition(PLANET_ORBITS[n], now / 1000); near(dist(world(p), centre), s.scale * Math.hypot(o.x, o.y, o.z), 0.02, `${n}'s distance from the sun of ${s.id}`); } } }
  const e = (id: string) => store.engine.get(id)!.position;
  near(e("solar-system").x, 90, 1e-3, "the first system"); near(e(a.id).y, a.home.y + 100, 1e-3, a.id); near(e(b.id).z, b.home.z - 1500, 1e-3, b.id); assert.ok(dist(e(c.id), c.home) > 20 && dist(e(c.id), c.home) < 40, c.id);
  await stage.unmount(); mock.restoreAll();
});
test("the tilts are real, and only the first system has a light", async () => {
  const stage = await mount(<NeighbourSystems store={new MotionStore({ storage: null, now: () => T })} clock={() => T} />); await stage.frames(1, 0.01); let lights = 0; stage.scene.traverse((o) => { if (o.type.endsWith("Light")) lights += 1; }); assert.equal(lights, 0, "lights in the neighbours");
  const ups = NEIGHBOUR_SYSTEMS.map((s) => stage.scene.getObjectByName(`motion:${s.id}`)!.getObjectByName("planet:Earth")!.parent!.matrixWorld.elements); ups.forEach((m, i) => near(Math.abs(m[5]) / Math.hypot(m[4], m[5], m[6]), Math.abs(Math.cos(NEIGHBOUR_SYSTEMS[i].tilt)), 0.01, `tilt of ${NEIGHBOUR_SYSTEMS[i].id}`)); await stage.unmount();
  const own = await mount(<SolarSystem clock={() => T} />); await own.frames(1); let mine = 0; own.scene.traverse((o) => { if (o.type === "PointLight") mine += 1; }); assert.equal(mine, 1, "the first system keeps its light"); await own.unmount();
});
test("they are in the full scene once, beside the first", () => {
  const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8").replace(/\s+/g, " "); assert.equal([...src.matchAll(/<NeighbourSystems\b/g)].length, 1); assert.match(src, /<SolarSystem ?\/> ?<\/MotionBody> ?<NeighbourSystems ?\/>/);
  assert.match(readFileSync("src/app/scene/genesis/cosmos/NeighbourSystems.tsx", "utf8"), /import MotionBody/);
});
test("the Moon is as it was, and follows the clock like the planets", async () => {
  let now = T; const stage = await mount(<SolarSystem clock={() => now} />); await stage.frames(2, 0.001); const earth = stage.scene.getObjectByName("planet:Earth")!;
  const moon = (() => { let far: { mesh: import("three").Mesh; d: number } | null = null; const c = earth.matrixWorld.elements; earth.traverse((o) => { const m = o as import("three").Mesh; if (!m.geometry) return; const e = m.matrixWorld.elements, d = Math.hypot(e[12] - c[12], e[14] - c[14]); if (!far || d > far.d) far = { mesh: m, d }; }); return far!.mesh; })();
  moon.geometry.computeBoundingSphere(); near(moon.geometry.boundingSphere!.radius, 0.1, 0.002, "the Moon's size"); assert.equal((moon.material as unknown as { emissiveIntensity: number }).emissiveIntensity, 0.1);
  const angle = () => { const c = earth.matrixWorld.elements, e = moon.matrixWorld.elements; return Math.atan2(e[14] - c[14], e[12] - c[12]); }; const a = angle(); now += 200; await stage.frames(2, 0.001); const turned = Math.abs(Math.atan2(Math.sin(angle() - a), Math.cos(angle() - a))); near(turned, 0.2 * 3.9, 0.03, "the Moon's way in 0.2 s of the clock"); await stage.unmount();
});
