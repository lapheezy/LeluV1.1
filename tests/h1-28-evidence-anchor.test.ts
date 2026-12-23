/**
 * H1.28 — AN ANCHOR IS PROVEN, NOT REMEMBERED
 *
 * These tests are the contract the harness enforces before any byte is
 * edited: a location must be inside a file the harness really read, on a line
 * that exists, with the quoted text where it says it is. Fabricated, stale,
 * ambiguous and out-of-range anchors are refused by code, and the bounded
 * replacement task cannot be answered with a numbered listing or a diff.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  anchorHolds,
  applyReplacement,
  buildReplacementPrompt,
  findQuote,
  parseReplacement,
  resolveAnchor,
  resolveEvidenceAnchor,
  sourceLines,
  toAnchorRecord,
  type ReplacementTask,
  type SourceText,
  type VerifiedAnchor,
} from "../src/core/selfdev/EvidenceAnchor.ts";
import type { CandidateFile } from "../src/core/selfdev/VerifiedState.ts";

const digest = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16).padStart(8, "0")}${text.length.toString(16)}`;
};

const SOURCE: SourceText = {
  path: "src/a.ts",
  text: ["export function split(text: string): string[] {", "  return text.split(\"\\n\");", "}", "", "export const splitAgain = split;", ""].join("\n"),
};

const FILES: CandidateFile[] = [{ path: SOURCE.path, text: SOURCE.text }];

function anchorOf(overrides: Record<string, unknown> = {}): VerifiedAnchor {
  const resolved = resolveAnchor(
    { id: "A1", evidenceId: "E3", path: SOURCE.path, line: 2, quoted: "return text.split", ...overrides },
    SOURCE,
    digest,
  );
  assert.equal(resolved.ok, true, resolved.ok ? "" : JSON.stringify(resolved.refusal));
  return (resolved as { anchor: VerifiedAnchor }).anchor;
}

test("a real location resolves to a checked anchor with its provenance", () => {
  const anchor = anchorOf();
  assert.equal(anchor.path, "src/a.ts");
  assert.equal(anchor.line, 2);
  assert.equal(anchor.endLine, 2);
  assert.equal(anchor.text, '  return text.split("\\n");');
  assert.equal(anchor.evidenceId, "E3");
  assert.equal(anchor.fileDigest, digest(SOURCE.text));
  assert.equal(anchor.quoted, "return text.split");
  assert.deepEqual(toAnchorRecord(anchor), {
    id: "A1",
    evidenceId: "E3",
    path: "src/a.ts",
    line: 2,
    endLine: 2,
    fileDigest: digest(SOURCE.text),
  });
});

test("a span anchor covers every line it claims, and a span that runs past the file is refused", () => {
  const span = resolveAnchor({ id: "A2", evidenceId: "E4", path: SOURCE.path, line: 2, endLine: 3, quoted: "return text.split" }, SOURCE, digest);
  assert.equal(span.ok, true);
  const anchor = (span as { anchor: VerifiedAnchor }).anchor;
  assert.equal(anchor.endLine, 3);
  assert.equal(anchor.text, '  return text.split("\\n");\n}');

  const beyond = resolveAnchor({ evidenceId: "E4", path: SOURCE.path, line: 2, endLine: 9 }, SOURCE, digest);
  assert.equal((beyond as { refusal: { code: string } }).refusal.code, "out-of-range");
  const reversed = resolveAnchor({ evidenceId: "E4", path: SOURCE.path, line: 3, endLine: 2 }, SOURCE, digest);
  assert.equal((reversed as { refusal: { code: string } }).refusal.code, "out-of-range");

  const held = anchorHolds(anchor, SOURCE, digest);
  assert.deepEqual(held, { ok: true });
});

test("a quote that is nowhere in the file is FABRICATED", () => {
  const outcome = resolveAnchor({ evidenceId: "E1", path: SOURCE.path, line: 2, quoted: "return text.split('\\n').reverse()" }, SOURCE, digest);
  assert.equal(outcome.ok, false);
  assert.equal((outcome as { refusal: { code: string } }).refusal.code, "fabricated");
});

test("a quote that moved elsewhere in the file is STALE, not a fact", () => {
  const outcome = resolveAnchor({ evidenceId: "E1", path: SOURCE.path, line: 2, quoted: "export const splitAgain" }, SOURCE, digest);
  assert.equal(outcome.ok, false);
  const refusal = (outcome as { refusal: { code: string; detail: string } }).refusal;
  assert.equal(refusal.code, "stale");
  assert.match(refusal.detail, /it is now on line\(s\) 5/);
});

test("a line past the end of the file is OUT OF RANGE even though the file ends with a newline", () => {
  assert.deepEqual(sourceLines(SOURCE.text).length, 5, "a trailing newline does not create a sixth line");
  const outcome = resolveAnchor({ evidenceId: "E1", path: SOURCE.path, line: 6 }, SOURCE, digest);
  assert.equal(outcome.ok, false);
  assert.equal((outcome as { refusal: { code: string } }).refusal.code, "out-of-range");
  const zero = resolveAnchor({ evidenceId: "E1", path: SOURCE.path, line: 0 }, SOURCE, digest);
  assert.equal((zero as { refusal: { code: string } }).refusal.code, "out-of-range");
});

test("a quote that appears twice without a line is AMBIGUOUS; a nearby line disambiguates it", () => {
  const repeated: SourceText = { path: "src/b.ts", text: ["const v = compute(1).value;", "const w = compute(2).value;", "const x = compute(3).value;", ""].join("\n") };
  assert.deepEqual(findQuote(sourceLines(repeated.text), "compute("), [1, 2, 3]);
  const ambiguous = resolveAnchor({ evidenceId: "E1", path: repeated.path, quoted: "compute(" }, repeated, digest);
  assert.equal(ambiguous.ok, false);
  assert.equal((ambiguous as { refusal: { code: string } }).refusal.code, "ambiguous");

  const disambiguated = resolveAnchor({ evidenceId: "E1", path: repeated.path, quoted: "const w = compute", nearLine: 2 }, repeated, digest);
  assert.equal(disambiguated.ok, true);
  assert.equal((disambiguated as { anchor: VerifiedAnchor }).anchor.line, 2);

  const pair: SourceText = { path: "src/c.ts", text: ["const a = compute(1);", "const b = 2;", "const c = compute(3);", ""].join("\n") };
  const tied = resolveAnchor({ evidenceId: "E1", path: pair.path, quoted: "compute(", nearLine: 2 }, pair, digest);
  assert.equal(tied.ok, false, "an equidistant tie is still ambiguous");
  assert.equal((tied as { refusal: { code: string } }).refusal.code, "ambiguous");
});

test("an anchor for a file the harness did not read is refused", () => {
  const wrong = resolveAnchor({ evidenceId: "E1", path: "src/other.ts", line: 1 }, SOURCE, digest);
  assert.equal((wrong as { refusal: { code: string } }).refusal.code, "wrong-file");
  const unknown = resolveEvidenceAnchor("E1", "src/missing.ts:12 — something", [SOURCE], digest);
  assert.equal((unknown as { refusal: { code: string } }).refusal.code, "unknown-file");
});

test("a blank line names no code", () => {
  const outcome = resolveAnchor({ evidenceId: "E1", path: SOURCE.path, line: 4 }, SOURCE, digest);
  assert.equal(outcome.ok, false);
  assert.equal((outcome as { refusal: { code: string } }).refusal.code, "malformed");
});

test("an evidence line with a real <path>:<line> location resolves through the harness", () => {
  const resolved = resolveEvidenceAnchor("E3", "src/a.ts:2:  return text.split(\"\\n\");", [SOURCE], digest, { id: "A7", quote: "text.split" });
  assert.equal(resolved.ok, true);
  const anchor = (resolved as { anchor: VerifiedAnchor }).anchor;
  assert.equal(anchor.id, "A7");
  assert.equal(anchor.line, 2);
  assert.equal(anchor.evidenceId, "E3");

  const malformed = resolveEvidenceAnchor("E4", "a probe failed with exit 1", [SOURCE], digest);
  assert.equal((malformed as { refusal: { code: string } }).refusal.code, "malformed");
});

test("an anchor stops holding when the file changes underneath it", () => {
  const anchor = anchorOf();
  assert.deepEqual(anchorHolds(anchor, SOURCE, digest), { ok: true });
  const edited: SourceText = { ...SOURCE, text: `${SOURCE.text}\n// a later edit\n` };
  const held = anchorHolds(anchor, edited, digest);
  assert.equal(held.ok, false);
  assert.equal((held as { refusal: { code: string } }).refusal.code, "stale");
});

function task(anchor: VerifiedAnchor): ReplacementTask {
  return {
    anchor,
    source: SOURCE,
    instruction: "A trailing newline is not an added line.",
    acceptance: 'lineChangeCounts("a\\nb", "a\\nb\\n") is {0,0}.',
  };
}

test("the bounded replacement prompt carries only verified context and never asks for a path or line", () => {
  const prompt = buildReplacementPrompt(task(anchorOf()));
  assert.match(prompt, /THE EXACT LINES TO REPLACE \(2\.\.2 of 5, marked >>>\)/);
  assert.match(prompt, />>>\s+2 \| {3}return text\.split/);
  assert.match(prompt, /Do not write line numbers, a diff, a patch header or markdown fences/);
  assert.equal(prompt.split("\n\n\n").length - 1, 0, "the bounded task has no triple blank runs");
  assert.ok(!prompt.includes("REAL PROJECT PATHS"), "the replacement task is not a discovery prompt");
});

test("a numbered listing, a diff and an empty reply are refused as malformed", () => {
  const anchor = anchorOf();
  const listing = ["   1 | export function split", "   2 |   return text.split", "   3 | }"].join("\n");
  const listed = parseReplacement(listing, task(anchor));
  assert.equal(listed.ok, false);
  assert.match((listed as { refusal: { detail: string } }).refusal.detail, /numbered listing/);

  const diff = parseReplacement("@@ -2,1 +2,3 @@\n-  return text.split(\"\\n\");\n+  return [];", task(anchor));
  assert.equal(diff.ok, false);
  assert.match((diff as { refusal: { detail: string } }).refusal.detail, /diff or patch header/);

  const empty = parseReplacement("   \n ", task(anchor));
  assert.equal(empty.ok, false);

  const truncated = parseReplacement('  const lines = text.split("\\n");\n… [truncated 40 lines]', task(anchor));
  assert.equal(truncated.ok, false);
});

test("a fenced or JSON-wrapped replacement is unwrapped, and plain code is accepted with one final newline", () => {
  const anchor = anchorOf();
  const fenced = parseReplacement('```ts\n  const lines = text.split("\\n");\n  return lines;\n```', task(anchor));
  assert.equal(fenced.ok, true);
  assert.equal((fenced as { replacement: { text: string } }).replacement.text, '  const lines = text.split("\\n");\n  return lines;\n');

  const wrapped = parseReplacement(JSON.stringify({ text: '  const lines = text.split("\\n");\n  return lines;' }), task(anchor));
  assert.equal(wrapped.ok, true);
  assert.match((wrapped as { replacement: { text: string } }).replacement.text, /return lines/);

  const overBound = parseReplacement("x".repeat(5_000), task(anchor));
  assert.equal(overBound.ok, false);
});

test("applying a replacement touches exactly the anchored span and refuses a stale anchor", () => {
  const anchor = anchorOf();
  const parsed = parseReplacement('  if (text.length === 0) return [];\n  return text.split("\\n");', task(anchor));
  const replacement = (parsed as { replacement: { text: string } }).replacement;
  const applied = applyReplacement(FILES, anchor, replacement, digest);
  assert.equal(applied.ok, true);
  const next = (applied as { files: CandidateFile[] }).files[0].text;
  assert.equal(
    next,
    ['export function split(text: string): string[] {', '  if (text.length === 0) return [];', '  return text.split("\\n");', "}", "", "export const splitAgain = split;", ""].join("\n"),
  );

  const moved: CandidateFile[] = [{ path: SOURCE.path, text: `${SOURCE.text}// later\n` }];
  const refused = applyReplacement(moved, anchor, replacement, digest);
  assert.equal(refused.ok, false);
  assert.equal((refused as { refusal: { code: string } }).refusal.code, "stale");
  assert.equal(moved[0].text, `${SOURCE.text}// later\n`, "a refused replacement writes nothing");
});

test("a replacement that reproduces the anchored line unchanged changes nothing", () => {
  const anchor = anchorOf();
  const same = parseReplacement('  return text.split("\\n");', task(anchor));
  const applied = applyReplacement(FILES, anchor, (same as { replacement: { text: string } }).replacement, digest);
  assert.equal(applied.ok, false);
  assert.match((applied as { refusal: { detail: string } }).refusal.detail, /changes nothing/);
});
