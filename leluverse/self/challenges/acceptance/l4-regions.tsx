import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import RegionList from "../src/app/scene/genesis/cosmos/RegionList";
import { Discovery } from "../src/core/cosmos/space/Discovery";
import { sectorAt, sectorKeyAt, sectorsAround, type Sector } from "../src/core/cosmos/space/Sectors";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";

const v = (x: number, y = 0, z = 0) => ({ x, y, z });
/** Draws once and keeps the buttons, so that a press can be tried without a browser. */
function drawn(regions: Discovery, go: (s: Sector) => void) {
  const buttons: { text: string; press: () => void }[] = [];
  const words = (n: ReactNode): string => Array.isArray(n) ? n.map(words).join("") : typeof n === "string" || typeof n === "number" ? String(n) : n && typeof n === "object" && "props" in n ? words((n as ReactElement<{ children?: ReactNode }>).props.children) : "";
  const walk = (n: ReactNode): void => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === "object" && "props" in n) { const e = n as ReactElement<{ children?: ReactNode; onClick?: () => void }>; if (e.type === "button") buttons.push({ text: words(e), press: e.props.onClick! }); walk(e.props.children); } };
  const Spy = () => { const out = RegionList({ regions, go }) as ReactNode; walk(out); return out; };
  return { html: renderToStaticMarkup(<Spy />), buttons };
}
test("known regions are listed and can be flown to", () => {
  const regions = new Discovery({ storage: null, now: () => 0 }); regions.visit(null, v(0), "you"); regions.visit(v(0), v(8000), "core");
  const went: Sector[] = []; const { html, buttons } = drawn(regions, (s) => went.push(s));
  assert.match(html, /<section[^>]*aria-label="Regions"/); assert.match(html, /21 regions found/);
  const flies = buttons.filter((b) => b.text.startsWith("Fly to ")); assert.equal(flies.length, 12);
  assert.ok(flies[0].text.startsWith(`Fly to ${sectorAt(v(20)).name}`)); flies[0].press(); assert.equal(went[0].id, "sector:20:0:0");
  for (const tag of html.match(/<button[^>]*>/g)!) { assert.match(tag, /type="button"/); assert.match(tag, /min-height:4\dpx/); }
});
test("a new region is the nearest unknown one that is not empty", () => {
  for (const start of [null, v(1200, -800, 400)]) {
    const regions = new Discovery({ storage: null, now: () => 0 }); if (start) regions.visit(null, start, "you");
    const went: Sector[] = []; const find = () => drawn(regions, (s) => went.push(s)).buttons.find((b) => b.text.includes("Find a new region"))!.press();
    find();
    const centre = start ? sectorAt(sectorKeyAt(start)).center : v(0);
    const near = sectorsAround(centre, 3).filter((s) => s.kind !== "void" && !regions.has(s.id));
    const d = (s: Sector) => Math.hypot(s.center.x - centre.x, s.center.y - centre.y, s.center.z - centre.z);
    assert.equal(went.length, 1); assert.ok(Math.abs(d(went[0]) - d(near[0])) < 1e-6); assert.notEqual(went[0].kind, "void");
    regions.visit(null, went[0].center, "you"); find(); assert.equal(regions.has(went[1].id), false, "another one next time");
  }
});
test("it is part of the controls", () => {
  assert.match(renderToStaticMarkup(<MotionPanel store={new MotionStore({ storage: null, now: () => 0 })} />), /aria-label="Regions"/);
});
