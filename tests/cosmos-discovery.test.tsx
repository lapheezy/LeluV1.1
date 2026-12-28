import test from "node:test";
import assert from "node:assert/strict";
import { Discovery, DISCOVERY_KEY, TRAVELLERS_KEY } from "../src/core/cosmos/space/Discovery";
import type { Found } from "../src/core/cosmos/space/Discovery";
import { sectorAt, sectorKeyAt, sectorPath } from "../src/core/cosmos/space/Sectors";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import type { KeyValue } from "../src/core/cosmos/motion/MotionStore";
import RegionTracker from "../src/app/scene/genesis/cosmos/RegionTracker";
import { mount } from "./support/fiberStage";

function memory(initial: Record<string, string> = {}): KeyValue & { data: Record<string, string> } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const HOME = { x: 0, y: 0, z: 0 };
const FAR = { x: 0, y: 4000, z: 0 }; // sector 0:10:0

test("a visit remembers every sector on the way, in order, once", () => {
  const storage = memory();
  const d = new Discovery({ storage, now: () => 5000 });
  const found = d.visit(HOME, FAR, "you");
  const expected = sectorPath(HOME, FAR).map((key) => sectorAt(key).id);
  assert.deepEqual(found.map((f) => f.id), expected);
  assert.equal(found.length, 11);
  assert.equal(found[0].name, "Home Reach");
  assert.equal(found[0].kind, "void");
  assert.equal(found[0].at, 5000);
  assert.equal(found[0].by, "you");
  for (const id of expected) assert.equal(d.has(id), true);

  // The same way again finds nothing new.
  assert.deepEqual(d.visit(HOME, FAR, "you"), []);
  assert.equal(d.list().length, 11);

  // Saved as a plain JSON list.
  const saved = JSON.parse(storage.data[DISCOVERY_KEY]);
  assert.ok(Array.isArray(saved));
  assert.equal(saved.length, 11);
  // Saved newest first, so the far end of the way is the first entry.
  assert.equal(saved[0].id, expected[expected.length - 1]);
});

test("without a from, only the sector of the destination is found", () => {
  const d = new Discovery({ storage: memory(), now: () => 1 });
  const found = d.visit(null, FAR, "ship");
  assert.equal(found.length, 1);
  assert.equal(found[0].id, sectorAt(sectorKeyAt(FAR)).id);
  assert.equal(found[0].by, "ship");
});

test("list is newest first and a copy", () => {
  let clock = 100;
  const d = new Discovery({ storage: memory(), now: () => (clock += 10) });
  d.visit(null, HOME, "you");
  d.visit(null, FAR, "you");
  const list = d.list();
  assert.equal(list.length, 2);
  assert.equal(list[0].id, sectorAt(sectorKeyAt(FAR)).id);
  assert.equal(list[1].id, sectorAt(sectorKeyAt(HOME)).id);
  list[0].name = "tampered";
  assert.notEqual(d.list()[0].name, "tampered");
});

test("subscribers hear only about new regions, and can leave", () => {
  const d = new Discovery({ storage: memory(), now: () => 1 });
  let calls = 0;
  const off = d.subscribe(() => (calls += 1));
  d.visit(null, HOME, "you");
  assert.equal(calls, 1);
  d.visit(null, HOME, "you");
  assert.equal(calls, 1);
  off();
  d.visit(null, FAR, "you");
  assert.equal(calls, 1);
});

test("what was saved is read back", () => {
  const storage = memory();
  const first = new Discovery({ storage, now: () => 42 });
  first.visit(HOME, FAR, "you");
  const second = new Discovery({ storage, now: () => 99 });
  assert.equal(second.list().length, 11);
  assert.equal(second.has(sectorAt(sectorKeyAt(FAR)).id), true);
  assert.deepEqual(second.visit(HOME, FAR, "you"), []);
});

test("bad storage does no harm", () => {
  const throwing: KeyValue = {
    getItem() {
      throw new Error("no");
    },
    setItem() {
      throw new Error("no");
    },
  };
  const quiet = new Discovery({ storage: throwing, now: () => 1 });
  assert.deepEqual(quiet.list(), []);
  assert.equal(quiet.visit(null, HOME, "you").length, 1);
  assert.equal(quiet.list().length, 1);

  const none = new Discovery({ storage: null, now: () => 1 });
  assert.equal(none.visit(null, HOME, "you").length, 1);

  const garbage = memory({ [DISCOVERY_KEY]: "{not json" });
  assert.deepEqual(new Discovery({ storage: garbage, now: () => 1 }).list(), []);

  const notAList = memory({ [DISCOVERY_KEY]: JSON.stringify({ id: "sector:1:0:0" }) });
  assert.deepEqual(new Discovery({ storage: notAList, now: () => 1 }).list(), []);

  const mixed = memory({
    [DISCOVERY_KEY]: JSON.stringify([
      { id: "sector:1:0:0", name: "A B", kind: "gate", at: 1, by: "you" },
      null,
      7,
      { id: 3 },
      { id: "nonsense", name: "A B", kind: "gate", at: 1, by: "you" },
      { id: "sector:2:0:0", name: "C D", kind: "not-a-kind", at: 1, by: "you" },
      { id: "sector:3:0:0", name: "E F", kind: "ruin", at: "soon", by: "you" },
    ]),
  });
  const kept = new Discovery({ storage: mixed, now: () => 1 }).list();
  assert.equal(kept.length, 1);
  assert.equal(kept[0].id, "sector:1:0:0");
});

test("at most the 1000 newest are saved", () => {
  const storage = memory();
  let clock = 0;
  const d = new Discovery({ storage, now: () => (clock += 1) });
  for (let i = 0; i < 1100; i += 1) d.visit(null, { x: i * 400, y: 0, z: 0 }, "you");
  assert.equal(d.list().length, 1100);
  const saved = JSON.parse(storage.data[DISCOVERY_KEY]) as Found[];
  assert.equal(saved.length, 1000);
  assert.equal(saved[0].id, "sector:1099:0:0");
  assert.equal(saved[999].id, "sector:100:0:0");
});

test("regions found at the same moment keep the last found first", () => {
  const d = new Discovery({ storage: memory(), now: () => 7 });
  d.visit(HOME, FAR, "you");
  const list = d.list();
  assert.equal(list[0].id, sectorAt(sectorKeyAt(FAR)).id);
  assert.equal(list[list.length - 1].id, sectorAt(sectorKeyAt(HOME)).id);
});

test("the tracker follows the camera and the bodies", async () => {
  const store = new MotionStore({ storage: null, now: () => 1 });
  store.body("ship", HOME);
  const regions = new Discovery({ storage: memory(), now: () => 7 });
  const stage = await mount(<RegionTracker store={store} regions={regions} />);
  try {
    stage.camera.position.set(HOME.x, HOME.y, HOME.z);
    await stage.frames(1);
    assert.equal(regions.has(sectorAt(sectorKeyAt(HOME)).id), true, "camera at home");
    assert.equal(regions.list().length, 1);

    // One jump across ten sectors: every one on the way is found.
    stage.camera.position.set(FAR.x, FAR.y, FAR.z);
    await stage.frames(1);
    const ids = sectorPath(HOME, FAR).map((key) => sectorAt(key).id);
    for (const id of ids) assert.equal(regions.has(id), true);
    assert.equal(regions.list().length, ids.length);

    // Staying put finds nothing more.
    await stage.frames(3);
    assert.equal(regions.list().length, ids.length);

    // A body that appears far away is found under its own id.
    const BELOW = { x: 0, y: -4000, z: 0 };
    store.engine.add("far-ship", BELOW);
    await stage.frames(1);
    const below = sectorAt(sectorKeyAt(BELOW));
    assert.equal(regions.has(below.id), true);
    assert.equal(regions.list().find((f) => f.id === below.id)?.by, "far-ship");
  } finally {
    await stage.unmount();
  }
});

test("a traveller's last position is remembered, silently, and read back by a new Discovery", () => {
  const storage = memory();
  const d = new Discovery({ storage, now: () => 1 });
  let calls = 0;
  d.subscribe(() => (calls += 1));

  assert.equal(d.last("ship"), null);
  d.reached("ship", { x: 1, y: 2, z: 3 });
  assert.equal(calls, 0, "positions are not announced to subscribers");

  const got = d.last("ship");
  assert.deepEqual(got, { x: 1, y: 2, z: 3 });
  // A copy: tampering with it changes nothing.
  got!.x = 999;
  assert.deepEqual(d.last("ship"), { x: 1, y: 2, z: 3 });

  // Saved as one JSON object keyed by traveller.
  const saved = JSON.parse(storage.data[TRAVELLERS_KEY]);
  assert.deepEqual(saved, { ship: { x: 1, y: 2, z: 3 } });

  // A fresh Discovery on the same storage knows it too.
  const again = new Discovery({ storage, now: () => 2 });
  assert.deepEqual(again.last("ship"), { x: 1, y: 2, z: 3 });
  assert.equal(again.last("nobody"), null);

  // Two travellers live side by side.
  d.reached("probe", { x: -5, y: 0, z: 8 });
  assert.deepEqual(JSON.parse(storage.data[TRAVELLERS_KEY]), {
    ship: { x: 1, y: 2, z: 3 },
    probe: { x: -5, y: 0, z: 8 },
  });
  assert.deepEqual(new Discovery({ storage, now: () => 3 }).last("probe"), { x: -5, y: 0, z: 8 });
});

test("bad traveller storage and bad positions do no harm", () => {
  const throwing: KeyValue = {
    getItem() {
      throw new Error("no");
    },
    setItem() {
      throw new Error("no");
    },
  };
  const quiet = new Discovery({ storage: throwing, now: () => 1 });
  assert.equal(quiet.last("ship"), null);
  quiet.reached("ship", { x: 1, y: 2, z: 3 });
  assert.deepEqual(quiet.last("ship"), { x: 1, y: 2, z: 3 });

  const none = new Discovery({ storage: null, now: () => 1 });
  none.reached("ship", { x: 4, y: 5, z: 6 });
  assert.deepEqual(none.last("ship"), { x: 4, y: 5, z: 6 });

  // Nonsense in storage is ignored.
  for (const raw of ["{not json", "[]", "7", "null", '"text"']) {
    const d = new Discovery({ storage: memory({ [TRAVELLERS_KEY]: raw }), now: () => 1 });
    assert.equal(d.last("ship"), null);
  }

  // A position that is not three finite numbers is left out; good ones stay.
  const mixed = memory({
    [TRAVELLERS_KEY]: JSON.stringify({
      good: { x: 1, y: 2, z: 3 },
      short: { x: 1, y: 2 },
      text: { x: "1", y: 2, z: 3 },
      nan: { x: null, y: 2, z: 3 },
      list: [1, 2, 3],
      nothing: null,
    }),
  });
  const kept = new Discovery({ storage: mixed, now: () => 1 });
  assert.deepEqual(kept.last("good"), { x: 1, y: 2, z: 3 });
  for (const bad of ["short", "text", "nan", "list", "nothing"]) {
    assert.equal(kept.last(bad), null, bad);
  }

  // A bad position handed to reached is not stored, and does not erase the good one.
  const d = new Discovery({ storage: memory(), now: () => 1 });
  d.reached("ship", { x: 1, y: 2, z: 3 });
  d.reached("ship", { x: Number.NaN, y: 2, z: 3 });
  d.reached("ship", { x: 1, y: Number.POSITIVE_INFINITY, z: 3 });
  assert.deepEqual(d.last("ship"), { x: 1, y: 2, z: 3 });
});

test("a body resumes from where it was last seen after a reload", async () => {
  const storage = memory();
  const EIGHT = { x: 0, y: 3300, z: 0 }; // sector 0:8:0
  const TEN = { x: 0, y: 4100, z: 0 }; // sector 0:10:0
  assert.equal(sectorKeyAt(EIGHT).y, 8);
  assert.equal(sectorKeyAt(TEN).y, 10);

  // First page load: the body is seen in sector 8.
  const firstStore = new MotionStore({ storage: null, now: () => 1 });
  firstStore.body("ship", EIGHT);
  const firstRegions = new Discovery({ storage, now: () => 1 });
  const firstStage = await mount(<RegionTracker store={firstStore} regions={firstRegions} />);
  try {
    await firstStage.frames(1);
    assert.equal(firstRegions.has(sectorAt(sectorKeyAt(EIGHT)).id), true);
    assert.deepEqual(firstRegions.last("ship"), EIGHT);
  } finally {
    await firstStage.unmount();
  }

  // The page is closed; the body flies on to sector 10.
  const secondStore = new MotionStore({ storage: null, now: () => 2 });
  secondStore.body("ship", TEN);
  const secondRegions = new Discovery({ storage, now: () => 2 });
  assert.deepEqual(secondRegions.last("ship"), EIGHT, "the new page knows the old position");
  const secondStage = await mount(<RegionTracker store={secondStore} regions={secondRegions} />);
  try {
    await secondStage.frames(1);
    // Sector 9 on the way was not missed.
    for (const y of [8, 9, 10]) {
      assert.equal(secondRegions.has(`sector:0:${y}:0`), true, `sector 0:${y}:0`);
    }
    assert.equal(secondRegions.list().find((f) => f.id === "sector:0:9:0")?.by, "ship");
    assert.deepEqual(secondRegions.last("ship"), TEN);
  } finally {
    await secondStage.unmount();
  }
});

test("the camera does not resume from a saved position", async () => {
  const storage = memory();
  // A stale position for the camera, far from home.
  new Discovery({ storage, now: () => 1 }).reached("you", FAR);

  const store = new MotionStore({ storage: null, now: () => 1 });
  const regions = new Discovery({ storage, now: () => 2 });
  const stage = await mount(<RegionTracker store={store} regions={regions} />);
  try {
    stage.camera.position.set(HOME.x, HOME.y, HOME.z);
    await stage.frames(1);
    // Only the sector the camera is really in was found, not the way from FAR.
    assert.equal(regions.list().length, 1);
    assert.equal(regions.has(sectorAt(sectorKeyAt(HOME)).id), true);
    assert.equal(regions.has(sectorAt(sectorKeyAt(FAR)).id), false);
    // And the camera's position is never written back.
    assert.deepEqual(regions.last("you"), FAR);
  } finally {
    await stage.unmount();
  }
});

test("a body's position is saved when it changes sector, not every frame", async () => {
  const storage = memory();
  let writes = 0;
  const counting: KeyValue = {
    getItem: (key) => (key in storage.data ? storage.data[key] : null),
    setItem: (key, value) => {
      if (key === TRAVELLERS_KEY) writes += 1;
      storage.data[key] = value;
    },
  };
  const store = new MotionStore({ storage: null, now: () => 1 });
  store.body("ship", HOME);
  const regions = new Discovery({ storage: counting, now: () => 1 });
  const stage = await mount(<RegionTracker store={store} regions={regions} />);
  try {
    await stage.frames(1);
    assert.equal(writes, 1, "first sighting saves once");
    await stage.frames(5);
    assert.equal(writes, 1, "staying in the same sector saves nothing more");

    // Moving within the same sector still saves nothing.
    store.engine.remove("ship");
    store.engine.add("ship", { x: 10, y: 0, z: 0 });
    await stage.frames(3);
    assert.equal(writes, 1);

    // Crossing into another sector saves once.
    store.engine.remove("ship");
    store.engine.add("ship", { x: 500, y: 0, z: 0 });
    await stage.frames(1);
    assert.equal(writes, 2);
    assert.deepEqual(regions.last("ship"), { x: 500, y: 0, z: 0 });
  } finally {
    await stage.unmount();
  }
});
