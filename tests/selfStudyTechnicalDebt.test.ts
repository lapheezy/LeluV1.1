import { test, describe } from "node:test";
import assert from "node:assert";
import { countTechnicalDebtMarkers } from "../src/core/utils/technicalDebt";

describe("countTechnicalDebtMarkers", () => {
  test("detects standard markers", () => {
    const lines = ["// TODO: fix this", "// FIXME: broken", "// HACK: workaround"];
    assert.strictEqual(countTechnicalDebtMarkers(lines), 3);
  });

  test("is case-insensitive", () => {
    const lines = ["// todo: fix this", "// fixme: broken"];
    assert.strictEqual(countTechnicalDebtMarkers(lines), 2);
  });

  test("detects extended markers", () => {
    const lines = ["// XXX: remove", "// not implemented", "// placeholder"];
    assert.strictEqual(countTechnicalDebtMarkers(lines), 3);
  });

  test("respects word boundaries", () => {
    const lines = ["// TODOIST: not a marker", "// TODO: marker"];
    assert.strictEqual(countTechnicalDebtMarkers(lines), 1);
  });

  test("returns 0 for clean code", () => {
    const lines = ["const x = 1;", "function foo() {}"];
    assert.strictEqual(countTechnicalDebtMarkers(lines), 0);
  });
});
