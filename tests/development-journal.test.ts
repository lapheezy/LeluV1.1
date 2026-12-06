import assert from "node:assert/strict";
import test from "node:test";
import DevelopmentJournal from "../src/core/selfdev/DevelopmentJournal";
import MediatedStore from "../src/core/persistence/MediatedStore";
import { installRuntimePersistence } from "../plugins/runtimePersistence";
import { unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

// The original assertion this file was written for (H1.21), restored verbatim:
// the flag exists, starts false, and only a write attempt flips it.
test("writeAttempted is false before a write and true after one", () => {
  DevelopmentJournal.reset();
  const journal = DevelopmentJournal.getInstance();
  assert.strictEqual((journal as unknown as { writeAttempted: boolean }).writeAttempted, false, "writeAttempted should be false initially");

  journal.record({
    title: "Test Entry",
    detail: "Testing writeAttempted flag",
    capabilities: [],
    evidence: [],
  });

  assert.strictEqual((journal as unknown as { writeAttempted: boolean }).writeAttempted, true, "writeAttempted should be true after persist");
});

test("a store that refuses the write cannot report successful durability", () => {
  DevelopmentJournal.reset();
  const journal = DevelopmentJournal.getInstance();
  // The provider stays durable; only the write fails. Durability must follow
  // the write, not the provider's capability alone.
  assert.strictEqual(journal.durability().durable, true, "provider is durable before the write");
  const store = MediatedStore.getInstance() as unknown as { set: (key: string, value: unknown) => boolean };
  const original = store.set;
  store.set = () => {
    throw new Error("the provider refused the write");
  };
  try {
    journal.record({ title: "Refused write", detail: "the store refuses this", capabilities: [], evidence: [] });
    const status = journal.durability();
    assert.strictEqual(status.lastWrite.ok, false, "the write was refused");
    assert.strictEqual(status.durable, false, "a refused write must not be reported as durable");
  } finally {
    store.set = original;
  }
});
