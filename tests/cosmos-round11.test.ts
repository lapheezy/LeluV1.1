/**
 * Mission 47.1, round 11: Boondocks faults seen in the round 10 pictures — whole figures clear of the desktop
 * composer bar, no star-sign chips on the faces, cel-shaded bodies with sharper native faces, a textured grass
 * hill with mowing bands, patches, walkways and kerb detail, and no flame-like flare on the left tree.
 * Data and source guards; pictures, frame times and the eye check live in the round-11 report.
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
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), colorType: b[25] };
};

test("The cut-out quad shows the whole figure: the padding expands the quad and never crops the art", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const shader = src.slice(src.indexOf("function cutoutMaterial("), src.indexOf("export function BoondocksCharacters("));
  assert.ok(shader.includes("vUv = (uv - 0.5) * ${CUT_PAD.toFixed(2)} + 0.5;"), "padding maps outside the 0..1 art range, so the full art is drawn");
  assert.equal(shader.includes("vUv = (uv - 0.5) / ${CUT_PAD.toFixed(2)} + 0.5;"), false, "old UV that cropped the afro and shoes removed");
  assert.ok(shader.includes("texture2D(uMap, clamp(vUv, 0.006, 0.994))"), "art is still sampled inside the padding");
  const cast = src.slice(src.indexOf("const CAST:"), src.indexOf("const CAST_ORDER"));
  for (const key of ["granddad", "riley", "huey"]) {
    const line = cast.split("\n").find((l) => l.trim().startsWith(`${key}:`));
    assert.ok(line, `${key} cast line`);
    const h = Number(/height: ([\d.]+)/.exec(line)?.[1]);
    assert.ok(h >= 6.0 && h <= 6.6, `${key} height ${h} stays in the round 9 range (not shortened)`);
  }
});

test("Boondocks lifts the whole street above the desktop composer bar and leaves the other twelve worlds alone", () => {
  const stage = read("src/app/scene/worlds/WorldStage.tsx");
  assert.ok(
    stage.includes('camera.rotation.set(world.id === "env-boondocks" ? 0.09 : world.id.startsWith("env-") ? 0.13 : 0, 0, 0);'),
    "only env-boondocks pitches lower (0.09); the other env-* worlds keep 0.13",
  );
  assert.equal(stage.includes('"env-boondocks" ? 0.16'), false, "the wrong pitch direction is gone");
});

test("No star-sign chip can cover a Boondocks figure on phone or desktop", () => {
  const zodiac = read("src/app/scene/genesis/cosmos/ZodiacSky.tsx");
  assert.ok(zodiac.includes('data-cosmos-chip="zodiac-sign"'), "sign chips are marked");
  for (const kind of ["earth", "body", "angle", "constellation", "star", "zodiac-title"]) {
    assert.ok(zodiac.includes(`data-cosmos-chip="${kind}"`), `zodiac chip ${kind} is marked`);
  }
  const layer = read("src/app/scene/genesis/cosmos/CosmosLayer.tsx");
  assert.ok(layer.includes('data-cosmos-chip="lelu"'), "the LÉLU core chip is marked");
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const guard = src.slice(src.indexOf("const hidChips"), src.indexOf("export function BoondocksCharacters("));
  assert.ok(guard.includes("function figureRects(camera: THREE.Camera): ChipRect[]"), "figure boxes are projected through the live camera");
  assert.ok(guard.includes("v.set(c.x + sx * hw, yy, c.z + dz).project(camera);"), "projected in world space, so phone and desktop both work");
  assert.ok(guard.includes('document.querySelectorAll<HTMLElement>("[data-cosmos-chip]")'), "all marked chips are inspected");
  assert.ok(guard.includes('const hide = chipKind === "zodiac-sign" || chipKind === "lelu" || overlaps;'), "sign chips and LÉLU are hidden in Boondocks, and any chip overlapping a figure box");
  assert.ok(guard.includes('el.style.setProperty("visibility", "hidden", "important")'), "hidden, not removed");
  assert.ok(guard.includes("function restoreChips()"), "chips are restored when Boondocks unmounts");
  const figures = src.slice(src.indexOf("export function BoondocksCharacters("));
  assert.ok(figures.includes("const run = () => guardChips(figureRects(camera));") && figures.includes("window.setInterval(run, 240)"), "guard runs while Boondocks is mounted");
  assert.ok(figures.includes("restoreChips(); }"), "cleanup restores visibility");
});

test("The three bodies wear cel shading, the show ink outline and palette, and faces are sharpened at native size", () => {
  const script = read("scripts/environment/boondocks-figures.mjs");
  assert.ok(script.includes("const cel = (d, base, o = {}) => {"), "one cel-shading helper for every garment");
  for (const token of ["sh:", "li:", "hi:", "folds", "shCol", "liCol", "foldW"]) assert.ok(script.includes(token), `cel shading carries ${token}`);
  for (const colour of ["#34432b", "#1b1c19", "#2c2e27", "#e9e1cd", "#585d60", "#e8e1ca", "#2a3247", "#8f6547", "#efe7d2", "#3c3431", "#5c3a26", "#1a1512"]) {
    assert.ok(script.includes(colour), `show palette ${colour} used on the bodies`);
  }
  assert.ok(script.includes("lw = 15") && script.includes("lw: 16"), "outer ink line weight 15-16 like the show line");
  assert.ok(script.includes("sharpen({ sigma: 1.5") && script.includes("modulate({ brightness: 1.025, saturation: 1.1 })"), "native source is sharpened and lifted before the downscale");
  assert.ok(script.includes("sharpen({ sigma: 0.8") && script.includes('kernel: "lanczos3"'), "downscale keeps Lanczos and a light second sharpen (no upsample)");
  assert.equal(script.includes("scaleUp") || script.includes("kernel: \"cubic\""), false, "no upsample path");
  for (const name of ["huey", "riley", "granddad"]) {
    const m = pngSize(`src/app/scene/worlds/assets/boondocks/${name}.png`);
    assert.equal(m.width, 1024, `${name} width`);
    assert.equal(m.height, 1624, `${name} height`);
    assert.equal(m.colorType, 6, `${name} has alpha`);
  }
});

test("The lawn hill is a textured grass slope with contour mowing bands, patches, tufts, flowers, kerb dirt and walkways", () => {
  const src = read("src/app/scene/worlds/BoondocksLayers.tsx");
  const lawn = src.slice(src.indexOf("function lawnTexture("), src.indexOf("/** Round 10: warm ochre sunlight wash"));
  assert.ok(lawn.includes("const W = 2048, H = 2048, r = rng(909);"), "lawn repainted at 2048 square for a sharp near edge");
  assert.ok(lawn.includes("contour-following mowing bands"), "contour-following mowing bands documented");
  assert.ok(lawn.includes("const contour = (x: number, k: number) =>"), "contour curves follow the hill across the lawn");
  assert.ok(lawn.includes("irregular patches: dry straw-brown"), "dry and clover patches");
  assert.ok(lawn.includes("grass tufts: fans of curved blades"), "grass tufts");
  assert.ok(lawn.includes("small clover and wildflower specks"), "wildflower specks");
  assert.ok(lawn.includes("worn dirt and gravel where the grass meets the kerb"), "kerb dirt and gravel");
  assert.ok(lawn.includes("blade grain") && lawn.includes("dark ground at every tree base") && lawn.includes("kerb shade"), "round 9/10 lawn gains kept");
  assert.ok(src.includes("foreground flagstone walkways from the kerb into each lawn"), "flagstone walkways");
  assert.ok(src.includes("const [s, wz] of [[-1, 5.4], [1, 1.4]] as const"), "walkways on the visible mid-slope");
  assert.ok(src.includes("joint ticks on the kerb stone course"), "kerb joints");
});

test("The left-tree flare is gone: the inked form-galaxy is soft golden sun dust beside the sun", () => {
  const mw = read("src/core/environment/moreWorlds.ts");
  const b = mw.slice(mw.indexOf('id: "boondocks"'), mw.indexOf('id: "mirror"'));
  assert.ok(b.includes('"form-galaxy", { form: "inked"'), "inked form-galaxy kept (round 7 guard)");
  assert.ok(b.includes("points: 900, radius: 2.1"), "small soft dust cluster instead of the 7.6-radius brush cluster");
  assert.ok(b.includes('opacity: 0.3'), "quiet on top of the sky");
  assert.ok(b.includes("transform: { x: 11, y: 27.5, z: -70 }"), "high in the sky by the sun, not over the left tree");
  assert.equal(b.includes("x: -11.5, y: 15.5, z: -20"), false, "old left-tree flare transform removed");
  assert.equal(b.includes('"#ffd166", color2: "#f08a24"'), false, "hot orange flare colours removed from the Boondocks dust");
});
