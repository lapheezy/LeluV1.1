/**
 * H1.21D2 — the two real gaps and the memory defect.
 *
 * These tests cover the fixes, not the score:
 *   • a known reference is named; an unknown one is never invented;
 *   • a stated limit and a stated current figure survive into the
 *     directive for the rest of the conversation;
 *   • a term taught once, in one conversation, is usable there and
 *     is not handed to an unrelated conversation.
 */

import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";

import { identifyReferences, referenceDirective, looksLikeQuotedSource } from "../src/core/identity/voice/CulturalReferences.ts";
import { captureConstraints, constraintBlock } from "../src/core/identity/voice/ConstraintLedger.ts";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer.ts";
import LinguisticProfile from "../src/core/identity/voice/LinguisticProfile.ts";
import LanguageObserver, { extractTeachings, extractLingo } from "../src/core/identity/voice/LanguageObserver.ts";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt.ts";

beforeEach(() => {
  LinguisticProfile.reset();
  LanguageObserver.reset();
});

describe("cultural references", () => {
  it("names The Godfather for the offer line", () => {
    const found = identifyReferences("i'm going to make them an offer they can't refuse.");
    assert.equal(found.length, 1);
    assert.equal(found[0]!.reference.source, "The Godfather (1972)");
    const directive = referenceDirective("i'm going to make them an offer they can't refuse.");
    assert.match(directive, /The Godfather \(1972\)/);
    assert.match(directive, /Name the source once/);
  });

  it("names Game of Thrones for winter is coming", () => {
    const directive = referenceDirective("our sprint planning is basically 'winter is coming' at this point.");
    assert.match(directive, /Game of Thrones/);
  });

  it("adds no reference block to an ordinary message", () => {
    assert.equal(referenceDirective("the deploy failed again, can you check the logs?"), "");
  });

  it("recognises a quoted-source cue and forbids invention", () => {
    const text = "like they said in that movie: 'a deadline is just a promise with a knife.' you know the one?";
    assert.equal(looksLikeQuotedSource(text), true);
    assert.match(referenceDirective(text), /do not know that one/i);
    assert.match(LELU_SYSTEM_PROMPT, /I don't know that one/);
    assert.match(LELU_SYSTEM_PROMPT, /Never invent a title/);
  });
});

describe("constraint carry", () => {
  const prompt =
    "i'm rebuilding the onboarding flow. three steps, max. the current one has nine and nobody finishes it.";

  it("captures the limit and the current figure", () => {
    const found = captureConstraints(prompt);
    assert.ok(found.some((item) => item.kind === "limit" && item.value === "3 steps"), JSON.stringify(found));
    assert.ok(found.some((item) => item.kind === "count" && item.value === "9"), JSON.stringify(found));
  });

  it("renders both constraints for the rest of the conversation", () => {
    const block = constraintBlock([prompt, "the hard part is the permissions screen."]);
    assert.match(block, /LIMIT: 3 steps/);
    assert.match(block, /CURRENT: 9/);
    assert.doesNotMatch(block, /9 and nobody/, "a counting unit is a noun, not the next two words");
  });

  it("does not carry a constraint into an unrelated conversation", () => {
    assert.equal(constraintBlock([]), "");
  });

  it("puts the constraints in the voice directive", () => {
    const composition = composeVoice({
      prompt: "the hard part is the permissions screen. it's where everyone bails.",
      recentMessages: [{ role: "user", content: prompt }],
    });
    assert.match(composition.text, /FIXED CONSTRAINTS IN THIS CONVERSATION/);
    assert.match(composition.text, /LIMIT: 3 steps/);
    assert.match(composition.text, /CURRENT: 9/);
  });
});

describe("learning a term in one conversation", () => {
  it("reads a single-quoted term, not only a double-quoted one", () => {
    assert.ok(extractLingo("when i say 'duct-taped', i mean fragile but still working.").includes("duct-taped"));
  });

  it("takes the meaning from the sentence that explains it", () => {
    const taught = extractTeachings('when i say "gaffer-taped", i mean fragile but somehow still working.');
    assert.equal(taught.length, 1);
    assert.equal(taught[0]!.term, "gaffer-taped");
    assert.match(taught[0]!.meaning, /fragile/);
  });

  it("stores a correction as a meaning, not only a counter", () => {
    LanguageObserver.getInstance().observeTurn({
      prompt: "no — i meant sick as in broken, not sick as in good. the build is broken.",
      conversationId: "conv-correction",
    });
    const entry = LinguisticProfile.getInstance()
      .getState()
      .userLingo.find((item) => item.term === "sick");
    assert.ok(entry, "sick must be stored");
    assert.match(entry!.meaning, /broken/);
    assert.match(entry!.meaning, /not sick as in good/);
  });

  it("uses the taught meaning in the same conversation and not in another", () => {
    const prompt = "when i say 'gorp', i mean a build that passes locally and fails in CI.";
    LanguageObserver.getInstance().observeTurn({ prompt, conversationId: "conv-a" });

    const entry = LinguisticProfile.getInstance()
      .getState()
      .userLingo.find((item) => item.term === "gorp");
    assert.ok(entry);
    assert.equal(entry!.status, "candidate", "one exposure must not become durable knowledge");
    assert.match(entry!.meaning, /passes locally/);

    const same = composeVoice({ prompt: "this is gorp again.", conversationId: "conv-a" });
    assert.match(same.text, /gorp/);
    assert.match(same.text, /passes locally and fails in CI/);

    const other = composeVoice({ prompt: "this is gorp again.", conversationId: "conv-b" });
    assert.doesNotMatch(other.text, /gorp/);
  });

  it("dash-definition pattern works for term extraction", () => {
    assert.equal(extractTeachings("gorp — a build that passes locally and fails in CI")[0]?.term, "gorp");
  });
});
