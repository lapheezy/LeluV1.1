import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import SolarSystem from "../src/app/scene/genesis/cosmos/SolarSystem";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const at = (x = 0, y = 0, z = 0) => ({ x, y, z });
const T = 1_700_000_000_000;
const near = (a: number, b: number, m = "") => assert.ok(Math.abs(a - b) < 1e-3, `${m} expected ${b}, got ${a}`);
const world = async () => {
  let now = T; mock.method(Date, "now", () => now);
  const store = new MotionStore({ storage: null, now: () => now });
  let renders = 0; const Child = () => { renders += 1; return <mesh name="child" position={[100, 10, -90]} />; };
  const stage = await mount(<><MotionBody id="solar-system" home={at(60, -5, -50)} store={store}><SolarSystem /></MotionBody><MotionBody id="zodiac" home={at(100, 10, -90)} offset store={store}><Child /></MotionBody></>);
  return { store, stage, renders: () => renders, go: async (n: number, s: number) => { for (let i = 0; i < n; i += 1) { now += s * 1000; await stage.frames(1, s); } } };
};
const pos = (stage: Awaited<ReturnType<typeof mount>>, name: string) => { const o = stage.scene.getObjectByName(name); assert.ok(o, `there is no object named ${name}`); const e = o.matrixWorld.elements; return at(e[12], e[13], e[14]); };
test("without a command everything is where it was", async () => {
  const w = await world(); await w.go(3, 0.1);
  assert.deepEqual(pos(w.stage, "motion:solar-system"), at(60, -5, -50)); assert.deepEqual(pos(w.stage, "motion:zodiac"), at()); assert.deepEqual(pos(w.stage, "child"), at(100, 10, -90));
  const outer = w.stage.scene.getObjectByName("motion:solar-system")!.children[0]; near(outer.position.length(), 0, "SolarSystem is drawn around its own origin:");
  await w.stage.unmount(); mock.restoreAll();
});
test("one moves, the other stays, and the planets move with their sun", async () => {
  const w = await world(); await w.go(1, 0.1);
  assert.ok(w.store.command("solar-system", { mode: "drift", direction: at(1), speed: 10 }).ok); await w.go(20, 0.5);
  near(pos(w.stage, "motion:solar-system").x, 160, "10 seconds at speed 10, however many bodies tick:"); near(pos(w.stage, "child").x, 100, "the zodiac:");
  const sun = pos(w.stage, "motion:solar-system"); const planets: number[] = [];
  w.stage.scene.getObjectByName("motion:solar-system")!.traverse((o) => { const e = o.matrixWorld.elements; if (o.type === "Mesh") planets.push(Math.hypot(e[12] - sun.x, e[14] - sun.z)); });
  assert.ok(planets.some((r) => r > 4 && r < 7) && Math.max(...planets) < 45, "planets kept their distances from the sun");
  w.store.command("zodiac", { mode: "drift", direction: at(0, 1), speed: 2 }); await w.go(10, 0.5); near(pos(w.stage, "child").y, 20, "the zodiac after its own command:"); near(pos(w.stage, "motion:solar-system").x, 210);
  assert.ok(w.renders() <= 2, `children rendered ${w.renders()} times in 31 frames`); await w.stage.unmount(); mock.restoreAll();
});
test("the three are wrapped in the Cosmos, on a phone too", () => {
  const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8").replace(/\s+/g, " ");
  const inside = (child: string) => [...src.matchAll(new RegExp(`<MotionBody ([^>]*?)>\\s*<${child}\\b`, "g"))].map((m) => m[1]);
  for (const [child, id, offset, times] of [["SolarSystem", "solar-system", false, 1], ["LeluCore", "core", true, 1], ["ZodiacObservatoryVisual", "zodiac", true, 1], ["LeanZodiacWheel", "zodiac", true, 2]] as const) {
    const uses = inside(child); assert.equal(uses.length, times, `<${child}> directly inside a MotionBody`); assert.equal([...src.matchAll(new RegExp(`<${child}\\b`, "g"))].length, times, `every <${child}> is wrapped`);
    for (const u of uses) { assert.match(u, new RegExp(`id=(\\{?["'\`])${id}["'\`]`)); assert.match(u, /home=\{/); assert.equal(/\boffset(?!=\{false\})/.test(u), offset, `offset on ${child}`); }
  }
  assert.match(src, /x: 60, y: -5, z: -50/); assert.match(src, /x: 0, y: 0, z: -25/); assert.match(src, /x: 100, y: 10, z: -90/);
});
