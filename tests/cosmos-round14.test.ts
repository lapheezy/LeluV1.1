/**
 * Mission 47.1, round 14: a theme world is smooth and everything in it belongs there. Behaviour where a plain test can
 * have it (who covers the scene, which being stands or glows, what colour it may take, when a painting is made), and
 * source guards for what only a browser can draw. Frame times and pictures are in scripts/environment/frame14.mjs and
 * round14.mjs. No existing test is edited.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { SceneRenderBudget } from "../src/app/scene/genesis/SceneRenderBudget";
import { GLOWS, HUES, STANDS } from "../src/app/scene/genesis/environment/beingSprites";
import { painted, paintNow, texturesOf } from "../src/app/scene/worlds/paintedTexture";
import { FORMS } from "../src/core/environment/forms";
import * as THREE from "three";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("the covered scene knows who covers it, and rests its shader work only behind a theme world", () => {
  const b = new SceneRenderBudget(false, () => 0);
  assert.equal(b.occludedBy("cosmos-theme"), false);
  b.setOccluded("chat", true);
  assert.equal(b.occludedBy("cosmos-theme"), false, "the chat is not a theme world");
  b.setOccluded("cosmos-theme", true);
  assert.equal(b.occludedBy("cosmos-theme"), true);
  b.setOccluded("cosmos-theme", false);
  assert.equal(b.occludedBy("cosmos-theme"), false);
  const gov = read("src/app/scene/genesis/SceneFrameGovernor.tsx");
  assert.match(gov, /!canAsk && getSceneRenderBudget\(\)\.occludedBy\("cosmos-theme"\)/);
  assert.match(gov, /if \(mustRest\(\)\) \{ later\(pass, 1000\); return; \}/);
});

test("every form has a being with a colour of its own world; what grows stands, what burns glows", () => {
  for (const f of FORMS) {
    const [own, spread, s, l] = HUES[f];
    assert.ok(own === null || (own >= 0 && own < 360), `${f} hue`);
    assert.ok(spread > 0 && s > 0 && s <= 100 && l > 0 && l < 100, `${f} colour`);
    if (f !== "handdrawn" && f !== "sprayed") assert.ok(spread <= 40, `${f} keeps to its world's colours (${spread})`);
  }
  const molten = HUES.molten; assert.ok(molten[0]! + molten[1] < 60, "an ember is never green");
  for (const f of ["branching", "petal"] as const) assert.ok(STANDS.has(f) && !GLOWS.has(f), f);
  for (const f of ["fluid", "crystalline", "chromed", "mirrored"] as const) assert.ok(!STANDS.has(f), `${f} floats`);
  assert.match(read("src/app/scene/genesis/environment/AliveLayer.tsx"), /shadowSprite\(\)/, "standing beings have a shadow where they touch the ground");
});

test("a painting waits for its turn, is made once, is kept, and is half as wide on a phone", () => {
  const made: Array<{ width: number; height: number }> = [], g = globalThis as unknown as Record<string, unknown>, was = { w: g.window, d: g.document };
  g.window = { innerWidth: 390, innerHeight: 844, setTimeout: () => 0 };
  g.document = { createElement: () => { const c = { width: 0, height: 0, getContext: () => ({ setTransform() {} }) }; made.push(c); return c; } };
  try {
    let drawn = 0;
    const a = painted("round14-test", 800, 400, () => { drawn++; });
    assert.equal(drawn, 0, "nothing is painted when the world arrives");
    assert.equal(a.version, 0, "and nothing is uploaded");
    assert.deepEqual([made[0].width, made[0].height], [400, 200]);
    assert.equal(paintNow(a), true); assert.equal(drawn, 1); assert.ok(a.version > 0);
    assert.equal(paintNow(a), false, "once");
    const b = painted("round14-test", 800, 400, () => { drawn++; });
    assert.equal(paintNow(b), false); assert.equal(drawn, 1, "a change of quality does not paint it again"); assert.equal(made.length, 1);
    const m = new THREE.ShaderMaterial({ uniforms: { uMap: { value: a }, uX: { value: 1 } } });
    assert.deepEqual(texturesOf(m), [a]);
    assert.deepEqual(texturesOf(new THREE.MeshBasicMaterial({ map: b })), [b]);
  } finally { g.window = was.w; g.document = was.d; }
});

test("a world builds itself piece by piece, and its sky compiles only its own picture", () => {
  const stage = read("src/app/scene/worlds/WorldStage.tsx"), world = read("src/app/scene/worlds/World3D.tsx");
  assert.match(stage, /async function prepareInSlices/);
  assert.match(stage, /o\.layers\.disableAll\(\)/);
  assert.match(stage, /dataset\.built = world\.id/);
  assert.doesNotMatch(stage, /compileAsync/);
  assert.match(world, /defines=\{\{ SKY_TEX: Math\.round\(/);
  for (let i = 1; i <= 12; i++) assert.ok(new RegExp(`SKY_TEX == ${i}\\b`).test(world), `sky ${i} has its own branch`);
  assert.ok(/SKY_TEX == 12\b[\s\S]*?#else\s+\{ \/\/ mirror/.test(world), "the thirteenth sky, mirror, is the last branch");
});

test("the breath and the warp are written on the stage, and the palette moves in small, rare steps", () => {
  const run = read("src/app/scene/genesis/environment/EnvironmentRuntime.tsx");
  for (const v of ["ripple", "bend", "stretch", "shear", "breath", "invert", "cosmos-filter"]) {
    assert.match(run, new RegExp(`keep\\(stage, [^;]*"--alive-${v}"\\)`), v);
    assert.doesNotMatch(run, new RegExp(`root\\.style\\.setProperty\\("--alive-${v}"`), v);
  }
  assert.match(run, /moving \? 180 : 2500/);
});

test("pillars, crystals, ferns, flowers and coral stand on the ground; only their tops sway", () => {
  const d = read("src/app/scene/worlds/DepthLayers.tsx");
  const rooted = /const rooted = ([^;]+);/.exec(d)![1];
  for (const s of ["crystal", "volcano", "flower", "forest", "ocean"]) assert.ok(rooted.includes(`"${s}"`), s);
  assert.match(d, /const yb = rooted \? -1\.7 :/);
  assert.match(d, /uSway \* uv\.y \* uv\.y/);
});

test("Boondocks' people have relief and a shadow on the ground; Peacock's fans have eyed feathers in rows", () => {
  const b = read("src/app/scene/worlds/BoondocksLayers.tsx"), p = read("src/app/scene/worlds/PeacockLayers.tsx");
  assert.match(b, /measureRelief/); assert.match(b, /uRelief/); assert.match(b, /polygonOffset/);
  assert.match(p, /eyeSpot/); assert.match(p, /alphaToCoverage/);
});
