/**
 * Mission 47.1, round 6: Peacock's full peacock spectrum and Graffiti's canyon of painted walls.
 * Data-level guards on the world definitions; the pictures and frame times live in the round-6 report.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { MORE_WORLDS } from "../src/core/environment/moreWorlds";

const worldOf = (id: string) => {
  const d = MORE_WORLDS.find((x) => x.id === id);
  assert.ok(d, id);
  return d!;
};

test("Peacock keeps its three fan depths and draws the full peacock spectrum", () => {
  const p = worldOf("peacock");
  const kinds = p.world.layers.map((l) => l.kind) as string[];
  for (const k of ["peacock-fan", "plume-eyes", "plume-drift", "form-galaxy"]) assert.ok(kinds.includes(k), k);
  const fan = p.world.layers.find((l) => l.kind === "peacock-fan")!;
  const colours = ["color", "color2", "color3", "color4", "color5", "color6", "color7", "eye"].map((k) => fan.params[k]);
  assert.ok(colours.every((c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)), colours.join());
  assert.equal(new Set(colours.map((c) => String(c).toLowerCase())).size, 8, "seven spectrum stops plus the eye");
  // The spectrum spans green/turquoise, deep blue, violet, magenta, bronze-gold and amber.
  const rgb = colours.slice(0, 7).map((c) => [1, 3, 5].map((i) => parseInt(String(c).slice(i, i + 2), 16)));
  assert.ok(rgb.some(([r, g, b]) => g > r + 60 && g > b), "emerald/turquoise green");
  assert.ok(rgb.some(([r, g, b]) => b > r + 60 && b > g), "deep blue or violet");
  assert.ok(rgb.some(([r, g, b]) => r > g + 40 && b > g + 40), "magenta");
  assert.ok(rgb.some(([r, g, b]) => r > 200 && g > 100 && g < 200 && b < 110), "bronze-gold or amber");
  // The drifting eyes and feathers carry the same seven colours, and a second glint colour enriches the sky.
  for (const k of ["plume-eyes", "plume-drift"]) {
    const l = p.world.layers.find((x) => x.kind === k)!;
    for (const key of ["color", "color4", "color5", "color6", "color7"]) assert.equal(typeof l.params[key], "string", `${k} ${key}`);
  }
  assert.ok(p.world.layers.filter((l) => l.kind === "glints").length >= 2);
  assert.ok(p.world.layers.filter((l) => l.slot === "objects3d").length >= 3);
  // Form, fonts and the window/browser treatment are those of round 5.
  assert.equal(p.geometry.form, "plumed");
  assert.equal(p.browser.form, "feathers");
  assert.equal(p.windows.composition, "fan");
});

test("Graffiti is a canyon of painted walls with the crown lifted into the sky strip", () => {
  const g = worldOf("graffiti");
  const kinds = g.world.layers.map((l) => l.kind) as string[];
  for (const k of ["graffiti-wall", "form-galaxy", "aerosol", "fog"]) assert.ok(kinds.includes(k), k);
  const galaxy = g.world.layers.find((l) => l.kind === "form-galaxy")!;
  // On a 390 x 844 phone the crown sits in the sky strip above the end wall, clear of the LÉLU COSMOS piece (which starts at y 29.5).
  assert.ok(galaxy.transform.y >= 28, `crown y ${galaxy.transform.y}`);
  assert.ok(galaxy.transform.z <= -22, `crown z ${galaxy.transform.z}`);
  assert.ok(Number(galaxy.params.radius) <= 3, "small enough to fit the sky strip");
  const wall = g.world.layers.find((l) => l.kind === "graffiti-wall")!;
  // The two extra paint colours feed the wet floor and the wall washes.
  for (const k of ["color", "color2", "color3", "violet", "lime"]) assert.equal(typeof wall.params[k], "string", k);
  // The world keeps the sprayed form, the mural layout and the wall browser; nothing from round 5 was removed.
  assert.equal(g.geometry.form, "sprayed");
  assert.equal(g.windows.composition, "mural");
  assert.equal(g.browser.form, "wall");
});
