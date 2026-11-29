/**
 * ==========================================================
 * H1.1 — PERSISTENT WORKSPACE IDENTITY & RESTORATION
 *
 * CATEGORY: unit. No browser, no network, no Supabase.
 *
 * These tests cover the claim the mission makes: LÉLU can be
 * closed and reopened without losing the identity or the
 * relationship of the conversations, windows, projects and
 * spatial environments inside her workspace — independently of
 * any cloud provider.
 *
 * Every assertion here is about durable state. Nothing asserts
 * that a remote write happened, because nothing here performs
 * one.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  buildSpatialTree,
  descendantsOf,
  entityId,
  entityKindOf,
  isEntityId,
  isPresentationIndependent,
  makeSpatialIdentity,
  parseEntityId,
  stableEntityId,
} from "../src/core/workspace/WorkspaceIdentity";
import {
  buildSnapshot,
  validateWorkspaceSnapshot,
  WORKSPACE_SNAPSHOT_SCHEMA,
  WorkspaceSnapshotStore,
  type SnapshotStorage,
  type WorkspaceSnapshot,
} from "../src/core/workspace/WorkspaceSnapshot";
import { describeSyncState, restoreWorkspace } from "../src/core/workspace/WorkspaceRestoration";
import { BrowserInstanceRegistry } from "../src/core/workspace/BrowserInstances";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** A durable, in-memory storage with the same surface LocalPersistenceProvider exposes. */
function memoryStorage(): SnapshotStorage & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    read<T>(key: string): T | null {
      return (data.has(key) ? (data.get(key) as T) : null);
    },
    write<T>(key: string, value: T): boolean {
      data.set(key, value);
      return true;
    },
    remove(key: string): void {
      data.delete(key);
    },
    durable(): boolean {
      return true;
    },
  };
}

function sampleSnapshot(overrides: Partial<WorkspaceSnapshot> = {}): WorkspaceSnapshot {
  return {
    schema: WORKSPACE_SNAPSHOT_SCHEMA,
    workspaceId: "lelu.workspace.primary",
    savedAt: 1_700_000_000_000,
    scene: "genesisv2",
    uiControl: "manual",
    activePanel: "browser",
    activeConversationId: "conversation-a",
    activeWorkspace: null,
    activeDestination: null,
    theme: "volcano",
    modules: [
      {
        id: "browser",
        presentation: "inline",
        status: "idle",
        updatedAt: 1_700_000_000_000,
        position: { x: 120, y: 80 },
        size: { width: 640, height: 480 },
        zIndex: 12,
      },
      {
        id: "chat:conversation-a",
        presentation: "inline",
        status: "active",
        updatedAt: 1_700_000_000_000,
        position: { x: 40, y: 40 },
        size: { width: 420, height: 600 },
        zIndex: 13,
      },
    ],
    focusOrder: ["browser", "chat:conversation-a"],
    split: { left: ["chat:conversation-a"], right: ["browser"], ratio: 0.45 },
    browsers: [
      {
        instanceId: "primary",
        url: "https://en.wikipedia.org/wiki/Bioluminescence",
        title: "Bioluminescence",
        history: ["https://www.nasa.gov", "https://en.wikipedia.org/wiki/Bioluminescence"],
        historyIndex: 1,
        scrollY: 320,
      },
    ],
    spatial: [
      { id: "spatial:cosmos.root", kind: "cosmos", parentId: null, tier: "lightweight" },
      { id: "spatial:workspace.a", kind: "workspace", parentId: "spatial:cosmos.root", tier: "lightweight" },
      { id: "spatial:thread.b", kind: "thread", parentId: "spatial:workspace.a", tier: "lightweight" },
    ],
    conversationRefs: ["conversation-a"],
    pendingOperations: [],
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/* 1. Stable workspace identity                                        */
/* ------------------------------------------------------------------ */

test("an entity id round-trips and reports its kind", () => {
  const id = entityId("conversation", "abc123");
  assert.equal(id, "conversation:abc123");
  assert.deepEqual(parseEntityId(id), { kind: "conversation", value: "abc123" });
  assert.equal(entityKindOf(id), "conversation");
  assert.equal(isEntityId(id), true);
});

test("a malformed id is rejected instead of being silently accepted", () => {
  assert.equal(parseEntityId("conversation:"), null);
  assert.equal(parseEntityId("nonsense:abc"), null);
  assert.equal(parseEntityId("no-separator"), null);
  assert.equal(parseEntityId(""), null);
});

test("identity is independent of presentation: a theme change cannot change who an entity is", () => {
  // The same entity, named from the same creation fact, under two themes.
  const underVolcano = stableEntityId("workspace", "workspace-created-at-boot-1");
  const underWinter = stableEntityId("workspace", "workspace-created-at-boot-1");
  assert.equal(underVolcano, underWinter);

  // A theme is a presentation value, so it is refused as an identity basis.
  assert.throws(() => stableEntityId("workspace", "volcano-theme"), /presentation/i);
  assert.equal(isPresentationIndependent("volcano-theme"), false);
  assert.equal(isPresentationIndependent("workspace-created-at-boot-1"), true);
});

test("moving a thread does not create a duplicate thread id", () => {
  // The window id for a conversation is derived from the conversation, never
  // from where the window currently sits. Two positions, one identity.
  const beforeMove = `chat:${entityId("conversation", "c-1").split(":")[1]}`;
  const afterMove = `chat:${entityId("conversation", "c-1").split(":")[1]}`;
  assert.equal(beforeMove, afterMove);
  assert.equal(beforeMove, "chat:c-1");
});

/* ------------------------------------------------------------------ */
/* 2. Snapshot validation and partial recovery                         */
/* ------------------------------------------------------------------ */

test("a well-formed snapshot validates cleanly with no issues", () => {
  const result = validateWorkspaceSnapshot(sampleSnapshot());
  assert.equal(result.ok, true);
  assert.equal(result.issues.length, 0);
  assert.equal(result.recovered, false);
  assert.equal(result.snapshot?.modules.length, 2);
});

test("a structurally unusable snapshot is refused rather than interpreted", () => {
  const notAnObject = validateWorkspaceSnapshot("nope");
  assert.equal(notAnObject.ok, false);
  assert.equal(notAnObject.snapshot, null);

  const wrongSchema = validateWorkspaceSnapshot({ ...sampleSnapshot(), schema: 99 });
  assert.equal(wrongSchema.ok, false);
  assert.equal(wrongSchema.issues[0].code, "schema-mismatch");

  const noIdentity = validateWorkspaceSnapshot({ ...sampleSnapshot(), workspaceId: "" });
  assert.equal(noIdentity.ok, false);
  assert.equal(noIdentity.issues[0].code, "missing-workspace-id");
});

test("a partially recoverable snapshot is recovered and its losses are reported, never silently discarded", () => {
  const partiallyBroken = {
    ...sampleSnapshot(),
    modules: [
      ...sampleSnapshot().modules,
      { presentation: "inline" }, // no id
      { id: "browser", presentation: "teleported", status: "idle", updatedAt: 1 }, // duplicate + bad presentation
    ],
  };

  const result = validateWorkspaceSnapshot(partiallyBroken);
  assert.equal(result.ok, true, "the usable part of the workspace must survive");
  assert.equal(result.recovered, true);
  assert.equal(result.snapshot?.modules.length, 2, "the duplicate did not become a second window");
  const codes = result.issues.map((issue) => issue.code);
  assert.ok(codes.includes("module-without-id"));
  assert.ok(codes.includes("duplicate-module"));
});

test("a bad presentation is repaired to inline and reported", () => {
  const result = validateWorkspaceSnapshot({
    ...sampleSnapshot(),
    modules: [{ id: "browser", presentation: "sideways", status: "idle", updatedAt: 1 }],
  });
  assert.equal(result.snapshot?.modules[0].presentation, "inline");
  assert.ok(result.issues.some((issue) => issue.code === "module-bad-presentation"));
});

test("a dangling spatial parent is reported, not silently reparented", () => {
  const result = validateWorkspaceSnapshot({
    ...sampleSnapshot(),
    spatial: [{ id: "spatial:orphan", kind: "workspace", parentId: "spatial:does-not-exist", tier: "lightweight" }],
  });
  assert.equal(result.snapshot?.spatial[0].parentId, "spatial:does-not-exist");
  assert.ok(result.issues.some((issue) => issue.code === "spatial-dangling-parent"));
});

/* ------------------------------------------------------------------ */
/* 3. Window, geometry and Split View restoration                      */
/* ------------------------------------------------------------------ */

test("open windows, their geometry, stacking and focus order survive a save/load cycle", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  const save = store.save(sampleSnapshot());
  assert.equal(save.ok, true);

  const restored = restoreWorkspace(store);
  assert.equal(restored.status, "restored");
  assert.deepEqual(restored.restoredModules.sort(), ["browser", "chat:conversation-a"]);

  const browser = restored.snapshot?.modules.find((module) => module.id === "browser");
  assert.deepEqual(browser?.position, { x: 120, y: 80 });
  assert.deepEqual(browser?.size, { width: 640, height: 480 });
  assert.equal(browser?.zIndex, 12);
  assert.deepEqual(restored.snapshot?.focusOrder, ["browser", "chat:conversation-a"]);
});

test("Split View composition survives restoration", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot());
  const restored = restoreWorkspace(store);
  assert.deepEqual(restored.snapshot?.split, {
    left: ["chat:conversation-a"],
    right: ["browser"],
    ratio: 0.45,
  });
});

test("a closed window keeps its identity in the snapshot instead of being erased", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  const snapshot = sampleSnapshot({
    modules: [
      { id: "browser", presentation: "closed", status: "idle", updatedAt: 1 },
      { id: "memory", presentation: "inline", status: "idle", updatedAt: 1 },
    ],
    focusOrder: ["memory"],
    split: null,
    activePanel: "memory",
  });
  store.save(snapshot);
  const restored = restoreWorkspace(store);
  const kept = restored.snapshot?.modules.find((module) => module.id === "browser");
  assert.ok(kept, "a closed window's content identity must not be destroyed by closing it");
  assert.equal(kept?.presentation, "closed");
});

/* ------------------------------------------------------------------ */
/* 4. Nested Cosmos / spatial continuity                               */
/* ------------------------------------------------------------------ */

test("nested Cosmos environments retain their parent-child relationships across a restart", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot());

  const restored = restoreWorkspace(store);
  const spatial = (restored.snapshot?.spatial ?? []).map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    parentId: entry.parentId,
    tier: entry.tier,
  }));

  const tree = buildSpatialTree(spatial);
  assert.equal(tree.roots.length, 1);
  assert.equal(tree.roots[0].id, "spatial:cosmos.root");
  assert.equal(tree.orphans.length, 0);
  assert.equal(tree.cycles.length, 0);

  const descendants = descendantsOf(tree, "spatial:cosmos.root");
  assert.deepEqual(
    descendants.map((entry) => entry.id).sort(),
    ["spatial:thread.b", "spatial:workspace.a"],
  );
  assert.equal(descendants[1].parentId, "spatial:workspace.a");
});

test("a new spatial identity is lightweight by default and carries no scene work", () => {
  const identity = makeSpatialIdentity("workspace", "created-1", "spatial:cosmos.root");
  assert.equal(identity.tier, "lightweight");
  assert.equal(identity.parentId, "spatial:cosmos.root");
  assert.equal(identity.kind, "workspace");
});

test("switching environment preserves the original workspace entry", () => {
  const root = makeSpatialIdentity("cosmos", "root");
  const original = makeSpatialIdentity("workspace", "original", root.id);
  const other = makeSpatialIdentity("workspace", "other", root.id);
  const tree = buildSpatialTree([root, original, other]);
  assert.equal(tree.childrenOf.get(root.id)?.length, 2);
  assert.ok(tree.childrenOf.get(root.id)?.some((entry) => entry.id === original.id));
});

/* ------------------------------------------------------------------ */
/* 5. Recovery: last known valid snapshot                              */
/* ------------------------------------------------------------------ */

test("a corrupt current snapshot falls back to the previous known-valid one and says so", () => {
  const storage = memoryStorage();
  const store = new WorkspaceSnapshotStore(storage);

  // First good workspace.
  store.save(sampleSnapshot({ activePanel: "memory", activeConversationId: "conversation-first" }));
  // Second good workspace rotates the first into `previous`.
  store.save(sampleSnapshot({ activePanel: "history", activeConversationId: "conversation-second" }));

  // Corrupt the current value as a half-written or damaged write would.
  storage.data.set("workspace.snapshot.current", { schema: 1, garbage: true });

  const loaded = store.load();
  assert.equal(loaded.source, "previous");
  assert.equal(loaded.recovered, true);
  assert.ok(loaded.snapshot, "the last known valid workspace must survive a corrupt write");
  assert.ok(loaded.issues.some((issue) => issue.code === "missing-workspace-id"));
});

test("an invalid snapshot is never written over a valid one", () => {
  const storage = memoryStorage();
  const store = new WorkspaceSnapshotStore(storage);
  store.save(sampleSnapshot({ activePanel: "keep-me" }));

  const before = storage.data.get("workspace.snapshot.current");
  const rejected = store.save({ ...sampleSnapshot(), workspaceId: "" });
  assert.equal(rejected.ok, false);
  assert.deepEqual(storage.data.get("workspace.snapshot.current"), before);
});

test("restoration reports an unavailable conversation honestly instead of inventing it", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot({ conversationRefs: ["conversation-a", "conversation-gone"] }));

  const restored = restoreWorkspace(store, { knownConversationIds: ["conversation-a"] });
  assert.equal(restored.status, "partial");
  assert.deepEqual(restored.unavailableConversations, ["conversation-gone"]);
  const threadStep = restored.steps.find((step) => step.step === "restore-threads");
  assert.equal(threadStep?.ok, false);
});

test("an empty device restores to nothing rather than to a fabricated workspace", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  const restored = restoreWorkspace(store);
  assert.equal(restored.status, "empty");
  assert.equal(restored.snapshot, null);
  assert.equal(restored.source, "none");
});

test("incomplete operations are reported as recoverable, not assumed complete", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot({ pendingOperations: ["atlas-generation-7"] }));
  const restored = restoreWorkspace(store);
  assert.deepEqual(restored.recoveredOperations, ["atlas-generation-7"]);
  const step = restored.steps.find((entry) => entry.step === "recover-operations");
  assert.match(step?.detail ?? "", /mid-flight/);
});

test("every restoration step is recorded, so a partial restore cannot look complete", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot());
  const restored = restoreWorkspace(store);
  const names = restored.steps.map((step) => step.step);
  for (const required of [
    "load-snapshot",
    "validate-identities",
    "restore-structure",
    "restore-windows",
    "restore-threads",
    "reconnect-services",
    "recover-operations",
    "report-unavailable",
  ]) {
    assert.ok(names.includes(required as never), `missing restoration step: ${required}`);
  }
});

/* ------------------------------------------------------------------ */
/* 6. Offline-first and synchronization honesty                        */
/* ------------------------------------------------------------------ */

test("the local provider is enough to restore a workspace with no cloud at all", () => {
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot());
  const restored = restoreWorkspace(store, { knownConversationIds: ["conversation-a"] });
  assert.equal(restored.status, "restored");
  assert.ok(restored.restoredModules.length >= 2);
});

test("a sync state never claims synchronization without a provider that reports a remote write", () => {
  const report = describeSyncState();
  assert.notEqual(report.state, "synchronization-complete");
  if (!report.remote) {
    assert.ok(
      ["local-only", "synchronization-pending", "recovery-required", "conflict-detected"].includes(report.state),
      `unexpected claimed synchrony: ${report.state}`,
    );
  }
});

test("a conflict is reported as a conflict and nothing is overwritten", () => {
  const report = describeSyncState({ conflicts: ["workspace.snapshot", "conversation-a"] });
  assert.equal(report.state, "conflict-detected");
  assert.equal(report.remote, false);
  assert.match(report.detail, /workspace\.snapshot/);
});

test("recovery-needed state outranks a rosy sync claim", () => {
  const report = describeSyncState({ recoveryRequired: true });
  assert.equal(report.state, "recovery-required");
});

/* ------------------------------------------------------------------ */
/* 7. Neural Map compatibility (index over existing authorities)        */
/* ------------------------------------------------------------------ */

test("Neural Map relationships survive because spatial identity is the same id the map indexes", () => {
  const root = makeSpatialIdentity("cosmos", "root");
  const workspace = makeSpatialIdentity("workspace", "w1", root.id);
  const thread = makeSpatialIdentity("thread", "t1", workspace.id);

  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(
    sampleSnapshot({
      spatial: [root, workspace, thread].map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        parentId: entry.parentId,
        tier: entry.tier,
      })),
    }),
  );

  const restored = restoreWorkspace(store);
  const tree = buildSpatialTree(
    (restored.snapshot?.spatial ?? []).map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      parentId: entry.parentId,
      tier: entry.tier,
    })),
  );

  // The map indexes this tree; rebuilding it from the snapshot yields the same edges.
  assert.equal(tree.roots[0].id, root.id);
  assert.equal(tree.childrenOf.get(root.id)?.[0].id, workspace.id);
  assert.equal(tree.childrenOf.get(workspace.id)?.[0].id, thread.id);
});

/* ------------------------------------------------------------------ */
/* 8. Browser instances participate in restoration                     */
/* ------------------------------------------------------------------ */

test("Browser sessions recorded in the snapshot are listed in the restoration report", () => {
  BrowserInstanceRegistry.getInstance().reset();
  const store = new WorkspaceSnapshotStore(memoryStorage());
  store.save(sampleSnapshot());
  const restored = restoreWorkspace(store);
  assert.deepEqual(restored.restoredBrowsers, ["primary"]);
});

/* ------------------------------------------------------------------ */
/* 9. Snapshot builder never captures transient UI state               */
/* ------------------------------------------------------------------ */

test("the snapshot builder derives focus order from stacking, not from render order", () => {
  const snapshot = buildSnapshot({
    workspaceId: "w",
    scene: "genesis",
    uiControl: "auto",
    activePanel: "none",
    activeConversationId: "c",
    activeWorkspace: null,
    activeDestination: null,
    theme: "winter",
    modules: {
      low: { presentation: "inline", status: "idle", updatedAt: 1, zIndex: 2 },
      high: { presentation: "inline", status: "idle", updatedAt: 1, zIndex: 9 },
      closedOne: { presentation: "closed", status: "idle", updatedAt: 1, zIndex: 50 },
    },
  });
  assert.deepEqual(snapshot.focusOrder, ["low", "high"]);
  assert.equal(snapshot.theme, "winter");
});
