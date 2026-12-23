// tests/chat-panel-persistence.test.ts
// This test verifies that ChatPanel's local persistence helpers now use the
// project's MediatedStore service instead of direct window.localStorage.

import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  loadLocalMessages,
  saveLocalMessages,
  writeCheckpoint,
} from "../src/og/components/universe/ChatPanel";
import type { UIMessage } from "@og/compat/chat";
import MediatedStore from "../src/core/persistence/MediatedStore";

// Helper functions that mirror the private key generators in ChatPanel.
const threadKey = (id: string) => `lelu:thread:${id}`;
const checkpointKey = (id: string, n: number) => `lelu:checkpoint:${id}:${n}`;

// Minimal UIMessage shape for the purpose of these tests.
function makeMessage(id: string, role: string): UIMessage {
  return {
    id,
    role: role as UIMessage["role"],
    parts: [],
  } as UIMessage;
}

describe("ChatPanel persistence helpers", () => {
  // Preserve the real MediatedStore instance so we can restore it after the tests.
  const realInstance = (MediatedStore as any).getInstance();

  // Create a simple in‑memory fake store that matches the MediatedStore API.
  const fakeStore = (() => {
    const map = new Map<string, string>();
    return {
      getRaw(key: string) {
        return map.has(key) ? map.get(key)! : null;
      },
      setRaw(key: string, value: string) {
        map.set(key, value);
      },
      // Helper to clear the store between tests.
      clear() {
        map.clear();
      },
    };
  })();

  // Replace the singleton with our fake implementation.
  before(() => {
    (MediatedStore as any).getInstance = () => fakeStore;
  });

  // Restore the original implementation after all tests run.
  after(() => {
    (MediatedStore as any).getInstance = () => realInstance;
  });

  // Ensure a clean store for each test.
  beforeEach(() => {
    fakeStore.clear();
  });

  it("saves and loads messages via MediatedStore", () => {
    const threadId = "test-thread";
    const messages: UIMessage[] = [
      makeMessage("msg1", "assistant"),
      makeMessage("msg2", "user"),
    ];

    // Save messages.
    saveLocalMessages(threadId, messages);

    // Verify that the raw value was written to the fake store.
    const raw = fakeStore.getRaw(threadKey(threadId));
    assert.ok(raw, "raw data should be stored");
    const parsed = JSON.parse(raw as string) as { at: number; messages: UIMessage[] };
    assert.ok(typeof parsed.at === "number", "timestamp should be present");
    assert.deepStrictEqual(parsed.messages, messages, "stored messages should match input");

    // Load messages back.
    const loaded = loadLocalMessages(threadId);
    assert.deepStrictEqual(loaded, messages, "loaded messages should equal saved messages");
  });

  it("returns null when no data is present", () => {
    const result = loadLocalMessages("non‑existent");
    assert.strictEqual(result, null, "should return null for missing key");
  });

  it("writes checkpoint data to rotating slots", () => {
    const threadId = "checkpoint-thread";
    const messages: UIMessage[] = Array.from({ length: 12 }, (_, i) =>
      makeMessage(`msg${i}`, i % 2 === 0 ? "assistant" : "user")
    );

    // 12 messages => floor(12/5) = 2, slot = 2 % 3 = 2
    writeCheckpoint(threadId, messages);
    const expectedSlot = 2;
    const stored = fakeStore.getRaw(checkpointKey(threadId, expectedSlot));
    assert.ok(stored, "checkpoint should be stored in the correct slot");
    const parsed = JSON.parse(stored as string) as { at: number; messages: UIMessage[] };
    assert.deepStrictEqual(parsed.messages, messages, "checkpoint messages should match input");

    // Write another checkpoint with a different length to verify rotation.
    const shortMsgs: UIMessage[] = [makeMessage("msgA", "assistant")]; // length 1 => slot 0
    writeCheckpoint(threadId, shortMsgs);
    const slot0 = fakeStore.getRaw(checkpointKey(threadId, 0));
    assert.ok(slot0, "slot 0 should now contain the new checkpoint");
    const parsed0 = JSON.parse(slot0 as string) as { at: number; messages: UIMessage[] };
    assert.deepStrictEqual(parsed0.messages, shortMsgs, "slot 0 messages should match the short list");
  });
});
