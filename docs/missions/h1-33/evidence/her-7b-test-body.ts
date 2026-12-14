import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

const testCases = [
  { input: 3600000, expected: "1h 0m" },
  { input: 5400000, expected: "1h 30m" },
  { input: 240, expected: "240 ms" },
  { input: 1500, expected: "1.5 s" },
  { input: 300, expected: "5m 0s" }
];

describe("formatDuration", () => {
  testCases.forEach(({ input, expected }) => {
    it(`should format ${input} ms as ${expected}`, () => {
      assert.strictEqual(formatDuration(input), expected);
    });
  });
});