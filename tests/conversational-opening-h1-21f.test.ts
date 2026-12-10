/**
 * H1.21F — the opening is hers, and the five states stay distinct.
 *
 * These tests do not call a provider. They test the rules that decide
 * whether a conversation may be opened, what facts the model is allowed to
 * see, and whether a composed line is rejected when it is a template or a
 * claim the model made up.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classify,
  composeLine,
  continuationInstruction,
  groundingFor,
  openingInstruction,
  validateLine,
  type ClassificationInput,
  type Speak,
} from "../src/core/conversation/OpeningComposer";
import type { LedgerItem } from "../src/core/conversation/ContinuityLedger";

function conversation(messages: Array<{ role: "user" | "assistant"; text: string }>, overrides: Partial<ClassificationInput["conversation"]> = {}) {
  return {
    id: "conv-a",
    title: "Scoring the survey",
    messages: messages.map((message, index) => ({ ...message, timestamp: 1_700_000_000_000 + index * 1000 })),
    updatedAt: 1_700_000_010_000,
    ...overrides,
  };
}

function item(text: string, overrides: Partial<LedgerItem> = {}): LedgerItem {
  return {
    id: `item-${text}`,
    kind: "objective",
    text,
    status: "open",
    conversationId: "conv-a",
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_005_000,
    deferred: false,
    ...overrides,
  };
}

describe("H1.21F classification", () => {
  it("calls a conversation with open work unfinished, and offers it", () => {
    const result = classify({
      conversation: conversation([
        { role: "user", text: "Score the survey responses" },
        { role: "assistant", text: "I scored the first ten." },
      ]),
      openItems: [item("score the remaining responses")],
    });
    assert.equal(result.state, "unfinished");
    assert.equal(result.offerable, true);
    assert.equal(result.openItems.length, 1);
  });

  it("calls a conversation whose last turn is unanswered hers unfinished", () => {
    const result = classify({
      conversation: conversation([
        { role: "assistant", text: "Tell me which weighting to use." },
        { role: "user", text: "The weighted one — I have to go, continue later." },
      ]),
      openItems: [item("apply the weighted score")],
    });
    assert.equal(result.state, "unfinished");
    assert.equal(result.offerable, true);
  });

  it("recognises her own unanswered question even with no ledger item", () => {
    const result = classify({
      conversation: conversation([
        { role: "user", text: "Draft the brief." },
        { role: "assistant", text: "Which audience should the brief address?" },
      ]),
      openItems: [],
    });
    assert.equal(result.state, "awaiting-answer");
    assert.equal(result.offerable, true);
    assert.match(result.unansweredQuestion ?? "", /Which audience/);
  });

  it("never offers a completed conversation as unfinished", () => {
    const result = classify({
      conversation: conversation([
        { role: "user", text: "We finished the brief." },
        { role: "assistant", text: "It is saved." },
      ]),
      openItems: [],
    });
    assert.equal(result.state, "completed");
    assert.equal(result.offerable, false);
  });

  it("keeps a dismissed conversation closed while nothing new is recorded", () => {
    const result = classify({
      conversation: conversation([
        { role: "user", text: "Score the survey" },
        { role: "assistant", text: "Started." },
      ]),
      openItems: [item("score the rest", { updatedAt: 1_700_000_001_000 })],
      dismissedAt: 1_700_000_002_000,
      now: 1_700_000_003_000,
    });
    assert.equal(result.state, "do-not-reopen");
    assert.equal(result.offerable, false);
  });

  it("re-offers after a dismissal only when new work was recorded since", () => {
    const result = classify({
      conversation: conversation([
        { role: "user", text: "Score the survey" },
        { role: "assistant", text: "Started." },
      ]),
      openItems: [item("score the rest", { updatedAt: 1_700_000_050_000 })],
      dismissedAt: 1_700_000_002_000,
      now: 1_700_000_060_000,
    });
    assert.equal(result.state, "unfinished");
    assert.equal(result.offerable, true);
  });

  it("calls a conversation attached to a live project an active project", () => {
    const result = classify({
      conversation: conversation(
        [
          { role: "user", text: "Next step for the archive?" },
          { role: "assistant", text: "Scan the second box." },
        ],
        { projectId: "project-1" },
      ),
      openItems: [item("scan the second box")],
      project: { name: "Family archive", items: [{ kind: "document" }] },
    });
    assert.equal(result.state, "active-project");
    assert.equal(result.offerable, true);
  });

  it("calls an untouched conversation completed, not unfinished", () => {
    const result = classify({ conversation: conversation([]), openItems: [] });
    assert.equal(result.state, "completed");
    assert.equal(result.offerable, false);
  });
});

describe("H1.21F grounding", () => {
  it("quotes the record and adds nothing to it", () => {
    const input: ClassificationInput = {
      conversation: conversation([
        { role: "user", text: "Score the survey" },
        { role: "assistant", text: "Ten are scored." },
      ]),
      openItems: [item("score the remaining responses")],
    };
    const classification = classify(input);
    const grounding = groundingFor(input, classification, [{ term: "Survey", meaning: "A set of answers to score" }]);
    assert.ok(grounding.facts.some((fact) => fact.includes("Scoring the survey")));
    assert.ok(grounding.facts.some((fact) => fact.includes("score the remaining responses")));
    assert.ok(grounding.facts.some((fact) => fact.includes("Ten are scored.")));
    assert.equal(grounding.openItems.length, 1);
    assert.equal(grounding.learned[0]?.term, "Survey");
  });

  it("uses only concepts that appear in the thread", () => {
    const input: ClassificationInput = {
      conversation: conversation([{ role: "user", text: "Score the survey" }]),
      openItems: [item("score the remaining responses")],
    };
    const grounding = groundingFor(input, classify(input), [
      { term: "kanban", meaning: "A board" },
    ]);
    assert.deepEqual(grounding.learned, []);
  });

  it("tells the model not to invent, and forbids a stock greeting", () => {
    const input: ClassificationInput = {
      conversation: conversation([{ role: "user", text: "Score the survey" }]),
      openItems: [item("score the remaining responses")],
    };
    const instruction = openingInstruction(groundingFor(input, classify(input)));
    assert.match(instruction, /Never invent/);
    assert.match(instruction, /do not say "Welcome back"/i);
  });

  it("continues from the open items, and says so when there are none", () => {
    const input: ClassificationInput = {
      conversation: conversation([{ role: "user", text: "Score the survey" }]),
      openItems: [item("score the remaining responses")],
    };
    const instruction = continuationInstruction(groundingFor(input, classify(input)));
    assert.match(instruction, /score the remaining responses/);
    assert.match(instruction, /Do not restart the conversation/);
  });
});

describe("H1.21F composed line validation", () => {
  it("rejects a template greeting", () => {
    const check = validateLine("Welcome back! We were working on the survey.", "opening");
    assert.equal(check.ok, false);
    assert.ok(check.problems.some((problem) => problem.includes("welcome back")));
  });

  it("rejects record residue and assistant preambles", () => {
    assert.equal(validateLine("[conversation title] is open", "opening").ok, false);
    assert.equal(validateLine("Sure, here is where we were.", "opening").ok, false);
  });

  it("rejects a line that is too long for an opening", () => {
    assert.equal(validateLine(Array.from({ length: 60 }, () => "word").join(" "), "opening").ok, false);
  });

  it("accepts a short, specific sentence", () => {
    const check = validateLine("We stopped with ten survey responses scored — shall I finish the rest?", "opening");
    assert.deepEqual(check.problems, []);
    assert.equal(check.ok, true);
  });

  it("rejects a device failure the record never mentions", () => {
    const input: ClassificationInput = {
      conversation: conversation([{ role: "user", text: "We still need to finish the phone layout check." }]),
      openItems: [item("finish the phone layout check")],
    };
    const grounding = groundingFor(input, classify(input));
    // The first live continuation said this. No camera existed in the thread.
    const check = validateLine(
      "The camera capture failed — no device found. How do you want to proceed?",
      "continuation",
      grounding,
    );
    assert.equal(check.ok, false);
    assert.ok(check.problems.some((problem) => problem.includes("camera")));
  });

  it("keeps a failure claim the record does support", () => {
    const input: ClassificationInput = {
      conversation: conversation([
        { role: "user", text: "The camera capture failed again on my phone." },
        { role: "assistant", text: "Then we test the upload path instead." },
      ]),
      openItems: [item("test the upload path")],
    };
    const grounding = groundingFor(input, classify(input));
    const check = validateLine("Since the camera capture failed, shall we test the upload path now?", "continuation", grounding);
    assert.equal(check.ok, true);
  });
});

describe("H1.21F composeLine", () => {
  const input: ClassificationInput = {
    conversation: conversation([{ role: "user", text: "Score the survey" }]),
    openItems: [item("score the remaining responses")],
  };
  const grounding = groundingFor(input, classify(input));

  it("returns the model's own line with its provider and latency", async () => {
    const speak: Speak = async () => ({
      text: "We stopped with ten scored — want me to finish the rest now?",
      provider: "stub-provider",
      model: "stub-model",
      latencyMs: 42,
      usage: { totalTokens: 12 },
    });
    const result = await composeLine(grounding, speak, "opening");
    assert.equal(result.ok, true);
    assert.equal(result.text, "We stopped with ten scored — want me to finish the rest now?");
    assert.equal(result.provider, "stub-provider");
    assert.equal(result.latencyMs, 42);
    assert.equal(result.attempts, 1);
  });

  it("retries a template once, then reports failure with no line", async () => {
    let calls = 0;
    const speak: Speak = async () => {
      calls += 1;
      return { text: "Welcome back!", provider: "stub", model: "stub", latencyMs: 1 };
    };
    const result = await composeLine(grounding, speak, "opening");
    assert.equal(calls, 2);
    assert.equal(result.ok, false);
    assert.equal(result.text, null);
  });

  it("never turns a provider error into a sentence", async () => {
    const speak: Speak = async () => {
      throw new Error("provider unavailable");
    };
    await assert.rejects(() => composeLine(grounding, speak, "opening"), /provider unavailable/);
  });

  it("retries an invented device failure and keeps the honest second line", async () => {
    const lines = [
      "The camera capture failed — no device found.",
      "We stopped with ten scored — shall I finish the rest?",
    ];
    let calls = 0;
    const speak: Speak = async () => {
      const text = lines[Math.min(calls, lines.length - 1)]!;
      calls += 1;
      return { text, provider: "stub", model: "stub", latencyMs: 3 };
    };
    const result = await composeLine(grounding, speak, "continuation");
    assert.equal(calls, 2);
    assert.equal(result.ok, true);
    assert.match(result.text ?? "", /finish the rest/);
  });
});
