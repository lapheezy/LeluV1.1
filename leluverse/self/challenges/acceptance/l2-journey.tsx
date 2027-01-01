import assert from "node:assert/strict";
import { test } from "node:test";
import RegionTracker from "../src/app/scene/genesis/cosmos/RegionTracker";
import { Discovery, DISCOVERY_KEY, TRAVELLERS_KEY } from "../src/core/cosmos/space/Discovery";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import { mount } from "./support/fiberStage";

const v = (x: number, y = 0, z = 0) => ({ x, y, z });
const box = () => { const m = new Map<string, string>(); const writes: string[] = []; return { m, writes, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, s: string) => { writes.push(k); m.set(k, s); } }; };
const xs = (d: Discovery, by: string) => d.list().filter((f) => f.by === by).map((f) => Number(f.id.split(":")[1])).sort((a, b) => a - b);

test("a position is kept, as a copy, over a restart", () => {
  const storage = box(); let told = 0; const d = new Discovery({ storage, now: () => 1 }); d.subscribe(() => { told += 1; });
  assert.equal(d.last("core"), null);
  const at = v(1, 2, 3); d.reached("core", at); d.reached("zodiac", v(-7.5)); at.x = 99;
  assert.deepEqual(d.last("core"), v(1, 2, 3)); d.last("core")!.x = 5; assert.deepEqual(d.last("core"), v(1, 2, 3));
  assert.deepEqual(JSON.parse(storage.m.get(TRAVELLERS_KEY)!), { core: v(1, 2, 3), zodiac: v(-7.5) });
  const again = new Discovery({ storage, now: () => 1 }); assert.deepEqual([again.last("core"), again.last("zodiac"), again.last("toString")], [v(1, 2, 3), v(-7.5), null]);
  assert.equal(told, 0); assert.equal(storage.m.has(DISCOVERY_KEY), false);
});
test("bad storage does no harm", () => {
  for (const text of ["{", "null", "[]", "7", '{"a":null,"b":{"x":1},"c":{"x":1,"y":"2","z":3},"d":4}']) {
    const s = box(); s.m.set(TRAVELLERS_KEY, text); const d = new Discovery({ storage: s, now: () => 1 });
    for (const id of ["a", "b", "c", "d"]) assert.equal(d.last(id), null, text);
    d.reached("a", v(4)); assert.deepEqual(d.last("a"), v(4));
  }
  const s = box(); s.m.set(TRAVELLERS_KEY, '{"bad":1,"good":{"x":1,"y":2,"z":3}}'); assert.deepEqual(new Discovery({ storage: s, now: () => 1 }).last("good"), v(1, 2, 3));
  const angry = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } };
  for (const storage of [angry, null]) { const d = new Discovery({ storage, now: () => 1 }); d.reached("a", v(1)); assert.deepEqual(d.last("a"), v(1)); }
  const d = new Discovery({ storage: box(), now: () => 1 }); d.reached("a", v(NaN)); assert.equal(d.last("a"), null);
});
test("what a body crossed while the page was closed is found; the camera did not fly", async () => {
  const storage = box(); let clock = 0; const open = () => ({ store: new MotionStore({ storage, now: () => clock }), regions: new Discovery({ storage, now: () => clock }) });
  let { store, regions } = open(); store.body("core", v(0));
  store.command("core", { mode: "drift", direction: v(1), speed: 400 }); store.engine.step(1);
  let stage = await mount(<RegionTracker store={store} regions={regions} />);
  stage.camera.position.set(0, 0, 0); await stage.frames(3); assert.deepEqual(xs(regions, "core").at(-1), Math.round(store.engine.get("core")!.position.x / 400));
  const quiet = storage.writes.length; await stage.frames(5); assert.equal(storage.writes.length, quiet, "nothing is saved while everyone stays in their region");
  const from = Math.round(store.engine.get("core")!.position.x / 400);
  await stage.unmount();
  regions = new Discovery({ storage, now: () => clock }); store = new MotionStore({ storage: null, now: () => clock });
  store.body("core", v((from + 6) * 400, 10)); stage = await mount(<RegionTracker store={store} regions={regions} />);
  stage.camera.position.set(0, 4000, 0); await stage.frames(3);
  assert.deepEqual(xs(regions, "core").slice(-6), [1, 2, 3, 4, 5, 6].map((n) => from + n), "none skipped");
  for (let y = 1; y < 10; y += 1) assert.equal(regions.has(`sector:0:${y}:0`), false, "the camera starts anew");
  assert.equal(regions.has("sector:0:10:0"), true); await stage.unmount();
});
