/**
 * H1.33 verifier test for `formatDuration` in
 * src/app/scene/genesis/integration/useIntegration.ts.
 *
 * The objective: a duration of one hour or more must render with an hour unit and the remaining
 * whole minutes. Measured on the code before the fix: 3_600_000 ms renders "60m 0s".
 */
import test from "node:test";
import assert from "node:assert/strict";

import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

test("formatDuration renders an hour or more with an hour unit and whole minutes", () => {
  // Input: 3_600_000 ms (exactly one hour). Call: formatDuration. Assertion: "1h 0m".
  assert.equal(formatDuration(3_600_000), "1h 0m");
  // Input: 5_400_000 ms (ninety minutes). The remaining minutes must survive, not be dropped.
  assert.equal(formatDuration(5_400_000), "1h 30m");
  // Input: 7_260_000 ms (two hours and one minute).
  assert.equal(formatDuration(7_260_000), "2h 1m");
});

test("formatDuration keeps every output below one hour exactly as it is today", () => {
  assert.equal(formatDuration(null), "—");
  assert.equal(formatDuration(240), "240 ms");
  assert.equal(formatDuration(1_500), "1.5 s");
  assert.equal(formatDuration(305_000), "5m 5s");
});
