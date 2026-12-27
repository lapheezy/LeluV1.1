import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("with the panel open and no scene, bodies move on by the real time; once it is closed the panel leaves them alone", async () => {
  const store = new MotionStore({ storage: null, now: () => Date.now() });
  function Hooks() { MotionPanel({ store }); return null; }
  const stage = await mount(<Hooks />);
  store.body("core", { x: 0, y: 0, z: -25 });
  store.tick(Date.now());
  assert.equal(store.command("core", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 }).ok, true);
  const t0 = Date.now(), at = () => store.engine.get("core")!.position.x;
  await wait(1700);
  const x = at(), most = ((Date.now() - t0) / 1000) * 10 + 0.5;
  assert.ok(x >= 8, `after 1.7 s at 10 units a second the body is at ${x}`);
  assert.ok(x <= most, `not faster than time itself: ${x} of at most ${most}`);
  await stage.unmount();
  const closed = at();
  await wait(1200);
  assert.equal(at(), closed, "the panel still moves the store after it was closed");
});

test("the timer is still cleared and nothing else moves the store", () => {
  const code = readFileSync("src/app/scene/genesis/cosmos/MotionPanel.tsx", "utf8");
  assert.match(code, /clearInterval/);
  assert.doesNotMatch(code, /engine\.step/);
});
