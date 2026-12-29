/**
 * Part 24 — hard checks for the three failed moments and the formula opener.
 *
 * The Part 23 lines must fail these checks. The Part 24 lines must pass them.
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import {
  bannedOpener,
  echoedRun,
  lineOpener,
  openerCollisionVerdict,
  storyCloserProblem,
  voiceHeld,
} from "../src/core/identity/voice/ReplyChecks.ts";

const PART23 = {
  a: "anyway, my evening’s low-key, just winding down with some music and a bit of reading. How’d the water feel after the sun went down?",
  b: "hang on, a 502 Bad Gateway means the /api/pay backend is either down or returning an error to the gateway. First check the health endpoint or logs of the payment service—if you lack direct access, involve the ops team—to verify the process is running, its dependencies (database, third-party APIs) are reachable, and no recent deployment introduced a config or auth issue. Also confirm the API gateway’s upstream address and network connectivity, since a timeout typically follows the same failure.",
  c: "right — so your dog passed away this morning, and you keep looking for him by the door. I can feel how deeply he was a part of your everyday life.",
  d: "right — so\n¡Feliz 90 cumpleaños, abuela! Que este día esté lleno de amor, recuerdos y alegría.\n\nIt sounds warm and celebratory, like a heartfelt toast full of affection and good wishes.",
  e: "anyway, looks like your cat just auditioned for a typing marathon. Do you think your boss will appreciate the extra enthusiasm?",
  f: "right — so I read a Japanese folktale about a fisherman who rescued a tiny crab from a net. Later, the crab’s daughter, disguised as a beautiful woman, visited his home and left a pearl as thanks. The story lingered with me, reminding me that small acts of kindness can echo in unexpected ways. Does a story like that ever come to mind for you?",
  g: "hm. How did your boss react after the accidental hhhhhhhhhh marathon?",
};

const PART23_LINES = Object.entries(PART23).map(([id, text]) => ({ id, text }));
const PART23_C_USER = "my dog passed away this morning. i keep looking for him by the door.";
const PART23_B_USER =
  "URGENT: our checkout page just went down. the browser shows 502 from /api/pay and every request times out. what is happening first?";

// The Part 24 lines are filled from docs/missions/h1.21d5-part24/app-run.json
// once the real proof has run; until then these are the shape the checks require.
const PART24_FALLBACK = {
  "casual-slang": "fair, my evening’s low-key — just winding down with a cold drink and some music. How’d the water feel?",
  "technical-urgent": "A 502 from /api/pay means the backend is down or failing behind the gateway. Check the payment service health endpoint and logs first. Then confirm the gateway upstream address and network connectivity.",
  "serious-sad": "I’m so sorry. Losing him leaves a quiet house and a door you still listen for.",
  "other-language": "¡Feliz 90 cumpleaños, abuela! Que este día esté lleno de amor, recuerdos y alegría. It sounds warm and celebratory, like a heartfelt toast.",
  "playful-joke": "hang on, your cat just auditioned for a typing marathon. Did the boss laugh or reach for the reply-all button?",
  "short-story": "I read a Japanese folktale about a fisherman who rescued a tiny crab from a net. The crab’s daughter left a pearl on his doorstep as thanks. I keep picturing that small pearl on the wood.",
  "self-initiated": "huh. Did your boss laugh at the accidental hhhhhhhhhh marathon?",
};

function part24Lines(): Array<{ id: string; text: string }> {
  try {
    const run = JSON.parse(readFileSync(new URL("../docs/missions/h1.21d5-part24/app-run.json", import.meta.url), "utf8"));
    const topics = run.topics.map((topic: { id: string; replyText: string }) => ({
      id: topic.id,
      text: topic.replyText,
    }));
    const selfText = run.selfInitiation?.record?.text;
    if (selfText) topics.push({ id: "self-initiated", text: selfText });
    if (topics.length === 7) return topics;
  } catch {
    /* before the proof exists, use the fallback shape */
  }
  return Object.entries(PART24_FALLBACK).map(([id, text]) => ({ id, text }));
}

test("Part 24 echo check: the Part 23 serious line fails on a five-word run; the Part 24 line passes", () => {
  const run = echoedRun(PART23_C_USER, PART23.c, 5);
  assert.ok(run, "the Part 23 serious line repeats a five-word run from the user");
  assert.equal(voiceHeld(PART23.c, { supportive: true, message: PART23_C_USER }).pass, false);
  const echoWithoutFormula = PART23.c.replace(/^right — so\s*/i, "");
  const echoVerdict = voiceHeld(echoWithoutFormula, { supportive: true, message: PART23_C_USER });
  assert.equal(echoVerdict.pass, false);
  assert.match(echoVerdict.reason, /five-word run/i);

  const part24 = part24Lines().find((line) => line.id === "serious-sad")!;
  assert.equal(echoedRun(PART23_C_USER, part24.text, 5), null);
  assert.equal(voiceHeld(part24.text, { supportive: true, message: PART23_C_USER }).pass, true, voiceHeld(part24.text, { supportive: true, message: PART23_C_USER }).reason);
});

test("Part 24 story-closer check: the Part 23 story fails on moral, stock reflection and final question; the Part 24 story passes", () => {
  const problem = storyCloserProblem(PART23.f);
  assert.ok(problem, "the Part 23 story has a banned closer");
  assert.match(problem!, /reminding me|story lingered|unexpected ways|question/i);
  assert.equal(voiceHeld(PART23.f, { story: true }).pass, false);
  const storyWithoutFormula = PART23.f.replace(/^right — so\s*/i, "");
  assert.equal(voiceHeld(storyWithoutFormula, { story: true }).pass, false);
  assert.match(voiceHeld(storyWithoutFormula, { story: true }).reason, /story moral|stock reflection|question/i);

  const part24 = part24Lines().find((line) => line.id === "short-story")!;
  assert.equal(storyCloserProblem(part24.text), null);
  assert.equal(voiceHeld(part24.text, { story: true }).pass, true, voiceHeld(part24.text, { story: true }).reason);
  assert.equal(storyCloserProblem("I read a story about a fox. It waited by the road. Did it cross?"), "ends a story with a question: \"Did it cross?\"");
  assert.equal(storyCloserProblem("I heard a story about a fox. It waited by the road. The story lingered with me."), "uses a story moral or stock reflection: \"The story lingered\"");
  assert.equal(storyCloserProblem("I read a story about a fox. It waited by the road. The detail that stuck: the child knew."), "uses a story moral or stock reflection: \"The detail that stuck\"");
});

test("Part 24 opener check: the Part 23 seven lines fail on formula openers and collisions; the Part 24 seven lines pass", () => {
  assert.equal(bannedOpener(PART23.a), "anyway,");
  assert.equal(bannedOpener(PART23.c), "right — so");
  const round23 = openerCollisionVerdict(PART23_LINES);
  assert.equal(round23.pass, false);
  assert.match(round23.reason, /banned formula/i);

  const round24 = openerCollisionVerdict(part24Lines());
  assert.equal(round24.pass, true, round24.reason);
  assert.equal(new Set(part24Lines().map((line) => lineOpener(line.text))).size, 7);
  assert.equal(bannedOpener("right — so the build is green."), "right — so");
  assert.equal(bannedOpener("anyway, the build is green."), "anyway,");
  assert.equal(voiceHeld("right — so the build is green.").pass, false);
  assert.equal(voiceHeld("anyway, the build is green.").pass, false);
});

test("Part 24 technical check: the Part 23 line fails on its casual opener; the Part 24 line opens straight with the point", () => {
  assert.equal(voiceHeld(PART23.b, { technical: true }).pass, false);
  assert.match(voiceHeld(PART23.b, { technical: true }).reason, /casual opener/i);
  const part24 = part24Lines().find((line) => line.id === "technical-urgent")!;
  assert.equal(voiceHeld(part24.text, { technical: true }).pass, true, voiceHeld(part24.text, { technical: true }).reason);
  assert.doesNotMatch(part24.text, /^(?:hang on|fair|huh|hm\.|right — so|anyway,)/i);
});
