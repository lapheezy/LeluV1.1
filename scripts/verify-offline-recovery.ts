/**
 * ==========================================================
 * LÉLU — OFFLINE RECOVERY PROOF (Mission 44.6, WP03)
 *
 * A REAL restart, not a simulated one. The script is run twice as
 * two separate operating-system processes against the same
 * file-backed localStorage:
 *
 *   tsx scripts/verify-offline-recovery.ts <store.json> write
 *   tsx scripts/verify-offline-recovery.ts <store.json> read
 *
 * The write phase creates real application state through the real
 * stores: a conversation with a message, a workspace stage, a Cosmos
 * object, an agent, and a knowledge-graph relationship. The read
 * phase is a fresh process: it imports the stores cold and asserts
 * every one of them came back.
 *
 * No Supabase project, account, credential or network is involved.
 * fetch is replaced with a counter that throws, so an accidental
 * cloud call cannot silently pass as "offline".
 *
 * It also prints the honest cloud/conflict answer: connected is not
 * synchronized, and a conflict is never reported as synchronized.
 * ==========================================================
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
  key(index: number): string | null;
  readonly length: number;
};

function installStorage(file: string): StorageLike {
  const values: Record<string, string> = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, string>)
    : {};
  const persist = (): void => writeFileSync(file, JSON.stringify(values, null, 2));
  const storage: StorageLike = {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = String(value);
      persist();
    },
    removeItem: (key) => {
      delete values[key];
      persist();
    },
    clear: () => {
      for (const key of Object.keys(values)) delete values[key];
      persist();
    },
    key: (index) => Object.keys(values)[index] ?? null,
    get length() {
      return Object.keys(values).length;
    },
  };
  // KvStore reads `window.localStorage` / `window.sessionStorage`.
  (globalThis as Record<string, unknown>).window = { localStorage: storage, sessionStorage: storage, name: "" };
  (globalThis as Record<string, unknown>).localStorage = storage;
  (globalThis as Record<string, unknown>).sessionStorage = storage;
  return storage;
}

async function main(): Promise<void> {
  const file = process.argv[2];
  const phase = process.argv[3];
  if (!file || !phase) throw new Error("usage: verify-offline-recovery.ts <store.json> <write|read>");
  installStorage(file);

  // Offline means offline: any attempt to reach a provider is a failure, and
  // the count is reported so a zero is evidence rather than a claim.
  let fetchCalls = 0;
  (globalThis as Record<string, unknown>).fetch = async (): Promise<never> => {
    fetchCalls += 1;
    throw new Error("offline proof: no network call is permitted");
  };

  const idsFile = `${file}.ids.json`;

  if (phase === "write") {
    const { default: MultiChatStore } = await import("../src/core/multichat/MultiChatStore.ts");
    const { default: WorkspaceStewardStore } = await import("../src/core/interface/WorkspaceStewardStore.ts");
    const { default: CosmosObjectStore } = await import("../src/core/cosmos/objects/CosmosObjectStore.ts");
    const { default: AgentStore } = await import("../src/core/agents/AgentStore.ts");
    const { default: KnowledgeGraph } = await import("../src/core/cognition/KnowledgeGraph.ts");

    const chats = MultiChatStore.getInstance();
    const conversation = chats.create("Recovery proof");
    chats.addMessage(conversation.id, {
      id: "recovery-message-1",
      role: "user",
      text: "This sentence must survive a restart with no cloud.",
      timestamp: Date.now(),
      source: "local",
    });

    // The chat store coalesces writes for a short window and flushes on
    // pagehide/beforeunload. A process that exits without those events must
    // flush explicitly, which is exactly what a clean shutdown does.
    chats.flush();

    WorkspaceStewardStore.setStage(conversation.id, "board");

    const spawned = CosmosObjectStore.getInstance().spawn({
      name: "Recovery gearbox",
      scene: {
        background: "#07050d",
        camera: { position: [0, 0, 5], target: [0, 0, 0], fov: 50 },
        lights: [],
        duration: 0,
        seed: 1,
        objects: [
          {
            id: "recovery-mesh",
            shape: "box",
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            color: "#c084fc",
            metalness: 0.2,
            roughness: 0.6,
            opacity: 1,
            size: { width: 1, height: 1, depth: 1 },
          },
        ],
      },
      domain: "mechanical",
      builder: "offline-proof",
    });
    assert.equal(spawned.ok, true, spawned.ok ? "" : spawned.reason);

    const agent = AgentStore.getInstance().create({ name: "Recovery agent" });

    const graph = new KnowledgeGraph();
    graph.addNode({ id: "recovery-node-a", type: "proof", label: "offline write", data: {}, createdAt: Date.now() });
    graph.addNode({ id: "recovery-node-b", type: "proof", label: "offline read", data: {}, createdAt: Date.now() });
    graph.connect("recovery-node-a", "recovery-node-b", "proves");

    const ids = {
      conversationId: conversation.id,
      messageId: "recovery-message-1",
      objectId: spawned.ok ? spawned.value.id : null,
      agentId: agent.id,
    };
    writeFileSync(idsFile, JSON.stringify(ids, null, 2));
    console.log(JSON.stringify({ phase, ok: true, fetchCalls, ids }));
    return;
  }

  assert.equal(phase, "read");
  const ids = JSON.parse(readFileSync(idsFile, "utf8")) as {
    conversationId: string;
    messageId: string;
    objectId: string;
    agentId: string;
  };

  const { default: MultiChatStore } = await import("../src/core/multichat/MultiChatStore.ts");
  const { default: WorkspaceStewardStore } = await import("../src/core/interface/WorkspaceStewardStore.ts");
  const { default: CosmosObjectStore } = await import("../src/core/cosmos/objects/CosmosObjectStore.ts");
  const { default: AgentStore } = await import("../src/core/agents/AgentStore.ts");
  const { default: KnowledgeGraph } = await import("../src/core/cognition/KnowledgeGraph.ts");
  const { describe, EMPTY_MISSION_SYNC_SUMMARY } = await import("../src/core/persistence/PersistenceState.ts");
  const { persistenceProviderHealth } = await import("../src/core/persistence/defaultProviders.ts");

  // ---- the conversation and its message ----
  const conversation = MultiChatStore.getInstance().list().find((entry) => entry.id === ids.conversationId);
  assert.ok(conversation, "the conversation did not survive the restart");
  const message = conversation.messages.find((entry) => entry.id === ids.messageId);
  assert.equal(message?.text, "This sentence must survive a restart with no cloud.");

  // ---- the workspace layout ----
  assert.equal(WorkspaceStewardStore.stageOf(ids.conversationId), "board", "the workspace stage did not survive");

  // ---- the Cosmos object ----
  const object = CosmosObjectStore.getInstance().get(ids.objectId);
  assert.equal(object?.name, "Recovery gearbox", "the Cosmos object did not survive");

  // ---- the agent ----
  assert.ok(AgentStore.getInstance().list().some((entry) => entry.id === ids.agentId), "the agent did not survive");

  // ---- the neural map relationship ----
  const graph = new KnowledgeGraph();
  assert.ok(graph.all().some((node) => node.id === "recovery-node-a"), "the graph node did not survive");
  assert.ok(
    graph.connections().some((edge) => edge.from === "recovery-node-a" && edge.to === "recovery-node-b" && edge.relation === "proves"),
    "the graph relationship did not survive",
  );

  // ---- honest provider state, with no cloud configured ----
  const health = persistenceProviderHealth();
  const local = health.find((entry) => entry.id === "local");
  assert.equal(local?.local, true);
  assert.equal(local?.remote, false);

  // ---- reconnection and conflict handling ----
  const connected = describe("connected", true, EMPTY_MISSION_SYNC_SUMMARY, false);
  assert.equal(connected.domains.cloud.synchronized, false, "connectivity alone must not claim synchrony");
  assert.equal(connected.domains.missionLedger.remote, "local-only");

  const conflict = describe("connected", true, { ...EMPTY_MISSION_SYNC_SUMMARY, total: 2, conflict: 1 }, true);
  assert.equal(conflict.domains.missionLedger.remote, "conflict");
  assert.equal(conflict.domains.missionLedger.synchronized, false, "a conflict must never read as synchronized");
  assert.match(conflict.domains.missionLedger.detail, /Not remotely synchronized/);

  console.log(
    JSON.stringify({
      phase,
      ok: true,
      fetchCalls,
      restored: {
        conversation: true,
        message: true,
        workspaceStage: true,
        cosmosObject: true,
        agent: true,
        neuralRelationship: true,
      },
      cloud: { status: "connected", synchronized: connected.domains.cloud.synchronized },
      conflict: { remote: conflict.domains.missionLedger.remote, synchronized: conflict.domains.missionLedger.synchronized },
      localProvider: { local: local?.local, remote: local?.remote, state: local?.state },
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exitCode = 1;
});
