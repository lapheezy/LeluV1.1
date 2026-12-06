import assert from "node:assert/strict";
import test from "node:test";
import DevelopmentJournal from "../src/core/selfdev/DevelopmentJournal";
import { installRuntimePersistence } from "../plugins/runtimePersistence";
import { chmodSync, unlinkSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
let previousInstallation: any;
let tempFile: string;

test.beforeEach(() => {
  tempFile = join(tmpdir(), `lelu-runtime-${Date.now()}-${Math.random()}.json`);
  previousInstallation = installRuntimePersistence(tempFile);
});

test.afterEach(() => {
  if (previousInstallation?.installed && previousInstallation.file) {
    installRuntimePersistence(previousInstallation.file);
  } else {
    installRuntimePersistence();
  }
  try { unlinkSync(tempFile); } catch {}
});
test("durability reports true before any write", () => {
  // Install a temporary durable runtime persistence provider
  const tempPath = `${tmpdir()}/lelu-runtime-${Date.now()}.json`;
  installRuntimePersistence(tempPath);
  // Reset singleton to ensure a fresh journal with no writes attempted
  DevelopmentJournal.reset();
  const journal = DevelopmentJournal.getInstance();
  const { durable } = journal.durability();
  assert.strictEqual(durable, true, "Durability should be true before any write attempt");
  // Cleanup temporary persistence file
  try { unlinkSync(tempPath); } catch {}
});
