import assert from "node:assert/strict";
import test, { describe, it } from "node:test";
import { normalizePath } from "../src/core/engineering/SandboxFS";

test("normalizePath rejects path traversal with .. segments", () => {
  assert.equal(normalizePath("../../etc/passwd"), "");
  assert.equal(normalizePath("a/../../b"), "");
  assert.equal(normalizePath(".."), "");
  assert.equal(normalizePath("a/b/../../../c"), "");
});

test("normalizePath normalizes valid paths", () => {
  assert.equal(normalizePath("a/b/c"), "a/b/c");
  assert.equal(normalizePath("./a/b"), "a/b");
  assert.equal(normalizePath("/a/b"), "a/b");
  assert.equal(normalizePath("a/./b"), "a/b");
  assert.equal(normalizePath("a//b"), "a/b");
  assert.equal(normalizePath("a/b/"), "a/b");
});

test("normalizePath handles backslashes", () => {
  assert.equal(normalizePath("a\\b\\c"), "a/b/c");
});

test("normalizePath resolves a\\..\\b to b (changed from empty when any .. was rejected)", () => {
  assert.equal(normalizePath("a\\..\\b"), "b");
});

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
