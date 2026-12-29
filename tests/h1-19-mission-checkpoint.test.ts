/**
 * ==========================================================
 * LÉLU — H1.19 TEST F: MISSION CHECKPOINTS AND RECOVERY
 *
 * An interrupted mission has to be reconstructable from a record
 * rather than from a model's memory of the conversation. These
 * tests pin the record and — more importantly — what a recovered
 * session is NOT allowed to do with it:
 *
 *   1. The checkpoint says the stage, the last completed action,
 *      the last VERIFIED checkpoint and the evidence.
 *   2. `resume()` reports what can be resumed without approval and
 *      refuses to resume a stage that changes the real repository.
 *   3. A completed mission is not resumable.
 *   4. The record survives a fresh store instance (the process
 *      boundary is tested separately, in Test A).
 *   5. Durability is reported, not assumed.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import MissionCheckpointStore from "../src/core/selfdev/MissionCheckpoint";
import MediatedStore from "../src/core/persistence/MediatedStore";
import { installRuntimePersistence, resetRuntimePersistenceForTests } from "../plugins/runtimePersistence";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";

function withDurableStore(run: (store: MissionCheckpointStore) => void): void {
  const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-19-checkpoint-"));
  try {
    resetDefaultPersistenceProvidersForTests();
    resetRuntimePersistenceForTests();
    MediatedStore.resetForTests();
    MissionCheckpointStore.reset();
    installRuntimePersistence({ file: path.join(directory, "runtime-store.json") });
    run(MissionCheckpointStore.getInstance());
  } finally {
    MissionCheckpointStore.reset();
    resetRuntimePersistenceForTests();
    resetDefaultPersistenceProvidersForTests();
    MediatedStore.resetForTests();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("a checkpoint records where the mission actually is", () => {
  withDurableStore((store) => {
    const checkpoint = store.create({
      objective: "Give the runtime a durable local authority by default",
      outstandingDependencies: ["typecheck"],
    });
    assert.equal(checkpoint.stage, "observe");
    assert.equal(checkpoint.status, "active");
    assert.equal(checkpoint.revision, 1);
    assert.equal(checkpoint.lastVerifiedCheckpoint, null);

    const advanced = store.advance(checkpoint.objectiveId, "verify", "ran the cross-process acceptance test", [
      { source: "tests/h1-19-persistent-memory.test.ts", detail: "4/4 passed", verified: true },
      { source: "journal", detail: "entry recorded", verified: false },
    ]);
    assert.ok(advanced);
    assert.equal(advanced.stage, "verify");
    assert.equal(advanced.stageIndex, 8);
    assert.equal(advanced.lastCompletedAction, "ran the cross-process acceptance test");
    assert.match(String(advanced.lastVerifiedCheckpoint), /4\/4 passed/, "only a verified check advances this");
    assert.equal(advanced.evidence.length, 2);
    assert.equal(advanced.evidence.filter((entry) => entry.verified).length, 1, "one verified, one recorded");
    assert.ok(advanced.revision > checkpoint.revision);
  });
});

test("recovery resumes a harmless stage and refuses a privileged one", () => {
  withDurableStore((store) => {
    const checkpoint = store.create({ objective: "Fix the silent persistence fallback" });
    store.advance(checkpoint.objectiveId, "investigate", "read the provider chain", [
      { source: "read", detail: "LocalPersistenceProvider delegates to KvStore", verified: false },
    ]);

    const mid = store.resume(checkpoint.objectiveId);
    assert.equal(mid.resumable, true);
    assert.equal(mid.nextStage, "investigate");
    assert.equal(mid.requiresAuthorization, false);
    assert.equal(mid.refusal, null);
    assert.deepEqual(mid.completedStages, ["observe", "identify"]);
    assert.ok(mid.reconciliation.some((line) => /Compare the repository's current HEAD/.test(line)));

    store.advance(checkpoint.objectiveId, "execute", "about to change the real tree");
    const privileged = store.resume(checkpoint.objectiveId);
    assert.equal(privileged.resumable, false, "a checkpoint is not an authorization");
    assert.equal(privileged.requiresAuthorization, true);
    assert.match(String(privileged.refusal), /needs a live approval/);
  });
});

test("a completed mission is not resumable, and an unknown id is refused rather than reconstructed", () => {
  withDurableStore((store) => {
    const checkpoint = store.create({ objective: "Ship the durable default" });
    store.complete(checkpoint.objectiveId, "typecheck exit 0; cross-process test passed");
    const done = store.resume(checkpoint.objectiveId);
    assert.equal(done.resumable, false);
    assert.equal(done.nextStage, null);
    assert.match(String(done.refusal), /complete/);

    const missing = store.resume("00000000-0000-0000-0000-000000000000");
    assert.equal(missing.resumable, false);
    assert.match(String(missing.refusal), /No checkpoint exists/);
    assert.match(String(missing.refusal), /must not reconstruct it from memory/);
  });
});

test("the checkpoint survives a fresh store instance and reports its durability", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-19-checkpoint-survive-"));
  try {
    resetDefaultPersistenceProvidersForTests();
    resetRuntimePersistenceForTests();
    MediatedStore.resetForTests();
    MissionCheckpointStore.reset();
    installRuntimePersistence({ file: path.join(directory, "runtime-store.json") });

    const first = MissionCheckpointStore.getInstance();
    const checkpoint = first.create({ objective: "Survive an independent start" });
    first.advance(checkpoint.objectiveId, "plan", "wrote the plan", [{ source: "check", detail: "ok", verified: true }]);
    const durability = first.durability();
    assert.equal(durability.providerId, "runtime-file");
    assert.equal(durability.durable, true);
    assert.match(durability.detail, /Durable local file store/);

    // A new instance reads the store again — the in-memory copy is gone.
    MissionCheckpointStore.reset();
    const second = MissionCheckpointStore.getInstance();
    const recovered = second.load(checkpoint.objectiveId);
    assert.ok(recovered, "the checkpoint was read back from the store");
    assert.equal(recovered.objective, "Survive an independent start");
    assert.equal(recovered.stage, "plan");
    assert.equal(recovered.lastCompletedAction, "wrote the plan");
    assert.equal(recovered.lastVerifiedCheckpoint, "check: ok");
  } finally {
    MissionCheckpointStore.reset();
    resetRuntimePersistenceForTests();
    resetDefaultPersistenceProvidersForTests();
    MediatedStore.resetForTests();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a suspended mission keeps the reason and where to resume", () => {
  withDurableStore((store) => {
    const checkpoint = store.create({ objective: "Resource-aware execution" });
    store.advance(checkpoint.objectiveId, "investigate", "measured CPU and RSS");
    const suspended = store.suspend(checkpoint.objectiveId, "the model was too slow for the remaining budget");
    assert.ok(suspended);
    assert.equal(suspended.status, "suspended");
    assert.deepEqual(suspended.outstandingDependencies, ["the model was too slow for the remaining budget"]);
    assert.match(suspended.recoveryInstructions, /Resume at "investigate"/);

    const decision = store.resume(checkpoint.objectiveId);
    assert.equal(decision.resumable, true, "a suspended non-privileged stage can be resumed");
    assert.equal(decision.status, "suspended");
  });
});
