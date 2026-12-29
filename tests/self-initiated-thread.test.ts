/**
 * The self-initiated thread's timing rule and instruction. No model call here:
 * the live run is recorded separately under docs/missions/h1.21d5/.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  findTrigger,
  inventedDetail,
  inventedFact,
  selfInitiatedInstruction,
  SELF_INITIATED_DELAY_MS,
} from "../src/core/proactive/SelfInitiatedThread";
import type { ChatConversation } from "../src/core/multichat/MultiChatStore";

function conversation(overrides: Partial<ChatConversation> = {}): ChatConversation {
  const userAt = 1_800_000_000_000;
  return {
    id: "conv-a",
    title: "First sale",
    messages: [
      { id: "u1", role: "user", text: "got my first sale today, someone bought the little lamp I made", timestamp: userAt, source: "ai" },
      { id: "a1", role: "assistant", text: "That is a real milestone. How did it happen?", timestamp: userAt + 2000, source: "ai" },
    ],
    createdAt: userAt,
    updatedAt: userAt + 2000,
    pinned: false,
    archived: false,
    linkedIds: [],
    projectId: null,
    tags: [],
    topic: "sale",
    unread: 0,
    processing: false,
    ...overrides,
  };
}

test("no follow-up before the quiet window has passed", () => {
  const conv = conversation();
  assert.equal(findTrigger([conv], 1_800_000_000_000 + SELF_INITIATED_DELAY_MS - 1), null);
});

test("a recent chat memory with enough quiet time triggers one follow-up", () => {
  const conv = conversation();
  const trigger = findTrigger([conv], 1_800_000_000_000 + SELF_INITIATED_DELAY_MS + 1);
  assert.ok(trigger);
  assert.equal(trigger!.conversation.id, "conv-a");
  assert.equal(trigger!.lastUser.id, "u1");
  assert.equal(trigger!.lastAssistant.id, "a1");
});

test("an unanswered user turn or an empty thread does not trigger", () => {
  const waiting = conversation({
    messages: [
      { id: "u1", role: "user", text: "hello", timestamp: 1_800_000_000_000, source: "ai" },
    ],
  });
  assert.equal(findTrigger([waiting], 1_800_000_000_000 + SELF_INITIATED_DELAY_MS + 1), null);
});

test("a conversation already marked self-initiated does not trigger again", () => {
  const conv = conversation({ tags: ["self-initiated"] });
  assert.equal(findTrigger([conv], 1_800_000_000_000 + SELF_INITIATED_DELAY_MS + 1), null);
});

test("the instruction quotes the record and does not supply the line", () => {
  const instruction = selfInitiatedInstruction({
    title: "First sale",
    lastUserText: "got my first sale today, someone bought the little lamp I made",
    lastAssistantText: "That is a real milestone. How did it happen?",
    lastUserAt: 1_800_000_000_000,
    topic: "first sale",
  });
  assert.match(instruction, /got my first sale today/);
  assert.match(instruction, /Only these facts are in the record/);
  assert.match(instruction, /Never invent a fact/);
  assert.match(instruction, /do not open with 'Congrats'/);
  assert.doesNotMatch(instruction, /^Congratulations/m);
  assert.match(instruction, /Do not name or assume any colour, material, part, place, person/);
  const record = 'They told you: "I sold the little lamp I made"';
  assert.equal(inventedDetail("was it the one with the brass arm?", record), 'adds a detail not in the record: "brass"');
  assert.equal(inventedDetail("what did the buyer say about the lamp?", record), null);
  assert.equal(inventedFact("when the notification came through", record), 'assumes a fact not in the record: "notification"');
  assert.equal(inventedFact("what happened this morning?", record), 'assumes a fact not in the record: "morning"');
  assert.equal(inventedFact("what did the buyer say?", record), 'assumes a fact not in the record: "buyer"');
  assert.equal(inventedFact("what did the shade look like?", record), 'assumes a fact not in the record: "shade"');
  assert.equal(inventedFact("how did it feel when they handed you the money?", record), 'assumes a fact not in the record: "handed"');
  assert.equal(inventedFact("how did it feel when someone bought the lamp?", record), null);
  assert.match(instruction, /notification, message or time/);
  assert.match(instruction, /Open plainly on the thing itself\. Never start with an interjection: no 'hm\.', 'huh', 'hang on', 'right — so' or 'anyway,'/);
  assert.match(instruction, /End with a question mark or a full stop/);
});
