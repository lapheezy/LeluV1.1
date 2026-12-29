import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  BODY_MODES,
  BODY_MODE_EARTH_MIX,
  BODY_MODE_LABEL,
  bodyModeTarget,
  mergeBandFor,
  parseBodyModeCommand,
  stepBodyMorph,
} from "../src/core/world/bodyMode";
import {
  getBodyViewState,
  setBodyMode,
  subscribeBody,
  tickBodyMorph,
} from "../src/app/scene/genesis/body/bodyState";
import { BODY_EXECUTORS, BODY_TOOLS } from "../src/core/world/BodyTools";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/* ----------------------------- commands ----------------------------- */

test("the four real commands choose the right look of the one body", () => {
  assert.equal(parseBodyModeCommand("show me the Earth"), "earth");
  assert.equal(parseBodyModeCommand("back to the core"), "core");
  assert.equal(parseBodyModeCommand("merge them"), "merged");
  assert.equal(parseBodyModeCommand("Earth and core together"), "merged");
});

test("command variants and accents are understood", () => {
  const earth = [
    "LÉLU, show me the earth.",
    "show earth",
    "switch to earth",
    "earth mode",
    "become the Earth",
    "please open earth",
    "take me to earth",
  ];
  for (const text of earth) assert.equal(parseBodyModeCommand(text), "earth", text);

  const core = [
    "Back to the core!",
    "return to the core",
    "core mode",
    "show me the core",
    "just the core",
    "go back to core",
  ];
  for (const text of core) assert.equal(parseBodyModeCommand(text), "core", text);

  const merged = [
    "merge them",
    "merge",
    "Merge the Earth and core",
    "earth and core together",
    "Earth and LÉLU together",
    "combine them",
    "both at once",
    "show me both",
    "one earth",
  ];
  for (const text of merged) assert.equal(parseBodyModeCommand(text), "merged", text);
});

test("unrelated chat is never swallowed by a mode command", () => {
  for (const text of [
    "",
    "show me Tokyo",
    "what is the earth",
    "tell me about the core",
    "open the studio",
    "the earth is big",
    "back to the studio",
    "show me the spatial bar",
  ]) {
    assert.equal(parseBodyModeCommand(text), null, text);
  }
});

/* ------------------------------ targets ------------------------------ */

test("three modes: core is 0, merged sits between, earth is 1", () => {
  assert.deepEqual([...BODY_MODES], ["core", "earth", "merged"]);
  assert.equal(bodyModeTarget("core"), 0);
  assert.equal(bodyModeTarget("earth"), 1);
  const merged = bodyModeTarget("merged");
  assert.ok(merged > 0.35 && merged < 0.8, "merged keeps both looks readable");
  assert.ok(BODY_MODE_EARTH_MIX.core < merged && merged < BODY_MODE_EARTH_MIX.earth);
  assert.equal(BODY_MODE_LABEL.merged, "MERGED");
  // Merged glow peaks between the ends and vanishes at pure core / pure earth.
  assert.equal(mergeBandFor(0), 0);
  assert.equal(mergeBandFor(1), 0);
  assert.ok(mergeBandFor(0.5) > 0.99);
  assert.ok(mergeBandFor(merged) > 0.9);
});

/* ------------------------------- morph ------------------------------- */

test("the morph is smooth: no pop, no overshoot, settles exactly on the target", () => {
  const dt = 1 / 60;
  for (const [from, to] of [
    [0, 1],
    [1, 0],
    [0, BODY_MODE_EARTH_MIX.merged],
    [BODY_MODE_EARTH_MIX.merged, 1],
    [1, BODY_MODE_EARTH_MIX.merged],
  ] as const) {
    const dir = Math.sign(to - from);
    let mix = from;
    let prev = from;
    let t = 0;
    let firstFrameJump = 0;
    while (mix !== to && t < 10) {
      mix = stepBodyMorph(mix, to, dt);
      if (t === 0) firstFrameJump = Math.abs(mix - from);
      assert.ok(dir * (mix - prev) >= 0, "monotonic toward the target");
      assert.ok(dir === 0 || dir * (to - mix) >= -1e-9, "never overshoots");
      prev = mix;
      t += dt;
    }
    assert.equal(mix, to, "lands exactly on the target");
    assert.ok(firstFrameJump < 0.2, "first frame is a fraction of the way, not a pop");
    assert.ok(t > 0.4 && t < 3.2, `a switch takes about the nominal duration (took ${t.toFixed(2)}s)`);
  }
});

test("a large frame gap is clamped so the look can never jump", () => {
  const jump = stepBodyMorph(0, 1, 5);
  assert.ok(jump < 0.25, "a stalled frame does not snap the body to the far look");
  assert.equal(stepBodyMorph(0.5, 1, 0), 0.5, "zero dt does not move");
});

/* --------------------------- one shared store --------------------------- */

test("panel, chat and tool move the same store (one body, one mode)", () => {
  assert.equal(getBodyViewState().mode, "core");
  let notices = 0;
  const off = subscribeBody(() => {
    notices += 1;
  });
  try {
    setBodyMode("earth", "chat");
    assert.equal(getBodyViewState().mode, "earth");
    assert.equal(getBodyViewState().source, "chat");
    assert.equal(getBodyViewState().targetMix, 1);
    assert.ok(notices > 0);

    // Run the frame loop until settled.
    let mix = 0;
    for (let i = 0; i < 400; i += 1) mix = tickBodyMorph(1 / 60);
    assert.equal(mix, 1);
    assert.equal(getBodyViewState().earthMix, 1);
    assert.equal(getBodyViewState().morphing, false);

    setBodyMode("merged", "panel");
    assert.equal(getBodyViewState().mode, "merged");
    assert.equal(getBodyViewState().source, "panel");
    for (let i = 0; i < 400; i += 1) tickBodyMorph(1 / 60);
    assert.equal(getBodyViewState().earthMix, BODY_MODE_EARTH_MIX.merged);

    setBodyMode("core", "tool");
    assert.equal(getBodyViewState().mode, "core");
    for (let i = 0; i < 400; i += 1) tickBodyMorph(1 / 60);
    assert.equal(getBodyViewState().earthMix, 0);
    assert.equal(getBodyViewState().morphing, false);
  } finally {
    off();
    setBodyMode("core", "init");
    tickBodyMorph(1 / 60);
  }
});

test("the body.mode tool is registered with an executor and reads real phrases", async () => {
  assert.equal(BODY_TOOLS.length, 1);
  assert.equal(BODY_TOOLS[0].id, "body.mode");
  const executor = BODY_EXECUTORS.find((e) => e.id === "body.mode");
  assert.ok(executor, "body.mode executor exists");
  // Without a browser window the executor reports that the scene is not open
  // instead of pretending it switched, and it resolves the phrase to a mode.
  const res = await executor!.run({ request: "merge them" });
  assert.equal(res.data?.mode, "merged");
  const bad = await executor!.run({ request: "what is the weather" });
  assert.equal(bad.ok, false);
});

/* --------------------------- one body only --------------------------- */

test("the Genesis scene mounts ONE body: no TestPlanet, no second globe", () => {
  const renderer = read("src/app/scene/genesis/render/GenesisRenderer.tsx");
  assert.doesNotMatch(renderer, /<TestPlanet\b/, "the separate second globe is not mounted");
  assert.doesNotMatch(renderer, /from "\.\/DebugPlanet"/, "the old planet renderer is not imported");
  assert.doesNotMatch(renderer, /earthLocalCenter|EARTH_SCALE/, "no secondary Earth placement in the scene");

  const core = read("src/app/scene/genesis/materials/GenesisCore.tsx");
  assert.match(core, /name="GenesisCoreBody"/, "the one body mesh");
  assert.match(core, /userData=\{\{ planetBody: true \}\}/, "the body is tagged for the live body count");
  assert.match(core, /uEarthMap\.value = earthTexture/, "the body's own material samples the Earth map");
  assert.match(core, /<EagleEyeEarth3D radius=\{0\.9\} \/>/, "Eagle Eye lives on the same body mesh");
  // The body radius in the Earth layer matches the icosahedron radius.
  assert.match(core, /icosahedronGeometry args=\{\[0\.9,/, "body radius is 0.9");
  assert.equal((core.match(/<EagleEyeEarth3D\b/g) ?? []).length, 1, "exactly one Earth layer");
});

test("the Earth layer no longer flies the camera to a separate globe, and fades with the mix", () => {
  const earth = read("src/app/scene/genesis/eagleEye/EagleEyeEarth3D.tsx");
  assert.doesNotMatch(earth, /eagle-eye-fly-earth|eagle-eye-fly-core/, "no camera flight to a second globe");
  assert.doesNotMatch(earth, /__earthBase/, "no reliance on a separately placed Earth");
  assert.match(earth, /getEarthMix\(\)/, "visibility follows the body's Earth mix");
  assert.match(earth, /node\.visible = showEarthLayer/, "layer hidden in the core look");
  assert.match(earth, /markerCount: showEarthLayer \? runtime\.current\.lastClusters : 0/);
});

test("the Earth look is part of the body shader, not a separate mesh material", () => {
  const shader = read("src/app/scene/genesis/materials/GenesisCoreMaterial.ts");
  assert.match(shader, /uEarthMix: \{ value: 0 \}/);
  assert.match(shader, /uniform sampler2D uEarthMap/);
  assert.match(shader, /color = mix\(color, earthCol, earthWeight\)/, "Earth surface blends on the same fragment");
  assert.match(shader, /float mergeBand = clamp\(4\.0 \* earthMix \* \(1\.0 - earthMix\)/, "merged look is a blend band");
});

test("panel, chat and tool all call the one body store", () => {
  const overlay = read("src/app/scene/genesis/eagleEye/EagleEyeOverlay.tsx");
  assert.match(overlay, /onClick=\{\(\) => setBodyMode\(mode, "panel"\)\}/, "panel buttons drive the store");
  for (const testid of ["ee-mode-${mode}", "data-body-mode", "data-body-meshes"]) {
    assert.ok(overlay.includes(testid), `overlay publishes ${testid}`);
  }
  assert.match(overlay, /curated routes/, "caption says the routes are curated");
  const controller = read("src/app/scene/genesis/ExplorationController.ts");
  assert.match(controller, /parseBodyModeCommand\(lower\)/, "chat commands are parsed");
  assert.match(controller, /setBodyMode\(bodyModeCmd, "chat"\)/, "chat moves the same body");
  const tools = read("src/core/world/BodyTools.ts");
  assert.match(tools, /lelu-set-body-mode/, "tool dispatches to the body store");
  assert.match(read("src/core/tools/ToolDispatcher.ts"), /BODY_EXECUTORS/, "tool executor is wired");
});
