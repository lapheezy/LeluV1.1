import assert from "node:assert/strict";
import { test } from "node:test";
import { useThree } from "@react-three/fiber";
import { isValidElement, useLayoutEffect, type ReactElement, type ReactNode } from "react";
import { Vector3 } from "three";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { followBody, followedBody, followedDistance } from "../src/core/cosmos/motion/follow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const target = new Vector3(), page = new EventTarget(); const g = globalThis as { window?: unknown };
function Controls() { const set = useThree((s) => s.set); useLayoutEffect(() => set({ controls: { target, update() {} } as never }), [set]); return null; }
async function withPage(run: () => Promise<void>) { const had = "window" in g, old = g.window; g.window = page; try { await run(); } finally { if (had) g.window = old; else delete g.window; followBody(null); } }
const buttons = (n: ReactNode, out: ReactElement<{ children?: ReactNode; onClick?: () => void; style?: unknown; "aria-pressed"?: unknown }>[] = []) => { if (Array.isArray(n)) n.forEach((c) => buttons(c, out)); else if (isValidElement<{ children?: ReactNode }>(n)) { if (n.type === "button") out.push(n as never); buttons(n.props.children, out); } return out; };
test("the wanted distance is remembered with the body", () => { followBody("a", 45); assert.equal(followedDistance(), 45); followBody("b"); assert.equal(followedDistance(), null); followBody("a", 5); followBody(null); assert.equal(followedDistance(), null); });
test("the camera comes to the distance and is free afterwards", async () => withPage(async () => {
  const store = new MotionStore({ storage: null, now: () => 0 }); store.body("ship", { x: 100, y: 0, z: 0 }); target.set(0, 0, 0);
  const stage = await mount(<><Controls /><MotionFollow store={store} /></>);
  try {
    stage.camera.position.set(3, 0, 4); followBody("ship", 50); await stage.frames(1); const d = () => stage.camera.position.distanceTo(target); assert.ok(d() > 5 && d() < 12, `after one frame the distance is ${d()}: it must close smoothly`);
    await stage.frames(300); assert.ok(Math.abs(d() - 50) <= 0.51, `the distance is ${d()}`); assert.ok(target.distanceTo(new Vector3(100, 0, 0)) < 0.01); assert.ok(stage.camera.position.clone().sub(target).normalize().distanceTo(new Vector3(0.6, 0, 0.8)) < 1e-3, "same direction");
    stage.camera.position.sub(target).multiplyScalar(0.4).add(target); const zoomed = d(); await stage.frames(60); assert.ok(Math.abs(d() - zoomed) < 0.01, "after arriving the person's zoom stays");
    page.dispatchEvent(new Event("cosmos-navigate")); assert.equal(followedBody(), null, "flying elsewhere ends following");
  } finally { await stage.unmount(); }
  followBody("ship"); page.dispatchEvent(new Event("cosmos-navigate")); assert.equal(followedBody(), "ship", "no listener is left after unmount");
}));
test("the panel follows, stops, and brings the camera home", async () => withPage(async () => {
  const store = new MotionStore({ storage: null, now: () => 0 }); let now: ReactNode; const Panel = () => { now = MotionPanel({ store }); return null; };
  const stage = await mount(<Panel />); const b = (t: string) => buttons(now).find((x) => String(x.props.children) === t); let nav: unknown; const hear = (e: Event) => { nav = (e as CustomEvent).detail; }; page.addEventListener("cosmos-navigate", hear);
  try {
    assert.ok(b("Follow"), "a button Follow"); b("Follow")!.props.onClick!(); assert.equal(followedBody(), "great-core"); assert.equal(followedDistance(), 8); await stage.update(<Panel />); await stage.frames(1);
    assert.ok(b("Stop following"), "the panel hears it"); assert.equal(b("Stop following")!.props["aria-pressed"], true); assert.ok(!b("Follow")); assert.deepEqual(b("Stop following")!.props.style, b("Go")!.props.style); b("Stop following")!.props.onClick!(); assert.equal(followedBody(), null); await stage.update(<Panel />); assert.ok(b("Follow"));
    followBody("core", 3); b("Camera home")!.props.onClick!(); assert.equal(followedBody(), null); assert.deepEqual(nav, { pos: { x: 0, y: 0, z: 6.8 }, lookAt: { x: 0, y: 0, z: 0 } });
  } finally { page.removeEventListener("cosmos-navigate", hear); await stage.unmount(); }
}));
