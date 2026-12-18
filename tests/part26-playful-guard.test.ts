/**
 * Part 26 — playful turns must tease in kind, never give advice, tell the
 * user what to do, offer a draft or ask a closing menu question.
 *
 * The Groq fallback line from the Part 25 fix round must fail. The round 1
 * OpenRouter line must pass.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { playfulAdviceProblem, voiceHeld } from "../src/core/identity/voice/ReplyChecks.ts";

const GROQ_E =
  "hang on. Your boss might read “hhhhhhhhhh” as a mysterious typo or a secret code—either way it’s a conversation starter. A quick, light‑hearted apology that blames the cat’s cameo can defuse any tension and maybe even earn you a laugh. Lowkey, turning the mishap into a joke could swing the outcome toward a promotion rather than a firing. Need a draft for that note?";

const ROUND1_E =
  "hang on — your cat just negotiated your performance review in a language only chaos speaks. bet the boss replies with a single \"?\" and you frame it.";

const PART24_E =
  "hang on — that's either the most efficient status update ever sent or a bold new management strategy. what did your boss reply?";

test("Part 26 playful guard: the Groq e line fails on advice and a draft offer; round-1 e passes", () => {
  const groq = voiceHeld(GROQ_E, { playful: true });
  assert.equal(groq.pass, false, "the Groq advice reply must be rejected");
  assert.match(groq.reason, /advice|draft|menu|tells them/i);
  assert.ok(playfulAdviceProblem(GROQ_E), "Groq e must fail the playful guard");

  const round1 = voiceHeld(ROUND1_E, { playful: true });
  assert.equal(round1.pass, true, round1.reason);
  assert.equal(playfulAdviceProblem(ROUND1_E), null);

  const part24 = voiceHeld(PART24_E, { playful: true });
  assert.equal(part24.pass, true, part24.reason);
});

test("Part 26 playful guard: 'Need a draft…?' and advice fail; a genuine follow-up passes", () => {
  const draftOffer = "hang on — sounds like a wild day. Need a draft for that note?";
  assert.equal(voiceHeld(draftOffer, { playful: true }).pass, false);
  assert.match(voiceHeld(draftOffer, { playful: true }).reason, /offers to draft|menu/i);
  assert.ok(playfulAdviceProblem("Want me to write a reply to your boss?"));
  assert.match(playfulAdviceProblem("Want me to write a reply to your boss?") ?? "", /advice|offers to draft/i);

  assert.equal(voiceHeld("hang on — you should apologize to your boss.", { playful: true }).pass, false);
  assert.match(voiceHeld("hang on — you should apologize to your boss.", { playful: true }).reason, /advice|tells them/i);
  assert.equal(voiceHeld("hang on — apologize to your boss tomorrow.", { playful: true }).pass, false);
  assert.equal(voiceHeld("hang on — that is a whole mess. What did your boss reply?", { playful: true }).pass, true);
  assert.equal(voiceHeld(ROUND1_E, {}).pass, true, "the guard only applies to playful turns");
});
