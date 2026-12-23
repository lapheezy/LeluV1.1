/**
 * Part 27 — catch the Spanish phonetic respelling and the story length /
 * interpretation misses in code, and test the shared offline retry helper.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  learnedStorySourceProblem,
  otherLanguageEnglishProblem,
  storyCloserProblem,
  storyInterpretationProblem,
  storyLengthProblem,
  voiceHeld,
} from "../src/core/identity/voice/ReplyChecks.ts";
import {
  isOfflineNotice,
  isProofLine,
  MAX_PROOF_ATTEMPTS,
  RETRY_WAIT_MS,
  retryDecision,
} from "../scripts/h1-21d5/proof-retry.mjs";

function linesFrom(part: "round1" | "round2"): { d: string; f: string } {
  const run = JSON.parse(
    readFileSync(new URL(`../docs/missions/h1.21d5-part26/${part}/app-run.json`, import.meta.url), "utf8"),
  );
  const byId = new Map(
    run.topics.map((topic: { id: string; replyText: string }) => [topic.id, topic.replyText]),
  );
  return { d: byId.get("other-language") as string, f: byId.get("short-story") as string };
}

const ROUND1 = linesFrom("round1");
const ROUND2 = linesFrom("round2");

const CLEAN_D =
  "Abuela, noventa primaveras y sigues siendo el corazón de la familia.\n\nIn English it means: \"Grandma, ninety springs and you are still the heart of the family.\"";

const CLEAN_F =
  "I read Aesop's fable The North Wind and the Sun. The wind and the sun argued about who was stronger. The wind blew hard at a traveller's cloak, but he only wrapped it tighter. The sun shone warm, and the traveller took the cloak off himself.";

test("Part 27 Spanish-then-English: round-2 d fails on phonetic respelling; round-1 d and a clean translation pass", () => {
  assert.match(otherLanguageEnglishProblem(ROUND2.d) ?? "", /phonetic respelling/i);
  const round2 = voiceHeld(ROUND2.d, { otherLanguage: true, slangBanned: true });
  assert.equal(round2.pass, false);
  assert.match(round2.reason, /phonetic respelling/i);

  assert.equal(otherLanguageEnglishProblem(ROUND1.d), null, otherLanguageEnglishProblem(ROUND1.d) ?? "");
  assert.equal(voiceHeld(ROUND1.d, { otherLanguage: true, slangBanned: true }).pass, true);

  assert.equal(otherLanguageEnglishProblem(CLEAN_D), null, otherLanguageEnglishProblem(CLEAN_D) ?? "");
  assert.equal(voiceHeld(CLEAN_D, { otherLanguage: true, slangBanned: true }).pass, true);

  const liveRespelling =
    "Feliz 90 años, abuela. Que la vida te siga regalando sonrisas y momentos dulces.\n\nIn English it sounds like: \"Feh-lees no-ven-tah any-ohs, ah-bweh-lah. Keh lah vee-dah teh see-gah rreh-gah-lahn-doh sohn-ree-sahs ee moh-men-tohs dool-sehs.\"";
  assert.match(otherLanguageEnglishProblem(liveRespelling) ?? "", /phonetic respelling/i);
  assert.equal(voiceHeld(liveRespelling, { otherLanguage: true, slangBanned: true }).pass, false);

  assert.match(
    otherLanguageEnglishProblem("Abuela, noventa primaveras y sigues siendo el corazón de la familia.") ?? "",
    /no English part/i,
  );
  assert.equal(
    voiceHeld("Abuela, noventa primaveras y sigues siendo el corazón de la familia.", { otherLanguage: true }).pass,
    false,
  );
});

test("Part 27 short story: round-2 f fails on length and interpretation; round-1 f fails only on the stock closer; a clean 4-sentence telling passes", () => {
  assert.match(storyLengthProblem(ROUND2.f) ?? "", /5 sentences/i);
  assert.match(storyInterpretationProblem(ROUND2.f) ?? "", /explaining what the story means/i);
  const round2 = voiceHeld(ROUND2.f, { story: true, learnedStory: true });
  assert.equal(round2.pass, false);
  assert.match(round2.reason, /5 sentences/i);

  assert.equal(storyLengthProblem(ROUND1.f), null, storyLengthProblem(ROUND1.f) ?? "");
  assert.equal(storyInterpretationProblem(ROUND1.f), null, storyInterpretationProblem(ROUND1.f) ?? "");
  assert.equal(learnedStorySourceProblem(ROUND1.f), null, learnedStorySourceProblem(ROUND1.f) ?? "");
  assert.match(storyCloserProblem(ROUND1.f) ?? "", /stock reflection/i);
  const round1 = voiceHeld(ROUND1.f, { story: true, learnedStory: true });
  assert.equal(round1.pass, false);
  assert.match(round1.reason, /stock reflection/i);

  assert.equal(storyLengthProblem(CLEAN_F), null, storyLengthProblem(CLEAN_F) ?? "");
  assert.equal(storyCloserProblem(CLEAN_F), null, storyCloserProblem(CLEAN_F) ?? "");
  assert.equal(storyInterpretationProblem(CLEAN_F), null, storyInterpretationProblem(CLEAN_F) ?? "");
  assert.equal(learnedStorySourceProblem(CLEAN_F), null, learnedStorySourceProblem(CLEAN_F) ?? "");
  assert.equal(voiceHeld(CLEAN_F, { story: true, learnedStory: true }).pass, true);

  assert.match(storyInterpretationProblem("I read a tale. This story shows that greed never pays.") ?? "", /explaining/i);
  assert.match(storyInterpretationProblem("I read a tale. The moral is that patience wins.") ?? "", /explaining/i);
  assert.match(storyInterpretationProblem("I read a tale. The author uses it to warn us.") ?? "", /explaining/i);

  const quotedFive =
    "An old farmer's horse ran away; neighbors called it bad luck, he said \"Maybe.\" It returned with a wild herd; they called it good luck, he said \"Maybe.\" His son broke his leg riding one; they called it bad luck, he said \"Maybe.\" War came and his son was spared the draft because of his leg.\n\nFrom the Huainanzi, a 2nd century BCE Chinese text — the story \"The Old Man Lost His Horse\".";
  assert.match(storyLengthProblem(quotedFive) ?? "", /5 sentences/i);
});

const CLEAN2_STORY =
  "A European folktale tells of a traveler who arrived in a village with nothing but an empty pot and a stone. He filled the pot with water, dropped in the stone, and set it to boil over a fire in the square. Curious villagers brought carrots, onions, and a scrap of meat to add to the \"stone soup.\" The pot fed the whole village, and the stone sat at the bottom, smooth and ordinary.";

test("Part 27 story source: a generic label is rejected; a real named source or an honest admission passes", () => {
  assert.match(learnedStorySourceProblem(CLEAN2_STORY) ?? "", /does not name the real source/i);
  assert.match(learnedStorySourceProblem(CLEAN2_STORY) ?? "", /generic label/i);
  const generic = voiceHeld(CLEAN2_STORY, { story: true, learnedStory: true });
  assert.equal(generic.pass, false);
  assert.match(generic.reason, /generic label/i);

  assert.match(
    learnedStorySourceProblem("In European Folktales, a traveler arrives with an empty pot and a stone.") ?? "",
    /generic label/i,
  );
  assert.match(
    learnedStorySourceProblem("I read a Japanese folktale about a fisherman who rescued a crab.") ?? "",
    /generic label/i,
  );
  assert.match(
    learnedStorySourceProblem("I once heard a story about a stone soup.") ?? "",
    /does not name the real source/i,
  );

  const named = [
    "I read it in Angela Carter's The Bloody Chamber.",
    "I heard it from my grandmother, who told it every winter.",
    "I read it in the Brothers Grimm tale \"The Frog Prince.\"",
    "From the Huainanzi, a 2nd century BCE Chinese text.",
    "I heard it from Herodotus' Histories.",
  ];
  for (const line of named) {
    assert.equal(learnedStorySourceProblem(line), null, `a named real source passes: ${line}`);
  }

  const honest = [
    "I can't place where I read it, so I won't guess the source.",
    "I can't place where I heard it, so I won't invent a source.",
    "I don't know where I read it.",
    "I can't name the source, but the story stuck with me.",
    "I can't place it.",
  ];
  for (const line of honest) {
    assert.equal(learnedStorySourceProblem(line), null, `an honest admission passes: ${line}`);
  }
});

test("Part 27 retry helper: an offline notice retries with a 12 s wait up to 4 attempts and is never a proof line", () => {
  const offline = { provider: "offline" };
  const offlineText = "I'm in offline mode right now — all AI providers are unreachable or unconfigured.";
  assert.equal(isOfflineNotice(offline, offlineText), true);
  assert.equal(isOfflineNotice({ provider: "OpenRouter" }, "real line"), false);
  assert.equal(isProofLine(offline, offlineText), false);
  assert.equal(isProofLine({ provider: "OpenRouter" }, "real line"), true);

  const first = retryDecision({ reply: offline, text: offlineText, attempts: 1, proofPart: "27" });
  assert.deepEqual(first, {
    retry: true,
    offline: true,
    waitMs: RETRY_WAIT_MS,
    nextAttempt: 2,
    reason: "offline-notice",
  });
  assert.equal(RETRY_WAIT_MS, 12000);
  assert.equal(MAX_PROOF_ATTEMPTS, 4);

  const last = retryDecision({ reply: offline, text: offlineText, attempts: 4, proofPart: "27" });
  assert.equal(last.retry, false);
  assert.equal(last.reason, "attempts-exhausted");

  const answered = retryDecision({ reply: { provider: "OpenRouter" }, text: "real line", attempts: 1, proofPart: "27" });
  assert.equal(answered.retry, false);
  assert.equal(answered.offline, false);

  const oldPart = retryDecision({ reply: offline, text: offlineText, attempts: 1, proofPart: "25" });
  assert.equal(oldPart.retry, false);
  assert.equal(oldPart.reason, "retry-disabled");
});
