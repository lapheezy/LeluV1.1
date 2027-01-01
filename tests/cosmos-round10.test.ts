/**
 * Mission 47.1, round 10: Boondocks figures rebuilt as whole-body cut-outs from the native owner photo
 * (no box or straight cut, scaled down only), standing on the ground with contact shadows, bare near trees
 * removed, and the lawns pulled to the sunset palette (olive shade, warm ochre light from the sun side).
 * Data and source guards; pictures, frame times and the eye check live in the round-10 report.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const pngSize = (p: string) => {
  const b = fs.readFileSync(path.join(ROOT, p));
  assert.equal(b.toString("ascii", 1, 4), "PNG", `${p} is a PNG`);
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bitDepth: b[24], colorType: b[25] };
};

test("Boondocks cut-out assets are whole-body 1024 x 1624 RGBA textures built from native photo pixels", () => {
  for (const name of ["huey", "riley", "granddad"]) {
    const m = pngSize(`src/app/scene/worlds/assets/boondocks/${name}.png`);
    assert.equal(m.width, 1024, `${name} width`);
    assert.equal(m.height, 1624, `${name} height`);
    assert.equal(m.colorType, 6, `${name} has an alpha channel`);
  }
  const script = read("scripts/environment/boondocks-figures.mjs");
  assert.ok(script.includes("u08-brothers-cloudy-sky.jpg"), "faces come from the owner photo u08");
  assert.ok(script.includes("const W = 1000, H = 1600, PAD = 12;"), "figure canvas with transparent padding");
  assert.ok(script.includes('extend({ top: PAD, bottom: PAD, left: PAD, right: PAD'), "transparent border on all four sides");
  assert.ok(script.includes('kernel: "lanczos3"'), "native crop is resampled with Lanczos");
  // every face box is smaller than its native crop: the photo is scaled DOWN, never up
  assert.ok(script.includes("width: 1680, height: 1900") && script.includes("const box = { x: 140, y: 40, w: 720, h: 814 }"), "Huey scales down from 1680 x 1900");
  assert.ok(script.includes("width: 1380, height: 1950") && script.includes("const box = { x: 24, y: -101, w: 952, h: 1345 }"), "Riley scales down from 1380 x 1950");
  assert.ok(script.includes("width: 1220, height: 1540") && script.includes("const box = { x: 165, y: -15, w: 683, h: 862 }"), "Granddad scales down from 1220 x 1540");
  assert.ok(script.includes("skyMask") && script.includes("smoothPath"), "sky flood-fill and hand-traced silhouette clip the native face");
  assert.ok(script.includes("legs") && script.includes("shoes") && script.includes("torso"), "bodies, legs and shoes are painted to the feet");
});

test("The cut-out shader never repeats an edge pixel and cannot draw a box around a figure", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const shader = src.slice(src.indexOf("function cutoutMaterial("), src.indexOf("export function BoondocksCharacters("));
  assert.ok(shader.includes("float aAt(vec2 uv){ if (uv.x < 0.006 || uv.x > 0.994 || uv.y < 0.006 || uv.y > 0.994) return 0.0;"), "alpha is zero outside the padded art");
  assert.equal(shader.includes("clamp(uv, 0.002, 0.998)"), false, "old clamped edge sampling removed");
  assert.ok(shader.includes("texture2D(uMap, clamp(vUv, 0.006, 0.994))"), "art is sampled inside the padding");
  assert.ok(src.includes("const CUT_PAD = 1.09;"), "outline margin kept");
});

test("Every Boondocks figure is a whole body standing on the ground with a layered contact shadow", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const cast = src.slice(src.indexOf("const CAST:"), src.indexOf("const CAST_ORDER"));
  for (const key of ["granddad", "riley", "huey"]) {
    const line = cast.split("\n").find((l) => l.trim().startsWith(`${key}:`));
    assert.ok(line, `${key} cast line`);
    assert.ok(/frac: 0\.\d+, foot: 0\.\d+/.test(line), `${key} carries its art fractions`);
  }
  assert.ok(cast.includes("z: -9.2"), "side figures stand at the crest shoulder");
  assert.ok(cast.includes("z: -11.2"), "Riley stands above the road on the crest");
  const figures = src.slice(src.indexOf("export function BoondocksCharacters("));
  assert.ok(figures.includes("const visH = c.height / c.frac, h = visH * CUT_PAD, w = visH * (1024 / 1624) * CUT_PAD;"), "whole body scales by the art height");
  assert.ok(figures.includes("const footOff = padSide + h * (c.foot / CUT_PAD);"), "shoe soles drop to the ground point");
  assert.ok(figures.includes("mesh.position.y = h * 0.5 - footOff;"), "mesh sits with the feet on root.y");
  assert.ok(figures.includes("const shadowGeos: THREE.BufferGeometry[][] = [[], [], []];"), "three contact shadow layers");
  assert.ok(figures.includes("for (const [rxk, rzk, layerIdx] of [[0.32, 0.66, 0], [0.24, 0.50, 1], [0.14, 0.32, 2]] as const)"), "contact shadow ovals lie under each figure");
  assert.ok(figures.includes("g.translate(c.x, y, c.z + 0.04);"), "contact shadow follows the figure's ground point");
});

test("Bare near trunks at the frame edges are removed; every near tree keeps a full leaf canopy", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  assert.equal(src.includes("[-16.4, 3.2, 1.2, 1]"), false, "left bare Y trunk removed");
  assert.equal(src.includes("[16.8, -1.0, 1.18, 1]"), false, "right bare Y trunk removed");
  assert.ok(src.includes("bare Y trunks"), "removal is documented");
  const tree = src.slice(src.indexOf("const addTree = "), src.indexOf("/* ---- picket fences"));
  assert.ok(tree.includes("const clumps:") && tree.includes("const [dx, dy, dz, w, h, rot, v] of clumps"), "every tree gets its full set of leaf clumps");
  assert.ok(tree.includes("addClump("), "leaf clumps are added around the trunk");
  assert.ok(src.includes("near foreground layer at the frame edges: large leaf clumps beside the lens"), "foreground edge clumps stay");
});

test("The lawn uses the sunset palette and sunlight comes from the sun side of the sky", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const lawn = src.slice(src.indexOf("graded dusk lawn"), src.indexOf("function leafClumpTexture("));
  for (const token of ["#242b1b", "#414424", "#58532b", "#6a5f30", "rgba(214,166,84,0.26)", "rgba(28,36,20,0.34)", "224,178,96", "196,158,86", "20,26,14", "22,28,16"]) {
    assert.ok(lawn.includes(token), `sunset palette ${token}`);
  }
  for (const old of ["#3d5e35", "#274329", "#5e8046", "#6c8f4c", "#7c9a52", "rgba(146,160,88"]) {
    assert.equal(lawn.includes(old), false, `old green palette ${old} removed`);
  }
  assert.ok(lawn.includes("function sunWashTexture(side: number)"), "sun wash texture per side");
  assert.ok(lawn.includes("const sunX = side > 0 ? W : 0;"), "warm light enters from the sun side");
  assert.ok(lawn.includes("rgba(255,196,110") && lawn.includes("rgba(255,176,88"), "warm ochre sunlight");
  assert.ok(src.includes("map: sunWashTexture(s)") && src.includes("blending: THREE.AdditiveBlending"), "additive sun wash laid on each lawn");
  assert.ok(src.includes("sun.position.set(11, 16.8, -97);"), "sun stays in the sky at +x and ahead");
  assert.ok(src.includes('add(stripGeo(s * 6.35, s * 6.9, 16, -46, 0.032, 28), "#333a22");'), "verge shade is olive");
});

test("Round 9 gains stay: one asphalt strip, title card, wires, cars, fences and the edge workspace tab", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  assert.ok(src.includes("stripGeo(-4.3, 4.3, 16, -54, 0.004, 40)"), "one continuous road strip");
  assert.ok(src.includes("export function BoondocksTitle(") && src.includes("titleArtUrl"), "title card kept");
  assert.ok(src.includes("const wire = ") && src.includes("const addCar = ") && src.includes("picket fences"), "wires, cars and fences kept");
  const css = read("src/app/scene/genesis/home/cosmosWorkspace.css");
  assert.ok(css.includes("right: 0") && css.includes("top: 108px"), "workspace tab stays on the right edge");
});
