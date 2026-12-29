import assert from "node:assert/strict";
import { test } from "node:test";
import { MotionStore, type KeyValue } from "../src/core/cosmos/motion/MotionStore";

/* Written by the reviewer: LÉLU repaired this fault but left out its test. */
function travelled(closed: boolean): number {
  const kept = new Map<string, string>();
  const storage: KeyValue = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
  let t = 0;
  const now = () => t;
  let store = new MotionStore({ storage, now });
  store.body("a", { x: 0, y: 0, z: 0 });
  store.tick(0);
  const sent = store.command("a", { mode: "highspeed", destination: { x: 5000, y: 0, z: 0 }, speed: 5, acceleration: 1, multiplier: 20 });
  assert.ok(sent.ok, sent.reason);
  store.save();
  if (closed) {
    store = new MotionStore({ storage, now });
    t = 90_000;
    store.tick(t);
  } else {
    for (let i = 0; i < 90; i++) { t += 1000; store.tick(t); }
  }
  return store.engine.get("a")!.position.x;
}

test("a journey that gathers speed arrives where it would have with the page open", () => {
  const open = travelled(false);
  assert.ok(open > 400, `it really travels: ${open}`);
  assert.ok(Math.abs(open - travelled(true)) < 1, `open ${open}, closed ${travelled(true)}`);
});
