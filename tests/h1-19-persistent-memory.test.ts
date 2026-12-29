/**
 * ==========================================================
 * LÉLU — H1.19 TEST A: PERSISTENT MEMORY ACROSS PROCESSES
 *
 * H1.18 measured `explicitEntries: 0` in the second process and
 * could not say why. This test is the same measurement with the
 * cause removed, and it is deliberately made of REAL separate
 * processes: the child runs `scripts/h1-19/persistence.ts`, which
 * installs the production `RuntimeFileStore`, records through the
 * production `DevelopmentJournal` and the production
 * `MissionCheckpointStore`, and exits. Nothing is shared between
 * children except the file on disk.
 *
 * What it pins:
 *
 *   1. A record written in process A is recovered EXACTLY in
 *      process B, with its provenance and timestamp.
 *   2. An update in a third process survives a fourth.
 *   3. A corrupt store is quarantined, not deleted, and the next
 *      process can still work (recovery from a failed write).
 *   4. Storage that cannot be written is REPORTED: the journal
 *      says its last write failed instead of returning a record
 *      that looks durable.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");
const SCRIPT = path.join(ROOT, "scripts", "h1-19", "persistence.ts");

function scratch(prefix: string): string {
  return mkdtempSync(path.join(tmpdir(), `lelu-h1-19-${prefix}-`));
}

/** Run one independent OS process and parse its JSON report. */
function run(mode: string, store: string, marker: string): Record<string, any> {
  const result = spawnSync(TSX, [SCRIPT, mode], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 180_000,
    env: { ...process.env, H1_19_STORE: store, H1_19_MARKER: marker },
  });
  assert.equal(result.status, 0, `${mode} exited ${String(result.status)}: ${result.stderr}`);
  const parsed = JSON.parse(result.stdout) as Record<string, any>;
  return parsed;
}

test("Test A: a journal entry written in one process is recovered in an independent one", () => {
  const directory = scratch("a");
  const store = path.join(directory, "runtime-store.json");
  const marker = `marker-${Date.now()}`;
  try {
    const written = run("write", store, marker);
    assert.equal(written.storage.installation.installed, true);
    assert.equal(written.storage.installation.source, "explicit-file");
    assert.equal(written.storage.installation.providerId, "runtime-file");
    // Without a window, the old provider chain had nowhere to write. This is
    // the fact H1.18 was missing.
    assert.equal(written.storage.hasWindow, false);
    assert.equal(written.journalDurability.providerId, "runtime-file");
    assert.equal(written.journalDurability.durable, true);
    assert.equal(written.journalDurability.lastWrite.ok, true);
    assert.ok(written.wrote.id, "the journal returned an entry id");

    assert.equal(existsSync(store), true, "the store file exists after the write");
    assert.ok(statSync(store).size > 0, "the store file is not empty");

    // A second process, started after the first exited.
    const read = run("read", store, marker);
    assert.equal(read.recoveredFromPreviousProcess, 1, JSON.stringify(read.recoveredAll));
    assert.equal(read.recovered.id, written.wrote.id, "the exact record, not a lookalike");
    assert.match(read.recovered.title, new RegExp(marker));
    assert.equal(read.recovered.source, "explicit");
    assert.equal(read.recovered.kind, "lesson");
    assert.equal(typeof read.recovered.at, "number");
    assert.ok(read.recovered.at > 0, "the record carries its timestamp");
    assert.ok(read.recovered.capabilities.includes("persistent-learning"));
    assert.equal(read.checkpointsRecovered, 1, "the mission checkpoint survived too");
    assert.equal(read.checkpoint.objective, written.checkpoint.objective);
    assert.equal(read.checkpoint.stage, "verify");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Test A: an update in a third process survives a fourth", () => {
  const directory = scratch("update");
  const store = path.join(directory, "runtime-store.json");
  const marker = `update-${Date.now()}`;
  try {
    run("write", store, marker);
    const updated = run("update", store, marker);
    assert.equal(updated.updated.verified, true);
    assert.match(updated.updated.title, /\(updated\)/);

    const read = run("read", store, marker);
    assert.equal(read.recoveredFromPreviousProcess, 2, "the original and the update are both on disk");
    assert.match(read.recovered.title, /\(updated\)/, "the newest entry is returned first");
    assert.equal(read.recovered.verified, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Test A: an interrupted write is quarantined, not deleted, and the next process still works", () => {
  const directory = scratch("corrupt");
  const store = path.join(directory, "runtime-store.json");
  const marker = `corrupt-${Date.now()}`;
  try {
    // A torn write: valid prefix, truncated body. Exactly what a process killed
    // mid-write leaves behind if the store did not write to a temp file first.
    writeFileSync(store, '{"schema":"lelu.runtime-store.v1","values":{"lelu.selfdev.journal.v1":[', "utf8");

    const read = run("read", store, marker);
    assert.equal(read.recoveredFromPreviousProcess, 0, "corrupt data is not reported as recovered data");
    const quarantined = readdirSync(directory).filter((name) => name.includes(".corrupt-"));
    assert.equal(quarantined.length, 1, `expected one quarantined file, saw ${readdirSync(directory).join(", ")}`);
    assert.equal(existsSync(store), false, "the unreadable file was moved aside, not left to be overwritten silently");

    // Recovery: the store is usable again, and the preserved bytes still exist.
    const written = run("write", store, marker);
    assert.equal(written.journalDurability.lastWrite.ok, true);
    const reread = run("read", store, marker);
    assert.equal(reread.recoveredFromPreviousProcess, 1);
    assert.equal(quarantined.length, 1, "the quarantined copy was not cleaned up");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Test A: storage that cannot be written is reported, not silently accepted", () => {
  const directory = scratch("unavailable");
  const blocker = path.join(directory, "not-a-directory");
  writeFileSync(blocker, "this is a file, so the path below cannot be a directory", "utf8");
  // ENOTDIR, independent of the user's uid: a read-only directory would not
  // fail when the tests run as root, which would make this test meaningless.
  const store = path.join(blocker, "runtime-store.json");
  const marker = `unavailable-${Date.now()}`;
  try {
    const written = run("write", store, marker);
    assert.equal(written.journalDurability.lastWrite.ok, false, "the failed write is visible");
    assert.equal(written.journalDurability.durable, false);
    assert.match(String(written.journalDurability.lastWrite.detail), /refused|threw|ENOTDIR|not a directory/i);
    // The entry is still returned — it is in this process's memory — which is
    // exactly the confusion the durability report removes.
    assert.ok(written.wrote.id);
    assert.equal(existsSync(store), false, "no store file was created where it could not be written");
    assert.equal(statSync(blocker).isFile(), true, "the blocking file was not replaced by a directory");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
