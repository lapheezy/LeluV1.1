import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

describe("formatDuration", () => {
  it("formats milliseconds", () => {
    assert.equal(formatDuration(240), "240 ms");
  });

  it("formats seconds", () => {
    assert.equal(formatDuration(1500), "1.5 s");
  });

  it("formats minutes and seconds", () => {
    assert.equal(formatDuration(305000), "5m 5s");
  });

  it("formats hours and minutes for 1 hour", () => {
    assert.equal(formatDuration(3600000), "1h 0m");
  });

  it("formats hours and minutes for 1.5 hours", () => {
    assert.equal(formatDuration(5400000), "1h 30m");
  });

  it("returns dash for null", () => {
    assert.equal(formatDuration(null), "—");
  });

  it("returns dash for undefined", () => {
    assert.equal(formatDuration(undefined), "—");
  });

  it("returns dash for NaN", () => {
    assert.equal(formatDuration(NaN), "—");
  });
});
