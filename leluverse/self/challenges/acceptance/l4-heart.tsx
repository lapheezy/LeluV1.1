import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { describeMotion } from "../src/core/cosmos/motion/motionForm";

const FILE = "src/app/scene/genesis/render/GenesisRenderer.tsx";
const file = ts.createSourceFile(FILE, readFileSync(FILE, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const all: ts.JsxOpeningLikeElement[] = [];
(function walk(n: ts.Node) { if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) all.push(n); ts.forEachChild(n, walk); })(file);
const attr = (e: ts.JsxOpeningLikeElement, name: string) => e.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText() === name)?.initializer?.getText();
const named = (name: string) => { const found = all.filter((e) => attr(e, "name") === `"${name}"`); assert.equal(found.length, 1, `one group named ${name}`); return found[0]; };
const above = (e: ts.JsxOpeningLikeElement) => { const up: ts.JsxOpeningLikeElement[] = []; for (let n = ts.isJsxSelfClosingElement(e) ? e.parent : e.parent.parent; n; n = n.parent) if (ts.isJsxElement(n)) up.push(n.openingElement); return up; };

test("the great Core stands in a MotionBody of its own, outside the turning world", () => {
  const group = named("BlueGenesisCore"), up = above(group);
  assert.ok(!up.some((e) => attr(e, "name") === '"GenesisWorld"'), "it still turns with GenesisWorld");
  const body = up.find((e) => e.tagName.getText() === "MotionBody");
  assert.ok(body, "a MotionBody around it"); assert.equal(attr(body, "id"), '"great-core"'); assert.equal(attr(body, "radius"), "{1}"); assert.match(attr(body, "home") ?? "", /^\{GREAT_CORE_HOME\}$/);
  assert.equal(attr(group, "position"), undefined, "its place comes from MotionBody");
  assert.match(file.text, /^(export )?const GREAT_CORE_HOME[^=]*= \{ x: 0, y: 1\.15, z: 0 \};/m);
});
test("nothing was lost on the way", () => {
  const inside = all.filter((e) => above(e).includes(named("BlueGenesisCore"))).map((e) => e.tagName.getText());
  assert.deepEqual(inside, ["GenesisCore", "LifeEvolutionVisualizer", "CoreOrbitalRings", "CoreEmission", "CoreAtmosphere", "EagleEyeArchitecture3D", "CosmosPhaseLight"]);
  const world = all.filter((e) => above(e).some((u) => attr(u, "name") === '"GenesisWorld"')).map((e) => e.tagName.getText());
  assert.deepEqual(world, ["group", "StarField", "Cosmos", "CosmicField", "CoreMemoryVeins", "SpatialLayer"]);
  for (const t of ["CreativeObjects3D", "SpatialPortals"]) assert.equal(all.filter((e) => e.tagName.getText() === t).length, 1, t);
});
test("the panel opens with the Great Core, which moves on its own", () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  const html = renderToStaticMarkup(<MotionPanel store={store} />);
  const options = [...html.matchAll(/<option[^>]*value="(great-core|core|solar-system|zodiac)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(options, [["great-core", "Great Core"], ["core", "LÉLU Core, farther out"], ["solar-system", "Solar system"], ["zodiac", "Zodiac"]]);
  assert.deepEqual(store.engine.get("great-core")?.home, { x: 0, y: 1.15, z: 0 }, "chosen first, at its own home");
  const s = store.body("other", { x: 0, y: 0, z: 0 });
  assert.equal(describeMotion({ ...s, touching: "great-core" }), "Stopped at the great Core"); assert.equal(describeMotion({ ...s, touching: "core" }), "Stopped at the LÉLU Core");
});
