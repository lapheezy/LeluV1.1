/**
 * The applicator is the step that turns a validated run into real files.
 * These tests prove the three properties that make it safe to run unattended:
 * it really writes and can be read back, it refuses a target that changed
 * underneath the run, and it undoes everything when a write fails halfway.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

import { applyPersistedRun, fileDigest, revertAppliedRun } from "../plugins/engineeringApply";
import { ensureInternalPrincipal, principalStoreFile } from "../plugins/engineeringPrincipalStore";

interface Fixture {
  root: string;
  persistRoot: string;
  copyRoot: string;
  runId: string;
  /** Where the real principal record lives for this fixture's runtime. */
  principalStoreFile: string;
}

function fixture(options: { projectFiles: Record<string, string>; copyFiles: Record<string, string>; baseHashes?: Record<string, string | null> }): Fixture {
  const root = mkdtempSync(path.join(os.tmpdir(), "lelu-apply-"));
  const persistRoot = path.join(root, ".lelu-runtime", "self-engineering");
  const copyRoot = path.join(root, "copy");
  const runId = "run-fixture";
  mkdirSync(path.join(persistRoot, "runs"), { recursive: true });

  const baseHashes: Record<string, string | null> = {};
  for (const [relative, content] of Object.entries(options.projectFiles)) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
    baseHashes[relative] = fileDigest(content);
  }
  for (const [relative, content] of Object.entries(options.copyFiles)) {
    const absolute = path.join(copyRoot, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
    if (!(relative in baseHashes)) baseHashes[relative] = null;
  }

  const diff = Object.keys(options.copyFiles).map((relative) => ({
    path: relative,
    status: relative in options.projectFiles ? ("modified" as const) : ("added" as const),
    addedLines: 1,
    removedLines: 0,
  }));

  writeFileSync(
    path.join(persistRoot, "runs", `${runId}.json`),
    JSON.stringify({
      runId,
      status: "awaiting-approval",
      filesChanged: Object.keys(options.copyFiles),
      diff,
      baseHashes: options.baseHashes ?? baseHashes,
      workspace: { id: "copy", root: copyRoot },
      checks: [{ name: "typecheck", ok: true }],
    }),
  );
  // The applier checks the principal's real record, so the fixture gives its
  // runtime one — the same install the server performs at the apply route.
  const principalFile = path.join(root, ".lelu-runtime", "runtime-store.json");
  const installation = ensureInternalPrincipal({ file: principalFile, issuedBy: "test" });
  assert.equal(installation.installed, true, installation.error ?? "");

  return { root, persistRoot, copyRoot, runId, principalStoreFile: principalStoreFile(principalFile) };
}

test("a validated run is written to the real project and reads back identically", () => {
  const f = fixture({
    projectFiles: { "src/existing.ts": "export const a = 1;\n" },
    copyFiles: {
      "src/existing.ts": "export const a = 2;\n",
      "src/created.ts": "export const b = 3;\n",
    },
  });
  const outcome = applyPersistedRun({ workspaceRoot: f.root, persistRoot: f.persistRoot, runId: f.runId, principalStoreFile: f.principalStoreFile });

  assert.equal(outcome.ok, true, outcome.detail);
  assert.deepEqual(outcome.applied.sort(), ["src/created.ts", "src/existing.ts"]);
  assert.equal(readFileSync(path.join(f.root, "src/existing.ts"), "utf8"), "export const a = 2;\n");
  assert.equal(readFileSync(path.join(f.root, "src/created.ts"), "utf8"), "export const b = 3;\n");
  assert.equal(outcome.hashes["src/existing.ts"], fileDigest("export const a = 2;\n"));
  rmSync(f.root, { recursive: true, force: true });
});

test("a target that changed since the run started is refused, not overwritten", () => {
  const f = fixture({
    projectFiles: { "src/moving.ts": "original\n" },
    copyFiles: { "src/moving.ts": "from the run\n" },
  });
  // Somebody else's newer work lands after the run recorded its base hash.
  writeFileSync(path.join(f.root, "src/moving.ts"), "newer work\n", "utf8");

  const outcome = applyPersistedRun({ workspaceRoot: f.root, persistRoot: f.persistRoot, runId: f.runId, principalStoreFile: f.principalStoreFile });

  assert.equal(outcome.ok, false);
  assert.match(outcome.detail, /has changed in the real project/);
  assert.equal(readFileSync(path.join(f.root, "src/moving.ts"), "utf8"), "newer work\n");
  rmSync(f.root, { recursive: true, force: true });
});

test("a failure halfway through restores every file written before it", () => {
  const f = fixture({
    projectFiles: { "src/first.ts": "first original\n" },
    copyFiles: { "src/first.ts": "first changed\n" },
  });
  // A second change whose bytes are missing from the copy: the apply must
  // write the first file, fail on this one, and put the first back.
  const runFile = path.join(f.persistRoot, "runs", `${f.runId}.json`);
  const run = JSON.parse(readFileSync(runFile, "utf8"));
  run.diff.push({ path: "src/second.ts", status: "added", addedLines: 1, removedLines: 0 });
  run.filesChanged.push("src/second.ts");
  run.baseHashes["src/second.ts"] = null;
  writeFileSync(runFile, JSON.stringify(run));
  // Deliberately NOT written into the copy: reading it must fail.

  const outcome = applyPersistedRun({ workspaceRoot: f.root, persistRoot: f.persistRoot, runId: f.runId, principalStoreFile: f.principalStoreFile });

  assert.equal(outcome.ok, false);
  assert.equal(outcome.rolledBack, true, outcome.detail);
  assert.equal(readFileSync(path.join(f.root, "src/first.ts"), "utf8"), "first original\n");
  assert.equal(readFileSync(path.join(f.copyRoot, "src/first.ts"), "utf8"), "first changed\n");
  rmSync(f.root, { recursive: true, force: true });
});

test("a completed apply can be reverted from its backups", () => {
  const f = fixture({
    projectFiles: { "src/keep.ts": "before\n" },
    copyFiles: { "src/keep.ts": "after\n" },
  });
  const applied = applyPersistedRun({ workspaceRoot: f.root, persistRoot: f.persistRoot, runId: f.runId, principalStoreFile: f.principalStoreFile });
  assert.equal(applied.ok, true, applied.detail);

  const reverted = revertAppliedRun({ workspaceRoot: f.root, persistRoot: f.persistRoot, runId: f.runId });
  assert.equal(reverted.ok, true, reverted.detail);
  assert.equal(readFileSync(path.join(f.root, "src/keep.ts"), "utf8"), "before\n");
  rmSync(f.root, { recursive: true, force: true });
});
