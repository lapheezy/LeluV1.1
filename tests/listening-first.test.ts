/**
 * LÉLU — while somebody talks with her, her own studies wait.
 *
 * One machine, one local model: measured 2027-01-02, a self-study conclusion
 * started as the page opened took two to three of four cores, and Heru's first
 * words were understood after 4.8 s instead of 1.
 */
import assert from "node:assert/strict";
import test from "node:test";

import AIService from "../src/core/AIService";
import { noteListening, notePersonTalking, personIsHere, untilPersonTalks } from "../src/core/voice/personFloor";

test("an open conversation counts as the user's turn, a closed one does not", () => {
  const ai = AIService.getInstance();
  assert.equal(personIsHere(), false);
  assert.equal(ai.isUserTurnActive(), false);
  noteListening(true);
  assert.equal(personIsHere(), true);
  assert.equal(ai.isUserTurnActive(), true);
  noteListening(false);
  assert.equal(ai.isUserTurnActive(), false);
});

test("a microphone left open in an empty room does not stop her studies for good", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  noteListening(true);
  t.mock.timers.tick(46_000);
  assert.equal(personIsHere(), false);
  noteListening(false);
});

test("work that can wait is dropped the moment the person talks", () => {
  const quiet = untilPersonTalks();
  const finished = untilPersonTalks();
  finished.done();
  assert.equal(quiet.signal.aborted, false);
  notePersonTalking(true);
  assert.equal(quiet.signal.aborted, true);
  assert.equal(finished.signal.aborted, false, "what was already done is left alone");
  quiet.done();
  notePersonTalking(false);
});
