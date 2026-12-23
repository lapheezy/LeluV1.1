import test from "node:test";
import assert from "node:assert/strict";
import EngineeringMemory from "../src/core/selfdev/EngineeringMemory";

/**
 * Verify that EngineeringMemory entries are persisted via the shared MediatedStore
 * and survive a fresh instance (simulating a process restart).
 */

test("EngineeringMemory persists across fresh instances", async (t) => {
  // Ensure a clean start by clearing any existing persisted data.
  const mem1 = EngineeringMemory.getInstance();
  mem1.clear();

  // Record a new entry.
  const entry = mem1.record({
    kind: "lesson",
    topic: "test topic",
    summary: "test summary",
    outcome: "success",
  });

  // The entry should be present in the current instance.
  const list1 = mem1.list();
  assert.ok(
    list1.some((e) => e.id === entry.id),
    "Recorded entry should appear in the first instance"
  );

  // Simulate a fresh process by resetting the singleton.
  (EngineeringMemory as any).instance = null;

  // Obtain a new instance which should load persisted data.
  const mem2 = EngineeringMemory.getInstance();
  const list2 = mem2.list();
  assert.ok(
    list2.some((e) => e.id === entry.id),
    "Persisted entry should be visible in a new instance"
  );
});
