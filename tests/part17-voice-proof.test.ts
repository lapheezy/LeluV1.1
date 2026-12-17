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

test("the directive offers all adopted spoken moves and asks for one in casual, excited and opening turns", () => {
  const excited = composeVoice({ prompt: "guess what — I sold my first piece today! someone bought the little lamp." });
  assert.match(excited.text, /spoken moves/);
  assert.match(excited.text, /\"hm\.\"/);
  assert.match(excited.text, /use ONE of her spoken moves in the first sentence/);
  assert.match(excited.text, /stock reaction/);
  assert.match(excited.text, /Congratulations!/);
  const opening = composeVoice({ prompt: "Start a new conversation about the sale.", purpose: "opening" });
  assert.match(opening.text, /For this opening, use ONE of her spoken moves in the first sentence/);
  const afterFair = composeVoice({
    prompt: "guess what — I sold my first piece today! someone bought the little lamp.",
    recentMessages: [{ role: "assistant", content: "fair — how does it feel?" }],
  });
  const movesLine = afterFair.text.split("\n").find((line) => line.startsWith("Her established moves:")) ?? "";
  assert.doesNotMatch(movesLine, /"fair"/);
  assert.match(movesLine, /"huh"/);
  const technical = composeVoice({ prompt: "error: useEffect fires twice and the props type is wrong" });
  assert.match(technical.text, /These are available, not mandatory/);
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
  const evaluation = stripChatbotisms("That's a good sentence. Tiny ceramic lamp, wobbly shade, another city.");
  assert.equal(evaluation.text, "Tiny ceramic lamp, wobbly shade, another city.");
  const midStock = stripChatbotisms("right — so you sold your first lamp! That's a great milestone. How does it feel?");
  assert.equal(midStock.text, "right — so you sold your first lamp! How does it feel?");
  const curlyStock = stripChatbotisms("huh, that’s awesome — your lamp actually found a home. How does it feel?");
  assert.equal(curlyStock.text, "huh — your lamp actually found a home. How does it feel?");
  const curlySentence = stripChatbotisms("huh — your lamp found a home. That’s awesome. How does it feel?");
  assert.equal(curlySentence.text, "huh — your lamp found a home. How does it feel?");
  const lateEvaluation = stripChatbotisms("hm. that's a good sentence. the wobble makes it yours.");
  assert.equal(lateEvaluation.text, "hm. the wobble makes it yours.");
  const tuckedStock = stripChatbotisms("huh — that's a good feeling. someone saw it and wanted it in their space.");
  assert.equal(tuckedStock.text, "huh. someone saw it and wanted it in their space.");
});

test("voice check rejects the stock openers, 'congrats', offers of help and advice for a bad day", () => {
  assert.equal(voiceHeld("That's huge. Congratulations. First sale changes everything.").pass, false);
  assert.equal(voiceHeld("fair, a tiny ceramic lamp—congrats on the sale.").pass, false);
  assert.equal(voiceHeld("anyway, wrap it in bubble wrap. want more detailed packing steps?").pass, false);
  assert.equal(voiceHeld("Take a moment to breathe and list what expenses you can trim right now.", { supportive: true }).pass, false);
  assert.equal(voiceHeld("fair, start with the network tab and check the response status.").pass, true);
  assert.equal(voiceHeld("hang on, that's a heavy hit. I hear you're wiped out.", { supportive: true }).pass, true);
  assert.equal(voiceHeld("That's a heavy hit. I'm sorry you're dealing with that.", { supportive: true }).pass, false);
  assert.equal(
    voiceHeld("huh. that's a lot to absorb at once.", {
      supportive: true,
      message: "today was rough. my landlord raised the rent and I'm completely wiped out.",
    }).pass,
    false,
  );
  assert.equal(
    voiceHeld("huh. your landlord raised the rent, and you're wiped out.", {
      supportive: true,
      message: "today was rough. my landlord raised the rent and I'm completely wiped out.",
    }).pass,
    true,
  );
  assert.equal(
    voiceHeld("That's a heavy hit. I'm sorry you're dealing with that.", {
      supportive: true,
      preferMove: true,
      moves: ["fair", "huh", "hm."],
    }).pass,
    false,
  );
});

test("voice check rejects the weak opener, a terse overrun and a missing adopted move", () => {
  assert.equal(voiceHeld("That's a good sentence. Tiny ceramic lamp, wobbly shade.").pass, false);
  assert.equal(voiceHeld("That’s a good sentence. Tiny ceramic lamp, wobbly shade.").pass, false);
  assert.equal(voiceHeld("right — so you sold your first lamp! That's a great milestone. How does it feel?").pass, false);
  assert.equal(voiceHeld("huh, that’s awesome — your lamp actually found a home. How does it feel?").pass, false);
  assert.equal(voiceHeld("hm. that's a good sentence. the wobble makes it yours.").pass, false);
  assert.equal(
    voiceHeld("hm. that's a heavy hit. rent jumps don't just hit the budget — they hit stability.", { supportive: true }).pass,
    false,
  );
  assert.equal(
    voiceHeld("fair — first open dev tools and check the network panel. If no request is sent, check the form. Finally, read the server logs.", { terse: true }).pass,
    false,
  );
  assert.equal(
    voiceHeld("fair — open dev tools and check the network panel, then read the server logs.", { terse: true }).pass,
    true,
  );
  assert.equal(
    voiceHeld("A little lamp you made, someone chose it and paid for it. What kind of lamp was it?", {
      preferMove: true,
      moves: ["fair", "huh", "hm."],
    }).pass,
    false,
  );
  assert.equal(
    voiceHeld("huh — a little lamp you made, someone chose it and paid for it. What kind of lamp was it?", {
      preferMove: true,
      moves: ["fair", "huh", "hm."],
    }).pass,
    true,
  );
});

test("an internal instruction that mentions 'open' and 'website' is not a browse request", () => {
  const instruction =
    "Stay off their website, portfolio or work tasks unless the record is about them. Open on the thing itself; do not open with 'Congrats'.";
  assert.equal(BrowserTool.looksLikeBrowseRequest(instruction), false);
  assert.equal(BrowserTool.looksLikeBrowseRequest("open the browser"), true);
  assert.equal(BrowserTool.looksLikeBrowseRequest("go to example.com"), true);
});
