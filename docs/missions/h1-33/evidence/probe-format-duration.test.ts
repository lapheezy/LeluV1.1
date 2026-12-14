/*
 * THE DEFECT, PROVEN AT HEAD BEFORE ANY RUN.
 *
 * formatDuration rounds the seconds part on its own, so it can print 60:
 * 119,500 ms becomes "1m 60s" and 3,599,600 ms becomes "59m 60s". The head of
 * this file is the code at HEAD; this test fails there and nothing in HEAD
 * changes these lines. It is a probe, not her test: her test comes from the run.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { formatDuration } from "../../../../src/app/scene/genesis/integration/useIntegration";

test("the seconds part never prints 60 (1 min 59.5 s)", () => {
  assert.equal(formatDuration(119_500), "2m 0s");
});

test("the seconds part never prints 60 (59 min 59.6 s)", () => {
  assert.equal(formatDuration(3_599_600), "1h 0m");
});

test("a whole number of seconds is kept (1 min 1.9 s)", () => {
  assert.equal(formatDuration(61_900), "1m 2s");
});
