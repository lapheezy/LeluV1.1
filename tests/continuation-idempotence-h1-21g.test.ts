/**
 * H1.21G repair — a repeat restore must not speak twice.
 *
 * H1.21G measured the defect live: after a successful continuation the last
 * message WAS the continuation, so the id `h121f-cont-<conv>-<last id>`
 * changed on the next call and her line was appended again (3 messages
 * became 5). These tests pin the anchor to the last real turn and cover the
 * stored nested id from the old code.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

class MemoryStorage {
  private readonly data = new Map<string, string>();
  public get length(): number {
    return this.data.size;
  }
  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  public removeItem(key: string): void {
    this.data.delete(key);
  }
  public clear(): void {
    this.data.clear();
  }
  public key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

function installBrowser(): MemoryStorage {
  const storage = new MemoryStorage();
  const runtime = globalThis as Record<string, unknown>;
  runtime.window = globalThis;
  runtime.localStorage = storage;
  runtime.sessionStorage = new MemoryStorage();
  return storage;
}

import AIService from "../src/core/AIService";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import ContinuityLedger from "../src/core/conversation/ContinuityLedger";
import { resetChatPersistenceForTests } from "../src/core/multichat/chatPersistence";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";
import ContinuationRuntime from "../src/app/scene/genesis/conversation/ContinuationRuntime";

function freshConversation(): { chats: MultiChatStore; id: string } {
  installBrowser();
  resetDefaultPersistenceProvidersForTests();
  resetChatPersistenceForTests();
  MultiChatStore.resetForTests();
  ContinuityLedger.resetForTests();
  ContinuationRuntime.resetForTests();
  const chats = MultiChatStore.getInstance();
  const conversation = chats.create("Receipts");
  chats.addMessage(conversation.id, {
    id: "u-1",
    role: "user",
    text: "Which receipts should I sort first?",
    timestamp: 1_000,
    source: "local",
  });
  chats.addMessage(conversation.id, {
    id: "a-1",
    role: "assistant",
    text: "Which month do you want to start with?",
    timestamp: 2_000,
    source: "ai",
  });
  return { chats, id: conversation.id };
}

async function withStub<T>(line: string, run: (calls: () => number) => Promise<T>): Promise<T> {
  const ai = AIService.getInstance();
  const original = ai.speakInConversation;
  let calls = 0;
  ai.speakInConversation = async () => {
    calls += 1;
    return {
      text: line,
      provider: "test-provider",
      model: "test-model",
      latencyMs: 1,
      usage: null,
      failed: false,
    };
  };
  try {
    return await run(() => calls);
  } finally {
    ai.speakInConversation = original;
  }
}

test("H1.21G a second restore appends nothing and calls no provider", async () => {
  const { chats, id } = freshConversation();
  const runtime = ContinuationRuntime.getInstance();

  await withStub("Shall we start with the March receipts, or do you want another month first?", async (calls) => {
    const first = await runtime.continueAfterRestore(id);
    assert.equal(first.ok, true);
    assert.equal(first.alreadyPresent, false);
    assert.equal(chats.get(id)!.messages.length, 3);
    const afterFirst = calls();

    const second = await runtime.continueAfterRestore(id);
    assert.equal(second.ok, true);
    assert.equal(second.alreadyPresent, true);
    assert.equal(second.messageId, first.messageId);
    assert.equal(chats.get(id)!.messages.length, 3, "one continuation per real turn");
    assert.equal(calls(), afterFirst, "the repeat did not ask the model again");
    assert.equal(chats.get(id)!.messages.filter((message) => message.id.startsWith("h121f-cont-")).length, 1);
  });
});

test("H1.21G two simultaneous restores share one provider call", async () => {
  const { chats, id } = freshConversation();
  const runtime = ContinuationRuntime.getInstance();

  await withStub("Shall we start with the March receipts?", async (calls) => {
    const [first, second] = await Promise.all([runtime.continueAfterRestore(id), runtime.continueAfterRestore(id)]);
    assert.equal(calls(), 1, "one provider call for two callers");
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.equal(first.messageId, second.messageId);
    assert.equal(second.alreadyPresent, true);
    assert.equal(chats.get(id)!.messages.filter((message) => message.id.startsWith("h121f-cont-")).length, 1);
  });
});

test("H1.21G a stored nested id from the old code is recognised, not appended to", async () => {
  const { chats, id } = freshConversation();
  const runtime = ContinuationRuntime.getInstance();
  const nested = `h121f-cont-${id}-h121f-cont-${id}-a-1`;
  chats.addMessage(id, {
    id: nested,
    role: "assistant",
    text: "Resuming: shall we start with the March receipts?",
    timestamp: 3_000,
    source: "ai",
    provider: "test-provider",
  });

  await withStub("Shall we start with the March receipts?", async (calls) => {
    const result = await runtime.continueAfterRestore(id);
    assert.equal(result.ok, true);
    assert.equal(result.alreadyPresent, true);
    assert.equal(result.messageId, nested);
    assert.equal(chats.get(id)!.messages.length, 3);
    assert.equal(calls(), 0, "the old line already answers this turn");
  });
});
test("H1.21G a second user turn creates a new continuation id", async () => {
  const { chats, id } = freshConversation();
  const runtime = ContinuationRuntime.getInstance();

  await withStub("Shall we start with the March receipts?", async (calls) => {
    // first continuation for the first turn
    const first = await runtime.continueAfterRestore(id);
    assert.equal(first.ok, true);
    assert.equal(first.alreadyPresent, false);
    const firstId = first.messageId;
    assert.ok(firstId);

    // add a second user message (new real turn)
    chats.addMessage(id, {
      id: "u-2",
      role: "user",
      text: "Actually, I need the April receipts.",
      timestamp: 4_000,
      source: "local",
    });

    // second continuation should be new
    const second = await runtime.continueAfterRestore(id);
    assert.equal(second.ok, true);
    assert.equal(second.alreadyPresent, false);
    const secondId = second.messageId;
    assert.ok(secondId);
    assert.notEqual(secondId, firstId, "different continuation ids for different turns");
    assert.equal(chats.get(id)!.messages.filter((m) => m.id.startsWith("h121f-cont-")).length, 2);
    assert.equal(calls(), 2, "provider called once per real turn");
  });
});