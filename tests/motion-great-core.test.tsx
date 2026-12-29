/**
 * ==========================================================
 * LÉLU — THE GREAT CORE CAN TRAVEL
 *
 * CATEGORY: unit. No network, no WebGL.
 *
 * RUN: npx tsx --tsconfig tsconfig.app.json --test tests/motion-great-core.test.tsx
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { describeMotion } from "../src/core/cosmos/motion/motionForm";
import type { MotionState } from "../src/core/cosmos/motion/MotionEngine";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import MotionPanel, { HOMES } from "../src/app/scene/genesis/cosmos/MotionPanel";

function state(over: Partial<MotionState> = {}): MotionState {
  return {
    id: "great-core",
    home: { x: 0, y: 1.15, z: 0 },
    mode: "still",
    position: { x: 0, y: 1.15, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    speed: 0,
    command: { mode: "still" },
    paused: false,
    timeScale: 1,
    elapsed: 0,
    arrived: false,
    physical: true,
    ...over,
  };
}

test("the great Core has a home of its own, in the middle of the picture", () => {
  assert.deepEqual(HOMES["great-core"], { x: 0, y: 1.15, z: 0 });
});

test("the panel opens on the great Core and offers it first", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  const markup = renderToStaticMarkup(<MotionPanel store={store} />);

  assert.match(markup, /<option[^>]*value="great-core"[^>]*selected/, "the Great Core is chosen first");
  assert.match(markup, /Great Core/);
  assert.match(markup, /LÉLU Core, farther out/);

  const first = markup.indexOf('value="great-core"');
  const second = markup.indexOf('value="core"');
  assert.ok(first >= 0 && second > first, "great-core is listed before core");
});

test("the great Core is registered at its home and can be sent away", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  renderToStaticMarkup(<MotionPanel store={store} />);

  const body = store.engine.get("great-core");
  assert.ok(body, "the great Core is a body of the store");
  assert.deepEqual(body!.home, { x: 0, y: 1.15, z: 0 });

  const res = store.command("great-core", {
    mode: "cruise",
    destination: { x: 10, y: 1.15, z: 0 },
    speed: 5,
    acceleration: 2,
  });
  assert.equal(res.ok, true, res.reason);

  store.tick(1000);
  store.tick(2000);
  const moved = store.engine.get("great-core")!;
  assert.ok(moved.position.x > 0, "the great Core left its home");
});

test("describeMotion says the great Core is where the body stopped", () => {
  const line = describeMotion(state({ touching: "great-core" }));
  assert.equal(line, "Stopped at the great Core");
});
