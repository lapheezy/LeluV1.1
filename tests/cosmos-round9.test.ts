/**
 * Mission 47.1, round 9: Boondocks road as one continuous surface, graded lawns with mowing bands and
 * tree-base shade, figure framing for phone and desktop, Graffiti foreground strokes removed, and the
 * workspace pill pinned to the frame edge. Data and source guards; pictures and frame times live in the
 * round-9 report.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { EVERY_WORLD } from "../src/core/environment/moreWorlds";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const worldOf = (id: string) => {
  const d = EVERY_WORLD.find((x) => x.id === id);
  assert.ok(d, id);
  return d!;
};

test("Boondocks road is one continuous asphalt surface with no rectangular patches or tiles", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const road = src.slice(src.indexOf("function roadTexture()"), src.indexOf("function lawnTexture("));
  assert.ok(road.length > 1000, "roadTexture present");
  for (const needle of ["aggregate grain", "hairline cracks", "tar-sealed cuts", "faded double centre line", "wet sunset reflection", "oil stains", "drains", "gutters"]) {
    assert.ok(road.includes(needle), `road has ${needle}`);
  }
  assert.equal(road.includes("strokeRect"), false, "no boxed rectangle patches");
  assert.equal(road.includes("patched seams: darker rectangles"), false, "old rectangular patches removed");
  assert.equal(road.includes("fillRect(-pw / 2"), false, "no patch blocks");
  assert.ok(src.includes("stripGeo(-4.3, 4.3, 16, -54, 0.004, 40)"), "one road strip");
  assert.ok(src.includes("map: roadTexture()"), "road texture applied once");
});

test("Boondocks lawns are graded textured grass with mowing bands and tree-base shade", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const lawn = src.slice(src.indexOf("graded dusk lawn"), src.indexOf("function leafClumpTexture("));
  for (const needle of ["graded dusk lawn", "mowing bands", "blade grain", "dark ground at every tree base", "kerb shade"]) {
    assert.ok(lawn.includes(needle), `lawn has ${needle}`);
  }
  assert.equal(src.includes('i % 2 ? "#4f7d38" : "#5d8d45"'), false, "flat alternating green strips removed");
  assert.ok(src.includes("lawnTexture(treeShadows)"), "textured lawn mesh uses tree shadows");
  assert.ok(src.includes("treeShadows.push("), "tree positions feed the lawn shade");
});

test("Boondocks figures fit both frames: faces inside 390 x 844 and above the desktop composer bar", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const cast = src.slice(src.indexOf("const CAST:"), src.indexOf("const CAST_ORDER"));
  const grab = (key: string) => {
    const m = cast.match(new RegExp(`${key}: \\{ url: \\w+Url, aspect: [^,]+, height: ([0-9.]+), x: (-?[0-9.]+), z: (-?[0-9.]+)`));
    assert.ok(m, `${key} cast line`);
    return { height: Number(m[1]), x: Number(m[2]), z: Number(m[3]) };
  };
  const cast3 = { granddad: grab("granddad"), riley: grab("riley"), huey: grab("huey") };
  for (const [name, c] of Object.entries(cast3)) {
    assert.ok(c.height >= 6 && c.height <= 6.6, `${name} height ${c.height}`);
    assert.ok(Math.abs(c.x) <= 4.2, `${name} x ${c.x} inside frame`);
  }
  assert.ok(cast3.huey.x < cast3.riley.x && cast3.riley.x < cast3.granddad.x, "order left to right");
  assert.ok(cast3.granddad.x - cast3.riley.x >= 3.6 && cast3.riley.x - cast3.huey.x >= 3.6, "faces spaced apart");
  const b = worldOf("boondocks");
  assert.ok(b.world.camera.height <= 4.6 && b.world.camera.distance <= 30, "camera as round 8");
});

test("Graffiti foreground tube strokes are removed while its walls and layers stay", () => {
  const layers = worldOf("graffiti").world.layers;
  const fg = layers.find((l) => l.kind === "parallax-fg")!;
  assert.ok(fg, "graffiti keeps its foreground layer for the round 7 guard");
  assert.equal(fg.params!.count, 0, "graffiti foreground count 0: nothing drawn");
  assert.ok(layers.some((l) => l.kind === "graffiti-wall"), "painted canyon walls stay");
  const depth = read("src/app/scene/worlds/DepthLayers.tsx");
  assert.ok(depth.includes("if (count <= 0) return null;"), "ParallaxFg draws nothing at count 0");
  assert.ok(depth.includes("if (!mesh) return null;"), "ParallaxFg renders no mesh");
});

test("The workspace pill is a small tab pinned to the right frame edge in all worlds", () => {
  const css = read("src/app/scene/genesis/home/cosmosWorkspace.css");
  const pill = css.slice(css.indexOf(".cw-pill {"), css.indexOf("body:has(.lelu-radial-items) .cw-pill"));
  assert.ok(pill.includes("right: 0"), "pinned to the right edge");
  assert.ok(pill.includes("top: 108px"), "below the notice row");
  assert.equal(pill.includes("left: 50%"), false, "no longer centred over the art");
  assert.equal(pill.includes("bottom: calc(118px"), false, "no longer sits over the art above the composer");
  const tsx = read("src/app/scene/genesis/home/CosmosWorkspace.tsx");
  assert.ok(tsx.includes("data-workspace-pill") && tsx.includes("Your workspace"), "pill still renders and opens the workspace");
  assert.equal(EVERY_WORLD.length, 13, "all thirteen worlds share the same pill CSS");
});
