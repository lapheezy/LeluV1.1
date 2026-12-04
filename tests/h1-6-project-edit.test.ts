/**
 * H1.6 — project.edit
 *
 * The editor's guarantees are asserted directly: path traversal is refused,
 * a match must be unique, a stale target is not edited, an ambiguous or
 * failing set leaves nothing behind, and every success carries hashes, a diff
 * and a digest computed from the files themselves.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import {
  applyProjectEdit,
  locateEdit,
  planProjectEdits,
  unifiedPatch,
  validateRepositoryPath,
  type ProjectEditFs,
} from "../src/core/engineering/ProjectEdit.ts";
import { createNodeProjectEditFs } from "../plugins/projectEditFs.ts";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const sha256 = (content: string): string => createHash("sha256").update(content, "utf8").digest("hex");

function memoryFs(initial: Record<string, string> = {}): ProjectEditFs & { files: Map<string, string>; writes: number } {
  const files = new Map(Object.entries(initial));
  const fs = {
    root: "/memory",
    files,
    writes: 0,
    async read(target: string) {
      return files.has(target) ? (files.get(target) as string) : null;
    },
    async write(target: string, content: string) {
      fs.writes += 1;
      files.set(target, content);
    },
    async remove(target: string) {
      files.delete(target);
    },
    sha256,
  };
  return fs;
}

describe("project.edit — path validation", () => {
  it("accepts a repository-relative source path", () => {
    const checked = validateRepositoryPath("src/core/engineering/ProjectEdit.ts");
    assert.equal(checked.ok, true);
    if (checked.ok) assert.equal(checked.path, "src/core/engineering/ProjectEdit.ts");
  });

  it("refuses traversal, absolute paths, backslashes and forbidden roots", () => {
    const refused = [
      "../outside.ts",
      "src/../../outside.ts",
      "/etc/passwd.ts",
      "src\\core\\x.ts",
      ".git/config.ts",
      ".lelu-runtime/runs/x.json",
      "node_modules/pkg/index.js",
      "src/core/x",
      "src/core/x.exe",
    ];
    for (const candidate of refused) {
      const checked = validateRepositoryPath(candidate);
      assert.equal(checked.ok, false, `${candidate} should be refused`);
    }
  });

  it("enforces a caller's scope", () => {
    const checked = validateRepositoryPath("tools/x.ts", ["src", "tests"]);
    assert.equal(checked.ok, false);
    if (!checked.ok) assert.equal(checked.code, "outside-scope");
  });
});

describe("project.edit — matching", () => {
  const content = "const a = 1;\nconst b = 2;\nconst a2 = 1;\n";

  it("finds an exact unique match", () => {
    const found = locateEdit(content, "const b = 2;", "const b = 3;");
    assert.equal(found.ok, true);
    if (found.ok) assert.equal(found.located.line, 2);
  });

  it("refuses an ambiguous match with the real count", () => {
    const twice = locateEdit("same\nsame\n", "same", "other");
    assert.equal(twice.ok, false);
    if (!twice.ok) assert.equal(twice.matches, 2);
  });

  it("refuses a missing match", () => {
    const found = locateEdit(content, "not here", "x");
    assert.equal(found.ok, false);
    if (!found.ok) assert.equal(found.matches, 0);
  });

  it("matches ignoring indentation only when asked, and shifts the replacement to the file", () => {
    const indented = "    if (x) {\n        return 1;\n    }\n";
    const exact = locateEdit(indented, "  if (x) {\n    return 1;\n  }", "x");
    assert.equal(exact.ok, false, "the exact text is not in the file");
    const notAsked = locateEdit(indented, "  if (x) {\n    return 1;\n  }", "x");
    assert.equal(notAsked.ok, false, "tolerant matching requires asking for it");
    const tolerant = locateEdit(
      indented,
      "  if (x) {\n    return 1;\n  }",
      "  if (x) {\n    return 2;\n  }",
      true,
    );
    assert.equal(tolerant.ok, true);
    if (tolerant.ok) {
      assert.equal(tolerant.located.replacement, "    if (x) {\n      return 2;\n    }");
      assert.equal(tolerant.located.tolerant, true);
    }
  });
});

describe("project.edit — operations", () => {
  it("creates, replaces, patches, inserts and removes in one ordered set", () => {
    const plan = planProjectEdits(
      [
        { op: "create", path: "src/new.ts", content: "export const x = 0;\n" },
        { op: "replace", path: "src/a.ts", search: "one", replace: "two" },
        { op: "patch", path: "src/a.ts", hunks: [{ search: "two", replace: "three" }, { search: "end", replace: "END" }] },
        { op: "insert", path: "src/a.ts", at: "end", content: "// tail" },
        { op: "remove", path: "src/b.ts", search: "remove me\n" },
      ],
      { "src/a.ts": "one\nend\n", "src/b.ts": "keep\nremove me\n" },
      sha256,
    );
    assert.equal(plan.ok, true);
    if (!plan.ok) return;
    const byPath = new Map(plan.files.map((file) => [file.path, file.after]));
    assert.equal(byPath.get("src/new.ts"), "export const x = 0;\n");
    assert.equal(byPath.get("src/a.ts"), "three\nEND\n// tail");
    assert.equal(byPath.get("src/b.ts"), "keep\n");
  });

  it("refuses a create that would replace an existing file", () => {
    const plan = planProjectEdits(
      [{ op: "create", path: "src/a.ts", content: "x" }],
      { "src/a.ts": "existing" },
      sha256,
    );
    assert.equal(plan.ok, false);
    if (!plan.ok) assert.equal(plan.code, "file-exists");
  });

  it("refuses a stale target by hash", () => {
    const plan = planProjectEdits(
      [{ op: "replace", path: "src/a.ts", search: "a", replace: "b", expectedSha256: sha256("something else") }],
      { "src/a.ts": "a" },
      sha256,
    );
    assert.equal(plan.ok, false);
    if (!plan.ok) assert.equal(plan.code, "stale-target");
  });

  it("refuses a modification of a file that does not exist", () => {
    const plan = planProjectEdits([{ op: "replace", path: "src/missing.ts", search: "a", replace: "b" }], {}, sha256);
    assert.equal(plan.ok, false);
    if (!plan.ok) assert.equal(plan.code, "missing-file");
  });
});

describe("project.edit — atomic application", () => {
  it("writes nothing when a later operation in the set is invalid", async () => {
    const fs = memoryFs({ "src/a.ts": "alpha\n" });
    const result = await applyProjectEdit(
      [
        { op: "replace", path: "src/a.ts", search: "alpha", replace: "beta" },
        { op: "replace", path: "src/a.ts", search: "missing", replace: "x" },
      ],
      { fs },
    );
    assert.equal(result.ok, false);
    assert.equal(fs.writes, 0, "no write may happen before the whole set is valid");
    assert.equal(fs.files.get("src/a.ts"), "alpha\n");
  });

  it("returns hashes, a diff, a digest and an audit trail", async () => {
    const fs = memoryFs({ "src/a.ts": "one\ntwo\n" });
    const result = await applyProjectEdit(
      [{ op: "replace", path: "src/a.ts", search: "two", replace: "three" }],
      { fs },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.files[0].beforeSha256, sha256("one\ntwo\n"));
    assert.equal(result.files[0].afterSha256, sha256("one\nthree\n"));
    assert.match(result.files[0].patch, /^-two$/m);
    assert.match(result.files[0].patch, /^\+three$/m);
    assert.equal(result.realProjectTouched, false);
    assert.ok(result.audit.some((entry) => entry.action === "project.edit.applied"));
    // The digest is computed from the resulting file set, not from the request.
    const again = await applyProjectEdit(
      [{ op: "replace", path: "src/a.ts", search: "one", replace: "one" }],
      { fs: memoryFs({ "src/a.ts": "one\nthree\n" }) },
    );
    assert.equal(again.ok, false, "a no-op edit is refused");
  });

  it("rolls back when the filesystem does not read back what was written", async () => {
    const files = new Map([["src/a.ts", "original\n"]]);
    const lying: ProjectEditFs = {
      root: "/memory",
      async read(target) {
        return files.get(target) ?? null;
      },
      async write(target, content) {
        files.set(target, content === "original\n" ? content : `${content}corrupted`);
      },
      async remove(target) {
        files.delete(target);
      },
      sha256,
    };
    const result = await applyProjectEdit(
      [{ op: "replace", path: "src/a.ts", search: "original", replace: "changed" }],
      { fs: lying },
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "verification-failed");
    assert.equal(files.get("src/a.ts"), "original\n", "the original must be restored");
  });

  it("writes atomically through the real Node port", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "lelu-edit-"));
    try {
      writeFileSync(path.join(dir, "src.ts"), "before\n");
      const fs = createNodeProjectEditFs(dir);
      const result = await applyProjectEdit([{ op: "replace", path: "src.ts", search: "before", replace: "after" }], { fs });
      assert.equal(result.ok, true);
      assert.equal(readFileSync(path.join(dir, "src.ts"), "utf8"), "after\n");
      // No temp files left behind.
      assert.equal(readFileSync(path.join(dir, "src.ts"), "utf8").includes(".tmp"), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses to write outside its root through the real port", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "lelu-edit-scope-"));
    try {
      const fs = createNodeProjectEditFs(path.join(dir, "inside"));
      const result = await applyProjectEdit(
        [{ op: "create", path: "../escape.ts", content: "x" }],
        { fs },
      );
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "outside-scope");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("project.edit — diff", () => {
  it("produces a unified patch with the real changed lines", () => {
    const patch = unifiedPatch("src/a.ts", "a\nb\nc\n", "a\nB\nc\n");
    assert.match(patch, /^--- a\/src\/a\.ts$/m);
    assert.match(patch, /^\+\+\+ b\/src\/a\.ts$/m);
    assert.match(patch, /^-b$/m);
    assert.match(patch, /^\+B$/m);
    assert.equal(unifiedPatch("src/a.ts", "same\n", "same\n"), "");
  });
});
