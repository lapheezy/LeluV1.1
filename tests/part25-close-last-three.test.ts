/**
 * Part 25 — the last three: casual slang in a, no markdown in d, a real
 * source in f. The Part 24 lines must fail these checks; the Part 25 lines
 * must pass them.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  casualSlangProblem,
  learnedStorySourceProblem,
  markdownProblem,
  slangLeakProblem,
  storyCloserProblem,
  storyLengthProblem,
  stripReplyMarkdown,
  voiceHeld,
} from "../src/core/identity/voice/ReplyChecks.ts";

const PART24 = {
  a: "fair — that sounds like a proper evening. sand between your toes, cold drink, zero rush.\n\nmy evening is running on a server somewhere, so no beach for me. but I'm glad you got that.\n\nwhat kind of drink?",
  d: "**Abuela, noventa primaveras y sigues siendo el corazón de esta familia — te queremos infinito.**\n\nIn English it sounds warm and reverent, almost like a toast: \"Abuela, ninety springs and you're still the heart of this family — we love you endlessly.\" The *noventa primaveras* carries a poetic lightness that \"ninety years\" doesn't quite catch, and *te queremos infinito* lands softer than \"we love you infinitely\" — more like a promise than a statement.",
  f: "I read about a lighthouse keeper on a small island off Maine who, every night for forty years, wrote a single line in his log: the weather, the sea state, and whether the light held. The last entry, written in a trembling hand, said only \"light held.\" The coast guard found the book open to that page, the pen still beside it.",
};

const PART25_FALLBACK = {
  a: "ngl, that beach evening lowkey sounds perfect. sand, a cold drink, zero rush. what were you drinking?",
  d: "Abuela, noventa primaveras y sigues siendo el corazón de esta familia.\n\nIn English it sounds like a warm toast: ninety springs, and you are still the heart of the family.",
  f: "I read Aesop's fable \"The North Wind and the Sun.\" The wind and the sun argued about who was stronger. The wind blew hard at a traveller's cloak, but he only wrapped it tighter. The sun shone warm, and the traveller took the cloak off himself.",
};

function part25Lines(): { a: string; d: string; f: string } {
  // Prefer a live Part 25 round with real provider replies. The top-level
  // app-run may be a provider-failed fix round (offline notices); round1/
  // keeps the real lines, and the fallback is the same shape before proof.
  for (const runPath of [
    "../docs/missions/h1.21d5-part25/round1/app-run.json",
    "../docs/missions/h1.21d5-part25/app-run.json",
  ]) {
    try {
      const run = JSON.parse(readFileSync(new URL(runPath, import.meta.url), "utf8"));
      const byId = new Map(
        run.topics.map((topic: { id: string; replyText: string }) => [topic.id, topic.replyText]),
      );
      const a = byId.get("casual-slang") as string | undefined;
      const d = byId.get("other-language") as string | undefined;
      const f = byId.get("short-story") as string | undefined;
      if (a && d && f && !/offline mode/i.test(`${d} ${f}`)) {
        return { a, d, f };
      }
    } catch {
      /* try the next source */
    }
  }
  return PART25_FALLBACK;
}

test("Part 25 casual slang: the Part 24 a line fails; the Part 25 a line passes and slang never leaks", () => {
  assert.match(casualSlangProblem(PART24.a) ?? "", /no clear everyday slang/i);
  assert.equal(voiceHeld(PART24.a, { casual: true }).pass, false);

  const part25 = part25Lines().a;
  assert.equal(casualSlangProblem(part25), null, casualSlangProblem(part25) ?? "");
  assert.equal(voiceHeld(part25, { casual: true }).pass, true, voiceHeld(part25, { casual: true }).reason);
  assert.equal(voiceHeld("fair — sounds like a proper evening, zero rush.", { casual: true }).pass, false);

  assert.match(slangLeakProblem("ngl, the gateway is down.") ?? "", /outside a casual turn/i);
  assert.equal(voiceHeld("A 502 from /api/pay means the proxy timed out. Check the service logs first.", { technical: true, slangBanned: true }).pass, true);
  assert.equal(voiceHeld("ngl, a 502 means the proxy timed out. Check the logs first.", { technical: true, slangBanned: true }).pass, false);
  assert.equal(slangLeakProblem("hm. The door still expects him."), null);
  assert.equal(voiceHeld("fair — that's a vibe\n\nAbuela, noventa años de luz y amor.", { otherLanguage: true, slangBanned: true }).pass, false);
  assert.equal(voiceHeld("Abuela, noventa años de luz y amor.\n\nIt sounds warm and reverent.", { otherLanguage: true, slangBanned: true }).pass, true);
});

test("Part 25 markdown: the Part 24 d line fails; the Part 25 d line passes; strip makes old replies plain", () => {
  assert.match(markdownProblem(PART24.d) ?? "", /markdown/i);
  assert.equal(voiceHeld(PART24.d).pass, false);
  assert.equal(voiceHeld("Use **bold** here.").pass, false);
  assert.equal(voiceHeld("Use `code` here.").pass, false);
  assert.equal(voiceHeld("# Heading\nBody").pass, false);
  assert.equal(voiceHeld("- first point\n- second point").pass, false);

  const part25 = part25Lines().d;
  assert.equal(markdownProblem(part25), null, markdownProblem(part25) ?? "");
  assert.equal(voiceHeld(part25).pass, true, voiceHeld(part25).reason);

  const plain = stripReplyMarkdown(PART24.d);
  assert.equal(markdownProblem(plain), null, markdownProblem(plain) ?? "");
  assert.ok(!/[*`#]/.test(plain), "no markdown characters remain");
  assert.match(plain, /Abuela, noventa primaveras/);
  assert.match(stripReplyMarkdown("# Title\n- **bold** and *italic* `code`"), /^Title\nbold and italic code$/);
});

test("Part 25 learned story: the Part 24 f line fails on a missing source; the Part 25 f line passes", () => {
  assert.match(learnedStorySourceProblem(PART24.f) ?? "", /does not name the real source/i);
  assert.equal(voiceHeld(PART24.f, { story: true, learnedStory: true }).pass, false);
  assert.equal(voiceHeld("I read a Japanese folktale about a fisherman who rescued a crab.", { story: true, learnedStory: true }).pass, false);
  assert.equal(voiceHeld(PART24.f, { story: true }).pass, true, "the Part 24 story-closer check alone still passes its own line");

  const part25 = part25Lines().f;
  assert.equal(learnedStorySourceProblem(part25), null, learnedStorySourceProblem(part25) ?? "");
  assert.match(storyLengthProblem(part25) ?? "", /sentences/i, "the Part 25 Huainanzi line exceeds the new four-sentence limit");
  assert.equal(voiceHeld(part25, { story: true, learnedStory: true }).pass, false);

  assert.equal(
    learnedStorySourceProblem("I can't place where I read it, so I won't guess the source."),
    null,
    "an honest admission that she cannot place the source passes",
  );
  assert.equal(learnedStorySourceProblem("I read it in the Brothers Grimm tale \"The Frog Prince.\""), null);
  assert.equal(learnedStorySourceProblem("I heard it from Herodotus' Histories."), null);
  assert.equal(
    learnedStorySourceProblem("In Plato's Republic, Book II, Glaucon tells the story of Gyges, a shepherd who finds a ring."),
    null,
    "a named work opened with In is a real source",
  );
  assert.match(
    storyCloserProblem("I read a story about a ring. The detail that stays is the ring itself.") ?? "",
    /stock reflection/,
    "the detail that stays is the same stock reflection as the detail that stuck",
  );
});
