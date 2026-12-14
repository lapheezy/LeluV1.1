import assert from "node:assert/strict";
import test from "node:test";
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
  assert.equal(normalizePath("a\\..\\b"), "");
});
