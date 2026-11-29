/**
 * ==========================================================
 * LÉLU — CONVERSATION SEARCH: THE INDEX MUST NOT CHANGE THE ANSWER
 *
 * CATEGORY: acceptance-level. These assertions were written from the
 * behaviour the Chat Universe had BEFORE the index (newest-first messages
 * sharing at least one non-stop-word token), not from the index's internals.
 * The oracle is a naive scan written here, independently of
 * ConversationIndex, so a bug shared by both is still caught by the
 * handcrafted cases below.
 *
 * The index is a performance change. Any behaviour change is a regression.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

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

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
  (globalThis as Record<string, unknown>).localStorage = new MemoryStorage();
  (globalThis as Record<string, unknown>).sessionStorage = new MemoryStorage();
}

import MultiChatStore, { tokenizeText, type ChatConversation } from "../src/core/multichat/MultiChatStore";
import { ConversationIndex } from "../src/core/multichat/ConversationIndex";
import { resetChatPersistenceForTests } from "../src/core/multichat/chatPersistence";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";

function freshStore(): MultiChatStore {
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();
  const runtime = globalThis as Record<string, unknown>;
  runtime.localStorage = new MemoryStorage();
  runtime.sessionStorage = new MemoryStorage();
  return MultiChatStore.getInstance();
}

/** The pre-index behaviour, written independently: scan every message. */
function naiveSearch(
  conversations: ChatConversation[],
  query: string,
  scopeIds?: Set<string>,
): Array<{ messageId: string; timestamp: number }> {
  const wanted = new Set(tokenizeText(query));
  if (wanted.size === 0) return [];
  const out: Array<{ messageId: string; timestamp: number }> = [];
  for (const conversation of conversations) {
    if (scopeIds && !scopeIds.has(conversation.id)) continue;
    for (const message of conversation.messages) {
      const overlap = tokenizeText(message.text).some((token) => wanted.has(token));
      if (overlap) out.push({ messageId: message.id, timestamp: message.timestamp });
    }
  }
  return out.sort((a, b) => b.timestamp - a.timestamp);
}

function msg(id: string, text: string, timestamp: number) {
  return { id, role: "user" as const, text, timestamp, source: "local" as const };
}

test("search: handcrafted results are newest-first and require a shared non-stop-word token", () => {
  const store = freshStore();
  const a = store.create("Spatial work");
  store.addMessage(a.id, msg("a1", "The spatial engine places objects", 3_000));
  store.addMessage(a.id, msg("a2", "nothing relevant in this line", 2_000));
  store.addMessage(a.id, msg("a3", "engine tuning notes", 1_000));

  const hits = store.search("spatial engine");
  assert.deepEqual(hits.map((hit) => hit.messageId), ["a1", "a3"]);
  assert.equal(hits[0].conversationId, a.id);

  // Stop words alone match nothing, exactly as before. ("the"/"and" are NOT
  // stop words in tokenizeText; "with", "that" and "about" are.)
  assert.deepEqual(store.search("with that about"), []);
});

test("search: scope filtering is unchanged (current / linked / project)", () => {
  const store = freshStore();
  const primary = store.create("Primary");
  const secondary = store.createBackground("Secondary");
  store.addMessage(primary.id, msg("p1", "shared keyword alpha", 10));
  store.addMessage(secondary.id, msg("s1", "shared keyword beta", 20));
  store.switchActive(primary.id);

  assert.deepEqual(store.search("keyword", "current").map((hit) => hit.messageId), ["p1"]);
  assert.equal(store.search("keyword", "all").length, 2);

  store.link(primary.id, secondary.id);
  assert.deepEqual(store.search("keyword", "linked").map((hit) => hit.messageId).sort(), ["p1", "s1"]);

  store.setProject(primary.id, "project-1");
  assert.deepEqual(store.search("keyword", "project").map((hit) => hit.messageId), ["p1"]);
});

test("search: the index follows edits, clears, merges and deletes immediately", () => {
  const store = freshStore();
  const conversation = store.create("Mutable");
  store.addMessage(conversation.id, msg("m1", "unique-token-one here", 1));
  assert.equal(store.search("unique-token-one").length, 1);

  store.upsertMessage(conversation.id, msg("m1", "unique-token-two here", 1));
  assert.equal(store.search("unique-token-one").length, 0, "the old text left the index");
  assert.equal(store.search("unique-token-two").length, 1, "the new text entered it");

  store.clear(conversation.id);
  assert.equal(store.search("unique-token-two").length, 0);

  const other = store.createBackground("Other");
  store.addMessage(other.id, msg("o1", "deletable-phrase", 2));
  assert.equal(store.search("deletable-phrase").length, 1);
  store.remove(other.id);
  assert.equal(store.search("deletable-phrase").length, 0, "a deleted conversation leaves no hits");
});

test("search: randomized corpora match the naive scan exactly", () => {
  const store = freshStore();
  const words = [
    "spatial", "engine", "cosmos", "neural", "memory", "workspace", "thread",
    "durable", "snapshot", "recovery", "agent", "orbit", "module", "window",
    "the", "and", "with", "that", "about", "please",
  ];
  let seed = 123456789;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  const phrase = (length: number) =>
    Array.from({ length }, () => words[Math.floor(random() * words.length)]).join(" ");

  const conversations: ChatConversation[] = [];
  for (let c = 0; c < 8; c += 1) {
    const conversation = store.createBackground(`Corpus ${c}`);
    for (let m = 0; m < 25; m += 1) {
      store.addMessage(conversation.id, msg(`c${c}-m${m}`, phrase(4 + Math.floor(random() * 6)), 1_000 * c + m));
    }
    conversations.push(store.get(conversation.id)!);
  }

  for (const query of ["spatial", "engine cosmos", "neural memory", "durable recovery snapshot", "agent orbit", "the"]) {
    const oracle = naiveSearch(conversations, query);
    const actual = store.search(query);
    assert.deepEqual(
      actual.map((hit) => hit.messageId),
      oracle.map((hit) => hit.messageId),
      `query "${query}" returned the same messages in the same order`,
    );
  }
});

test("index: incremental sync does not retokenize unchanged messages", () => {
  let tokenized = 0;
  const index = new ConversationIndex((text) => {
    tokenized += 1;
    return tokenizeText(text);
  });
  const messages = Array.from({ length: 50 }, (_, i) => ({
    id: `m-${i}`,
    text: `message number ${i} about spatial work`,
    timestamp: i,
  }));
  index.build([{ id: "c1", messages }]);
  assert.equal(tokenized, 50);
  assert.deepEqual(index.stats(), { messages: 50, tokens: index.stats().tokens, conversations: 1 });

  // Growth of one message re-tokenizes exactly one message.
  index.sync([{ id: "c1", messages: [...messages.slice(0, 49), { ...messages[49], text: "changed text" }] }]);
  assert.equal(tokenized, 51, "only the changed message was re-tokenized");

  // An identical sync re-tokenizes nothing.
  index.sync([{ id: "c1", messages: [...messages.slice(0, 49), { ...messages[49], text: "changed text" }] }]);
  assert.equal(tokenized, 51);

  assert.equal(index.query(new Set(["spatial"]), new Set(["c1"])).length, 49);
  assert.equal(index.query(new Set(["changed"]), new Set(["c1"])).length, 1);
});
