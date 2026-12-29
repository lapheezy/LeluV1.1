import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const FILE = "src/app/scene/genesis/cosmos/CosmosLayer.tsx";
const src = readFileSync(FILE, "utf8");
const parts = (s: string) => { const i = s.indexOf("if (lean) {\n    return ("); assert.ok(i > 0, "the lean scene is no longer returned under if (lean)"); const j = s.indexOf("\n  }\n", i); return { lean: s.slice(i, j).replace(/\s+/g, " "), rest: s.slice(0, i) + s.slice(j) }; };
test("the lean scene has the solar system and the Core, each moved by its body", () => {
  const { lean } = parts(src);
  const sun = /<MotionBody ([^>]*?)> ?<SolarSystem ?\/>/.exec(lean); assert.ok(sun, "<SolarSystem /> stands directly in a MotionBody in the lean scene");
  assert.match(sun[1], /id="solar-system"/); assert.match(sun[1], /home=\{/); assert.doesNotMatch(sun[1], /\boffset\b/);
  const core = /level === "lelu-core".*?<MotionBody ([^>]*?)> ?<LeluCore /.exec(lean); assert.ok(core, "the entities of level lelu-core are drawn as <LeluCore /> in a MotionBody in the lean scene");
  assert.match(core[1], /id="core"/); assert.match(core[1], /home=\{/); assert.match(core[1], /\boffset\b/); assert.match(core[1], /key=\{/);
  assert.match(lean, /<group[^>]*> ?<CosmosCameraBlend ?\/>/, "<CosmosCameraBlend /> is the first child");
});
test("what was there is still there, and nothing heavy came along", () => {
  const { lean } = parts(src);
  const order = ["<sphereGeometry args={[1, 16, 12]}", "<LeanZodiacWheel", "<CosmosObjectsLayer", "<LivingRegions lean"].map((x) => lean.indexOf(x));
  assert.ok(order.every((n) => n > 0) && order.join() === [...order].sort((a, b) => a - b).join(), "the parts of the lean scene and their order");
  assert.doesNotMatch(lean, /<(Infinite|Aurora|SpaceWaves|FlyingCars|CosmicStorms|CottonCandy|CosmicEntities|FloatingCities|ZodiacObservatoryVisual|CosmosRooms3D)/);
  const base = execFileSync("git", ["show", `HEAD:${FILE}`], { encoding: "utf8" });
  assert.equal(parts(src).rest, parts(base).rest, "outside the lean scene the file is unchanged");
});
