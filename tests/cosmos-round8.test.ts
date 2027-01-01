/**
 * Mission 47.1, round 8: Boondocks character cut-outs from the owner's references, the lower street camera,
 * edge-only Graffiti foreground strokes, the enclosed Mirror corridor with thick glass shards, the hidden
 * companion portrait and a sky surface texture in every world. Data and source guards; the pictures and
 * frame times live in the round-8 report.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { EVERY_WORLD } from "../src/core/environment/moreWorlds";
import { LAYER_KINDS } from "../src/core/worlds/WorldSchema";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const IDS = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const worldOf = (id: string) => {
  const d = EVERY_WORLD.find((x) => x.id === id);
  assert.ok(d, id);
  return d!;
};

test("Every world gives its sky a surface texture pattern (round 8), and Boondocks stands at street level", () => {
  assert.equal(EVERY_WORLD.length, 13);
  const seen = new Set<number>();
  for (const id of IDS) {
    const sky = worldOf(id).world.layers.find((l) => l.kind === "sky");
    assert.ok(sky, `${id} sky`);
    const tex = sky!.params!.tex;
    assert.equal(typeof tex, "number", `${id} sky tex`);
    assert.ok(tex >= 1 && tex <= 13, `${id} sky tex range ${tex}`);
    seen.add(tex as number);
  }
  assert.equal(seen.size, 13, "each world has its own sky texture pattern");
  // Boondocks: camera pulled down and forward of the old height so the eye lands on the street and the figures.
  const b = worldOf("boondocks");
  assert.ok(b.world.camera.height <= 4.6, `boondocks camera height ${b.world.camera.height}`);
  assert.ok(b.world.camera.distance <= 30, `boondocks camera distance ${b.world.camera.distance}`);
  const title = b.world.layers.find((l) => l.kind === "toon-title")!;
  const t = title.transform ?? {};
  assert.ok((t.y ?? 0) >= 23 && (t.y ?? 0) <= 25.5, `title y ${t.y}`);
  assert.ok((t.z ?? 0) >= -50 && (t.z ?? 0) <= -40, `title z ${t.z}`);
  // Graffiti keeps the foreground layer (its shader is edge-only) and Mirror has more panes than round 7.
  const graffiti = worldOf("graffiti").world.layers;
  assert.ok(graffiti.some((l) => l.kind === "parallax-fg"), "graffiti parallax-fg kept");
  const corridor = worldOf("mirror").world.layers.find((l) => l.kind === "mirror-corridor")!;
  assert.ok(Number(corridor.params!.panes) >= 13, `mirror panes ${corridor.params!.panes}`);
  assert.ok((LAYER_KINDS.objects3d as readonly string[]).includes("parallax-fg"));
});

test("Boondocks characters and title art are cut from the reference photos and kept as repo assets", () => {
  for (const name of ["huey.png", "riley.png", "granddad.png", "title-art.png"]) {
    const p = path.join(ROOT, "src/app/scene/worlds/assets/boondocks", name);
    assert.ok(fs.existsSync(p), `${name} exists`);
    const buf = fs.readFileSync(p);
    assert.ok(buf.length > 12000, `${name} size ${buf.length}`);
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${name} is PNG`);
  }
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  for (const needle of ["assets/boondocks/huey.png", "assets/boondocks/riley.png", "assets/boondocks/granddad.png", "assets/boondocks/title-art.png", "cutoutMaterial", "CAST_ORDER", "uRim", "uInk"]) {
    assert.ok(src.includes(needle), `BoondocksLayers uses ${needle}`);
  }
  assert.equal(/function hueyTextures|function rileyTextures|function granddadTextures/.test(src), false, "old code-drawn figures removed");
  assert.ok(src.includes("roadTexture"), "textured asphalt road");
  assert.ok(src.includes("leafClumpTexture"), "textured leaf-clump trees");
});

test("Round 8 scene fixes: Graffiti strokes edge-only, Mirror enclosed corridor and thick shards, companion hidden", () => {
  const depth = read("src/app/scene/worlds/DepthLayers.tsx");
  const fg = depth.slice(depth.indexOf("const FG: Record<string, string> = {"));
  const g = fg.slice(fg.indexOf("  graffiti: `"), fg.indexOf("  peacock: `", fg.indexOf("  graffiti: `")));
  assert.ok(g.includes("vKind < 0.5 || (vKind > 1.5 && vKind < 2.5)"), "graffiti strokes keyed to the side pieces");
  assert.ok(g.includes("a *= smoothstep(0.02, 0.1, q);"), "graffiti strokes only at the outer edge");
  const mirror = read("src/app/scene/worlds/MirrorLayers.tsx");
  assert.ok(/START = 36\.0/.test(mirror), "corridor starts behind the camera");
  assert.ok(/SPAN = CEIL - FLOOR/.test(mirror), "mirror panes span floor to ceiling");
  assert.ok(mirror.includes("shardGeometry()"), "extruded glass shard geometry");
  assert.ok(/const n = 6, rad = \[1, 0\.76/.test(mirror), "irregular thick shard prism");
  assert.ok(mirror.includes("bevel"), "shard cut-edge bevel shading");
  const css = read("src/app/scene/worlds/world.css");
  assert.ok(css.includes('[data-testid="lelu-companion"] { visibility: hidden'), "companion portrait hidden under the cosmos theme");
  const stage = read("src/app/scene/worlds/World3D.tsx");
  assert.ok(stage.includes("uTex > 0.5"), "sky surface texture block present");
});
