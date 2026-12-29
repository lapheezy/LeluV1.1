/**
 * The motion panel keeps the store moving while it is open, so the numbers
 * it shows count along even when no scene is drawing frames.
 */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { mount } from "./support/fiberStage";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";

// The panel is made of web page elements, which the stage cannot draw.
// Calling it as a plain function runs its hooks all the same.
function Panel({ store }: { store: MotionStore }) {
  MotionPanel({ store });
  return null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("the open panel moves a body on, and stops when it is closed", async () => {
  const store = new MotionStore({ storage: null, now: () => Date.now() });
  const home = { x: 0, y: 0, z: 0 };
  store.body("core", home);
  const res = store.command("core", {
    mode: "cruise",
    destination: { x: 100, y: 0, z: 0 },
    speed: 20,
    acceleration: 5,
  });
  assert.equal(res.ok, true);

  const stage = await mount(<Panel store={store} />);
  await wait(1100);
  const moved = store.body("core", home).position.x;
  assert.ok(moved > 0, `expected the body to have moved, x was ${moved}`);

  await stage.unmount();
  const stopped = store.body("core", home).position.x;
  await wait(1100);
  const later = store.body("core", home).position.x;
  assert.equal(later, stopped, "the closed panel must not move the body on");
});
