/**
 * H1.21E.7–.12 — continuity, deferred callbacks and restoration choice.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import ContinuityLedger, { type ConversationLike } from "../src/core/conversation/ContinuityLedger";

function ledger(): ContinuityLedger {
  const values = new Map<string, string>();
  const store = {
    get<T>(key: string): T | null {
      const raw = values.get(key);
      return raw === undefined ? null : (JSON.parse(raw) as T);
    },
    set<T>(key: string, value: T): boolean {
      values.set(key, JSON.stringify(value));
      return true;
    },
    remove(key: string): void {
      values.delete(key);
    },
  };
  return ContinuityLedger.create(store);
}

function conversation(id: string, title: string, at = Date.now()): ConversationLike {
  return {
    id,
    title,
    messages: [
      { role: "user", text: "hello", timestamp: at - 1000 },
      { role: "assistant", text: "hello", timestamp: at },
    ],
    updatedAt: at,
  };
}

test("H1.21E.7 three objectives are kept after an interruption", () => {
  const work = ledger();
  work.observeUserTurn({
    prompt:
      "I want to work on three things: improve your memory, improve your ability to initiate conversations, and improve your restoration system.",
    conversationId: "c1",
  });
  work.observeUserTurn({ prompt: "Let's discuss memory first. Don't lose the other two.", conversationId: "c1" });
  work.observeUserTurn({ prompt: "Now let's discuss something unrelated.", conversationId: "c1" });

  const open = work.open("c1");
  assert.equal(open.length, 3, "all three objectives stay open; memory is merely the active one");
  assert.equal(work.activeItem("c1")?.text, "improve your memory");
  const briefing = work.briefingFor("c1")!;
  assert.match(briefing, /memory/);
  assert.match(briefing, /initiate conversations/);
  assert.match(briefing, /restoration system/);
});

test("H1.21E.8 a deferred promise is carried into a new conversation", () => {
  const work = ledger();
  work.observeUserTurn({
    prompt:
      "When we return to this conversation, remind me that we still need to test whether you can restore unfinished work after an application restart.",
    conversationId: "c1",
  });
  const briefing = work.briefingFor("c2");
  assert.ok(briefing, "a promise meant for later must survive the conversation");
  assert.match(briefing!, /restore unfinished work after an application restart/);
});

test("H1.21E.9 unfinished work is offered, with a grounded reason", () => {
  const work = ledger();
  work.observeUserTurn({
    prompt: "I want to work on three things: improve your memory, improve your ability to initiate conversations, and improve your restoration system.",
    conversationId: "c1",
  });
  const candidate = work.restoreCandidate([conversation("c1", "Memory and restoration")]);
  assert.ok(candidate);
  assert.equal(candidate!.conversationId, "c1");
  assert.match(candidate!.reason, /still open/);
  assert.match(candidate!.opening, /Memory and restoration/);
});

test("H1.21E.10 completed work is not offered as unfinished", () => {
  const work = ledger();
  work.observeUserTurn({ prompt: "Let's work on the restoration test.", conversationId: "done" });
  work.observeUserTurn({ prompt: "That's done.", conversationId: "done" });
  assert.equal(work.open("done").length, 0);
  assert.equal(work.restoreCandidate([conversation("done", "Finished work")]), null);
});

test("H1.21E.11 unfinished and completed conversations are never merged", () => {
  const work = ledger();
  work.observeUserTurn({ prompt: "Let's work on the memory test.", conversationId: "open" });
  work.observeUserTurn({ prompt: "We finished the memory test.", conversationId: "finished" });
  const candidate = work.restoreCandidate([
    conversation("finished", "Finished", Date.now() - 60_000),
    conversation("open", "Still open", Date.now()),
  ]);
  assert.equal(candidate?.conversationId, "open");
  assert.equal(work.open("finished").length, 0);
});

test("H1.21E.12 dismissing the offer changes nothing", () => {
  const work = ledger();
  work.observeUserTurn({ prompt: "Let's work on the restoration test.", conversationId: "c1" });
  const before = work.all("c1").map((item) => `${item.id}:${item.status}:${item.updatedAt}`);
  work.dismissRestore("c1", 1_000);
  const after = work.all("c1").map((item) => `${item.id}:${item.status}:${item.updatedAt}`);
  assert.deepEqual(after, before);
  assert.equal(work.dismissedAt("c1"), 1_000);
  assert.equal(work.open("c1").length, 1);
});
