/**
 * ==========================================================
 * LÉLU — DURABILITY COST, MEASURED
 *
 * H1.2 made a new message commit synchronously. That is the right trade for
 * not losing messages, but it is a trade: each commit serializes the whole
 * workspace. "Durability before speed" does not mean "speed does not matter",
 * and a synchronous commit that blocks for a tenth of a second on a large
 * history would be a new responsiveness defect.
 *
 * This measures, at three corpus sizes:
 *   - snapshot write latency (the commit path, checksum included)
 *   - addMessage latency end to end (receipt + commit)
 *   - serialized size (storage growth per commit)
 *   - cold restore time (read + validate + boot)
 *
 * Run: npx tsx scripts/measure-durability.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

class MemoryStorage {
  public readonly data = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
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

function installStorage(): void {
  const runtime = globalThis as Record<string, unknown>;
  runtime.window = globalThis;
  runtime.localStorage = new MemoryStorage();
  runtime.sessionStorage = new MemoryStorage();
}

installStorage();

import MultiChatStore, { type ChatConversation } from "../src/core/multichat/MultiChatStore";
import { chatWorkspaceSnapshotStore, resetChatPersistenceForTests } from "../src/core/multichat/chatPersistence";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";

const WORDS = ["spatial", "engine", "cosmos", "neural", "memory", "workspace", "thread", "durable", "snapshot", "recovery"];

function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function corpus(conversations: number, messagesEach: number): { list: ChatConversation[]; activeId: string } {
  const random = makeRandom(conversations + messagesEach);
  const list: ChatConversation[] = [];
  for (let c = 0; c < conversations; c += 1) {
    list.push({
      id: `c-${c}`,
      title: `Conversation ${c}`,
      messages: Array.from({ length: messagesEach }, (_, m) => ({
        id: `c${c}-m${m}`,
        role: (m % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
        text: Array.from({ length: 24 }, () => WORDS[Math.floor(random() * WORDS.length)]).join(" "),
        timestamp: 1_600_000_000_000 + c * 1_000 + m,
        source: "local" as const,
      })),
      createdAt: 1_600_000_000_000,
      updatedAt: 1_600_000_000_000,
      pinned: false,
      archived: false,
      linkedIds: [],
      projectId: null,
      tags: [],
      topic: "",
      unread: 0,
      processing: false,
    });
  }
  return { list, activeId: list[0].id };
}

function percentile(samples: number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
}

function ms(started: bigint): number {
  return Number(process.hrtime.bigint() - started) / 1_000_000;
}

const sizes = [
  { label: "small", conversations: 10, messagesEach: 30 },
  { label: "medium", conversations: 60, messagesEach: 100 },
  { label: "large", conversations: 200, messagesEach: 200 },
];

const results = sizes.map((size) => {
  installStorage();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const { list, activeId } = corpus(size.conversations, size.messagesEach);
  const snapshot = chatWorkspaceSnapshotStore();
  const seedStarted = process.hrtime.bigint();
  snapshot.write({ conversations: list, activeId });
  const seedMs = ms(seedStarted);

  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();
  const restoreStarted = process.hrtime.bigint();
  const store = MultiChatStore.getInstance();
  const restoreMs = ms(restoreStarted);

  const conversation = store.listAll()[0];
  const messageLatency: number[] = [];
  for (let index = 0; index < 20; index += 1) {
    const started = process.hrtime.bigint();
    const receipt = store.addMessage(conversation.id, {
      id: `measure-${index}`,
      role: "user",
      text: `measurement message ${index}`,
      timestamp: Date.now(),
      source: "local",
    });
    messageLatency.push(ms(started));
    if (!receipt?.durable) throw new Error("a measured commit was not durable");
  }

  const stored = globalThis.localStorage.getItem("lelu.persistence.multichat.workspace.v1") ?? "";
  const sizeBytes = Buffer.byteLength(stored, "utf8");

  return {
    label: size.label,
    conversations: size.conversations,
    messages: size.conversations * size.messagesEach,
    seedMs,
    restoreMs,
    addMessageP50: percentile(messageLatency, 0.5),
    addMessageP95: percentile(messageLatency, 0.95),
    addMessageMax: Math.max(...messageLatency),
    storedBytes: sizeBytes,
    bytesPerMessage: sizeBytes / (size.conversations * size.messagesEach),
  };
});

console.log("");
console.log("DURABILITY COST (milliseconds; 20 synchronous message commits per size)");
console.log("size     messages   seed write   cold restore   addMessage p50   p95   max   stored size   bytes/message");
for (const row of results) {
  console.log(
    `${row.label.padEnd(8)} ${String(row.messages).padEnd(10)} ${row.seedMs.toFixed(1).padEnd(12)} ${row.restoreMs
      .toFixed(1)
      .padEnd(14)} ${row.addMessageP50.toFixed(2).padEnd(16)} ${row.addMessageP95.toFixed(2).padEnd(5)} ${row.addMessageMax
      .toFixed(2)
      .padEnd(5)} ${(row.storedBytes / 1024).toFixed(0).padEnd(13)} ${row.bytesPerMessage.toFixed(0)}`,
  );
}

const evidenceDirectory = path.join(process.cwd(), "docs", "missions", "h1-2", "evidence");
try {
  mkdirSync(evidenceDirectory, { recursive: true });
  writeFileSync(
    path.join(evidenceDirectory, "durability-measurements.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2)}\n`,
    "utf8",
  );
  console.log(`Written to ${path.relative(process.cwd(), path.join(evidenceDirectory, "durability-measurements.json"))}`);
} catch (error) {
  console.log(`Could not write measurements: ${error instanceof Error ? error.message : String(error)}`);
}
