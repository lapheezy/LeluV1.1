import test from "node:test";
import assert from "node:assert/strict";
import { refusalBadge } from "../src/core/selfdev/RefusalBadges";

test("refusalBadge returns BLOCK for inside-existing-test", () => {
  assert.strictEqual(refusalBadge("inside-existing-test"), "BLOCK");
});
