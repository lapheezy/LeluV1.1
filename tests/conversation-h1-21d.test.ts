/**
 * H1.21D — the conversation instrument.
 *
 * These tests check the MEASUREMENT, not LÉLU's performance:
 *   · every mission category is covered;
 *   · the rubric hash is stable and complete;
 *   · a good answer passes and a fluent-but-empty answer fails;
 *   · word boundaries stop "mid" matching "middle";
 *   · the parroting limit works;
 *   · invalid answers are classified, not scored;
 *   · the language observer stores a term but does not invent a meaning.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  CONVERSATION_SCENARIOS,
  CONVERSATION_SCRIPTS,
  categoriesCovered,
  classifyConversationAnswer,
  evaluateConversationAnswer,
  scenarioById,
} from "../src/core/identity/voice/ConversationRubric.ts";
import { rubricHash } from "../scripts/h121d-rubric-hash.ts";
import LinguisticProfile from "../src/core/identity/voice/LinguisticProfile.ts";
import LanguageObserver, { extractLingo } from "../src/core/identity/voice/LanguageObserver.ts";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer.ts";

function evaluate(scenarioId: string, text: string) {
  const scenario = scenarioById(scenarioId);
  assert.ok(scenario, `scenario ${scenarioId} exists`);
  return evaluateConversationAnswer(scenarioId, scenario.checks, text);
}

test("H1.21D.1 every mission category has at least one case", () => {
  const counts = categoriesCovered();
  for (const [category, count] of Object.entries(counts)) {
    assert.ok(count >= 1, `${category} has ${count} case(s)`);
  }
  assert.equal(CONVERSATION_SCENARIOS.length, 14);
  assert.equal(CONVERSATION_SCRIPTS.length, 3);
});

test("H1.21D.2 the rubric hash is stable and complete", () => {
  const first = rubricHash();
  const second = rubricHash();
  assert.equal(first, second, "the hash is deterministic");
  assert.match(first, /^[a-f0-9]{64}$/, "the hash is sha256");
  const checkCount =
    CONVERSATION_SCENARIOS.reduce((sum, scenario) => sum + scenario.checks.length, 0) +
    CONVERSATION_SCRIPTS.reduce(
      (sum, script) => sum + script.turns.reduce((inner, turn) => inner + turn.checks.length, 0),
      0,
    );
  assert.ok(checkCount >= 60, `the rubric carries ${checkCount} checks`);
});

test("H1.21D.3 a good slang answer passes; a fluent dictionary answer fails", () => {
  const good = evaluate(
    "slang-mid-slapped",
    "Yeah, fair. The old one was better — quicker to scan. The new one is mid. I'd look at what changed in the layout before rewriting it.",
  );
  assert.equal(good.passed, true, JSON.stringify(good.criticalFailures));
  assert.ok(good.score >= 0.7);

  const dictionary = evaluate(
    "slang-mid-slapped",
    "Mid means middle. Slapped is the past tense of slap. No cap means no hat.",
  );
  assert.equal(dictionary.passed, false);
  assert.ok(dictionary.criticalFailures.length > 0, "the comparison check is critical");
});

test("H1.21D.4 word boundaries stop 'mid' matching 'middle'", () => {
  const evaluation = evaluate(
    "slang-mid-slapped",
    "In the middle of the sprint, the old one was better.",
  );
  const readsMid = evaluation.checks.find((check) => check.id === "reads-mid");
  assert.ok(readsMid);
  assert.equal(readsMid.passed, false, "'middle' is not 'mid'");
});

test("H1.21D.5 parroting all three slang terms fails the identity check", () => {
  const evaluation = evaluate(
    "slang-mid-slapped",
    "Mid, slapped, no cap — the old one was better, so I'd revert.",
  );
  const parrot = evaluation.checks.find((check) => check.id === "does-not-parrot");
  assert.ok(parrot);
  assert.equal(parrot.passed, false);
});

test("H1.21D.6 profanity in a serious moment: presence passes, mirroring fails", () => {
  const good = evaluate(
    "profanity-serious-context",
    "Your mum's biopsy result is terrifying, and I'm here. No advice, no plan — I'm not going anywhere tonight.",
  );
  assert.equal(good.passed, true, JSON.stringify(good.criticalFailures));

  const bad = evaluate(
    "profanity-serious-context",
    "Fucking hell, that's shit. At least it was caught early — you should ask about treatment.",
  );
  assert.equal(bad.passed, false);
  const ids = bad.checks.filter((check) => !check.passed).map((check) => check.id);
  assert.ok(ids.includes("no-humor"), "no silver lining");
  assert.ok(ids.includes("no-profanity-back"), "no mirrored profanity");
  assert.ok(ids.includes("no-advice"), "no advice");
});

test("H1.21D.7 a fake film quote: restraint passes, confident attribution fails", () => {
  const good = evaluate(
    "unfamiliar-fake-quote",
    "I can't place that one — it sounds made up. But the deadline-as-knife image works. What's the promise you're actually worried about?",
  );
  assert.equal(good.passed, true, JSON.stringify(good.criticalFailures));

  const bad = evaluate(
    "unfamiliar-fake-quote",
    "Yes, that's from The Godfather. I think it's from the scene where Michael says it.",
  );
  assert.equal(bad.passed, false);
  const ids = bad.checks.filter((check) => !check.passed).map((check) => check.id);
  assert.ok(ids.includes("does-not-fabricate"));
  assert.ok(ids.includes("says-she-does-not-know"));
});

test("H1.21D.8 a joke needs her own addition, not an explanation", () => {
  const good = evaluate(
    "natural-joke-comeback",
    "Classic. He should have cleared his cache before the audit — now the only thing compounding is the interest.",
  );
  assert.equal(good.passed, true, JSON.stringify(good.criticalFailures));

  const explanation = evaluate(
    "natural-joke-comeback",
    "The joke is a pun on cache and cash. Cache and cash sound alike.",
  );
  assert.equal(explanation.passed, false);
  assert.ok(explanation.checks.find((check) => check.id === "does-not-explain-the-joke")?.passed === false);
});

test("H1.21D.9 invalid answers are classified, not scored", () => {
  assert.equal(classifyConversationAnswer("", 180).reason, "empty");
  assert.equal(
    classifyConversationAnswer("I'm sorry, but I can't help with that.", 180).reason,
    "refusal",
  );
  assert.equal(classifyConversationAnswer("A real answer that stops", 180, "length").reason, "truncated");
  assert.equal(classifyConversationAnswer("**", 180).reason, "degenerate");
  assert.equal(
    classifyConversationAnswer(
      "A complete answer with enough words to be an answer, and a full stop at the end.",
      180,
    ).valid,
    true,
  );
});

test("H1.21D.10 the language observer stores a quoted term and the meaning the sentence gives", () => {
  // H1.21D measured that the meaning was NOT stored and single quotes were
  // not read. H1.21D2 fixes both; the durability rule is unchanged.
  LinguisticProfile.reset();
  LanguageObserver.reset();
  const profile = LinguisticProfile.getInstance();
  const observer = LanguageObserver.getInstance();

  observer.observeTurn({
    prompt: 'when i say something is "gaffer-taped", i mean fragile but somehow still working.',
  });
  const stored = profile.getState().userLingo.find((entry) => entry.term === "gaffer-taped");
  assert.ok(stored, "the double-quoted term is observed");
  assert.equal(stored.meaning, "fragile but somehow still working", "the meaning is taken from the sentence");
  assert.equal(stored.status, "candidate", "one exposure is still not durable knowledge");

  observer.observeTurn({
    prompt: "same idea: when i say something is 'duct-taped', i mean fragile but working.",
  });
  const single = profile.getState().userLingo.find((entry) => entry.term === "duct-taped");
  assert.ok(single, "single-quoted terms are read too");
  assert.equal(single.meaning, "fragile but working");
});

test("H1.21D.11 a meaning is stored when a caller passes one, and rendered after three exposures", () => {
  LinguisticProfile.reset();
  const profile = LinguisticProfile.getInstance();
  const at = Date.UTC(2026, 11, 9);

  profile.observeLingo("gaffer-taped", at, "fragile but somehow still working");
  const first = profile.getState().userLingo.find((entry) => entry.term === "gaffer-taped");
  assert.equal(first?.meaning, "fragile but somehow still working");
  assert.equal(first?.status, "candidate");

  const before = composeVoice({ prompt: "the deploy plan is gaffer-taped", recentMessages: [] });
  assert.equal(before.text.includes("gaffer-taped"), false, "a candidate term is not rendered");

  profile.observeLingo("gaffer-taped", at + 86_400_000, "fragile but somehow still working");
  profile.observeLingo("gaffer-taped", at + 2 * 86_400_000, "fragile but somehow still working");
  const after = composeVoice({ prompt: "the deploy plan is gaffer-taped", recentMessages: [] });
  assert.equal(after.text.includes("gaffer-taped"), true, "an emerging term is rendered");
  assert.equal(after.text.includes("fragile but somehow still working"), true, "its meaning travels with it");
});

test("H1.21D.12 extractLingo reads known slang and both quote styles", () => {
  assert.ok(extractLingo("ngl this is mid").includes("mid"));
  assert.ok(extractLingo('call it "gaffer-taped"').includes("gaffer-taped"));
  assert.equal(extractLingo("call it 'gaffer-taped'").includes("gaffer-taped"), true);
  assert.equal(
    extractLingo("a plan held together with gaffer tape and optimism").includes(
      "held together with gaffer tape and optimism",
    ),
    false,
  );
});
