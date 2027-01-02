/**
 * Mission 47.1, round 15: every one of the thirteen worlds is explorable behind the chat and is real Three.js 3D.
 * Behaviour where a plain test can have it (every world carries its own solid depth-3d layer, the layer kind is
 * valid, the built-ins keep their own style) and source guards for what only a browser can draw (the controls, the
 * pointer rules, the photo-built Boondocks volumes and the geometry Peacock fan). Frame times and pictures are in
 * scripts/environment/frame15.mjs and round15.mjs. No existing test is edited.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { EVERY_WORLD } from "../src/core/environment/moreWorlds";
import { LAYER_KINDS } from "../src/core/worlds/WorldSchema";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const IDS = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];

test("all thirteen worlds carry their own solid depth-3d layer", () => {
  assert.equal(EVERY_WORLD.length, 13);
  assert.ok((LAYER_KINDS.objects3d as readonly string[]).includes("depth-3d"), "depth-3d is a valid objects3d kind");
  for (const id of IDS) {
    const d = EVERY_WORLD.find((w) => w.id === id);
    assert.ok(d, `${id} exists`);
    const layer = d!.world.layers.find((l) => l.kind === "depth-3d");
    assert.ok(layer, `${id} has solid 3D depth props`);
    assert.equal(layer!.slot, "objects3d", `${id} depth-3d slot`);
    assert.equal(layer!.params.style, id, `${id} depth-3d style is its own`);
    assert.match(String(layer!.params.color), /^#[0-9a-f]{6}$/i);
  }
});

test("Depth3D builds a real solid geometry for every style, not a plane", () => {
  const src = read("src/app/scene/worlds/Depth3D.tsx");
  assert.match(src, /new THREE\.InstancedMesh/);
  assert.doesNotMatch(src, /PlaneGeometry/);
  for (const id of IDS) assert.match(src, new RegExp(`\\b${id}:\\s*\\{`), `${id} plan`);
  for (const prim of ["IcosahedronGeometry", "CylinderGeometry", "SphereGeometry", "OctahedronGeometry", "BoxGeometry", "ExtrudeGeometry", "DodecahedronGeometry", "ConeGeometry"]) assert.ok(src.includes(prim), prim);
  const w3 = read("src/app/scene/worlds/World3D.tsx");
  assert.match(w3, /case "depth-3d":\s*\n\s*return <Depth3D /);
});

test("the world behind the chat is explorable: interactive stage with rotate, zoom and pan", () => {
  const theme = read("src/app/scene/worlds/CosmosTheme.tsx");
  assert.match(theme, /<WorldStage[^>]*interactive\s*\/>/);
  assert.match(theme, /still=\{light\}/);
  const ws = read("src/app/scene/worlds/WorldStage.tsx");
  const ctl = ws.split("\n").find((l) => l.includes("<OrbitControls")) ?? "";
  assert.ok(ctl.length > 0, "OrbitControls present");
  for (const prop of ["makeDefault", "enablePan", "enableZoom", "enableRotate", "screenSpacePanning"]) assert.ok(ctl.includes(prop), `OrbitControls ${prop}`);
  assert.match(ctl, /minDistance=\{8\}/);
  assert.match(ctl, /maxDistance=\{90\}/);
  assert.match(ctl, /enabled=\{!morph\}/);
  assert.match(ws, /function ExploreRig/);
  assert.match(ws, /dataset\.camera/);
  assert.match(ws, /data-world-explore=\{interactive \? "true" : undefined\}/);
  assert.match(ws, /enabled=\{!morph\}/);
});

test("only the stage canvas takes touches: chat, composer and windows stay on top", () => {
  const css = read("src/app/scene/worlds/world.css");
  assert.ok(css.includes(".cosmos-theme, .cosmos-theme * { pointer-events: none !important; }"), "theme layer still transparent to input");
  assert.match(css, /\.cosmos-theme \.ws\[data-world-explore="true"\] \.ws-canvas canvas \{ pointer-events: auto !important; \}/);
  assert.match(css, /touch-action: none/);
  assert.match(css, /body:has\(\.cosmos-theme:not\(\[data-over-cosmos\]\)\) \[data-cosmos-input-layer\] \{ visibility: hidden; \}/);
  const scene = read("src/app/scene/genesis/GenesisScene.tsx");
  assert.match(scene, /data-cosmos-input-layer=""/);
  // A pan or a wheel on the world must not also count as the landing's swipe-up / scroll-down that opens the workspace.
  const ws = read("src/app/scene/genesis/home/CosmosWorkspace.tsx");
  assert.equal(ws.split(".cosmos-theme").length - 1 >= 2, true, "workspace open gestures ignore touches and wheels on the theme world");
  assert.match(ws, /t\?\.closest\("\[data-core-chat\], \.cosmos-theme, \.lelu-radial-items/);
  assert.match(ws, /!t\?\.closest\("\[data-core-chat\], \.cosmos-theme, \.lsn, \.lelu-radial-items"\)/);
});

test("Boondocks figures are 3D volumes built from the reference photos, and the photo wins", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  for (const name of ["hueyUrl", "rileyUrl", "granddadUrl"]) assert.ok(src.includes(name), name);
  assert.match(src, /function measureRelief\(/);
  assert.match(src, /function shapeShells\(/);
  assert.match(src, /function buildSkirt\(/);
  assert.match(src, /new THREE\.PlaneGeometry\(w, h, GRID_W, GRID_H\)/);
  assert.match(src, /if \(art\.a < 0\.35\) discard/);
  assert.match(src, /THICK\s*=\s*0\.\d+/);
  assert.match(src, /geo\.computeVertexNormals\(\)/);
  assert.doesNotMatch(src, /cutoutMaterial/);
});

test("Peacock's train and bird are real geometry with domed eyes and true normals", () => {
  const src = read("src/app/scene/worlds/PeacockLayers.tsx");
  const fan = src.slice(src.indexOf("export function PeacockFan"), src.indexOf("export function PlumeEyes"));
  assert.ok(fan.length > 1000, "fan body present");
  assert.doesNotMatch(fan, /PlaneGeometry/, "no flat feather quads");
  assert.match(fan, /new THREE\.BufferGeometry\(\)/);
  assert.match(fan, /geo\.computeVertexNormals\(\)/);
  assert.match(fan, /aLocal/, "vane and eye positions per vertex");
  assert.match(fan, /eyeSpot\(/, "the eye keeps its rings");
  assert.match(fan, /SphereGeometry.*body/s, "sculpted bird body");
  assert.match(fan, /CylinderGeometry/, "neck and stems");
  assert.match(fan, /mergeGeometries/, "one solid for the bird");
  assert.match(fan, /normalMatrix|mat3\(modelMatrix\)/, "real normals in the shader");
  assert.match(fan, /pow\(1\.0 - abs\(dot\(N, V\)\)/, "view-dependent sheen");
});
