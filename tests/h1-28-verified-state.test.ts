/**
 * H1.28 — THE VERIFIED STATE CANNOT BE DESTROYED BY A BAD REVISION
 *
 * The rules under test are the ones that make a passing candidate a place
 * work can safely continue from: content-addressed immutable objects, a
 * pointer that only moves on a complete independent check, disposable
 * revisions, and a finite repair budget.
 *
 * Every failure-injection case asserts the same invariant at the end — the
 * last-known-good bytes and the pointer are exactly what they were before —
 * because "it reported an error" is not protection.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import VerifiedState, { type CandidateFile, type Vault, type VerificationRecord, type WorkingCopy } from "../src/core/selfdev/VerifiedState.ts";
import { createFileVault } from "../plugins/verifiedStateVault.ts";

/** Deterministic identity digest: the store's rules do not depend on it being sha256. */
const digest = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, "0")}${text.length.toString(16)}`;
};

class MemoryVault implements Vault {
  private readonly objects = new Map<string, string>();
  private pointerValue: string | null = null;

  put(key: string, payload: string): void {
    const existing = this.objects.get(key);
    if (existing !== undefined && existing !== payload) {
      throw new Error(`the store already holds different content at ${key}; refusing to replace proven state`);
    }
    this.objects.set(key, payload);
  }

  get(key: string): string | null {
    return this.objects.get(key) ?? null;
  }

  pointer(): string | null {
    return this.pointerValue;
  }

  setPointer(value: string): void {
    this.pointerValue = value;
  }

  /** Simulates a store changed underneath the pointer; the store must notice. */
  tamper(key: string, payload: string): void {
    this.objects.set(key, payload);
  }
}

const REQUIRED = ["typecheck", "tests"];

function store(vault = new MemoryVault()): { state: VerifiedState; vault: MemoryVault } {
  return { state: new VerifiedState({ vault, digest, requiredChecks: REQUIRED, now: () => 1_700_000_000_000 }), vault };
}

function verification(candidateDigest: string, runId: string, overrides: Partial<VerificationRecord> = {}): VerificationRecord {
  return {
    candidateDigest,
    runId,
    requiredChecks: [...REQUIRED],
    checks: [
      { name: "typecheck", ok: true },
      { name: "tests", ok: true },
    ],
    startedAt: 1,
    finishedAt: 2,
    ...overrides,
  };
}

const INITIAL: CandidateFile[] = [{ path: "src/a.ts", text: "export const a = 1;\n" }];

function firstPromotion(): { state: VerifiedState; vault: MemoryVault; copy: WorkingCopy; promoted: CandidateFile[] } {
  const { state, vault } = store();
  const begun = state.beginRevision({ label: "first", files: INITIAL });
  assert.equal(begun.ok, true);
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 2;\n" }]);
  assert.equal(revised.ok, true);
  const working = (revised as { copy: WorkingCopy }).copy;
  const promotedFiles = working.files.map((file) => ({ path: file.path, text: file.text }));
  const outcome = state.promoteRevision(working, verification(state.digestOf(promotedFiles), "verify-1"));
  assert.equal(outcome.ok, true);
  return { state, vault, copy: working, promoted: promotedFiles };
}

test("a valid first edit is promoted and becomes the last-known-good candidate", () => {
  const { state, copy, promoted } = firstPromotion();
  const lkg = state.lastKnownGood();
  assert.equal(lkg.integrity, null);
  assert.equal(lkg.candidate?.digest, state.digestOf(promoted));
  assert.equal(lkg.candidate?.parentId, null);
  assert.equal(lkg.candidate?.verifiedByRunId, "verify-1");
  assert.equal(lkg.candidate?.producedByRunId, copy.id);
  assert.equal(lkg.candidate?.files[0].text, "export const a = 2;\n");
});

test("a later speculative revision that fails its checks leaves the passing candidate byte-for-byte intact", () => {
  const { state, vault } = firstPromotion();
  const before = state.lastKnownGood().candidate;
  assert.ok(before);
  const pointerBefore = vault.pointer();

  const begun = state.beginRevision({ label: "speculative" });
  assert.equal(begun.ok, true);
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 3; // speculative\nexport const b = 4;\n" }]);
  assert.equal(revised.ok, true);
  const working = (revised as { copy: WorkingCopy }).copy;
  const files = working.files.map((file) => ({ path: file.path, text: file.text }));

  const refused = state.promoteRevision(
    working,
    verification(state.digestOf(files), "verify-2", { checks: [{ name: "typecheck", ok: false, detail: "TS2304: Cannot find name 'b'" }, { name: "tests", ok: true }] }),
  );
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /typecheck/);

  const after = state.lastKnownGood();
  assert.equal(after.integrity, null);
  assert.deepEqual(after.candidate, before, "the stored candidate is the same record it was before the failed revision");
  assert.equal(vault.pointer(), pointerBefore, "the pointer did not move");
  assert.equal(after.candidate?.files[0].text, "export const a = 2;\n");
});

test("a malformed edit is refused before it can reach the store", () => {
  const { state, vault } = firstPromotion();
  const before = state.lastKnownGood().candidate;
  const pointerBefore = vault.pointer();
  const begun = state.beginRevision({ label: "malformed" });
  const copy = (begun as { copy: WorkingCopy }).copy;

  const escaping = state.revise(copy, [{ path: "../../etc/passwd.ts", text: "x\n" }]);
  assert.equal(escaping.ok, false);
  assert.match((escaping as { refusal: string }).refusal, /escapes the project/);

  const outsideRoots = state.revise(copy, [{ path: "README.ts", text: "x\n" }]);
  assert.equal(outsideRoots.ok, false);
  assert.match((outsideRoots as { refusal: string }).refusal, /outside src/);

  const duplicate = state.revise(copy, [
    { path: "src/a.ts", text: "export const a = 9;\n" },
    { path: "src/a.ts", text: "export const a = 10;\n" },
  ]);
  assert.equal(duplicate.ok, false);
  assert.match((duplicate as { refusal: string }).refusal, /twice/);

  const noop = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 2;\n" }]);
  assert.equal(noop.ok, false);
  assert.match((noop as { refusal: string }).refusal, /unchanged/);

  assert.deepEqual(state.lastKnownGood().candidate, before);
  assert.equal(vault.pointer(), pointerBefore);
});

test("an edit with a nonexistent import fails its check and cannot be promoted", () => {
  const { state, vault } = firstPromotion();
  const before = state.lastKnownGood().candidate;
  const pointerBefore = vault.pointer();
  const begun = state.beginRevision({ label: "bad-import" });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [
    { path: "src/a.ts", text: 'import { missing } from "./does-not-exist.ts";\n\nexport const a = missing;\n' },
  ]);
  assert.equal(revised.ok, true);
  const working = (revised as { copy: WorkingCopy }).copy;
  const files = working.files.map((file) => ({ path: file.path, text: file.text }));

  const refused = state.promoteRevision(
    working,
    verification(state.digestOf(files), "verify-3", {
      checks: [
        { name: "typecheck", ok: false, detail: 'TS2307: Cannot find module "./does-not-exist.ts"' },
        { name: "tests", ok: false, detail: "not run: typecheck failed" },
      ],
    }),
  );
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /does not exist|typecheck/);

  assert.deepEqual(state.lastKnownGood().candidate, before);
  assert.equal(vault.pointer(), pointerBefore);
});

test("an exhausted repair budget stops the cycle without damaging verified work", () => {
  const { state, vault } = firstPromotion();
  const before = state.lastKnownGood().candidate;
  const pointerBefore = vault.pointer();
  const begun = state.beginRevision({ label: "exhausting", maxAttempts: 2 });
  assert.equal(begun.ok, true);
  let copy = (begun as { copy: WorkingCopy }).copy;

  for (const attempt of [1, 2]) {
    const revised = state.revise(copy, [{ path: "src/a.ts", text: `export const a = ${10 + attempt};\n` }]);
    assert.equal(revised.ok, true, `attempt ${attempt} must be allowed while the budget holds`);
    copy = (revised as { copy: WorkingCopy }).copy;
    const files = copy.files.map((file) => ({ path: file.path, text: file.text }));
    const refused = state.promoteRevision(copy, verification(state.digestOf(files), `verify-x${attempt}`, { checks: [{ name: "typecheck", ok: false, detail: `failure ${attempt}` }, { name: "tests", ok: true }] }));
    assert.equal(refused.ok, false);
    copy = state.recordFailure(copy, `check failure ${attempt}`);
  }

  assert.equal(state.isExhausted(copy), true);
  const further = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 99;\n" }]);
  assert.equal(further.ok, false);
  assert.match((further as { refusal: string }).refusal, /exhausted/);

  const promote = state.promoteRevision(copy, verification(state.digestOf(copy.files.map((file) => ({ path: file.path, text: file.text }))), "verify-final"));
  assert.equal(promote.ok, false);
  assert.match((promote as { refusal: string }).refusal, /exhausted|failed 2 attempt/);

  assert.deepEqual(state.lastKnownGood().candidate, before);
  assert.equal(vault.pointer(), pointerBefore);
});

test("a check that did not run against these bytes cannot promote them", () => {
  const { state } = firstPromotion();
  const before = state.lastKnownGood().candidate;
  const begun = state.beginRevision({ label: "wrong-bytes" });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 42;\n" }]);
  const working = (revised as { copy: WorkingCopy }).copy;

  const refused = state.promoteRevision(working, verification(digest("some other tree"), "verify-4"));
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /not against these bytes|different tree/);
  assert.deepEqual(state.lastKnownGood().candidate, before);
});

test("the run that produced a change cannot be the run that verifies it", () => {
  const { state } = firstPromotion();
  const begun = state.beginRevision({ label: "self-verified" });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 77;\n" }]);
  const working = (revised as { copy: WorkingCopy }).copy;
  const files = working.files.map((file) => ({ path: file.path, text: file.text }));
  const refused = state.promoteRevision(working, verification(state.digestOf(files), working.id));
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /cannot also be the run that verifies it/);
});

test("a partial check set is not a promotion", () => {
  const { state } = firstPromotion();
  const begun = state.beginRevision({ label: "partial" });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 5;\n" }]);
  const working = (revised as { copy: WorkingCopy }).copy;
  const files = working.files.map((file) => ({ path: file.path, text: file.text }));

  const refused = state.promoteRevision(working, verification(state.digestOf(files), "verify-5", { requiredChecks: ["typecheck"], checks: [{ name: "typecheck", ok: true }] }));
  assert.equal(refused.ok, false);
  assert.match((refused as { refusal: string }).refusal, /partial|requires/);
});

test("a store changed underneath the pointer is not returned as good state", () => {
  const { state, vault, promoted } = firstPromotion();
  const id = state.lastKnownGood().candidate?.id;
  assert.ok(id);
  const original = vault.get(`candidates/${id}.json`) as string;
  const record = JSON.parse(original) as { files: Array<{ path: string; text: string }> } & Record<string, unknown>;
  record.files[0].text = "export const a = 666;\n";
  vault.tamper(`candidates/${id}.json`, JSON.stringify(record));

  const lkg = state.lastKnownGood();
  assert.equal(lkg.candidate, null);
  assert.match(lkg.integrity ?? "", /no longer hashes to its own id/);
  const begun = state.beginRevision({ label: "after-tamper" });
  assert.equal(begun.ok, false);
  assert.match((begun as { refusal: string }).refusal, /unreadable/);
  assert.equal(promoted.length, 1);
});

test("promotion keeps the provenance chain", () => {
  const { state } = firstPromotion();
  const first = state.lastKnownGood().candidate;
  assert.ok(first);
  const begun = state.beginRevision({ label: "second", anchors: [{ id: "A1", evidenceId: "E1", path: "src/a.ts", line: 1, endLine: 1, fileDigest: digest(first.files[0].text) }] });
  const copy = (begun as { copy: WorkingCopy }).copy;
  const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 2;\nexport const b = 3;\n" }]);
  const working = (revised as { copy: WorkingCopy }).copy;
  const files = working.files.map((file) => ({ path: file.path, text: file.text }));
  const promoted = state.promote({ label: "second", files, producedByRunId: working.id, anchors: [...working.anchors], evidence: ["E1"] }, verification(state.digestOf(files), "verify-6"));
  assert.equal(promoted.ok, true);

  const lkg = state.lastKnownGood().candidate;
  assert.equal(lkg?.parentId, first.id);
  assert.equal(lkg?.anchors?.[0]?.evidenceId, "E1");
  assert.deepEqual(lkg?.evidence, ["E1"]);
  assert.deepEqual(
    state.history().map((entry) => entry.label),
    ["second", "first"],
  );
});

test("the file vault writes a candidate once, read-only, and refuses to replace it", () => {
  const root = mkdtempSync(path.join(tmpdir(), "h28-vault-"));
  try {
    const vault = createFileVault({ root });
    const state = new VerifiedState({ vault, digest, requiredChecks: REQUIRED });
    const begun = state.beginRevision({ label: "disk", files: INITIAL });
    const copy = (begun as { copy: WorkingCopy }).copy;
    const revised = state.revise(copy, [{ path: "src/a.ts", text: "export const a = 8;\n" }]);
    const working = (revised as { copy: WorkingCopy }).copy;
    const files = working.files.map((file) => ({ path: file.path, text: file.text }));
    const promoted = state.promoteRevision(working, verification(state.digestOf(files), "verify-disk"));
    assert.equal(promoted.ok, true);

    const id = state.lastKnownGood().candidate?.id as string;
    const file = path.join(root, "candidates", `${id}.json`);
    const mode = statSync(file).mode & 0o777;
    assert.equal(mode & 0o222, 0, "a stored candidate must not be writable");
    const bytes = readFileSync(file, "utf8");

    // The same bytes twice are idempotent; different bytes at the same key are refused.
    vault.put(`candidates/${id}.json`, bytes);
    assert.throws(() => vault.put(`candidates/${id}.json`, `${bytes} `), /refusing to replace proven state/);

    // A pointer written by another process is still read back by this one.
    const reopened = new VerifiedState({ vault: createFileVault({ root }), digest, requiredChecks: REQUIRED });
    assert.equal(reopened.lastKnownGood().candidate?.digest, state.digestOf(files));

    writeFileSync(path.join(root, "lkg.json"), "not json");
    assert.match(reopened.lastKnownGood().integrity ?? "", /not readable JSON/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
