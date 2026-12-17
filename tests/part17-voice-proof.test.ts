/**
 * H1.21D5 — the three ordinary moments read as different registers, and the
 * voice directive keeps her anti-generic rules.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { appraise } from "../src/core/identity/voice/EmotionAppraisal";
import { classifyStance } from "../src/core/identity/voice/ConversationStance";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import LinguisticProfile from "../src/core/identity/voice/LinguisticProfile";
import { computeFamiliarity } from "../src/core/identity/voice/FamiliarityModel";
import { isMultiStepRequest } from "../src/core/orchestrator/Orchestrator";
import BrowserTool from "../src/core/browser/BrowserTool";
import { voiceHeld } from "../src/core/identity/voice/ReplyChecks";
import { stripChatbotisms } from "../src/core/identity/voice/ChatbotismFilter";

function stanceFor(message: string) {
  const now = Date.now();
  const familiarity = computeFamiliarity(
    {
      firstContactAt: now - 3 * 86_400_000,
      lastContactAt: now,
      interactions: 6,
      activeDays: [new Date(now).toISOString().slice(0, 10)],
      banterTurns: 0,
      corrections: 0,
      sharedReferences: [],
    },
    now,
  );
  return classifyStance({
    message,
    familiarity,
    dials: LinguisticProfile.getInstance().getState().dials,
    appraisal: appraise(message),
  });
}

test("a bad day is read as stress and gets the supportive register, not advice", () => {
  const message = "today was rough. my landlord raised the rent and I'm completely wiped out.";
  const reading = appraise(message);
  assert.equal(reading.primary, "stress");
  const stance = stanceFor(message);
  assert.equal(stance.register, "supportive");
  assert.equal(stance.emotionalSupport, true);
  assert.equal(stance.followUp, "none");
  assert.equal(stance.humor, "none");
});

test("a small win is read as excitement and matched without a celebration", () => {
  const message = "guess what — I sold my first piece today! someone actually bought the little lamp I made.";
  const reading = appraise(message);
  assert.equal(reading.primary, "excitement");
  const stance = stanceFor(message);
  assert.equal(stance.emotion, "excited");
  assert.equal(stance.humor, "none");
});

test("a how-to question about a contact form is technical, not an executive decision", () => {
  const message =
    "quick question about my portfolio site — the contact page sends nothing when someone submits the form. what should I look at first?";
  const stance = stanceFor(message);
  assert.equal(stance.register, "technical");
  assert.equal(stance.length, "terse");
  assert.equal(stance.challenge, "none");
});

test("the directive asks for her spoken moves and forbids stock reactions", () => {
  const composition = composeVoice({ prompt: "guess what — I sold my first piece today!" });
  assert.match(composition.text, /spoken moves/);
  assert.match(composition.text, /stock reaction/);
  assert.match(composition.text, /Congratulations!/);
});

test("a how-to question is not planned as a multi-step task just because it says 'first'", () => {
  assert.equal(
    isMultiStepRequest(
      "quick question about my portfolio site — the contact page sends nothing when someone submits the form. what should I look at first?",
    ),
    false,
  );
  assert.equal(isMultiStepRequest("first, check the form action, then test the endpoint"), true);
});

test("the existing anti-generic filter removes stock openers and 'congrats' clauses without touching the rest", () => {
  const congrats = stripChatbotisms("right — so selling that little lamp is a huge step, congrats! What's next?");
  assert.equal(congrats.text, "right — so selling that little lamp is a huge step! What's next?");
  const opener = stripChatbotisms("That's huge. Congratulations. First sale changes everything.");
  assert.equal(opener.text, "First sale changes everything.");
  const good = "hang on, that's a heavy hit. I hear you're feeling wiped out.";
  assert.equal(stripChatbotisms(good).text, good);
});

test("voice check rejects the stock openers, 'congrats', offers of help and advice for a bad day", () => {
  assert.equal(voiceHeld("That's huge. Congratulations. First sale changes everything.").pass, false);
  assert.equal(voiceHeld("fair, a tiny ceramic lamp—congrats on the sale.").pass, false);
  assert.equal(voiceHeld("anyway, wrap it in bubble wrap. want more detailed packing steps?").pass, false);
  assert.equal(voiceHeld("Take a moment to breathe and list what expenses you can trim right now.", { supportive: true }).pass, false);
  assert.equal(voiceHeld("fair, start with the network tab and check the response status.").pass, true);
  assert.equal(voiceHeld("hang on, that's a heavy hit. I hear you're wiped out.", { supportive: true }).pass, true);
});

test("an internal instruction that mentions 'open' and 'website' is not a browse request", () => {
  const instruction =
    "Stay off their website, portfolio or work tasks unless the record is about them. Open on the thing itself; do not open with 'Congrats'.";
  assert.equal(BrowserTool.looksLikeBrowseRequest(instruction), false);
  assert.equal(BrowserTool.looksLikeBrowseRequest("open the browser"), true);
  assert.equal(BrowserTool.looksLikeBrowseRequest("go to example.com"), true);
});
