/**
 * ==========================================================
 * LÉLU — H1.21 PHASE 2: REAL REPOSITORY AWARENESS
 *
 * CATEGORY: unit + real-filesystem (no model, no network).
 *
 * What is pinned, against a throw-away tree that really exists on disk:
 *
 *   · `list` returns the files that are there and nothing else — no
 *     node_modules, no build output, no invented path;
 *   · `read` returns the file's own bytes, and null for a path that is
 *     not there (missing is reported, never substituted);
 *   · `..`, an absolute escape and a symlink pointing outside the root
 *     are all refused;
 *   · `search` ranks her own source above documentation, caps hits per
 *     file, and reports the TRUE total when the answer is truncated;
 *   · the repository PORT selects the installed filesystem rung when no
 *     engineering server answers, and still reports the static snapshot
 *     when nothing is installed — the served path is untouched.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { installWorkspace, uninstallWorkspace } from "../src/core/selfdev/headlessWorkspace";
import { SourceAccessRepository } from "../src/core/selfdev/SourceAccessRepository";
import { WorkspaceRepository } from "../src/core/selfdev/WorkspaceRepository";

function makeTree(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "lelu-h121-"));
  mkdirSync(path.join(root, "src/core"), { recursive: true });
  mkdirSync(path.join(root, "tests"), { recursive: true });
  mkdirSync(path.join(root, "docs"), { recursive: true });
  mkdirSync(path.join(root, "node_modules/left-pad"), { recursive: true });

  writeFileSync(
    path.join(root, "src/core/Subject.ts"),
    ["export const needle = 1;", "// the real subject", "export function read(): number {", "  return needle;", "}"].join("\n"),
    "utf8",
  );
  writeFileSync(path.join(root, "src/core/Other.ts"), "export const other = true;\n", "utf8");
  writeFileSync(path.join(root, "tests/Subject.test.ts"), "// needle appears in a test too\n", "utf8");
  writeFileSync(
    path.join(root, "docs/notes.md"),
    ["needle one", "needle two", "needle three", "needle four", "needle five", "needle six", "needle seven", "needle eight", "needle nine", "needle ten"].join("\n"),
    "utf8",
  );
  // Must never be listed or read.
  writeFileSync(path.join(root, "node_modules/left-pad/index.ts"), "export const vendored = 1;\n", "utf8");
  writeFileSync(path.join(root, "types.d.ts"), "declare const ambient: number;\n", "utf8");
  return root;
}

test("list returns the files that exist and skips what is not her source", async () => {
  const root = makeTree();
  try {
    const repository = new WorkspaceRepository(root);
    const files = await repository.list("src");
    assert.deepEqual(files, ["src/core/Other.ts", "src/core/Subject.ts"]);

    const everything = await repository.list(".");
    assert.ok(everything.includes("src/core/Subject.ts"));
    assert.ok(everything.includes("tests/Subject.test.ts"));
    assert.ok(!everything.some((file) => file.includes("node_modules")), "vendored files are not her source");
    assert.ok(!everything.includes("types.d.ts"), "ambient declarations are not listed as source");

    assert.deepEqual(await repository.list("does/not/exist"), [], "a missing directory lists as empty, not as an error or a guess");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("read returns the file's own bytes, and null for a path that is not there", async () => {
  const root = makeTree();
  try {
    const repository = new WorkspaceRepository(root);
    const content = await repository.read("src/core/Subject.ts");
    assert.ok(content !== null);
    assert.equal(content.split("\n")[0], "export const needle = 1;");
    assert.equal(content.split("\n")[2].trim(), "export function read(): number {");

    assert.equal(await repository.read("src/core/Absent.ts"), null);
    assert.equal(await repository.read("docs"), null, "a directory is not a file");
    assert.equal(await repository.exists("src/core/Subject.ts"), true);
    assert.equal(await repository.exists("src/core/Absent.ts"), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("traversal and symlink escapes are refused, not resolved", async () => {
  const root = makeTree();
  const outside = mkdtempSync(path.join(os.tmpdir(), "lelu-h121-outside-"));
  try {
    const secret = path.join(outside, "secret.ts");
    writeFileSync(secret, "export const secret = 'do not read me';\n", "utf8");
    symlinkSync(secret, path.join(root, "src/core/Escape.ts"));

    const repository = new WorkspaceRepository(root);

    assert.equal(await repository.read("../secret.ts"), null);
    assert.equal(await repository.read("src/core/../../secret.ts"), null);
    assert.equal(await repository.read(secret), null, "an absolute path outside the root is not a workspace path");
    assert.equal(await repository.read("src/core/Escape.ts"), null, "a symlink that resolves outside the root is refused");

    const listing = await repository.list(".");
    assert.ok(!listing.includes("src/core/Escape.ts"), "an escaping symlink is not listed as source");
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test("search ranks her source above documentation, caps per file, and reports the true total", async () => {
  const root = makeTree();
  try {
    const repository = new WorkspaceRepository(root);
    const result = await repository.search("needle", { limit: 6, perFile: 2 });

    assert.ok(result.hits.length > 0);
    // Every hit is a real path in the tree, with the file's own 1-based line.
    assert.equal(result.hits[0].path, "src/core/Subject.ts");
    assert.equal(result.hits[0].line, 1);
    assert.equal(result.hits[0].text, "export const needle = 1;");

    // Source outranks docs, and docs outrank nothing at all.
    const paths = result.hits.map((hit) => hit.path);
    assert.ok(paths.indexOf("src/core/Subject.ts") < paths.indexOf("docs/notes.md"));

    // The per-file cap holds: ten matching lines in docs/notes.md cannot
    // fill the answer.
    const docHits = result.hits.filter((hit) => hit.path === "docs/notes.md");
    assert.ok(docHits.length <= 2, `docs produced ${docHits.length} hits, expected at most 2`);

    // 2 (Subject: the declaration and `return needle;`) + 1 (test) + 10 (docs) = 13.
    assert.equal(result.total, 13);
    assert.equal(result.files, 3);
    assert.equal(result.truncated, true);

    const scoped = await repository.search("needle", { under: "docs" });
    assert.deepEqual([...new Set(scoped.hits.map((hit) => hit.path))], ["docs/notes.md"]);

    const miss = await repository.search("needle", { under: "src/core/Other.ts" });
    assert.equal(miss.total, 0);
    assert.deepEqual(miss.hits, []);

    assert.equal((await repository.search("x")).total, 0, "a one-character pattern is refused rather than scanning everything");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("describe names the root it actually read", async () => {
  const root = makeTree();
  try {
    const description = await new WorkspaceRepository(root).describe();
    assert.match(description, /NODE FILESYSTEM/);
    assert.ok(description.includes(root), "the description must name the real root");

    const absent = new WorkspaceRepository(path.join(root, "not-here"));
    assert.equal(absent.isAvailable(), false);
    assert.match(await absent.describe(), /does not exist/);
    assert.deepEqual(await absent.list("src"), [], "an unavailable root lists nothing rather than throwing");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the repository port selects the filesystem rung when no server answers", async () => {
  const root = makeTree();
  try {
    installWorkspace(root);
    const repository = new SourceAccessRepository();

    // No /api/engineer server exists in this process, so the served rung
    // cannot answer; the installed filesystem rung must.
    const files = await repository.list("src");
    assert.deepEqual(files, ["src/core/Other.ts", "src/core/Subject.ts"]);

    const content = await repository.read("src/core/Subject.ts");
    assert.ok(content !== null && content.includes("the real subject"));

    const description = await repository.describe();
    assert.match(description, /NODE FILESYSTEM/);
    assert.match(description, /unreachable/, "the description must say WHY the filesystem rung is in use");
    assert.ok(description.includes(root));
  } finally {
    uninstallWorkspace();
    rmSync(root, { recursive: true, force: true });
  }
});

test("with nothing installed the port still reports the static snapshot", async () => {
  uninstallWorkspace();
  const repository = new SourceAccessRepository();
  const description = await repository.describe();
  assert.match(description, /STATIC SNAPSHOT/);
  assert.match(description, /unreachable/);
  assert.deepEqual(await repository.list("src"), [], "the empty snapshot is reported as empty, never filled in");
});
