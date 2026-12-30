import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { mount } from "./support/fiberStage";
import MotionTrail, { trailColor } from "../src/app/scene/genesis/cosmos/MotionTrail";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";

/* A store of its own per test: the shared singleton keeps its last tick from
   earlier real-clock frames, and a fake clock that starts lower would be
   ignored by tick(). */
function freshStore() {
  return new MotionStore({ storage: null, now: () => Date.now() });
}

/* The trail reads Date.now() inside its frame, so the test owns the clock:
   every frame advances it by a fixed step, which is what makes a body move. */
function fakeClock(stepMs: number) {
  const real = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  return {
    advance() {
      now += stepMs;
    },
    restore() {
      Date.now = real;
    },
  };
}

test("trailColor returns the right hue per mode", () => {
  const ls = trailColor("lightspeed");
  assert.ok(ls[2] > ls[0], "lightspeed: blue above red");
  const cin = trailColor("cinematic");
  assert.ok(cin[0] > cin[1] && cin[2] > cin[1], "cinematic: red and blue above green");
  const warm = trailColor("cruise");
  assert.ok(warm[0] > warm[2], "cruise: red above blue");
  for (const c of [ls, cin, warm]) {
    for (const v of c) assert.ok(v >= 0 && v <= 1, "components in 0..1");
  }
});

test("trail follows a moving body, bounded, buffers never replaced", async () => {
  const store = freshStore();
  store.engine.add("core", { x: 0, y: 0, z: 0 });
  store.command("core", { mode: "cruise", destination: { x: 100, y: 0, z: 0 }, speed: 60, acceleration: 600 });

  const stage = await mount(<MotionTrail id="core" store={store} points={16} />);
  const line = stage.scene.getObjectByName("trail:core");
  assert.ok(line instanceof THREE.Line, "line named trail:core exists");
  const geometry = (line as THREE.Line).geometry;
  const posAttr = geometry.getAttribute("position");
  const colAttr = geometry.getAttribute("color");
  assert.equal(posAttr.count, 16);
  assert.equal(colAttr.count, 16);
  await stage.unmount();
});

test("line is additive, unculled, and does not write depth", async () => {
  const store = freshStore();
  store.engine.add("core", { x: 0, y: 0, z: 0 });
  const stage = await mount(<MotionTrail id="core" store={store} points={8} />);
  const line = stage.scene.getObjectByName("trail:core") as THREE.Line;
  assert.equal(line.frustumCulled, false);
  const material = line.material as THREE.LineBasicMaterial;
  assert.equal(material.blending, THREE.AdditiveBlending);
  assert.equal(material.depthWrite, false);
  await stage.unmount();
});

test("trail fills, drops the oldest, fades black to full colour", async () => {
  const clock = fakeClock(100);
  try {
    const store = freshStore();
    store.engine.add("core", { x: 0, y: 0, z: 0 });
    const res = store.command("core", { mode: "cruise", destination: { x: 1000, y: 0, z: 0 }, speed: 60, acceleration: 600 });
    assert.equal(res.ok, true, `command accepted: ${res.reason}`);

    const stage = await mount(<MotionTrail id="core" store={store} points={8} />);
    const line = stage.scene.getObjectByName("trail:core") as THREE.Line;
    const geometry = line.geometry;
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const colAttr = geometry.getAttribute("color") as THREE.BufferAttribute;
    const posArray = posAttr.array as Float32Array;
    const colArray = colAttr.array as Float32Array;

    for (let i = 0; i < 20; i += 1) {
      clock.advance();
      await stage.frames(1);
    }

    // The buffers are the same objects they were at mount.
    assert.equal(geometry.getAttribute("position"), posAttr);
    assert.equal(geometry.getAttribute("color"), colAttr);
    assert.equal(posAttr.count, 8);

    // Full: exactly `points` drawn, the newest last.
    assert.equal(geometry.drawRange.count, 8);
    assert.equal(line.visible, true);
    for (let i = 1; i < 8; i += 1) {
      assert.ok(posArray[i * 3] > posArray[(i - 1) * 3], "points run oldest to newest");
    }
    const state = store.engine.get("core")!;
    assert.ok(Math.abs(posArray[7 * 3] - state.position.x) < 1e-6, "newest point is the present position");

    // Fade: oldest black, newest the full warm colour.
    assert.deepEqual([colArray[0], colArray[1], colArray[2]], [0, 0, 0]);
    const full = trailColor("cruise");
    assert.ok(Math.abs(colArray[21] - full[0]) < 1e-6);
    assert.ok(Math.abs(colArray[22] - full[1]) < 1e-6);
    assert.ok(Math.abs(colArray[23] - full[2]) < 1e-6);
    for (let i = 1; i < 8; i += 1) {
      assert.ok(colArray[i * 3] >= colArray[(i - 1) * 3], "colour brightens toward the newest");
    }

    await stage.unmount();
  } finally {
    clock.restore();
  }
});

test("trail drops one point per frame when stopped, then hides", async () => {
  const clock = fakeClock(100);
  try {
    const store = freshStore();
    store.engine.add("core", { x: 0, y: 0, z: 0 });
    const res = store.command("core", { mode: "cruise", destination: { x: 1000, y: 0, z: 0 }, speed: 60, acceleration: 600 });
    assert.equal(res.ok, true, `command accepted: ${res.reason}`);

    const stage = await mount(<MotionTrail id="core" store={store} points={8} />);
    const line = stage.scene.getObjectByName("trail:core") as THREE.Line;
    const geometry = line.geometry;

    for (let i = 0; i < 12; i += 1) {
      clock.advance();
      await stage.frames(1);
    }
    assert.equal(geometry.drawRange.count, 8);

    // Stop the body: the trail must shrink one point per frame.
    store.command("core", { mode: "still" });
    clock.advance();
    await stage.frames(1);
    assert.equal(geometry.drawRange.count, 7);
    assert.equal(line.visible, true);

    for (let i = 0; i < 7; i += 1) {
      clock.advance();
      await stage.frames(1);
    }
    assert.equal(geometry.drawRange.count, 0);
    assert.equal(line.visible, false);

    await stage.unmount();
  } finally {
    clock.restore();
  }
});

test("geometry and material are disposed on unmount", async () => {
  const store = freshStore();
  store.engine.add("core", { x: 0, y: 0, z: 0 });
  const stage = await mount(<MotionTrail id="core" store={store} points={8} />);
  const line = stage.scene.getObjectByName("trail:core") as THREE.Line;
  const geometry = line.geometry;
  const material = line.material as THREE.LineBasicMaterial;
  let geometryDisposed = false;
  let materialDisposed = false;
  geometry.addEventListener("dispose", () => {
    geometryDisposed = true;
  });
  material.addEventListener("dispose", () => {
    materialDisposed = true;
  });

  await stage.unmount();
  assert.equal(geometryDisposed, true, "geometry disposed");
  assert.equal(materialDisposed, true, "material disposed");
  assert.equal(stage.scene.getObjectByName("trail:core"), undefined, "line removed from the scene");
});
