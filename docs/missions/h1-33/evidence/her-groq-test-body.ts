import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

test("formatDuration renders one hour or more with hours", () => {
  assert.equal(formatDuration(3_600_000), "1h 0m");
  assert.equal(formatDuration(5_400_000), "1h 30m");
});

test("formatDuration keeps sub-hour values unchanged", () => {
  assert.equal(formatDuration(240), "240 ms");
  assert.equal(formatDuration(1_500), "1.5 s");
  assert.equal(formatDuration(305_000), "5m 5s");
});
