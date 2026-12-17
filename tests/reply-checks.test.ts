/**
 * The reply checks: the limit in the first two sentences, and a joke's first
 * sentence. Both are deterministic, and one regeneration is bounded.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  answerWithCheck,
  firstSentences,
  jokeFirstSentenceAnswers,
  limitHeld,
  parseLimit,
} from "../src/core/identity/voice/ReplyChecks.ts";

test("a limit is split into its number and unit", () => {
  assert.deepEqual(parseLimit("4 screens"), { numbers: ["4", "four"], unit: "screen" });
  assert.deepEqual(parseLimit("three steps"), { numbers: ["3", "three"], unit: "step" });
});

test("the limit passes only when the first two sentences name it", () => {
  assert.equal(limitHeld("Four screens is the right number if you're honest about what each one does. The rest is later.", "4 screens").pass, true);
  assert.equal(limitHeld("The address form doesn't belong in the signup flow. Move it to checkout.", "4 screens").pass, false);
  assert.equal(
    limitHeld("I don't have the full list. What you've told me is that there are fourteen screens, and that you're cutting to four.", "4 screens").pass,
    true,
  );
});

test("a reply that opens with the copied LIMIT label is a miss", () => {
  const copied = "LIMIT: 4 screens. First drop the preferences screen.";
  const verdict = limitHeld(copied, "4 screens");
  assert.equal(verdict.pass, false);
  assert.match(verdict.reason, /copies a label/i);
  assert.equal(
    limitHeld("Four screens, so the preferences screen goes first. Move the rest later.", "4 screens").pass,
    true,
  );
});

test("a first sentence that reviews the joke or gives advice is a miss", () => {
  assert.equal(
    jokeFirstSentenceAnswers("That one's been around a while — \"cache\" for \"cash\" is about as old as the medium itself.").pass,
    false,
  );
  assert.equal(
    jokeFirstSentenceAnswers("Git doesn't have a sense of humour, so it's probably just failing to parse something.").pass,
    false,
  );
  assert.equal(jokeFirstSentenceAnswers("That's a fair point, but the real issue is the schedule.").pass, false);
});

test("regression: the false miss that narrowed the Git rule", () => {
  // The H1.21D4 first version had a bare "starts with Git" opener and called
  // this advice. It answers in kind, so the rule was narrowed to Git + a cause
  // word. This case stays here: the narrowed rule must keep passing it.
  assert.equal(jokeFirstSentenceAnswers("Git doesn't have an opinion.").pass, true);
  assert.equal(jokeFirstSentenceAnswers("Git says the branch name is a war crime.").pass, true);
  // The miss it still catches, word for word from H1.21D2.
  assert.equal(
    jokeFirstSentenceAnswers("Git doesn't have a sense of humour, so it's probably just failing to parse something.").pass,
    false,
  );
});

test("regression: a review opener with a superlative is now caught", () => {
  // H1.21D5 named this as the case that still passed wrongly in H1.21D4
  // ("That's the oldest pun in the book."). The review list now catches a
  // review noun after a short qualifier, so it is a miss.
  assert.equal(jokeFirstSentenceAnswers("That's the oldest pun in the book. Still, the deploy is down.").pass, false);
  assert.equal(jokeFirstSentenceAnswers("That's a solid pun, but the deploy is down.").pass, false);
});

test("known limitation: a review that does not start with 'that\u2019s' still passes wrongly", () => {
  // Kept and named honestly. The rule reads the first sentence's shape, not
  // the meaning; a review phrased as a general statement about puns is still
  // a false pass.
  assert.equal(jokeFirstSentenceAnswers("Puns about Git are a dime a dozen, but the deploy is down.").pass, true);
});

test("a dry acknowledgement or a line in kind passes", () => {
  assert.equal(jokeFirstSentenceAnswers("That's a 52× error bar. The real question is whether you go back.").pass, true);
  assert.equal(jokeFirstSentenceAnswers("Fair. That's a better way to put it than \"my code is broken\".").pass, true);
  assert.equal(jokeFirstSentenceAnswers("Forty-five minutes is a lot of eggs to get through.").pass, true);
});

test("one regeneration, with both replies kept", async () => {
  const replies = ["The address form doesn't belong in the signup flow. Move it.", "Four screens, so the address form goes first. Move it to checkout."];
  let calls = 0;
  const result = await answerWithCheck({
    generate: async (correction) => {
      calls += 1;
      assert.equal(correction === null, calls === 1);
      return replies[calls - 1]!;
    },
    check: (answer) => limitHeld(answer, "4 screens"),
    correction: (first) => `The limit is missing from: ${first}`,
  });
  assert.equal(calls, 2);
  assert.equal(result.regenerated, true);
  assert.equal(result.first, replies[0]);
  assert.equal(result.final, replies[1]);
  assert.equal(result.firstVerdict.pass, false);
  assert.equal(result.finalVerdict.pass, true);
});

test("a passing reply is not regenerated", async () => {
  let calls = 0;
  const result = await answerWithCheck({
    generate: async () => {
      calls += 1;
      return "Four screens is the target. Start by cutting the address form.";
    },
    check: (answer) => limitHeld(answer, "4 screens"),
    correction: () => "unused",
  });
  assert.equal(calls, 1);
  assert.equal(result.regenerated, false);
});

test("firstSentences keeps the opening and nothing else", () => {
  assert.deepEqual(firstSentences("One. Two! Three?", 2), ["One.", "Two!"]);
});
