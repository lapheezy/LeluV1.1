/** What a person makes in the Cosmos is still there after the app is closed and opened again. */
import assert from "node:assert/strict";
import test from "node:test";

const data = new Map<string, string>();
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  setItem: (key: string, value: string) => void data.set(key, value),
  removeItem: (key: string) => void data.delete(key),
  clear: () => data.clear(),
  key: (index: number) => [...data.keys()][index] ?? null,
  get length() { return data.size; },
};
Object.assign(globalThis, { window: globalThis, localStorage: storage, sessionStorage: storage });

import CosmosObjectStore, { type CosmosObject } from "../src/core/cosmos/objects/CosmosObjectStore";
import type { Scene3DProgram, SceneObject } from "../src/core/creative/kit/Scene3D";
import KvStore from "../src/core/storage/KvStore";
import MediatedStore from "../src/core/persistence/MediatedStore";
import { validateCosmosObjects, WORKSPACE_QUARANTINE_KEY } from "../src/core/workspace/workspaceValidation";

const KEY = "lelu.cosmos.objects.v1";
const part = (id: string, shape: SceneObject["shape"], size: Record<string, number>): SceneObject => ({
  id, shape, size, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: "#c084fc", metalness: 0.2, roughness: 0.6, opacity: 1,
});
const scene = (...objects: SceneObject[]): Scene3DProgram =>
  ({ background: "#07050d", camera: { position: [0, 0, 5], target: [0, 0, 0], fov: 50 }, lights: [], duration: 0, seed: 1, objects }) as unknown as Scene3DProgram;

/** A new page: the same storage, a store that has never been read. */
function reopen(): CosmosObjectStore {
  (CosmosObjectStore as unknown as { instance: unknown }).instance = null;
  return CosmosObjectStore.getInstance();
}
function make(store: CosmosObjectStore, name: string, shape: SceneObject["shape"], size: Record<string, number>): CosmosObject {
  const made = store.spawn({ name, scene: scene(part("p", shape, size)), builder: "test" });
  assert.ok(made.ok, made.ok ? "" : made.reason);
  return made.value;
}
const quarantine = () => KvStore.getInstance().get<Array<{ value: { id: string } }>>(WORKSPACE_QUARANTINE_KEY) ?? [];

test("objects of every kind of size survive closing and opening the app", () => {
  data.clear();
  const store = reopen();
  const made = [
    make(store, "Box", "box", { width: 1, height: 2, depth: 3 }),
    make(store, "Ball", "sphere", { radius: 1 }),
    make(store, "Plain", "cone", {}),
  ];
  const after = reopen();
  assert.deepEqual(after.list().map((object) => object.name).sort(), ["Ball", "Box", "Plain"]);
  assert.deepEqual(after.get(made[0].id)?.scene.objects[0].size, { width: 1, height: 2, depth: 3 });
  assert.equal(quarantine().length, 0);
});

test("a part with a broken dimension is still refused", () => {
  const object = (size: unknown) => ({ id: "x", scene: { objects: [{ position: [0, 0, 0], size }] } });
  for (const size of [{ width: Number.NaN }, { radius: Number.POSITIVE_INFINITY }, { width: null, height: 1 }]) {
    assert.equal(validateCosmosObjects([object(size)]).rejected.length, 1, JSON.stringify(size));
  }
  assert.equal(validateCosmosObjects([object({ width: 1 })]).valid.length, 1);
});

test("objects the old rule took out of the Cosmos come back, once, and broken ones do not", () => {
  data.clear();
  const store = reopen();
  const lost = make(store, "Lost gearbox", "box", { width: 1, height: 1, depth: 1 });
  const kept = make(store, "Kept", "sphere", { radius: 1 });

  // What the old build left behind: the object gone from the saved scene, its bytes in quarantine (twice).
  const saved = MediatedStore.getInstance().get<{ objects: CosmosObject[] }>(KEY)!;
  MediatedStore.getInstance().set(KEY, { ...saved, objects: [{ ...kept }] });
  const entry = (value: unknown, code = "invalid-geometry") => ({ at: 1, source: "cosmos.objects", path: "objects.0", code, detail: "", value });
  const broken = { ...lost, id: "broken", frame: { ...lost.frame, position: [null, 0, 0] } };
  KvStore.getInstance().set(WORKSPACE_QUARANTINE_KEY, [entry(lost), entry(lost), entry(broken), entry({ ...lost, id: "other" }, "duplicate-id")]);

  assert.deepEqual(reopen().list().map((object) => object.name).sort(), ["Kept", "Lost gearbox"]);
  assert.deepEqual(quarantine().map((item) => item.value.id), ["broken", "other"], "only what came back was released");

  // Deleting it afterwards is final.
  const again = reopen();
  assert.equal(again.list().length, 2);
  again.remove(lost.id);
  assert.deepEqual(reopen().list().map((object) => object.name), ["Kept"]);
});
