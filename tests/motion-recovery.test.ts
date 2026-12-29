import { test } from "node:test";
import assert from "node:assert/strict";
import { MotionStore, MOTION_KEY, MOTION_BACKUP_KEY } from "../src/core/cosmos/motion/MotionStore";
import type { KeyValue } from "../src/core/cosmos/motion/MotionStore";

function mem(): KeyValue {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => { map.set(k, v); },
  };
}

function makeStore(storage: KeyValue) {
  return new MotionStore({ storage, now: () => 0 });
}

test("nothing stored: recovery is none", () => {
  const store = makeStore(mem());
  assert.equal(store.recovery, "none");
});

test("a clean save is restored whole", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.save();
  const store2 = makeStore(storage);
  assert.equal(store2.recovery, "saved");
  assert.ok(store2.engine.get("a"));
});

test("a cut save falls back to the backup", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.save();
  store.save(); // the good text is now under the backup key
  storage.setItem(MOTION_KEY, "{"); // simulate a cut save
  const store2 = makeStore(storage);
  assert.equal(store2.recovery, "backup");
  assert.ok(store2.engine.get("a"));
});

test("a damaged body is left out, the healthy one is restored", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.engine.add("b", { x: 4, y: 5, z: 6 });
  store.save();
  const parsed = JSON.parse(storage.getItem(MOTION_KEY)!);
  parsed.snapshot.bodies[1].home = { x: 1, y: 2 }; // not three finite numbers
  storage.setItem(MOTION_KEY, JSON.stringify(parsed));
  const store2 = makeStore(storage);
  assert.equal(store2.recovery, "partial");
  assert.ok(store2.engine.get("a"));
  assert.equal(store2.engine.get("b"), undefined);
});

test("partial wins over backup", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.engine.add("b", { x: 4, y: 5, z: 6 });
  store.save();
  store.save(); // backup holds both bodies
  const parsed = JSON.parse(storage.getItem(MOTION_KEY)!);
  parsed.snapshot.bodies[0].mode = "warp"; // unknown mode
  storage.setItem(MOTION_KEY, JSON.stringify(parsed));
  const store2 = makeStore(storage);
  assert.equal(store2.recovery, "partial");
  assert.ok(store2.engine.get("b"));
  assert.equal(store2.engine.get("a"), undefined);
});

test("save does not copy an unreadable primary into the backup", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.save();
  store.save();
  const good = storage.getItem(MOTION_KEY)!;
  storage.setItem(MOTION_KEY, "{");
  store.save();
  assert.equal(storage.getItem(MOTION_BACKUP_KEY), good);
});

test("a backup that is used still brings the body back", () => {
  const storage = mem();
  const store = makeStore(storage);
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  store.save();
  store.save();
  storage.setItem(MOTION_KEY, "not json at all");
  const store2 = makeStore(storage);
  assert.equal(store2.recovery, "backup");
  const body = store2.engine.get("a");
  assert.ok(body, "the body from the backup must be present");
  assert.deepEqual(body!.home, { x: 1, y: 2, z: 3 });
});

test("a storage that throws never breaks the store", () => {
  const bad: KeyValue = {
    getItem: () => { throw new Error("nope"); },
    setItem: () => { throw new Error("nope"); },
  };
  const store = new MotionStore({ storage: bad, now: () => 0 });
  assert.equal(store.recovery, "none");
  store.engine.add("a", { x: 1, y: 2, z: 3 });
  assert.doesNotThrow(() => store.save());
});

test("a journey goes on while the page was closed", () => {
  const storage = mem();
  const store = new MotionStore({ storage, now: () => 0 });
  store.engine.add("a", { x: 0, y: 0, z: 0 });
  store.engine.command("a", { mode: "drift", direction: { x: 1, y: 0, z: 0 }, speed: 10 });
  store.save();
  const store2 = new MotionStore({ storage, now: () => 30000 });
  store2.tick(30000);
  const body = store2.engine.get("a");
  assert.ok(body, "the body must be there after the restore");
  assert.ok(body!.position.x > 100, `expected the body to have travelled, got ${body!.position.x}`);
});
