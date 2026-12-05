/**
 * LÉLU — PERSISTENT MEMORY ACROSS INDEPENDENT PROCESSES (H1.19)
 *
 * CATEGORY: capability (foundation 1: persistent memory).
 *
 * `EngineeringMemory` already survived a fresh singleton, but only where a
 * window exists: without one, KvStore stores nothing, so a restarted process
 * began empty. These tests put a real file behind the existing provider
 * contract and prove three things a claim cannot:
 *
 *   1. a record written by one OS process is read, with provenance, by a
 *      second OS process that shares nothing but the file;
 *   2. a write the filesystem refuses is reported as memory-only, and the
 *      record says so — a failed write is never dressed as durable memory;
 *   3. a corrupt file reads as nothing instead of as empty data, and the
 *      provider reports itself degraded.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { installHeadlessMemory } from "../src/core/persistence/headlessMemory";
import EngineeringMemory from "../src/core/selfdev/EngineeringMemory";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WORKER = join(ROOT, "tests/support/memory-process-worker.ts");
const TSX = join(ROOT, "node_modules/.bin/tsx");
const MEMORY_KEY = "lelu.selfdev.engineering-memory.v1";

interface WrittenEntry {
  id: string;
  summary: string;
  provenance?: { provider: string; durable: boolean };
}

function runProcess(mode: "write" | "read", file: string): { entry?: WrittenEntry; entries?: WrittenEntry[] } {
  assert.equal(existsSync(TSX), true, `the test runner binary is missing at ${TSX}; run npm ci first`);
  const result = spawnSync(TSX, [WORKER, mode, file], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 60_000,
    env: { ...process.env, NODE_OPTIONS: "" },
  });
  assert.equal(result.status, 0, `worker ${mode} exited ${result.status}: ${result.stderr}`);
  const line = result.stdout.trim().split("\n").pop() ?? "";
  return JSON.parse(line) as { entry?: WrittenEntry; entries?: WrittenEntry[] };
}

test("a record written by one process is read back, with provenance, by another process", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lelu-memory-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "nested", "memory.json");

  const written = runProcess("write", file);
  assert.ok(written.entry, "the writing process reported the record it created");
  assert.equal(existsSync(file), true, "the memory file exists on disk after the writer exits");

  const read = runProcess("read", file);
  const found = (read.entries ?? []).find((entry) => entry.id === written.entry?.id);
  assert.ok(found, "the second process sees the record the first one wrote");
  assert.equal(found.summary, "a zero-opacity layer is not drawn, so it is not selectable");
  assert.equal(found.provenance?.provider, "file", "provenance names the authority that stored it");
  assert.equal(found.provenance?.durable, true, "and says the record can be read back after a restart");
});

test("a write the filesystem refuses is reported as memory-only, not as durable memory", () => {
  const dir = mkdtempSync(join(tmpdir(), "lelu-memory-bad-"));
  const notAFile = join(dir, "this-is-a-directory");
  mkdirSync(notAFile);

  const { provider } = installHeadlessMemory(notAFile);
  const memory = EngineeringMemory.getInstance();
  const entry = memory.record({
    kind: "lesson",
    topic: "unwritable memory",
    summary: "this write cannot land",
    outcome: "neutral",
  });

  assert.equal(provider.durable(), false);
  assert.equal(provider.health().state, "degraded");
  assert.equal(entry.provenance?.durable, false, "the record itself says it is not durable");
  assert.equal(memory.getUnsaved().some((item) => item.id === entry.id), true, "and it is listed as unsaved");
  assert.equal(provider.readRaw(MEMORY_KEY), null, "a refused write leaves no readable value behind");

  rmSync(dir, { recursive: true, force: true });
});

test("a corrupt memory file reads as nothing and says so", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "lelu-memory-corrupt-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "memory.json");
  writeFileSync(file, "{ this is not json", "utf8");

  const { provider } = installHeadlessMemory(file);
  assert.equal(provider.read("anything"), null, "unparsable bytes are not data");
  assert.equal(provider.durable(), false);
  assert.equal(provider.health().state, "degraded");
  assert.match(provider.health().detail, /could not be read/);
});
