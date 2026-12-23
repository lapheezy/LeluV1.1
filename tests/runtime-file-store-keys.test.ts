import { test } from "node:test";
import assert from "node:assert";
import { RuntimeFileStore } from "../plugins/runtimePersistence";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("keys() returns empty array for fresh store", () => {
  const dir = mkdtempSync(join(tmpdir(), "lelu-test-"));
  const file = join(dir, "store.json");
  const store = new RuntimeFileStore(file);
  
  assert.deepStrictEqual(store.keys(), []);
  
  rmSync(dir, { recursive: true, force: true });
});

test("keys() returns sorted keys after writes", () => {
  const dir = mkdtempSync(join(tmpdir(), "lelu-test-"));
  const file = join(dir, "store.json");
  const store = new RuntimeFileStore(file);
  
  store.write("zebra", { value: 1 });
  store.write("apple", { value: 2 });
  
  assert.deepStrictEqual(store.keys(), ["apple", "zebra"]);
  
  rmSync(dir, { recursive: true, force: true });
});
