/**
 * H1.21E.1–.6 — experiential learning without quotation marks.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import ConceptMemory from "../src/core/learning/ConceptMemory";

function memory(): ConceptMemory {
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
  return ConceptMemory.create(store);
}

test("H1.21E.1 a term is learned from a plain sentence, with no quotation marks", () => {
  const concepts = memory();
  concepts.observeTurn({
    prompt:
      "I'm going to teach you a term. I call the process of remembering the reasoning behind a decision contextual anchoring.",
    conversationId: "a",
  });
  const concept = concepts.getConcept("contextual anchoring");
  assert.ok(concept, "the trailing term must be extracted");
  assert.equal(concept!.term, "contextual anchoring");
  assert.equal(concept!.meaning, "", "the meaning has not been given yet");
});

test("H1.21E.2 an ordinary explanation supplies the meaning", () => {
  const concepts = memory();
  concepts.observeTurn({
    prompt:
      "I'm going to teach you a term. I call the process of remembering the reasoning behind a decision contextual anchoring.",
    conversationId: "a",
  });
  concepts.observeTurn({
    prompt:
      "It means remembering not just what we decided, but why we decided it, what alternatives we considered, and what circumstances influenced the decision.",
    conversationId: "a",
  });
  const concept = concepts.getConcept("contextual anchoring")!;
  assert.match(concept.meaning, /alternatives/);
  assert.match(concept.meaning, /circumstances/);
});

test("H1.21E.3 the concept is returned for a later, differently worded question", () => {
  const concepts = memory();
  concepts.observeTurn({
    prompt: "I call the process of remembering the reasoning behind a decision contextual anchoring.",
    conversationId: "a",
  });
  concepts.observeTurn({
    prompt:
      "It means remembering not just what we decided, but why we decided it, what alternatives we considered, and what circumstances influenced the decision.",
    conversationId: "a",
  });
  const briefing = concepts.briefingFor("What does contextual anchoring mean?");
  assert.ok(briefing, "a taught concept must be retrievable");
  assert.match(briefing!, /contextual anchoring/);
  assert.match(briefing!, /alternatives/);
});

test("H1.21E.4 an unknown term is not invented", () => {
  const concepts = memory();
  concepts.observeTurn({
    prompt: "I call the process of remembering the reasoning behind a decision contextual anchoring.",
    conversationId: "a",
  });
  assert.equal(concepts.getConcept("frindle"), null);
  assert.equal(concepts.briefingFor("What is a frindle?"), null);
});

test("H1.21E.5 a correction revises the belief and keeps the original as history", () => {
  const concepts = memory();
  concepts.observeTurn({ prompt: "A copper object always develops a green finish.", conversationId: "b" });
  concepts.observeTurn({
    prompt:
      "That's not accurate. Copper can develop different oxidation products and surface colors depending on environmental conditions and treatment.",
    conversationId: "b",
  });
  const belief = concepts.getBelief("copper")!;
  assert.equal(belief.status, "corrected");
  assert.equal(belief.corrections.length, 1);
  assert.match(belief.corrections[0]!.to, /oxidation products/);
  const briefing = concepts.briefingFor("Will every copper object eventually turn green?")!;
  assert.match(briefing, /corrected/);
  assert.match(briefing, /Do not repeat the original claim/);
});

test("H1.21E.6 exposure and understanding are counted separately", () => {
  const concepts = memory();
  concepts.observeTurn({
    prompt: "I call the process of remembering the reasoning behind a decision contextual anchoring.",
    conversationId: "a",
  });
  concepts.observeTurn({
    prompt: "It means remembering why a decision was made, not only what was decided.",
    conversationId: "a",
  });
  const before = concepts.getConcept("contextual anchoring")!;
  assert.equal(before.confirmations, 0);
  const exposures = before.exposures;

  // Repetition alone is not confirmation.
  concepts.observeTurn({ prompt: "Tell me about contextual anchoring again.", conversationId: "a" });
  assert.equal(concepts.getConcept("contextual anchoring")!.confirmations, 0);
  assert.ok(concepts.getConcept("contextual anchoring")!.exposures >= exposures);

  concepts.observeTurn({ prompt: "Exactly. That's right.", conversationId: "a" });
  assert.equal(concepts.getConcept("contextual anchoring")!.confirmations, 1);
});
