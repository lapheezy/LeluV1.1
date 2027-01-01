/**
 * ==========================================================
 * LÉLU — MOTION FORM & MOTION PANEL
 *
 * CATEGORY: unit. No network, no WebGL.
 *
 * RUN: npx tsx --tsconfig tsconfig.app.json --test tests/motion-form.test.tsx
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  DEFAULT_FORM,
  commandFromForm,
  describeMotion,
  travelEstimate,
  type MotionForm,
} from "../src/core/cosmos/motion/motionForm";
import type { MotionState } from "../src/core/cosmos/motion/MotionEngine";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";

function state(over: Partial<MotionState> = {}): MotionState {
  return {
    id: "core",
    home: { x: 0, y: 0, z: -25 },
    mode: "still",
    position: { x: 0, y: 0, z: -25 },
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

const form = (over: Partial<MotionForm> = {}): MotionForm => ({ ...DEFAULT_FORM, ...over });

/* ------------------------------ direction ------------------------------ */

test("heading 0 is -z, 90 is +x, climb 90 is +y", () => {
  const s = state();
  const straight = commandFromForm(form({ mode: "cruise", heading: 0, climb: 0, distance: 0 }), s);
  assert.ok(straight.direction);
  assert.ok(Math.abs(straight.direction!.x) < 1e-9);
  assert.ok(Math.abs(straight.direction!.y) < 1e-9);
  assert.ok(Math.abs(straight.direction!.z + 1) < 1e-9, "heading 0 points to -z");

  const east = commandFromForm(form({ mode: "cruise", heading: 90, climb: 0, distance: 0 }), s);
  assert.ok(Math.abs(east.direction!.x - 1) < 1e-9, "heading 90 points to +x");
  assert.ok(Math.abs(east.direction!.z) < 1e-9);

  const up = commandFromForm(form({ mode: "cruise", heading: 0, climb: 90, distance: 0 }), s);
  assert.ok(Math.abs(up.direction!.y - 1) < 1e-9, "climb 90 points to +y");
});

test("distance 0 goes on for ever, otherwise the destination is that far from the position", () => {
  const s = state({ position: { x: 10, y: 0, z: 0 } });
  const forever = commandFromForm(form({ mode: "cruise", distance: 0 }), s);
  assert.equal(forever.destination, undefined);
  assert.ok(forever.direction);

  const there = commandFromForm(form({ mode: "cruise", heading: 90, climb: 0, distance: 30 }), s);
  assert.equal(there.direction, undefined);
  assert.ok(there.destination);
  assert.ok(Math.abs(there.destination!.x - 40) < 1e-9);
  assert.ok(Math.abs(there.destination!.y) < 1e-9);
  assert.ok(Math.abs(there.destination!.z) < 1e-9);
});

test("an orbit goes around the body's home with angles in radians", () => {
  const s = state({ home: { x: 60, y: -5, z: -50 } });
  const cmd = commandFromForm(form({ mode: "orbit", inclination: 30, semiMajor: 12, period: 90 }), s);
  assert.equal(cmd.mode, "orbit");
  assert.deepEqual(cmd.center, { x: 60, y: -5, z: -50 });
  assert.ok(cmd.orbit);
  assert.equal(cmd.orbit!.semiMajor, 12);
  assert.equal(cmd.orbit!.period, 90);
  assert.ok(Math.abs(cmd.orbit!.inclination - Math.PI / 6) < 1e-9, "inclination is in radians");
});

test("still, drift, lightspeed and cinematic carry only what they use", () => {
  const s = state();
  assert.deepEqual(commandFromForm(form({ mode: "still" }), s), { mode: "still" });

  const drift = commandFromForm(form({ mode: "drift", speed: 3 }), s);
  assert.equal(drift.mode, "drift");
  assert.equal(drift.speed, 3);
  assert.ok(drift.direction);

  const light = commandFromForm(form({ mode: "lightspeed", beta: 0.8, distance: 0 }), s);
  assert.equal(light.beta, 0.8);
  assert.ok(light.direction);

  const cine = commandFromForm(form({ mode: "cinematic", multiplier: 4 }), s);
  assert.equal(cine.multiplier, 4);
  assert.ok(cine.direction);
});

/* ------------------------------ sentences ------------------------------ */

test("describeMotion says resting, paused or moving, the mode and the speed", () => {
  const resting = describeMotion(state());
  assert.match(resting, /resting/i);
  assert.match(resting, /still/i);
  assert.match(resting, /units per second/i);

  const paused = describeMotion(state({ mode: "cruise", speed: 4, paused: true }));
  assert.match(paused, /paused/i);
  assert.match(paused, /cruise/i);
  assert.match(paused, /4 units per second/);

  const moving = describeMotion(state({ mode: "drift", speed: 2.5 }));
  assert.match(moving, /moving/i);
  assert.match(moving, /drift/i);
  assert.match(moving, /2\.5 units per second/);
});

test("lightspeed names the percentage of light speed, cinematic says it is not physics", () => {
  const light = describeMotion(
    state({ mode: "lightspeed", speed: 150, command: { mode: "lightspeed", beta: 0.5 } }),
  );
  assert.match(light, /50% of light speed/);

  const cine = describeMotion(state({ mode: "cinematic", speed: 300 }));
  assert.match(cine, /camera effect, not physics/);
});

/* ---------------------------- travel estimate --------------------------- */

test("travelEstimate gives seconds to the destination, or null", () => {
  const going = state({
    mode: "cruise",
    speed: 10,
    position: { x: 0, y: 0, z: 0 },
    command: { mode: "cruise", destination: { x: 100, y: 0, z: 0 }, speed: 10, acceleration: 1 },
  });
  assert.equal(travelEstimate(going), 10);

  assert.equal(travelEstimate(state({ mode: "cruise", speed: 10, command: { mode: "cruise", direction: { x: 0, y: 0, z: -1 } } })), null, "no destination, no estimate");
  assert.equal(travelEstimate(state({ ...going, paused: true })), null, "paused is not moving");
  assert.equal(travelEstimate(state()), null, "resting has no estimate");
});

/* -------------------------------- panel -------------------------------- */

function panel(store: MotionStore) {
  return renderToStaticMarkup(<MotionPanel store={store} />);
}

test("the panel draws the controls a person needs", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  const markup = panel(store);

  assert.match(markup, /<section[^>]*aria-label="Motion controls"/);
  assert.match(markup, /<select[^>]*aria-label="Object"/);
  assert.match(markup, /<select[^>]*aria-label="Motion mode"/);
  assert.match(markup, /role="status"/);
  assert.match(markup, /LÉLU Core/);
  assert.match(markup, /Solar system/);
  assert.match(markup, /Zodiac/);
  assert.match(markup, /<option[^>]*value="great-core"[^>]*selected/, "the Great Core is chosen first");
  assert.match(markup, /value="core"/);
  assert.match(markup, /value="solar-system"/);
  assert.match(markup, /value="zodiac-signs"/);
  assert.match(markup, /value="zodiac"/);
  assert.match(markup, /Zodiac wheel/);
  assert.match(markup, /Zodiac observatory/);
  for (const mode of ["still", "cruise", "orbit", "drift", "highspeed", "lightspeed", "cinematic"]) {
    assert.match(markup, new RegExp(`value="${mode}"`), `mode ${mode} is offered`);
  }
  assert.match(markup, />Go</);
  assert.match(markup, />Pause</);
  assert.match(markup, />Return home</);
  assert.match(markup, /aria-label="Time"/);
  assert.doesNotMatch(markup, /<button(?![^>]*type="button")/, "every button is type=button");
  assert.match(markup, /type="range"/);
});

test("the panel knows all eight bodies after it is drawn once", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  panel(store);
  const ids = store.engine.list().map((b) => b.id).sort();
  assert.deepEqual(ids, [
    "core",
    "great-core",
    "solar-system",
    "solar-system-2",
    "solar-system-3",
    "solar-system-4",
    "zodiac",
    "zodiac-signs",
  ]);
  assert.deepEqual(store.engine.get("great-core")!.home, { x: 0, y: 1.15, z: 0 });
  const core = store.engine.get("core")!;
  assert.deepEqual(core.home, { x: 0, y: 0, z: -25 });
  assert.deepEqual(store.engine.get("solar-system")!.home, { x: 60, y: -5, z: -50 });
  assert.deepEqual(store.engine.get("zodiac-signs")!.home, { x: 0, y: 0, z: -30 });
  assert.deepEqual(store.engine.get("zodiac")!.home, { x: 100, y: 10, z: -90 });
  assert.deepEqual(store.engine.get("solar-system-2")!.home, { x: -140, y: 20, z: 60 });
  assert.deepEqual(store.engine.get("solar-system-3")!.home, { x: 40, y: -60, z: 150 });
  assert.deepEqual(store.engine.get("solar-system-4")!.home, { x: 180, y: 40, z: 40 });
});

test("touching the wheel and touching the observatory read differently", () => {
  assert.equal(describeMotion(state({ touching: "zodiac-signs" })), "Stopped at the zodiac wheel");
  assert.equal(describeMotion(state({ touching: "zodiac" })), "Stopped at the zodiac");
});

test("the status line is the sentence from describeMotion", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  store.body("great-core", { x: 0, y: 1.15, z: 0 });
  store.command("great-core", { mode: "drift", direction: { x: 0, y: 0, z: -1 }, speed: 3 });
  const markup = panel(store);
  const status = markup.slice(markup.indexOf('role="status"'));
  assert.match(status, /moving/i);
  assert.match(status, /drift/i);
  assert.match(status, /3 units per second/);
});
