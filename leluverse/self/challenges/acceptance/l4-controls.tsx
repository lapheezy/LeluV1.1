import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { commandFromForm, DEFAULT_FORM, describeMotion, travelEstimate } from "../src/core/cosmos/motion/motionForm";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import type { MotionMode } from "../src/core/cosmos/motion/MotionEngine";
const at = (x = 0, y = 0, z = 0) => ({ x, y, z }); const near = (a: number, b: number, m = "") => assert.ok(Math.abs(a - b) < 1e-6, `${m} expected ${b}, got ${a}`);
const setup = () => { const store = new MotionStore({ storage: null, now: () => 0 }); store.body("core", at(1, 2, 3)); store.tick(0); return { store, state: () => store.engine.get("core")! }; };
const MODES: MotionMode[] = ["still", "cruise", "orbit", "drift", "highspeed", "lightspeed", "cinematic"];
test("the defaults make an accepted command in every mode", () => { const { store, state } = setup(); for (const mode of MODES) { const r = store.command("core", commandFromForm({ ...DEFAULT_FORM, mode }, state())); assert.ok(r.ok, `${mode}: ${r.reason}`); assert.equal(state().mode, mode); } });
test("heading, climb and distance point the right way", () => {
  const { state } = setup(); const go = (heading: number, climb: number, distance: number) => commandFromForm({ ...DEFAULT_FORM, mode: "cruise", heading, climb, distance }, state());
  const n = go(0, 0, 100).destination!; near(n.x, 1); near(n.y, 2); near(n.z, -97, "heading 0:"); const e = go(90, 0, 100).destination!; near(e.x, 101, "heading 90:"); near(e.z, 3); near(go(0, 90, 50).destination!.y, 52, "climb 90:");
  const d = go(90, 0, 0); assert.equal(d.destination, undefined); near(d.direction!.x / Math.hypot(d.direction!.x, d.direction!.y, d.direction!.z), 1);
  const o = commandFromForm({ ...DEFAULT_FORM, mode: "orbit", inclination: 90, semiMajor: 12, period: 33 }, state()); near(o.orbit!.inclination, Math.PI / 2); assert.equal(o.orbit!.period, 33); assert.deepEqual(o.center ?? state().home, at(1, 2, 3));
});
test("what it says about a body is true and plain", () => {
  const { store, state } = setup(); assert.match(describeMotion(state()), /rest/i); assert.equal(travelEstimate(state()), null);
  store.command("core", { mode: "lightspeed", destination: at(1, 2, 3003), beta: 0.5 }); store.tick(1000); assert.match(describeMotion(state()), /150/); assert.match(describeMotion(state()), /50 ?%/); near(travelEstimate(state())!, 19, "2850 units at 150:");
  store.command("core", { mode: "cinematic", direction: at(1), multiplier: 5 }); store.tick(2000); assert.match(describeMotion(state()), /camera effect, not physics/); assert.equal(travelEstimate(state()), null); store.pause("core"); assert.match(describeMotion(state()), /paused/i); assert.ok(describeMotion(state()).length < 160);
});
test("the panel has what a person needs", () => {
  const { store } = setup(); const html = renderToStaticMarkup(<MotionPanel store={store} onClose={() => undefined} />);
  assert.match(html, /<section[^>]*aria-label="Motion controls"/); for (const [v, t] of [["core", "LÉLU Core"], ["solar-system", "Solar system"], ["zodiac", "Zodiac"]]) assert.match(html, new RegExp(`<option[^>]*value="${v}"[^>]*>${t}`)); for (const m of MODES) assert.match(html, new RegExp(`<option[^>]*value="${m}"`));
  assert.match(html, /role="status"/); assert.match(html, /aria-label="Object"/); assert.match(html, /aria-label="Motion mode"/); const buttons = [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]); assert.ok(buttons.length >= 3); assert.ok(buttons.every((b) => /type="button"/.test(b))); assert.match(html, />Go</); assert.match(html, /Pause|Resume/); assert.match(html, /Return home/); assert.match(html, /type="range"/); assert.match(html, /Time/);
  assert.equal(store.engine.list().length, 3, "all three bodies are known after it is drawn once");
});
