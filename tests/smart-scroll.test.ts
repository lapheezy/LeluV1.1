/** LÉLU scrolls by herself; Heru's touch, keys or voice stop her at once, and she carries on when he is done. */
import "./support/browserStorage";
import test from "node:test";
import assert from "node:assert/strict";

import { CARRY_ON_AFTER_MS, SmartScroll, UNSENT_WAIT_MS, glideStep, readStep, scrollWish } from "../src/core/interface/SmartScroll";
import { directPlanFor } from "../src/core/router/DirectResolver";
import { INTERFACE_EXECUTORS } from "../src/core/interface/InterfaceTools";

test("a finger stops her at once; she carries on by herself after he lets go", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const smart = new SmartScroll();
  const heard: boolean[] = [];
  smart.subscribe((free) => heard.push(free));
  smart.hold("touch");
  assert.equal(smart.isFree(), false);
  assert.deepEqual(heard, [false], "told at once, not after a delay");
  t.mock.timers.tick(60_000);
  assert.equal(smart.isFree(), false, "as long as the finger is down");
  smart.release("touch");
  t.mock.timers.tick(CARRY_ON_AFTER_MS - 1);
  assert.deepEqual(heard, [false]);
  t.mock.timers.tick(1);
  assert.deepEqual(heard, [false, true]);
});

test("speaking over a touch: she waits for the last of them", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const smart = new SmartScroll();
  smart.hold("voice");
  smart.hold("touch");
  smart.release("touch");
  t.mock.timers.tick(30_000);
  assert.equal(smart.isFree(), false, "he is still speaking");
  smart.release("voice");
  t.mock.timers.tick(CARRY_ON_AFTER_MS);
  assert.equal(smart.isFree(), true);
  smart.release("voice");
  assert.equal(smart.isFree(), true, "a second end of the same sentence is nothing new");
});

test("a shorter wait never cuts a longer one", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const smart = new SmartScroll();
  smart.pause(UNSENT_WAIT_MS);
  smart.pause(CARRY_ON_AFTER_MS);
  t.mock.timers.tick(CARRY_ON_AFTER_MS);
  assert.equal(smart.isFree(), false);
  t.mock.timers.tick(UNSENT_WAIT_MS);
  assert.equal(smart.isFree(), true);
});

test("turned off she stays off, and turned on she moves at once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const smart = new SmartScroll();
  const heard: boolean[] = [];
  smart.subscribe((free) => heard.push(free));
  smart.setOff(true);
  t.mock.timers.tick(600_000);
  assert.equal(smart.isFree(), false);
  smart.pause();
  smart.setOff(false);
  assert.equal(smart.isFree(), true);
  assert.deepEqual(heard, [false, true]);
});

test("following reaches the newest line without overshooting; reading keeps a steady pace", () => {
  let at = 0;
  let frames = 0;
  while (at < 900) {
    const next = glideStep(at, 900, 16.7);
    assert.ok(next > at && next <= 900);
    at = next;
    frames += 1;
  }
  assert.ok(frames < 70, `it arrives in about a second: ${frames} frames`);
  assert.equal(readStep(0, 1000, 50, 40), 2);
  assert.equal(readStep(0, 1000, 5000, 40), 10, "coming back to the page after a pause is not a jump");
  assert.equal(readStep(999.5, 1000, 100, 40), 1000);
});

test("he can say it: stop scrolling, scroll again", async () => {
  for (const said of ["stop scrolling", "LÉLU, stop scrolling please", "don't scroll", "pause the scrolling", "Stop auto-scrolling!"]) assert.equal(scrollWish(said), "stop", said);
  for (const said of ["scroll again", "keep scrolling", "LÉLU resume smart scrolling", "start scrolling again"]) assert.equal(scrollWish(said), "start", said);
  for (const said of ["stop", "how does scrolling work", "stop the build and scroll through the logs", "write about the scroll of Ani"]) assert.equal(scrollWish(said), null, said);
  const plan = directPlanFor("stop scrolling")!;
  assert.deepEqual([plan.explicit, plan.steps[0].tool, plan.steps[0].args], [true, "interface.smart_scroll", { action: "stop" }]);
  const tool = INTERFACE_EXECUTORS.find((item) => item.id === "interface.smart_scroll")!;
  await tool.run({ action: "stop" } as never);
  assert.equal(SmartScroll.getInstance().isOff(), true);
  await tool.run({ action: "start" } as never);
  assert.equal(SmartScroll.getInstance().isOff(), false);
});
