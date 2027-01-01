/**
 * Mission 47.1, round 7: depth, contrast and detail in all thirteen cosmos worlds, and Boondocks redrawn from
 * the reference photos. Data-level guards on the world definitions; the pictures and frame times live in the
 * round-7 report.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { EVERY_WORLD } from "../src/core/environment/moreWorlds";
import { LAYER_KINDS } from "../src/core/worlds/WorldSchema";

const IDS = ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const worldOf = (id: string) => {
  const d = EVERY_WORLD.find((x) => x.id === id);
  assert.ok(d, id);
  return d!;
};
const HELLO = /^#[0-9a-f]{6}$/i;

test("All thirteen worlds carry the round-7 depth layers: far, mid, foreground, haze and light shafts", () => {
  assert.equal(EVERY_WORLD.length, 13);
  assert.deepEqual(EVERY_WORLD.map((w) => w.id).sort(), [...IDS].sort());
  const quiet = new Set(["boondocks", "chromium", "mirror"]); // these keep their own near and mid forms and filter the generic props
  let full = 0;
  for (const id of IDS) {
    const layers = worldOf(id).world.layers;
    const find = (kind: string) => layers.find((l) => l.kind === kind);
    const far = find("parallax-far"), mid = find("parallax-mid"), fg = find("parallax-fg"), haze = find("haze-bands"), shafts = find("light-shafts");
    for (const [name, l] of Object.entries({ far, haze, shafts })) assert.ok(l, `${id} ${name}`);
    assert.equal(far!.params!.style, id, `${id} far style`);
    assert.equal(haze!.params!.style, id, `${id} haze style`);
    assert.equal(shafts!.params!.style, id, `${id} shaft style`);
    // Each world's far silhouette, haze and shafts use its own hex colours, and the far tone differs from the haze tone.
    for (const key of ["color", "haze", "glow"]) assert.match(String(far!.params![key]), HELLO, `${id} far ${key}`);
    for (const l of [haze!, shafts!]) for (const key of ["color", "color2"]) assert.match(String(l.params![key]), HELLO, `${id} ${l.kind} ${key}`);
    assert.notEqual(String(far!.params!.color).toLowerCase(), String(far!.params!.haze).toLowerCase(), `${id} far tone and its haze`);
    if (quiet.has(id)) {
      assert.equal(mid, undefined, `${id} filters generic mid props`);
      assert.equal(fg, undefined, `${id} filters generic foreground props`);
    } else {
      assert.ok(mid && fg, `${id} has all five depth layers`);
      assert.ok(Number(mid!.params!.count) >= 8, `${id} mid count`);
      full++;
    }
  }
  assert.equal(full, 10, "ten worlds take all five depth layers; three keep their own near/mid forms");
});

test("Every world keeps at least three 3D layers and its form; the new kinds are in the schema", () => {
  for (const k of ["parallax-far", "parallax-mid", "parallax-fg"]) assert.ok((LAYER_KINDS.objects3d as readonly string[]).includes(k), k);
  for (const k of ["haze-bands", "light-shafts"]) assert.ok((LAYER_KINDS.atmosphere as readonly string[]).includes(k), k);
  for (const id of IDS) assert.ok(worldOf(id).world.layers.filter((l) => l.slot === "objects3d").length >= 3, `${id} objects3d`);
  const forms: Record<string, string> = { volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
  for (const [id, form] of Object.entries(forms)) assert.equal(worldOf(id).geometry.form, form, `${id} form`);
  // Light shafts stay dim in the darker chrome and mirror rooms so the darks do not wash out.
  for (const id of ["chromium", "mirror"]) {
    const shafts = worldOf(id).world.layers.find((l) => l.kind === "light-shafts")!;
    assert.ok(Number(shafts.params!.count) <= 4 && Number(shafts.opacity ?? 1) <= 0.6, `${id} quiet shafts`);
  }
  for (const id of ["matrix", "volcano", "flower"]) {
    const shafts = worldOf(id).world.layers.find((l) => l.kind === "light-shafts")!;
    assert.ok(Number(shafts.opacity ?? 1) <= 1, `${id} shafts present`);
  }
});

test("Boondocks is redrawn: hill street, painted houses, Huey, Riley and Granddad, dusk clouds and a dark title card", () => {
  const b = worldOf("boondocks");
  const layers = b.world.layers;
  const kinds = layers.map((l) => l.kind);
  for (const k of ["dusk-clouds", "toon-title", "suburban-street", "toon-characters", "parallax-far", "haze-bands", "light-shafts"]) assert.ok(kinds.includes(k), k);
  // The huge generic foreground branches and props are filtered out; the street's own trees and houses frame the view.
  assert.equal(kinds.includes("parallax-fg"), false);
  assert.equal(kinds.includes("parallax-mid"), false);
  // The title card is a dark card above the characters, low enough to clear the notice panel on a 390 x 844 phone.
  const title = layers.find((l) => l.kind === "toon-title")!;
  const t = title.transform ?? { y: 0, z: 0 };
  assert.ok((t.y ?? 0) <= 25.5 && (t.y ?? 0) >= 23, `title y ${t.y}`);
  assert.ok((t.z ?? 0) <= -40 && (t.z ?? 0) >= -50, `title z ${t.z}`);
  // The three figures, the title and the street keep their forms, fonts and controls from rounds 5 and 6.
  assert.equal(b.geometry.form, "inked");
  assert.equal(b.windows.composition, "block");
  assert.equal(b.browser.form, "street");
  assert.equal(b.world.layers.find((l) => l.kind === "form-galaxy")!.params!.form, "inked");
  // Dusk sky: deep violet zenith, warm coral horizon, pale gold glow.
  const sky = b.world.palette.sky;
  assert.equal(sky.length, 3);
  for (const c of sky) assert.match(c, HELLO);
  const lum = (c: string) => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
  assert.ok(lum(sky[0]) < lum(sky[1]) && lum(sky[1]) < lum(sky[2]), "sky deepens from top to horizon");
});
