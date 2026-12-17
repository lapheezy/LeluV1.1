import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizePath } from "../src/core/engineering/SandboxFS";

describe("normalizePath resolves .. segments correctly", () => {
  it("resolves a/b/../c to a/c", () => {
    assert.equal(normalizePath("a/b/../c"), "a/c");
  });
  it("clamps ../etc to empty (root)", () => {
    assert.equal(normalizePath("../etc"), "");
  });
  it("resolves a/.. to empty (root)", () => {
    assert.equal(normalizePath("a/.."), "");
  });
  it("resolves a/b/c/../.. to a", () => {
    assert.equal(normalizePath("a/b/c/../.."), "a");
  });
});
