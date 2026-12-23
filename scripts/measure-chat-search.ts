/**
 * ==========================================================
 * LÉLU — CHAT SEARCH: BEFORE AND AFTER, MEASURED
 *
 * The improvement: `MultiChatStore.search()` tokenized the entire history on
 * every call; the Chat Universe calls it on each keystroke. An incrementally
 * maintained inverted index replaced that scan.
 *
 * This script measures both, on the same conversations, in the same process:
 *
 *   baseline  the PRE-CHANGE algorithm, reproduced below verbatim from the
 *             function it replaced (git show cbb2a80e:src/core/multichat/
 *             MultiChatStore.ts). It is not a strawman: it is the code that
 *             shipped.
 *   indexed   the real store, which now answers from the index.
 *
 * It also reports what the index COSTS — build time on boot and heap — because
 * a speedup that trades boot time or memory without saying so is not an
 * improvement, it is a relocation of the cost.
 *
 * Run: npx tsx scripts/measure-chat-search.ts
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

function installStorage(): MemoryStorage {
  const runtime = globalThis as Record<string, unknown>;
  const storage = new MemoryStorage();
  runtime.window = globalThis;
  runtime.localStorage = storage;
  runtime.sessionStorage = new MemoryStorage();
  return storage;
}

installStorage();

import MultiChatStore, { tokenizeText, type ChatConversation } from "../src/core/multichat/MultiChatStore";
import { chatWorkspaceSnapshotStore, resetChatPersistenceForTests } from "../src/core/multichat/chatPersistence";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";

/* ------------------------------- the baseline ------------------------------ */

/**
 * The pre-change search path, reproduced exactly: tokenize every message of
 * every in-scope conversation, keep the messages sharing a token, newest first.
 */
function baselineSearch(conversations: ChatConversation[], query: string): number {
  const qTokens = new Set(tokenizeText(query));
  if (qTokens.size === 0) return 0;
  let count = 0;
  for (const conversation of conversations) {
    for (const message of conversation.messages) {
      const tokens = tokenizeText(message.text);
      const overlap = tokens.filter((token) => qTokens.has(token)).length;
      if (overlap > 0) count += 1;
    }
  }
  return count;
}

/* --------------------------------- corpus --------------------------------- */

const VOCABULARY = [
  "spatial", "engine", "cosmos", "neural", "memory", "workspace", "thread", "durable",
  "snapshot", "recovery", "agent", "orbit", "module", "window", "vector", "render",
  "cognition", "continuity", "provider", "conflict", "journal", "measurement",
  "the", "and", "with", "that", "about", "please", "after", "before",
];

function makeRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function corpus(conversations: number, messagesEach: number, wordsEach: number): { list: ChatConversation[]; activeId: string } {
  const random = makeRandom(conversations * 7919 + messagesEach);
  const list: ChatConversation[] = [];
  for (let c = 0; c < conversations; c += 1) {
    const messages = Array.from({ length: messagesEach }, (_, m) => ({
      id: `c${c}-m${m}`,
      role: (m % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      text: Array.from({ length: wordsEach }, () => VOCABULARY[Math.floor(random() * VOCABULARY.length)]).join(" "),
      timestamp: 1_600_000_000_000 + c * 1_000 + m,
      source: "local" as const,
    }));
    list.push({
      id: `conversation-${c}`,
      title: `Corpus conversation ${c}`,
      messages,
      createdAt: 1_600_000_000_000,
      updatedAt: 1_600_000_000_000 + c,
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

const QUERIES = [
  "spatial engine", "neural memory", "durable recovery snapshot", "agent orbit",
  "continuity provider conflict", "workspace module window", "render vector cosmos",
  "journal measurement", "cognition thread", "the", "spatial", "conflict conflict",
];

function percentile(samples: number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(fraction * sorted.length)));
  return sorted[index];
}

function time(run: () => void, iterations: number): number[] {
  const samples: number[] = [];
  for (let index = 0; index < iterations; index += 1) {
    const started = process.hrtime.bigint();
    run();
    samples.push(Number(process.hrtime.bigint() - started) / 1_000_000);
  }
  return samples;
}

function measure(conversations: number, messagesEach: number, label: string) {
  installStorage();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const { list, activeId } = corpus(conversations, messagesEach, 15);
  // Seed storage through the REAL snapshot path, so booting the store is the
  // same work a returning person's browser does.
  const snapshot = chatWorkspaceSnapshotStore();
  snapshot.write({ conversations: list, activeId });
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();

  const heapBefore = process.memoryUsage().heapUsed;
  const bootStarted = process.hrtime.bigint();
  const store = MultiChatStore.getInstance();
  const bootMs = Number(process.hrtime.bigint() - bootStarted) / 1_000_000;
  const heapAfterBoot = process.memoryUsage().heapUsed;

  // The index is built on the first search, so that cost is measured here
  // rather than hidden inside boot.
  const firstSearchStarted = process.hrtime.bigint();
  store.search("spatial engine");
  const firstSearchMs = Number(process.hrtime.bigint() - firstSearchStarted) / 1_000_000;
  const heapAfter = process.memoryUsage().heapUsed;

  const data = store.listAll();
  const messageCount = data.reduce((total, conversation) => total + conversation.messages.length, 0);

  // Warm up both paths so JIT compilation is not attributed to either.
  for (let index = 0; index < 3; index += 1) {
    baselineSearch(data, "spatial engine");
    store.search("spatial engine");
  }

  const baselineSamples: number[] = [];
  const indexedSamples: number[] = [];
  let baselineHits = 0;
  let indexedHits = 0;
  for (const query of QUERIES) {
    const baselineRun = time(() => {
      baselineHits += baselineSearch(data, query);
    }, 5);
    const indexedRun = time(() => {
      indexedHits += store.search(query).length;
    }, 5);
    baselineSamples.push(...baselineRun);
    indexedSamples.push(...indexedRun);
  }

  const baselineMean = baselineSamples.reduce((a, b) => a + b, 0) / baselineSamples.length;
  const indexedMean = indexedSamples.reduce((a, b) => a + b, 0) / indexedSamples.length;

  return {
    label,
    conversations: data.length,
    messages: messageCount,
    characters: data.reduce(
      (total, conversation) => total + conversation.messages.reduce((sum, message) => sum + message.text.length, 0),
      0,
    ),
    bootMs,
    firstSearchMs,
    storeHeapBytes: Math.max(0, heapAfterBoot - heapBefore),
    indexHeapBytes: Math.max(0, heapAfter - heapAfterBoot),
    baseline: {
      meanMs: baselineMean,
      p50Ms: percentile(baselineSamples, 0.5),
      p95Ms: percentile(baselineSamples, 0.95),
      maxMs: Math.max(...baselineSamples),
    },
    indexed: {
      meanMs: indexedMean,
      p50Ms: percentile(indexedSamples, 0.5),
      p95Ms: percentile(indexedSamples, 0.95),
      maxMs: Math.max(...indexedSamples),
    },
    speedupP50: percentile(baselineSamples, 0.5) / Math.max(percentile(indexedSamples, 0.5), 0.000001),
    speedupMean: baselineMean / Math.max(indexedMean, 0.000001),
    hitsMatch: baselineHits === indexedHits,
    sameAnswerCount: indexedHits,
  };
}

const sizes: Array<{ label: string; conversations: number; messagesEach: number }> = [
  { label: "small", conversations: 10, messagesEach: 50 },
  { label: "medium", conversations: 60, messagesEach: 120 },
  { label: "large", conversations: 200, messagesEach: 200 },
];

const measurements = sizes.map((size) => measure(size.conversations, size.messagesEach, size.label));

console.log("");
console.log("CHAT SEARCH: SCAN vs INDEX (milliseconds per query, 12 queries x 5 runs)");
console.log("size     messages   baseline p50   indexed p50   speedup   baseline p95   indexed p95   boot ms   first search ms   index heap");
for (const entry of measurements) {
  console.log(
    `${entry.label.padEnd(8)} ${String(entry.messages).padEnd(10)} ${entry.baseline.p50Ms
      .toFixed(3)
      .padEnd(14)} ${entry.indexed.p50Ms.toFixed(3).padEnd(13)} ${entry.speedupP50.toFixed(1).padEnd(9)} ${      entry.baseline.p95Ms
      .toFixed(3)
      .padEnd(14)} ${entry.indexed.p95Ms.toFixed(3).padEnd(13)} ${entry.bootMs.toFixed(1).padEnd(9)} ${entry.firstSearchMs
      .toFixed(1)
      .padEnd(17)} ${(entry.indexHeapBytes / 1024).toFixed(0)}KB`,
  );
}
const mismatch = measurements.filter((entry) => !entry.hitsMatch);
console.log("");
console.log(
  mismatch.length === 0
    ? "Every size returned the same number of hits on both paths."
    : `MISMATCH at: ${mismatch.map((entry) => entry.label).join(", ")}`,
);

const evidenceDirectory = path.join(process.cwd(), "docs", "missions", "h1-2", "evidence", "autonomous-engineering");
try {
  mkdirSync(evidenceDirectory, { recursive: true });
  writeFileSync(
    path.join(evidenceDirectory, "measurements.json"),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), queries: QUERIES, measurements }, null, 2)}\n`,
    "utf8",
  );
  console.log(`Measurements written to ${path.relative(process.cwd(), path.join(evidenceDirectory, "measurements.json"))}`);
} catch (error) {
  console.log(`Could not write measurements: ${error instanceof Error ? error.message : String(error)}`);
}

if (mismatch.length > 0) process.exit(1);
