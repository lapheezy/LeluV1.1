import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { describeMotion } from "../src/core/cosmos/motion/motionForm";
test("wheel and observatory are two bodies in the scene", () => {
  const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8");
  const bodies = [...src.matchAll(/<MotionBody([^>]*(?:\{[^}]*\}[^>]*)*)>([\s\S]*?)<\/MotionBody>/g)].map((m) => ({ tag: m[1], inside: m[2] }));
  const wheels = bodies.filter((b) => b.inside.includes("<LeanZodiacWheel")), far = bodies.filter((b) => b.inside.includes("<ZodiacObservatoryVisual"));
  assert.equal(wheels.length, 2, "the wheel in both scenes"); for (const b of wheels) { assert.match(b.tag, /id="zodiac-signs"/); assert.match(b.tag, /home=\{SIGNS_HOME\}/); assert.match(b.tag, /\boffset\b/); }
  assert.equal(far.length, 1); assert.match(far[0].tag, /id="zodiac"/); assert.match(far[0].tag, /home=\{ZODIAC_HOME\}/); assert.match(src, /const SIGNS_HOME[^=]*= \{ x: 0, y: 0, z: -30 \};/);
});
test("the panel offers both and keeps them apart", () => {
  const store = new MotionStore({ storage: null, now: () => 0 }); const html = renderToStaticMarkup(<MotionPanel store={store} />);
  const options = [...html.matchAll(/<option[^>]*value="([a-z-]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]).slice(0, 5);
  assert.deepEqual(options, [["great-core", "Great Core"], ["core", "LÉLU Core, farther out"], ["solar-system", "Solar system"], ["zodiac-signs", "Zodiac wheel"], ["zodiac", "Zodiac observatory"]]);
  assert.deepEqual(store.engine.get("zodiac-signs")?.home, { x: 0, y: 0, z: -30 }); assert.deepEqual(store.engine.get("zodiac")?.home, { x: 100, y: 10, z: -90 });
  const s = store.body("other", { x: 0, y: 0, z: 0 }); assert.equal(describeMotion({ ...s, touching: "zodiac-signs" }), "Stopped at the zodiac wheel"); assert.equal(describeMotion({ ...s, touching: "zodiac" }), "Stopped at the zodiac");
});
