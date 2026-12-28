import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cameraOwner, resetCameraOwnershipForTests } from "../src/app/scene/genesis/cameraOwnership";
import { forgetCameraPose, recallCameraPose } from "../src/app/scene/genesis/cameraPoseMemory";
import { visitSector } from "../src/app/scene/genesis/cosmos/Expanse";
import { flyThere, sceneOpen } from "../src/app/scene/genesis/cosmos/flyThere";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import RegionList from "../src/app/scene/genesis/cosmos/RegionList";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { Discovery } from "../src/core/cosmos/space/Discovery";
import { sectorAt, sectorKeyAt } from "../src/core/cosmos/space/Sectors";
import { withWindow } from "./support/pageWindow";

type P = { x: number; y: number; z: number };
type Props = { children?: ReactNode; onClick?: () => void; onGone?: () => void };
const v = (x: number, y = 0, z = 0): P => ({ x, y, z });
const all = (n: ReactNode, out: ReactElement<Props>[] = []): ReactElement<Props>[] => { if (Array.isArray(n)) n.forEach((c) => all(c, out)); else if (n && typeof n === "object" && "props" in n) { const e = n as ReactElement<Props>; out.push(e); all(e.props.children, out); } return out; };
const words = (n: ReactNode): string => Array.isArray(n) ? n.map(words).join("") : typeof n === "string" || typeof n === "number" ? String(n) : n && typeof n === "object" && "props" in n ? words((n as ReactElement<Props>).props.children) : "";
const draw = (make: () => ReactNode) => { let found: ReactElement<Props>[] = []; const Spy = () => { const out = make(); found = all(out); return out; }; const html = renderToStaticMarkup(<Spy />); return { html, found, press: (t: string) => found.find((e) => e.type === "button" && words(e).includes(t))!.props.onClick!() }; };
const heard = (page: EventTarget) => { const got: { pos: P; lookAt: P }[] = []; page.addEventListener("cosmos-navigate", (e) => got.push((e as CustomEvent).detail)); return got; };

test("a flight claims the camera, is remembered and is sent", async () => {
  await withWindow((page) => {
    resetCameraOwnershipForTests(); forgetCameraPose(); const got = heard(page);
    flyThere(v(1, 2, 3), v(4, 5, 6));
    assert.equal(cameraOwner(), "cinematic"); assert.deepEqual(recallCameraPose()?.position, [1, 2, 3]); assert.deepEqual(recallCameraPose()?.target, [4, 5, 6]);
    assert.equal(got.length, 1); assert.deepEqual({ ...got[0].pos }, v(1, 2, 3)); assert.deepEqual({ ...got[0].lookAt }, v(4, 5, 6));
    assert.equal(sceneOpen(), false); (page as unknown as { __cosmosCamera: object }).__cosmosCamera = {}; assert.equal(sceneOpen(), true);
  });
  assert.doesNotThrow(() => flyThere(v(1), v(2))); assert.equal(sceneOpen(), false);
});
test("a visit always ends inside the region, 60 from its landmark", async () => {
  await withWindow((page) => {
    const got = heard(page); const bad: string[] = [];
    for (let x = -7; x <= 7; x += 1) for (let y = -4; y <= 4; y += 1) for (let z = -7; z <= 7; z += 1) {
      const s = sectorAt({ x, y, z }); got.length = 0; visitSector(s); const { pos, lookAt } = got[0]; const k = sectorKeyAt(pos);
      assert.deepEqual({ x: lookAt.x, y: lookAt.y, z: lookAt.z }, s.landmark);
      const d = Math.hypot(pos.x - lookAt.x, pos.y - lookAt.y, pos.z - lookAt.z);
      if (k.x !== x || k.y !== y || k.z !== z || Math.abs(d - 60) > 0.5) bad.push(s.id);
    }
    assert.deepEqual(bad.slice(0, 5), [], `${bad.length} regions are not reached`);
    resetCameraOwnershipForTests(); visitSector(sectorAt({ x: 2, y: 0, z: 1 })); assert.equal(cameraOwner(), "cinematic");
  });
});
test("the window makes room when the scene is away, and only then", async () => {
  await withWindow((page) => {
    const regions = new Discovery({ storage: null, now: () => 0 }); regions.visit(null, v(0), "you"); let gone = 0; const order: string[] = [];
    const list = () => draw(() => RegionList({ regions, go: () => order.push("go"), onGone: () => { gone += 1; order.push("gone"); } }) as ReactNode);
    assert.match(list().html, /1 region found/); list().press("Find a new region"); list().press("Fly to Home Reach"); assert.equal(gone, 2); assert.deepEqual(order, ["go", "gone", "go", "gone"]);
    const closed: string[] = []; const close = () => { closed.push("x"); }; const panel = draw(() => MotionPanel({ store: new MotionStore({ storage: null, now: () => 0 }), onClose: close }) as ReactNode);
    assert.ok(panel.found.find((e) => e.type === RegionList)?.props.onGone, "the panel hands its onClose to the list"); panel.found.find((e) => e.type === RegionList)!.props.onGone!(); assert.equal(closed.length, 1);
    resetCameraOwnershipForTests(); const got = heard(page); panel.press("Camera home"); assert.equal(closed.length, 2); assert.equal(cameraOwner(), "cinematic"); assert.deepEqual({ ...got[0].pos }, v(0, 0, 6.8));
    (page as unknown as { __cosmosCamera: object }).__cosmosCamera = {}; list().press("Find a new region"); panel.press("Camera home"); assert.equal(gone, 2); assert.equal(closed.length, 2);
  });
});
