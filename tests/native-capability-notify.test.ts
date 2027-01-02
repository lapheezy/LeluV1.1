/**
 * LÉLU — READING WHAT THE DEVICE CAN DO DOES NOT ANNOUNCE A CHANGE
 *
 * CATEGORY: unit. AIService.nativeCapabilities() registers the full set before
 * each read, and the device panel reads again on every registry change. When a
 * repeated registration counted as a change, opening the panel never stopped
 * re-scanning and froze WebKit (full-proof run 53265212522, webkit-1).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { registerAllNativeCapabilities } from "../src/core/native";
import NativeCapabilityRegistry from "../src/core/native/NativeCapabilityRegistry";

test("a panel that reads on every change settles after the first read", async () => {
  const registry = NativeCapabilityRegistry.getInstance();
  registry.clear();
  let reads = 0;
  const read = async () => {
    if ((reads += 1) > 50) return; // the old loop, kept from hanging this test
    registerAllNativeCapabilities();
    await registry.snapshot();
  };
  const unsubscribe = registry.subscribe(() => void read());
  await read();
  await new Promise((resolve) => setTimeout(resolve, 50));
  unsubscribe();
  assert.ok(registry.all().length > 0);
  assert.ok(reads <= 2, `read ${reads} times`);
});

test("a new or replaced capability is still announced", () => {
  const registry = NativeCapabilityRegistry.getInstance();
  registry.clear();
  registerAllNativeCapabilities();
  let changes = 0;
  const unsubscribe = registry.subscribe(() => (changes += 1));
  const [first] = registry.all();
  registry.register(first);
  assert.equal(changes, 0);
  registry.register({ ...first });
  assert.equal(changes, 1);
  registry.register({ ...first, id: "test.new" });
  assert.equal(changes, 2);
  unsubscribe();
  registry.clear();
});
