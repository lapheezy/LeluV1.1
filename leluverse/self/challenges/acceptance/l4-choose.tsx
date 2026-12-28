import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import MotionPanel, { FOLLOW_DISTANCES, HOMES } from "../src/app/scene/genesis/cosmos/MotionPanel";
import NeighbourSystems, { NEIGHBOUR_SYSTEMS } from "../src/app/scene/genesis/cosmos/NeighbourSystems";
import { describeMotion } from "../src/core/cosmos/motion/motionForm";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
import { withWindow } from "./support/pageWindow";
const fresh = () => new MotionStore({ storage: null, now: () => 0 });
const offered = async (width: number) => withWindow((page) => {
  Object.assign(page, { innerWidth: width, innerHeight: 800 });
  const html = renderToStaticMarkup(<MotionPanel store={fresh()} />); const list = html.slice(html.indexOf("<select"), html.indexOf("</select>"));
  return [...list.matchAll(/<option[^>]*value="([^"]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
});
test("a wide screen offers every solar system, in order", async () => {
  const list = await offered(1200);
  assert.deepEqual(list.map((o) => o[0]), ["great-core", "core", "solar-system", "solar-system-2", "solar-system-3", "solar-system-4", "zodiac-signs", "zodiac"]);
  assert.deepEqual(list.slice(2, 6).map((o) => o[1]), ["Solar system", "Solar system 2", "Solar system 3", "Solar system 4"]);
});
test("a phone offers only what its scene has", async () => {
  assert.deepEqual((await offered(390)).map((o) => o[0]), ["great-core", "core", "solar-system", "zodiac-signs"]);
});
test("homes and distances come from the one list", () => {
  for (const s of NEIGHBOUR_SYSTEMS) { assert.deepEqual({ ...HOMES[s.id] }, s.home); assert.ok(Math.abs(FOLLOW_DISTANCES[s.id] - 45 * s.scale) < 1e-9); }
  assert.doesNotMatch(readFileSync("src/app/scene/genesis/cosmos/MotionPanel.tsx", "utf8"), /-140|solar-system-3/); assert.doesNotMatch(readFileSync("src/core/cosmos/motion/motionForm.ts", "utf8"), /app\/scene/);
  assert.deepEqual(HOMES["solar-system"], { x: 60, y: -5, z: -50 }); assert.equal(FOLLOW_DISTANCES["solar-system"], 45);
});
test("a traveller stops at a neighbour's sun, and it is said", async () => {
  const store = fresh(); const stage = await mount(<NeighbourSystems store={store} clock={() => 0} />); await stage.frames(1);
  for (const s of NEIGHBOUR_SYSTEMS) assert.ok(Math.abs(store.engine.get(s.id)!.radius - 4 * s.scale) < 1e-9, s.id);
  const s = NEIGHBOUR_SYSTEMS[1]; store.body("ship", { ...s.home, x: s.home.x - 60 }); store.engine.setRadius("ship", 1);
  store.command("ship", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 100 }); store.engine.step(2); const ship = store.engine.get("ship")!;
  assert.ok(Math.abs(s.home.x - ship.position.x - (1 + 4 * s.scale)) < 1e-6, String(ship.position.x));
  assert.match(describeMotion(ship), /^Stopped at solar system 3\.?$/); assert.match(describeMotion({ ...ship, touching: "solar-system-17" }), /^Stopped at solar system 17\.?$/); assert.match(describeMotion({ ...ship, touching: "solar-system" }), /^Stopped at the solar system\.?$/);
  await stage.unmount();
});
