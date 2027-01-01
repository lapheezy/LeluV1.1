/**
 * ==========================================================
 * LÉLU — CHOOSE ANY SOLAR SYSTEM
 *
 * CATEGORY: unit. No network, no WebGL.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import MotionPanel, {
  FOLLOW_DISTANCES,
  HOMES,
} from "../src/app/scene/genesis/cosmos/MotionPanel";
import { NEIGHBOUR_SYSTEMS } from "../src/app/scene/genesis/cosmos/NeighbourSystems";
import { describeMotion } from "../src/core/cosmos/motion/motionForm";
import type { MotionState } from "../src/core/cosmos/motion/MotionEngine";

function panel(store: MotionStore) {
  return renderToStaticMarkup(<MotionPanel store={store} />);
}

test("the panel offers every neighbour system, right after the solar system", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  const markup = panel(store);
  const ids = [...markup.matchAll(/<option[^>]*value="([^"]+)"/g)].map((m) => m[1]);
  const start = ids.indexOf("solar-system");
  assert.ok(start >= 0, "the solar system is offered");
  NEIGHBOUR_SYSTEMS.forEach((sys, i) => {
    assert.equal(ids[start + 1 + i], sys.id, `${sys.id} stands right after the solar system`);
  });
  assert.match(markup, /Solar system 2/);
  assert.match(markup, /Solar system 3/);
  assert.match(markup, /Solar system 4/);
});

test("each neighbour has a home and a follow distance of 45 * scale", () => {
  for (const sys of NEIGHBOUR_SYSTEMS) {
    assert.deepEqual(HOMES[sys.id], sys.home);
    assert.equal(FOLLOW_DISTANCES[sys.id], 45 * sys.scale);
  }
});

test("the panel registers every neighbour in the store", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  panel(store);
  for (const sys of NEIGHBOUR_SYSTEMS) {
    const body = store.engine.get(sys.id);
    assert.ok(body, `${sys.id} is known to the store`);
    assert.deepEqual(body!.home, sys.home);
  }
});

test("touching a neighbour reads as stopped at that solar system", () => {
  const base: MotionState = {
    id: "solar-system-2",
    home: { x: 0, y: 0, z: 0 },
    mode: "still",
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    speed: 0,
    command: { mode: "still" },
    paused: false,
    timeScale: 1,
    elapsed: 0,
    arrived: false,
    physical: true,
  };
  assert.equal(describeMotion({ ...base, touching: "solar-system-2" }), "Stopped at solar system 2");
  assert.equal(describeMotion({ ...base, touching: "solar-system-3" }), "Stopped at solar system 3");
  assert.equal(describeMotion({ ...base, touching: "solar-system-4" }), "Stopped at solar system 4");
});
