import test from "node:test";
import assert from "node:assert/strict";
import Pace from "../src/core/environment/pace";
const run = (p: Pace, ms: number, seconds: number) => { const out: string[] = []; for (let t = 0; t < seconds * 1000; t += ms) { const c = p.frame(ms); if (c) out.push(c); } return out; };

test("an easy device rises, one that warms up later comes down again, and it does not flicker", () => {
  const p = new Pace("medium");
  assert.deepEqual(run(p, 16.7, 14), ["high"]);
  assert.deepEqual(run(p, 40, 8), ["medium"]);
  assert.deepEqual(run(p, 16.7, 30), [], "high was too slow a moment ago: it waits");
  assert.deepEqual(run(p, 16.7, 60), ["high"]);
});
test("a very slow device goes straight down, one level at a time, and stops at the lowest", () => {
  const p = new Pace("medium");
  assert.deepEqual(run(p, 90, 20), ["low"]);
  assert.equal(p.tier, "low");
  assert.ok(p.ms! > 80);
});
test("coming back from another tab is not a slow frame; a steady middle changes nothing", () => {
  const p = new Pace("medium");
  run(p, 24, 5);
  assert.equal(p.frame(9000), null);
  assert.deepEqual(run(p, 24, 30), []);
});
