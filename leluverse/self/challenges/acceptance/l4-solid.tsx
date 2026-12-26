import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import { describeMotion } from "../src/core/cosmos/motion/motionForm";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";

test("the Core stops at the sun, and it is said", async () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  const stage = await mount(<><MotionBody id="core" home={{ x: 0, y: -5, z: -50 }} radius={2} store={store} /><MotionBody id="solar-system" home={{ x: 60, y: -5, z: -50 }} radius={4} store={store} /><MotionBody id="ghost" home={{ x: 0, y: -5, z: -50 }} store={store} /></>);
  await stage.frames(1);
  assert.deepEqual(["core", "solar-system", "ghost"].map((id) => store.engine.get(id)!.radius), [2, 4, 0]);
  for (const id of ["core", "ghost"]) store.command(id, { mode: "lightspeed", direction: { x: 1, y: 0, z: 0 }, beta: 0.99 });
  store.engine.step(1);
  const core = store.engine.get("core")!;
  assert.ok(Math.abs(core.position.x - 54) < 1e-6, String(core.position.x));
  assert.ok(store.engine.get("ghost")!.position.x > 200);
  assert.match(describeMotion(core), /^Stopped at the solar system\.?$/);
  assert.match(describeMotion({ ...core, touching: "core" }), /^Stopped at the LÉLU Core\.?$/);
  assert.match(describeMotion({ ...core, touching: "zodiac" }), /^Stopped at the zodiac\.?$/);
  assert.match(describeMotion({ ...core, touching: "comet-7" }), /^Stopped at comet-7\.?$/);
  await stage.unmount();
});
test("the real scene gives the Core and the sun their size, in both versions", () => {
  const tags = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8").match(/<MotionBody[^>]*>/g)!;
  const of = (id: string) => tags.filter((t) => t.includes(`id="${id}"`));
  assert.ok(of("core").length >= 2 && of("core").every((t) => t.includes("radius={2}")), "core");
  assert.ok(of("solar-system").length >= 2 && of("solar-system").every((t) => t.includes("radius={4}")), "solar-system");
  assert.ok(of("zodiac").every((t) => !t.includes("radius")), "zodiac");
});
