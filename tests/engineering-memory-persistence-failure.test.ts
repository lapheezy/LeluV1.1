import { describe, it } from "node:test";
import assert from "node:assert/strict";
import EngineeringMemory from "../src/core/selfdev/EngineeringMemory";
import MediatedStore from "../src/core/persistence/MediatedStore";

/**
 * LÉLU's own failure-path test, from the run that landed `unsaved`.
 *
 * It used to make `KvStore.set` throw. After her durability change the module
 * persists through `MediatedStore`, so that patch no longer reached the write
 * at all and the test failed for the right reason: it had stopped proving
 * anything. The patch now targets the store the module actually uses; the
 * assertions are hers and unchanged.
 */
describe("EngineeringMemory persistence failure handling", () => {
  it("exposes unsaved entries when the store refuses the write", () => {
    const store = MediatedStore.getInstance();
    const originalSet = store.set;
    // Ensure a clean state using a working store.
    EngineeringMemory.getInstance().clear();
    // Force the write to fail.
    store.set = () => {
      throw new Error("storage failure");
    };

    try {
      const mem = EngineeringMemory.getInstance();
      const entry = mem.record({
        kind: "attempt",
        topic: "test-topic",
        summary: "test summary",
        outcome: "success",
      });

      const list = mem.list();
      assert.equal(list.length, 1);
      assert.equal(list[0].id, entry.id);

      const unsaved = mem.getUnsaved();
      assert.ok(Array.isArray(unsaved));
      assert.equal(unsaved.length, 1);
      assert.equal(unsaved[0].id, entry.id);
    } finally {
      store.set = originalSet;
    }
  });
});
