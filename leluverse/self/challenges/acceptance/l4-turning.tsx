import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Vector3 } from "three";
import MotionBody from "../src/app/scene/genesis/cosmos/MotionBody";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { DEFAULT_FORM, commandFromForm, describeArrival } from "../src/core/cosmos/motion/motionForm";
import { mount } from "./support/fiberStage";

const store = () => new MotionStore({ storage: null, now: () => 0 });
const HOME = { x: 100, y: 10, z: -90 };
/** A turn by hand, so that nothing of her maths is used to check it. */
const around = (axis: Vector3, angle: number, v: Vector3) => v.clone().multiplyScalar(Math.cos(angle)).add(axis.clone().cross(v).multiplyScalar(Math.sin(angle))).add(axis.clone().multiplyScalar(axis.dot(v) * (1 - Math.cos(angle))));

test("a body turns around its own place while it travels", async () => {
  const s = store();
  const stage = await mount(
    <>
      <MotionBody id="free" home={HOME} store={s}><group name="free-rim" position={[5, 0, 2]} /></MotionBody>
      <MotionBody id="set" home={HOME} offset store={s}>
        <group name="set-heart" position={[100, 10, -90]} />
        <group name="set-rim" position={[105, 10, -88]} />
      </MotionBody>
    </>,
  );
  await stage.frames(1);
  const axis = new Vector3(1, 2, -0.5).normalize();
  for (const id of ["free", "set"]) {
    assert.equal(s.command(id, { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 6 }).ok, true);
    assert.equal(s.setSpin(id, { axis: { x: axis.x, y: axis.y, z: axis.z }, rate: 1.1 }).ok, true);
  }
  s.engine.step(2.5);
  s.tick = () => {};
  await stage.frames(1);
  const b = s.engine.get("free")!;
  const heart = new Vector3(b.position.x, b.position.y, b.position.z);
  const rim = around(axis, b.angle, new Vector3(5, 0, 2)).add(heart);
  const at = (name: string) => { const o = stage.scene.getObjectByName(name)!; o.updateWorldMatrix(true, false); return o.getWorldPosition(new Vector3()); };
  assert.ok(b.angle > 2.7);
  assert.ok(at("set-heart").distanceTo(heart) < 1e-6, `what is drawn at home is at the body's place, off by ${at("set-heart").distanceTo(heart)}`);
  assert.ok(at("free-rim").distanceTo(rim) < 1e-6, "turned by the angle around the axis");
  assert.ok(at("set-rim").distanceTo(rim) < 1e-6, "turned by the same amount with offset");
  await stage.unmount();
});

test("an orbit is entered gently, and the arrival is said", () => {
  const s = store();
  const b = s.body("core", { x: 0, y: 0, z: 0 });
  assert.equal(commandFromForm({ ...DEFAULT_FORM, mode: "orbit" }, b).entry, 3);
  assert.equal(describeArrival(b), "");
  s.command("core", { mode: "lightspeed", destination: { x: 600, y: 0, z: 0 }, beta: 0.5 });
  s.engine.step(1);
  const text = describeArrival(s.engine.get("core")!);
  assert.match(text, /\b450\b.*\bleft\b/);
  assert.match(text, /\b3 seconds\b/);
  s.engine.step(10);
  assert.match(describeArrival(s.engine.get("core")!), /arrived/i);
});

test("the panel shows the arrival and lets a person turn things", () => {
  const s = store();
  s.body("core", { x: 0, y: 0, z: -25 });
  s.command("core", { mode: "lightspeed", destination: { x: 600, y: 0, z: -25 }, beta: 0.5 });
  s.engine.step(1);
  s.setSpin("core", { axis: { x: 0, y: 1, z: 0 }, rate: Math.PI / 4 });
  const html = renderToStaticMarkup(<MotionPanel store={s} />);
  assert.match(html, /<p[^>]*aria-label="Arrival"[^>]*>[^<]*450/);
  const turning = /<input[^>]*aria-label="Turning"[^>]*>/.exec(html)?.[0] ?? "";
  assert.match(turning, /type="range"/); assert.match(turning, /min="-180"/); assert.match(turning, /max="180"/); assert.match(turning, /value="45(\.0*)?"/);
  assert.doesNotMatch(html, /Beta/);
  const buttons = html.match(/<(button|select)[^>]*>/g)!;
  for (const tag of buttons) { assert.match(tag, /border-radius:8px/); assert.match(tag, /rgba\(255,\s?255,\s?255,\s?0\.08\)/); assert.match(tag, /min-height:4\dpx/); }
  for (const o of html.match(/<option[^>]*>/g)!) assert.match(o, /color:#111/);
});
