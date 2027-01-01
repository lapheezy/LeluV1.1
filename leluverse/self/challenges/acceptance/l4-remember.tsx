import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { FOLLOW_KEY, followBody, followedBody, followedDistance, keepFollow, subscribeFollow } from "../src/core/cosmos/motion/follow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";
const shelf = (saved?: string) => { const kept = new Map<string, string>(saved === undefined ? [] : [["lelu.cosmos.follow.v1", saved]]); const s = { writes: 0, reads: 0, getItem: (k: string) => { s.reads++; return kept.get(k) ?? null; }, setItem: (k: string, v: string) => { s.writes++; kept.set(k, v); }, read: () => JSON.parse(kept.get(FOLLOW_KEY) ?? "null") }; return s; };
const clear = () => { keepFollow(null); followBody(null); };
test("each real change is written, and only that", () => {
  clear(); const s = shelf(); assert.equal(FOLLOW_KEY, "lelu.cosmos.follow.v1"); keepFollow(s); assert.equal(followedBody(), null);
  followBody("core", 12); assert.deepEqual(s.read(), { id: "core", distance: 12 }); const n = s.writes; followBody("core", 12); assert.equal(s.writes, n, "nothing changed");
  followBody("zodiac"); assert.deepEqual(s.read(), { id: "zodiac", distance: null }); followBody(null); assert.deepEqual(s.read(), { id: null, distance: null });
  const m = s.writes; keepFollow(null); followBody("core"); assert.equal(s.writes, m, "keepFollow(null) stops the writing"); clear();
});
test("what was saved is followed again, listeners hear it, and a choice made since then wins", () => {
  clear(); let heard = 0; const off = subscribeFollow(() => heard++); keepFollow(shelf('{"id":"solar-system","distance":45}')); assert.equal(followedBody(), "solar-system"); assert.equal(followedDistance(), 45); assert.equal(heard, 1); off(); clear();
  followBody("core", 3); keepFollow(shelf('{"id":"zodiac","distance":140}')); assert.equal(followedBody(), "core"); assert.equal(followedDistance(), 3); clear();
});
test("damaged data and a broken storage do no harm", () => {
  for (const bad of ["", "{", "null", "5", "[]", '"core"', '{"id":""}', '{"id":7,"distance":3}', '{"id":null,"distance":4}']) { clear(); assert.doesNotThrow(() => keepFollow(shelf(bad)), bad); assert.equal(followedBody(), null, bad); }
  for (const d of ['"8"', "0", "-4", "null"]) { clear(); keepFollow(shelf(`{"id":"core","distance":${d}}`)); assert.equal(followedBody(), "core"); assert.equal(followedDistance(), null, `distance ${d}`); }
  clear(); const broken = { getItem(): string { throw new Error("no"); }, setItem() { throw new Error("full"); } }; assert.doesNotThrow(() => { keepFollow(broken); followBody("core", 5); }); assert.equal(followedBody(), "core"); clear();
});
test("the scene keeps it across a reload, and not in every frame", async () => {
  clear(); const g = globalThis as { window?: unknown }, had = "window" in g, old = g.window; const s = shelf('{"id":"ship","distance":9}'); g.window = Object.assign(new EventTarget(), { localStorage: s });
  try {
    const store = new MotionStore({ storage: null, now: () => 0 }); store.body("ship", { x: 5, y: 0, z: 0 }); const stage = await mount(<MotionFollow store={store} />);
    try { await stage.frames(2); assert.equal(followedBody(), "ship"); assert.equal(followedDistance(), 9); const r = s.reads, w = s.writes; await stage.frames(50); assert.equal(s.reads, r, "nothing is read in a frame"); assert.equal(s.writes, w, "nothing is written in a frame"); (g.window as EventTarget).dispatchEvent(new Event("cosmos-navigate")); assert.equal(s.read().id, null, "flying away is remembered too"); } finally { await stage.unmount(); }
    clear(); Object.defineProperty(g.window as object, "localStorage", { configurable: true, get() { throw new Error("blocked"); } }); const second = await mount(<MotionFollow store={store} />); await second.frames(1); await second.unmount();
  } finally { if (had) g.window = old; else delete g.window; clear(); }
});
test("the last slider can be scrolled free", async () => {
  let now: ReactNode; const Panel = () => { now = MotionPanel({ store: new MotionStore({ storage: null, now: () => 0 }) }); return null; }; const stage = await mount(<Panel />);
  try { assert.ok(isValidElement(now)); const css = (now as ReactElement<{ style: Record<string, unknown> }>).props.style; const px = (v: unknown) => (typeof v === "string" ? parseFloat(v) : (v as number)); const four = typeof css.padding === "string" ? css.padding.split(/\s+/).map(parseFloat) : [px(css.padding)]; const [t, r = t, bo = t, l = r] = four; const side = (k: string, d: number) => (css[k] === undefined ? d : px(css[k])); assert.equal(side("paddingBottom", bo), 96); assert.equal(side("paddingTop", t), 12); assert.equal(side("paddingLeft", l), 12); assert.equal(side("paddingRight", r), 12); } finally { await stage.unmount(); }
});
