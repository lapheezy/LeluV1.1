/**
 * ==========================================================
 * LÉLU — H1.2 GATE A: DURABLE CONTINUITY
 *
 * CATEGORY: acceptance-level unit/integration. No network, no account,
 * no Supabase project. The REAL stores are exercised; only the browser
 * storage backend is a controlled in-memory implementation, because the
 * test process has no browser.
 *
 * What is pinned here:
 *   - message writes commit before the call returns (durable receipt);
 *   - a failed write stays pending and is retried, never reported saved;
 *   - duplicates cannot be appended twice;
 *   - a reload restores what was committed, and flags dead turns as
 *     interrupted instead of resuming them;
 *   - snapshots survive interrupted writes, corruption and version skew;
 *   - invalid workspace data is refused at write and quarantined at read;
 *   - the engineering status endpoint tells infrastructure failure apart
 *     from authorization failure in identity-only mode.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

/* ------------------------------ storage shim ------------------------------ */

class MemoryStorage {
  public readonly data = new Map<string, string>();
  public failWrites = false;
  public failReads = false;
  public failAfter = Number.POSITIVE_INFINITY;
  private writes = 0;

  public getItem(key: string): string | null {
    if (this.failReads) throw new Error("storage unavailable");
    return this.data.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError: simulated");
    this.writes += 1;
    if (this.writes > this.failAfter) throw new Error("QuotaExceededError: simulated mid-run");
    this.data.set(key, value);
  }

  public removeItem(key: string): void {
    this.data.delete(key);
  }

  public clear(): void {
    this.data.clear();
  }

  public get length(): number {
    return this.data.size;
  }

  public key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

function installBrowser(storage = new MemoryStorage()): MemoryStorage {
  const runtime = globalThis as Record<string, unknown>;
  runtime.window = globalThis;
  runtime.localStorage = storage;
  runtime.sessionStorage = new MemoryStorage();
  return storage;
}

installBrowser();

/* --------------------------------- imports -------------------------------- */

import KvStore from "../src/core/storage/KvStore";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import { resetChatPersistenceForTests } from "../src/core/multichat/chatPersistence";
import PersistenceRegistry, { type PersistenceStore } from "../src/core/persistence/PersistenceProvider";
import { LocalPersistenceProvider } from "../src/core/persistence/LocalPersistenceProvider";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";
import { SnapshotStore, type RawKeyValueStore } from "../src/core/persistence/SnapshotStore";
import WorkspaceStewardStore from "../src/core/interface/WorkspaceStewardStore";
import {
  quarantineWorkspaceValues,
  validateCosmosObjects,
  validateStewardSnapshot,
  WORKSPACE_QUARANTINE_KEY,
  WORKSPACE_SCHEMA_VERSION,
} from "../src/core/workspace/workspaceValidation";

/* ------------------------------ snapshot store ---------------------------- */

class MemoryRawStore implements RawKeyValueStore {
  public readonly data = new Map<string, string>();
  public refuseCommit = false;
  public refuseStage = false;

  public readRaw(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  public writeRaw(key: string, raw: string): boolean {
    if (key.endsWith(".staging") && this.refuseStage) return false;
    if (!key.endsWith(".staging") && !key.endsWith(".previous") && !key.endsWith(".quarantine") && this.refuseCommit) {
      return false;
    }
    this.data.set(key, raw);
    return true;
  }

  public remove(key: string): void {
    this.data.delete(key);
  }
}

function snapshot<T>(store: MemoryRawStore, version = 2): SnapshotStore<T> {
  return new SnapshotStore<T>(store, "test.value", {
    schema: "lelu.test",
    version,
    migrate: (raw, from) =>
      from === 1 && raw && typeof raw === "object"
        ? { value: raw as T, issues: ["migrated 1 -> 2"] }
        : null,
    now: () => 1_700_000_000_000,
  });
}

test("snapshot: write then read returns the same payload with a revision and checksum", () => {
  const raw = new MemoryRawStore();
  const store = snapshot<{ hello: string }>(raw);
  assert.equal(store.read().status, "empty");
  const written = store.write({ hello: "world" });
  assert.equal(written.status, "committed");
  assert.equal(written.revision, 1);
  const read = store.read();
  assert.equal(read.status, "ok");
  assert.deepEqual(read.data, { hello: "world" });
  assert.equal(read.revision, 1);
  assert.equal(read.recovered, false);
});

test("snapshot: an interrupted commit (staging newer than commit) is recovered, not ignored", () => {
  const raw = new MemoryRawStore();
  const store = snapshot<{ n: number }>(raw);
  store.write({ n: 1 });
  // Simulate death after the staging write and before the commit.
  raw.refuseCommit = true;
  const interrupted = store.write({ n: 2 });
  assert.equal(interrupted.status, "pending-recovery");
  raw.refuseCommit = false;

  const reloaded = snapshot<{ n: number }>(raw).read();
  assert.equal(reloaded.status, "recovered-staging");
  assert.equal(reloaded.recovered, true);
  assert.deepEqual(reloaded.data, { n: 2 }, "the accepted-but-uncommitted write was not lost");
});

test("snapshot: a corrupt commit falls back to the last known good snapshot", () => {
  const raw = new MemoryRawStore();
  const store = snapshot<{ n: number }>(raw);
  store.write({ n: 1 });
  store.write({ n: 2 });
  raw.data.set("test.value", '{"schema":"lelu.test","version":2,"revision":3,"payl'); // torn write

  const reloaded = snapshot<{ n: number }>(raw).read();
  assert.equal(reloaded.status, "recovered-previous");
  assert.deepEqual(reloaded.data, { n: 1 }, "the previous verified snapshot was restored");
  assert.ok(reloaded.issues.some((issue) => /partial write/i.test(issue)));
});

test("snapshot: a tampered payload fails integrity instead of being trusted", () => {
  const raw = new MemoryRawStore();
  const store = snapshot<{ n: number }>(raw);
  store.write({ n: 1 });
  const envelope = JSON.parse(raw.data.get("test.value")!) as Record<string, unknown>;
  (envelope.payload as { n: number }).n = 999;
  raw.data.set("test.value", JSON.stringify(envelope));

  const read = snapshot<{ n: number }>(raw).read();
  assert.notEqual(read.status, "ok");
  assert.notDeepEqual(read.data, { n: 999 }, "edited bytes did not pass verification");
});

test("snapshot: a newer schema version is refused and preserved, never rewritten", () => {
  const raw = new MemoryRawStore();
  const future = snapshot<{ n: number }>(raw, 99);
  future.write({ n: 7 });

  const older = snapshot<{ n: number }>(raw, 2).read();
  assert.equal(older.status, "unsupported-version");
  assert.equal(older.data, null);
  const quarantined = JSON.parse(raw.data.get("test.value.quarantine") ?? "[]") as unknown[];
  assert.equal(quarantined.length, 1, "the newer data was kept, not destroyed");
});

test("snapshot: v1 data is migrated, not discarded", () => {
  const raw = new MemoryRawStore();
  const future = snapshot<{ n: number }>(raw, 1);
  future.write({ n: 4 });
  const read = snapshot<{ n: number }>(raw, 2).read();
  assert.equal(read.status, "migrated");
  assert.deepEqual(read.data, { n: 4 });
});

/* --------------------------------- chat ---------------------------------- */

function message(id: string, text: string, timestamp: number) {
  return { id, role: "user" as const, text, timestamp, source: "local" as const };
}

test("chat: a message is durable before addMessage returns, and survives a reload", () => {
  const storage = installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const conversation = store.create("Durability");
  const receipt = store.addMessage(conversation.id, message("m-1", "written before the process can die", 1_000));

  assert.ok(receipt);
  assert.equal(receipt!.durable, true, "the write was confirmed, so the caller may say saved");
  assert.equal(receipt!.duplicate, false);
  assert.equal(receipt!.error, null);

  // The bytes are on storage NOW — not after a 250ms timer. They are in the
  // write-ahead journal: a message write is proportional to the message, while
  // a whole-workspace commit is proportional to the history (327ms at 40k).
  const journalKey = "lelu.persistence.multichat.journal.v1";
  assert.ok(storage.data.has(journalKey), "the message was journaled synchronously");
  assert.match(storage.data.get(journalKey)!, /written before the process can die/);
  // The workspace snapshot is allowed to still be pending; the message is not.
  assert.ok(receipt!.pending <= 1);

  MultiChatStore.resetForTests();
  const reloaded = MultiChatStore.getInstance();
  assert.equal(reloaded.get(conversation.id)?.messages[0]?.text, "written before the process can die");
});

test("chat: a failed write is reported not-durable, kept pending, and retried without loss", async () => {
  const storage = installBrowser();
  resetDefaultPersistenceProvidersForTests();
  PersistenceRegistry.getInstance().register(new LocalPersistenceProvider(storage));
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const conversation = store.create("Failure");

  storage.failWrites = true;
  const failed = store.addMessage(conversation.id, message("m-fail", "must not be lost", 2_000));
  assert.ok(failed);
  assert.equal(failed!.durable, false, "a refused write is never reported as saved");
  assert.ok(failed!.error, "the caller is told why");
  assert.equal(store.durability().pendingWrites, 1);

  storage.failWrites = false;
  const recovered = await store.whenDurable(2_000);
  assert.equal(recovered, true, "the pending message reached storage once it was writable");
  assert.equal(store.durability().pendingWrites, 0);
  assert.equal(store.durability().state, "durable");
});

test("chat: adding the same message id twice never duplicates the bubble", () => {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const conversation = store.create("Idempotency");
  const first = store.addMessage(conversation.id, message("dup-1", "once", 3_000));
  const second = store.addMessage(conversation.id, message("dup-1", "once", 3_000));

  assert.equal(first!.duplicate, false);
  assert.equal(second!.duplicate, true);
  assert.equal(store.get(conversation.id)!.messages.filter((item) => item.id === "dup-1").length, 1);
});

test("chat: several threads keep their own messages and ordering across a reload", () => {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const a = store.create("Thread A");
  const b = store.createBackground("Thread B", ["engineering"]);
  for (let index = 0; index < 5; index += 1) {
    store.addMessage(a.id, message(`a-${index}`, `alpha ${index}`, 10_000 + index));
    store.addMessage(b.id, message(`b-${index}`, `beta ${index}`, 20_000 + index));
  }
  store.flush();

  MultiChatStore.resetForTests();
  const reloaded = MultiChatStore.getInstance();
  assert.deepEqual(reloaded.get(a.id)!.messages.map((item) => item.id), ["a-0", "a-1", "a-2", "a-3", "a-4"]);
  assert.deepEqual(reloaded.get(b.id)!.messages.map((item) => item.id), ["b-0", "b-1", "b-2", "b-3", "b-4"]);
});

test("chat: a turn that was running when the process died is interrupted, not resumed", () => {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const conversation = store.create("Interrupted");
  store.addMessage(conversation.id, message("m-1", "hello", 1));
  store.setProcessing(conversation.id, true);
  store.flush();
  assert.equal(store.get(conversation.id)!.processing, true);

  MultiChatStore.resetForTests();
  const reloaded = MultiChatStore.getInstance();
  assert.equal(reloaded.get(conversation.id)!.processing, false, "no execution resumed, so the flag is cleared");
  assert.equal(reloaded.recoveryReport().interruptedTurns, 1, "and the recovery is recorded");
});

test("chat: the pre-H1.2 key is imported once and left in place", () => {
  const storage = installBrowser();
  const legacy = {
    conversations: [
      {
        id: "legacy-conversation",
        title: "Before H1.2",
        messages: [message("legacy-message", "still here", 5)],
        createdAt: 1,
        updatedAt: 2,
        pinned: false,
        archived: false,
        linkedIds: [],
        projectId: null,
        tags: [],
        topic: "",
        unread: 0,
        processing: false,
      },
    ],
    activeId: "legacy-conversation",
  };
  storage.data.set("lelu.multichat.workspace.v1", JSON.stringify(legacy));

  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();
  const store = MultiChatStore.getInstance();

  assert.equal(store.get("legacy-conversation")?.messages[0]?.text, "still here");
  assert.equal(store.recoveryReport().migratedFromLegacy, true);
  assert.ok(storage.data.has("lelu.multichat.workspace.v1"), "the rollback copy was not deleted");
  store.flush();
  assert.ok(storage.data.has("lelu.persistence.multichat.workspace.v1"), "the imported workspace is in the new key");
});

test("chat: the journal is emptied only after the workspace snapshot commits", async () => {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const store = MultiChatStore.getInstance();
  const conversation = store.create("Journal lifecycle");
  store.addMessage(conversation.id, message("j-1", "journaled then committed", 500));
  assert.equal(store.flush().durable, true);
  assert.equal(store.durability().pendingWrites, 0);

  MultiChatStore.resetForTests();
  const reloaded = MultiChatStore.getInstance();
  assert.equal(reloaded.recoveryReport().replayedFromJournal, 0, "a committed snapshot needs no replay");
  assert.equal(reloaded.get(conversation.id)?.messages.length, 1);
});

test("chat: durability reports the provider that actually mediated storage", () => {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();
  const report = MultiChatStore.getInstance().durability();
  assert.equal(report.storage.provider, "local");
  assert.equal(report.storage.raw, true);
  assert.equal(report.state, "durable");
});

/* --------------------------- workspace validation ------------------------- */

test("workspace: an invalid stage is refused at the write boundary and nothing is stored", () => {
  installBrowser();
  WorkspaceStewardStore.reset();

  const verdict = WorkspaceStewardStore.setStageResult("conv-1", "cinema");
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason ?? "", /not a workspace stage/);
  assert.equal(WorkspaceStewardStore.stageOf("conv-1"), "conversation");
  assert.equal(KvStore.getInstance().get("lelu.workspace.steward.v1"), null, "a refused stage was not written");

  const accepted = WorkspaceStewardStore.setStageResult("conv-1", "board");
  assert.equal(accepted.ok, true);
  assert.equal(WorkspaceStewardStore.stageOf("conv-1"), "board");
});

test("workspace: an unknown stored stage is quarantined and reported instead of vanishing", () => {
  const storage = installBrowser();
  storage.data.clear();
  WorkspaceStewardStore.reset();
  storage.data.set(
    "lelu.lelu.workspace.steward.v1",
    JSON.stringify({
      version: WORKSPACE_SCHEMA_VERSION,
      mode: "auto",
      focusId: null,
      focusIds: [],
      stages: { "conv-1": "cinema", "conv-2": "gallery" },
    }),
  );

  // Force a fresh load by clearing the module's cached state.
  WorkspaceStewardStore.reset();
  const result = validateStewardSnapshot(JSON.parse(storage.data.get("lelu.lelu.workspace.steward.v1")!));
  assert.equal(result.status, "repaired");
  assert.equal(result.data?.stages["conv-2"], "gallery");
  assert.equal(result.data?.stages["conv-1"], undefined);
  assert.ok(result.issues.some((issue) => issue.code === "unknown-stage"));
  assert.equal(result.quarantined.length, 1);

  quarantineWorkspaceValues("workspace.steward", result.issues, result.quarantined);
  const quarantined = KvStore.getInstance().get<unknown[]>(WORKSPACE_QUARANTINE_KEY) ?? [];
  assert.equal(quarantined.length, 1, "the rejected value is recoverable");
});

test("workspace: unknown fields survive, an unsupported version is preserved", () => {
  const withExtras = validateStewardSnapshot({
    version: WORKSPACE_SCHEMA_VERSION,
    mode: "focus",
    focusId: "w1",
    stages: {},
    aFieldFromANewerBuild: { keep: true },
  });
  assert.equal(withExtras.status, "valid");
  assert.deepEqual(withExtras.data?.extras.aFieldFromANewerBuild, { keep: true });

  const future = validateStewardSnapshot({ version: 999, mode: "auto" });
  assert.equal(future.status, "rejected");
  assert.equal(future.data, null);
  assert.equal(future.quarantined.length, 1);

  const missing = validateStewardSnapshot({});
  // No version means the pre-H1.2 shape, which IS migrated — reported, not
  // guessed at. Every field is then defaulted and the result is usable.
  assert.equal(missing.status, "migrated");
  assert.equal(missing.data?.mode, "auto");
  assert.ok(missing.issues.some((issue) => issue.code === "migrated"));
});

test("cosmos: invalid geometry is quarantined; a dangling or cyclic parent is repaired", () => {
  const scene = { objects: [] };
  const object = (id: string, parent: string | null, position: number[]) => ({
    id,
    parent,
    scene,
    frame: { position, rotation: [0, 0, 0] },
    motion: {},
    children: [],
    provenance: [],
  });

  const result = validateCosmosObjects([
    object("ok", null, [1, 2, 3]),
    object("nan", null, [Number.NaN, 0, 0]),
    object("orphan", "missing-parent", [0, 0, 0]),
    object("cycle-a", "cycle-b", [0, 0, 0]),
    object("cycle-b", "cycle-a", [0, 0, 0]),
  ]);

  assert.deepEqual(result.valid.map((item) => (item as { id: string }).id).sort(), [
    "cycle-a",
    "cycle-b",
    "ok",
    "orphan",
  ]);
  assert.equal(result.rejected.length, 1, "the NaN geometry object was not placed in the scene");
  assert.match(result.rejected[0].reason, /non-finite geometry/);
  assert.equal(result.repairedParents, 2, "the dangling parent and one end of the cycle were cleared");
});

/* ------------------------------ honesty checks ---------------------------- */

test("provider contract: the local provider can hold exact text and reports health honestly", () => {
  const storage = installBrowser();
  const provider = new LocalPersistenceProvider(storage) as PersistenceStore & LocalPersistenceProvider;
  assert.equal(provider.writeRaw("probe", "{\"a\":1}"), true);
  assert.equal(provider.readRaw("probe"), "{\"a\":1}");
  storage.failWrites = true;
  assert.equal(provider.writeRaw("probe", "{\"a\":2}"), false);
  assert.equal(provider.health().state, "degraded");
});
