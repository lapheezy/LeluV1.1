import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import RegionTracker from "../src/app/scene/genesis/cosmos/RegionTracker";
import { Discovery, DISCOVERY_KEY } from "../src/core/cosmos/space/Discovery";
import { sectorAt } from "../src/core/cosmos/space/Sectors";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";

const v = (x: number, y = 0, z = 0) => ({ x, y, z });
const box = () => { const m = new Map<string, string>(); let writes = 0; return { m, writes: () => writes, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, s: string) => { writes += 1; m.set(k, s); } }; };

test("every region on the way is found, once, and stays found", () => {
  const storage = box(); let told = 0;
  const d = new Discovery({ storage, now: () => 5000 });
  const off = d.subscribe(() => { told += 1; });
  assert.deepEqual(d.visit(null, v(0), "you").map((f) => f.id), ["sector:0:0:0"]);
  const way = d.visit(v(0), v(2000), "core");
  assert.deepEqual(way.map((f) => f.id), [1, 2, 3, 4, 5].map((x) => `sector:${x}:0:0`), "five regions in one step, none skipped");
  assert.deepEqual(way[0], { id: "sector:1:0:0", name: sectorAt(v(1)).name, kind: sectorAt(v(1)).kind, at: 5000, by: "core" });
  const before = storage.writes();
  assert.deepEqual(d.visit(v(2000), v(0), "zodiac"), []);
  assert.deepEqual([storage.writes(), told], [before, 2], "nothing new: no save, no news");
  off(); d.visit(null, v(0, 4000), "you"); assert.equal(told, 2);
  assert.equal(d.list()[0].id, "sector:0:10:0", "newest first"); d.list().pop(); assert.equal(d.list().length, 7);
  const again = new Discovery({ storage, now: () => 9000 });
  assert.deepEqual(again.list(), d.list()); assert.equal(again.has("sector:3:0:0"), true); assert.equal(again.has("sector:9:9:9"), false);
});
test("bad storage does no harm", () => {
  const good = { id: "sector:1:0:0", name: "A B", kind: "gate", at: 1, by: "you" };
  for (const [text, n] of [["{", 0], ["null", 0], ['{"a":1}', 0], [JSON.stringify([good, null, 7, { id: 3 }, { ...good, id: "nonsense" }]), 1]] as const) {
    const s = box(); s.m.set(DISCOVERY_KEY, text);
    const d = new Discovery({ storage: s, now: () => 1 }); assert.equal(d.list().length, n, text); assert.equal(d.visit(null, v(4000), "you").length, 1);
  }
  const angry = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } };
  for (const storage of [angry, null]) assert.equal(new Discovery({ storage, now: () => 1 }).visit(null, v(0), "you").length, 1);
});
test("the camera and every travelling body find regions", async () => {
  const store = new MotionStore({ storage: null, now: () => 0 }), regions = new Discovery({ storage: null, now: () => 0 });
  const visits: string[] = []; const visit = regions.visit.bind(regions);
  regions.visit = (from, to, by) => { visits.push(by); return visit(from, to, by); };
  store.body("core", v(0, 0, -25));
  const stage = await mount(<RegionTracker store={store} regions={regions} />);
  await stage.frames(3);
  assert.deepEqual(visits.sort(), ["core", "you"], "asked once each, not in every frame");
  store.command("core", { mode: "lightspeed", direction: v(1), beta: 0.9 }); store.engine.step(5);
  await stage.frames(3);
  assert.deepEqual(regions.list().filter((f) => f.by === "core").map((f) => f.id).sort().slice(-3), ["sector:1:0:0", "sector:2:0:0", "sector:3:0:0"]);
  assert.equal(visits.length, 3);
  await stage.unmount();
});
test("both scenes keep track", () => {
  assert.equal(readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8").match(/<RegionTracker \/>/g)?.length, 2);
});
