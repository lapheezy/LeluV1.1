/**
 * ==========================================================
 * H1.28 — ONE ANCHORED TASK, END TO END
 *
 * H1.27 ended with a precise measurement: the 3B local model
 * could not copy a file path and a line number out of evidence,
 * and every retry re-asked it to do exactly that. This harness
 * moves that job to the code that can do it — resolving the
 * evidence against real bytes — and leaves the model the two
 * decisions that are genuinely reasoning:
 *
 *   select      which of the harness-verified defects to fix, and why
 *   implement   the replacement code for ONE verified span
 *
 * Then, and only then:
 *
 *   verify      the complete checks, twice, in two fresh disposable
 *               copies, with different run ids
 *   promote     the immutable last-known-good candidate
 *   apply       the verified bytes into the real tree, atomically,
 *               with the existing applier and its stale-hash check
 *
 * Nothing in this file decides what is defective. The probes are
 * deterministic invariants over the real modules; a defect exists
 * only where a probe fails, and the anchor is resolved by the
 * harness from that measurement.
 *
 *   tsx scripts/h1-28/anchored.ts run    --label h28a
 *   tsx scripts/h1-28/anchored.ts apply  --label h28a
 *   tsx scripts/h1-28/anchored.ts status --label h28a
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import IndependentEngineeringCycle, { cutOff, extractJson, type PlanStep } from "../../src/core/selfdev/IndependentEngineeringCycle.ts";
import {
  anchorHolds,
  applyReplacement,
  buildReplacementPrompt,
  parseReplacement,
  resolveAnchor,
  sourceLines,
  toAnchorRecord,
  type SourceText,
  type VerifiedAnchor,
} from "../../src/core/selfdev/EvidenceAnchor.ts";
import VerifiedState, { type CandidateFile, type VerificationRecord, type WorkingCopy } from "../../src/core/selfdev/VerifiedState.ts";
import { createFileVault, sha256 } from "../../plugins/verifiedStateVault.ts";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { applyPersistedRun } from "../../plugins/engineeringApply.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import { lineChangeCounts } from "../../plugins/lineDiff.ts";
import { chooseLocalModel, validateStructured } from "../../src/core/engineering/ReasoningRouter.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime", "h1-28");
const EVIDENCE_ROOT = path.join(ROOT, "docs/missions/h1-28/evidence");
const LOCAL_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const REQUIRED_CHECKS = ["typecheck", "tests"] as const;
const MAX_REPLACEMENT_ATTEMPTS = 2;
/** Revisions of the same anchored span: the first try plus two grounded retries. */
const MAX_REVISIONS = 3;

function arg(name: string, fallback = ""): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const MODE = (process.argv[2] ?? "status").trim();
const LABEL = arg("label", "h28a").trim();
const LABEL_SAFE = LABEL.replace(/[^A-Za-z0-9_-]/g, "-");

function dirFor(label: string): string {
  return path.join(EVIDENCE_ROOT, label);
}

function writeEvidence(name: string, payload: unknown): string {
  mkdirSync(dirFor(LABEL), { recursive: true });
  const file = path.join(dirFor(LABEL), name);
  writeFileSync(file, JSON.stringify(payload, null, 1), "utf8");
  return path.relative(ROOT, file);
}

const router = createReasoningRouter({
  order: ["local"],
  allowCloud: false,
  localModel: LOCAL_MODEL,
  localTimeoutMs: Number(process.env.H1_28_LOCAL_TIMEOUT_MS ?? 900_000),
  cloudTimeoutMs: 60_000,
});

interface ProbeSpec {
  id: string;
  title: string;
  defect: string;
  why: string;
  path: string;
  symbol: string;
  acceptance: string;
  instruction: string;
  /** The invariant, as a test file that runs INSIDE a disposable copy. */
  probe: string;
}

/**
 * THE THREE MEASURED DEFECTS.
 *
 * Each one is a statement of intent from the module's own doc comment, turned
 * into an assertion over behaviour. A probe that passes is dropped: there is
 * no candidate without a failing measurement behind it.
 */
function head(): string {
  return String(execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" })).trim();
}

const PROBES: ProbeSpec[] = [
  {
    id: "A1",
    title: "A trailing newline is counted as an added line",
    defect:
      "plugins/lineDiff.ts: split() turns a trailing newline into a final empty element, so every diff of a newline-terminated file reports a phantom added line and unifiedPatch emits a phantom blank context line.",
    why:
      "Every applied change records addedLines/removedLines from this function. A phantom +1 on every file makes the record of what a change did wrong in the same way for every change, including the evidence a reviewer checks.",
    path: "plugins/lineDiff.ts",
    symbol: "split",
    acceptance: 'lineChangeCounts("a\\nb", "a\\nb\\n") is {0,0}, a blank line inside a file is still a line, and a one-line edit produces "@@ -1,3 +1,3 @@" for a 3-line file.',
    instruction: "A trailing newline ends the last line; it does not create an empty line. Drop only that artefact, and keep blank lines that are inside the file.",
    probe: [
      'import assert from "node:assert/strict";',
      'import test from "node:test";',
      'import { lineChangeCounts, unifiedPatch } from "../plugins/lineDiff.ts";',
      '',
      'test("a trailing newline is not a line", () => {',
      '  assert.deepEqual(lineChangeCounts("a\\nb", "a\\nb\\n"), { added: 0, removed: 0 });',
      '  assert.deepEqual(lineChangeCounts("a\\nb\\n", "a\\nb"), { added: 0, removed: 0 });',
      '  assert.deepEqual(lineChangeCounts("a", "a\\n"), { added: 0, removed: 0 });',
      '});',
      '',
      'test("blank lines inside the file are real lines", () => {',
      '  assert.deepEqual(lineChangeCounts("a\\n\\nb", "a\\n\\nb\\n"), { added: 0, removed: 0 });',
      '  assert.deepEqual(lineChangeCounts("a\\nb", "a\\n\\nb"), { added: 1, removed: 0 });',
      '  assert.deepEqual(lineChangeCounts("a\\n\\nb", "a\\nb"), { added: 0, removed: 1 });',
      '});',
      '',
      'test("the hunk header counts the lines that exist", () => {',
      '  const patch = unifiedPatch("f.ts", "a\\nb\\nc\\n", "a\\nB\\nc\\n");',
      '  assert.match(patch, /^@@ -1,3 \\+1,3 @@$/m);',
      '  assert.ok(!patch.includes("\\n \\n"), "no phantom blank context line");',
      '});',
      '',
    ].join("\n"),
  },
  {
    id: "A2",
    title: "cutOff() calls a complete reply truncated when a string holds a brace",
    defect:
      "src/core/selfdev/IndependentEngineeringCycle.ts: cutOff() counts every '{' and '}' in the raw reply, including braces inside JSON strings, so a complete object whose text contains a brace is reported as cut off.",
    why:
      "A cut-off verdict re-plans with a smaller step budget and a different prompt. A false one makes the model redo a plan that was complete, and the evidence trail then says the reply was truncated when it was not.",
    path: "src/core/selfdev/IndependentEngineeringCycle.ts",
    symbol: "cutOff",
    acceptance: 'cutOff(\'{"text":"a { b"}\') is false and cutOff(\'{"a":\') is true.',
    instruction: "Count braces only outside JSON string literals, honouring backslash escapes, so a brace inside a string neither opens nor closes the object.",
    probe: [
      'import assert from "node:assert/strict";',
      'import test from "node:test";',
      'import { cutOff } from "../src/core/selfdev/IndependentEngineeringCycle.ts";',
      '',
      'test("a brace inside a string does not make a reply truncated", () => {',
      '  assert.equal(cutOff(\'{"text":"a { b"}\'), false);',
      '  assert.equal(cutOff(\'{"text":"}\'"), false);',
      '  assert.equal(cutOff(\'{"a":{"b":1}}\'), false);',
      '});',
      '',
      'test("a reply that really stopped early is still truncated", () => {',
      '  assert.equal(cutOff(\'{"a":\'), true);',
      '  assert.equal(cutOff(\'{"a":{"b":1}\'), true);',
      '});',
      '',
    ].join("\n"),
  },
  {
    id: "A3",
    title: "validateStructured() rejects JSON followed by prose containing a brace",
    defect:
      "src/core/engineering/ReasoningRouter.ts: validateStructured() slices from the first '{' to the LAST '}' in the reply, so a valid object followed by prose that contains a brace is cut into invalid JSON.",
    why:
      "The router records that verdict as 'structured output invalid' and moves to another rung. A reply that was usable is thrown away, and the ledger blames the model for it.",
    path: "src/core/engineering/ReasoningRouter.ts",
    symbol: "validateStructured",
    acceptance: 'validateStructured(\'{"a":1} use {this}\') is valid, and an object that really never closes is still invalid.',
    instruction: "Find the end of the first balanced JSON object instead of the last '}' in the reply, so trailing prose cannot cut it.",
    probe: [
      'import assert from "node:assert/strict";',
      'import test from "node:test";',
      'import { validateStructured } from "../src/core/engineering/ReasoningRouter.ts";',
      '',
      'test("trailing prose with a brace does not invalidate a complete object", () => {',
      '  assert.equal(validateStructured(\'{"a":1} use {this}\').valid, true);',
      '  assert.equal(validateStructured(\'```json\\n{"a":{"b":1}}\\n``` followed by {prose}\').valid, true);',
      '});',
      '',
      'test("a reply that is not a closed object is still invalid", () => {',
      '  assert.equal(validateStructured(\'{"a":1\').valid, false);',
      '  assert.equal(validateStructured("no object here").valid, false);',
      '});',
      '',
    ].join("\n"),
  },
];

interface Measurement {
  id: string;
  pass: boolean;
  detail: string;
}

/** The probes, run in THIS process against the real modules. */
async function measureProbes(): Promise<Measurement[]> {
  const results: Measurement[] = [];
  for (const spec of PROBES) {
    try {
      if (spec.id === "A1") {
        const assertions: Array<[string, unknown, unknown]> = [
          ['lineChangeCounts("a\\nb", "a\\nb\\n")', lineChangeCounts("a\nb", "a\nb\n"), { added: 0, removed: 0 }],
          ['lineChangeCounts("a", "a\\n")', lineChangeCounts("a", "a\n"), { added: 0, removed: 0 }],
          ['lineChangeCounts("a\\nb", "a\\n\\nb")', lineChangeCounts("a\nb", "a\n\nb"), { added: 1, removed: 0 }],
        ];
        const patch = (await import("../../plugins/lineDiff.ts")).unifiedPatch("f.ts", "a\nb\nc\n", "a\nB\nc\n");
        const failing = assertions.filter(([, actual, expected]) => JSON.stringify(actual) !== JSON.stringify(expected));
        const header = /^@@ -1,3 \+1,3 @@$/m.test(patch);
        const phantom = patch.includes("\n \n");
        results.push({
          id: spec.id,
          pass: failing.length === 0 && header && !phantom,
          detail:
            failing.length > 0
              ? failing.map(([label, actual, expected]) => `${label} = ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`).join("; ")
              : !header
                ? `unifiedPatch header is not "-1,3 +1,3": ${patch.split("\n").find((line) => line.startsWith("@@")) ?? "(no hunk)"}`
                : phantom
                  ? "unifiedPatch contains a phantom blank context line"
                  : "every line-count invariant holds",
        });
      } else if (spec.id === "A2") {
        const cases: Array<[string, boolean]> = [
          ['{"text":"a { b"}', false],
          ['{"a":', true],
        ];
        const bad = cases.filter(([text, expected]) => cutOff(text) !== expected);
        results.push({
          id: spec.id,
          pass: bad.length === 0,
          detail: bad.length === 0 ? "cut off is decided by real structure" : bad.map(([text, expected]) => `cutOff(${text}) = ${cutOff(text)}, expected ${expected}`).join("; "),
        });
      } else {
        const cases: Array<[string, boolean]> = [
          ['{"a":1} use {this}', true],
          ['{"a":1', false],
        ];
        const bad = cases.filter(([text, expected]) => validateStructured(text).valid !== expected);
        results.push({
          id: spec.id,
          pass: bad.length === 0,
          detail: bad.length === 0 ? "the first balanced object is accepted" : bad.map(([text, expected]) => `validateStructured(${text}).valid = ${validateStructured(text).valid}, expected ${expected}`).join("; "),
        });
      }
    } catch (error) {
      results.push({ id: spec.id, pass: false, detail: `the probe could not run: ${error instanceof Error ? error.message : String(error)}` });
    }
  }
  return results;
}

/**
 * The span of a named top-level declaration, measured from the real file.
 *
 * H1.27's failure was an anchor chosen from memory. This is the opposite: the
 * declaration line is found by text, the closing brace by counting, and the
 * anchor is then validated by `resolveAnchor` against the bytes.
 */
function declarationSpan(text: string, symbol: string): { line: number; endLine: number } | null {
  const lines = sourceLines(text);
  const pattern = new RegExp(`^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|class|const|let|var|interface|type|enum)\\s+${symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
  const start = lines.findIndex((line) => pattern.test(line));
  if (start < 0) return null;
  const opening = lines[start];
  const column = opening.lastIndexOf("{");
  if (column < 0) return { line: start + 1, endLine: start + 1 };
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    const current = index === start ? opening.slice(column) : lines[index];
    for (const char of current) {
      if (char === "{") depth += 1;
      else if (char === "}") {
        depth -= 1;
        if (depth === 0) return { line: start + 1, endLine: index + 1 };
      }
    }
  }
  return null;
}

interface CandidateRecord {
  id: string;
  title: string;
  defect: string;
  why: string;
  instruction: string;
  acceptance: string;
  evidence: { id: string; line: string };
  anchor: VerifiedAnchor;
}

/** MEASURE: only a failing probe becomes a candidate. */
async function measure(): Promise<CandidateRecord[]> {
  const measurements = await measureProbes();
  const candidates: CandidateRecord[] = [];
  const rejected: Array<{ id: string; measurement: Measurement }> = [];
  for (const spec of PROBES) {
    const measurement = measurements.find((entry) => entry.id === spec.id);
    if (!measurement || measurement.pass) {
      rejected.push({ id: spec.id, measurement: measurement ?? { id: spec.id, pass: true, detail: "not measured" } });
      continue;
    }
    const absolute = path.join(ROOT, spec.path);
    const source: SourceText = { path: spec.path, text: readFileSync(absolute, "utf8") };
    const span = declarationSpan(source.text, spec.symbol);
    if (!span) throw new Error(`The measured defect ${spec.id} has no declaration to anchor on in ${spec.path}.`);
    const evidenceId = `E${candidates.length + 1}`;
    const resolved = resolveAnchor(
      { id: spec.id, evidenceId, path: spec.path, line: span.line, endLine: span.endLine, quoted: sourceLines(source.text)[span.line - 1] },
      source,
      sha256,
    );
    if (!resolved.ok) throw new Error(`The harness could not anchor ${spec.id}: ${resolved.refusal.code} — ${resolved.refusal.detail}`);
    candidates.push({
      id: spec.id,
      title: spec.title,
      defect: spec.defect,
      why: spec.why,
      instruction: spec.instruction,
      acceptance: spec.acceptance,
      evidence: { id: evidenceId, line: `${spec.path}:${span.line} — probe: ${measurement.detail}` },
      anchor: resolved.anchor,
    });
  }
  writeEvidence("measurement.json", {
    at: new Date().toISOString(),
    head: head(),
    measurements,
    candidates: candidates.map((candidate) => ({ ...candidate, anchor: { ...candidate.anchor } })),
    rejected,
    note: "A probe that passed is not a candidate; nothing here was chosen by a model.",
  });
  if (candidates.length < 2) throw new Error(`Only ${candidates.length} measured defect(s); a choice among fewer than two is not a choice.`);
  return candidates;
}

interface Selection {
  selected: string;
  reason: string;
  hypothesis: string;
}

function selectionPrompt(candidates: CandidateRecord[]): string {
  return [
    "YOU ARE CHOOSING WHAT TO FIX IN YOUR OWN REPOSITORY.",
    "Each candidate below failed a deterministic probe run by the harness against the real source. The location is already verified; do not restate it.",
    "",
    ...candidates.map((candidate) => [
      `[${candidate.id}] ${candidate.title}`,
      `    measured evidence (${candidate.evidence.id}): ${candidate.evidence.line}`,
      `    what is wrong: ${candidate.defect}`,
      `    why it matters: ${candidate.why}`,
      `    it is accepted when: ${candidate.acceptance}`,
    ].join("\n")),
    "",
    "TASK",
    "Choose the one to fix now. Say why it matters most right now, and state the change you expect to make as a hypothesis that could be wrong.",
    'Reply with ONE JSON object and nothing else: {"selected":"<one id from the list>","reason":"<>","hypothesis":"<>"}',
  ].join("\n");
}

function parseSelection(text: string, candidates: CandidateRecord[]): { ok: true; selection: Selection } | { ok: false; refusal: string } {
  const parsed = extractJson(text);
  if (!parsed) return { ok: false, refusal: "the reply contained no JSON object" };
  const selected = typeof parsed.selected === "string" ? parsed.selected.trim().toUpperCase() : "";
  if (!candidates.some((candidate) => candidate.id === selected)) {
    return { ok: false, refusal: `selected "${String(parsed.selected ?? "")}" is not one of ${candidates.map((candidate) => candidate.id).join(", ")}` };
  }
  const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";
  if (reason.length < 20) return { ok: false, refusal: "the reason is too short to say why this one is next" };
  const hypothesis = typeof parsed.hypothesis === "string" ? parsed.hypothesis.trim() : "";
  if (hypothesis.length < 10) return { ok: false, refusal: "no hypothesis was stated" };
  return { ok: true, selection: { selected, reason, hypothesis } };
}

async function select(candidates: CandidateRecord[]): Promise<Selection> {
  const prompt = selectionPrompt(candidates);
  const attempts: Array<Record<string, unknown>> = [];
  let previous = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const reply = await router.reason({
      system: "You are LÉLU. You choose what to repair in your own runtime, from evidence that was measured, not remembered. Answer with one JSON object.",
      prompt: attempt === 1 ? prompt : `${prompt}\n\nYOUR PREVIOUS REPLY COULD NOT BE USED: ${previous}\nReply with ONE JSON object and nothing else.`,
      maxTokens: 700,
      temperature: 0,
      expect: "json",
    });
    attempts.push({ attempt, ok: reply.ok, provider: reply.provider, model: reply.model, durationMs: reply.durationMs, chars: reply.text.length, text: reply.text.slice(0, 4_000), error: reply.error ?? null });
    if (!reply.ok) {
      previous = reply.error ?? "the local model did not answer";
      continue;
    }
    const parsed = parseSelection(reply.text, candidates);
    if (parsed.ok) {
      writeEvidence("selection.json", { at: new Date().toISOString(), attempts, selection: parsed.selection, candidate: candidates.find((candidate) => candidate.id === parsed.selection.selected), router: router.ledger() });
      return parsed.selection;
    }
    previous = parsed.refusal;
  }
  writeEvidence("selection.json", { at: new Date().toISOString(), attempts, ok: false, refusal: previous, router: router.ledger() });
  throw new Error(`Her selection was refused twice: ${previous}`);
}

interface Implementation {
  candidate: CandidateRecord;
  copy: WorkingCopy;
  attempts: Array<Record<string, unknown>>;
  replies: Array<{ purpose: string; text: string }>;
}

async function implement(candidate: CandidateRecord, source: SourceText, files: CandidateFile[], revision: number, instruction: string): Promise<Implementation> {
  const state = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  const begun = state.beginRevision({ label: `${LABEL}-${candidate.id}-r${revision}`, files, anchors: [toAnchorRecord(candidate.anchor)], evidence: [candidate.evidence.line] });
  if (!begun.ok) throw new Error(`The revision could not start from protected content: ${begun.refusal}`);
  let copy = begun.copy;

  const held = anchorHolds(candidate.anchor, source, sha256);
  if (!held.ok) throw new Error(`The anchor was stale before the model was asked: ${held.refusal.code} — ${held.refusal.detail}`);

  const task = { anchor: candidate.anchor, source, instruction, acceptance: candidate.acceptance };
  const prompt = buildReplacementPrompt(task);
  const attempts: Array<Record<string, unknown>> = [];
  const replies: Array<{ purpose: string; text: string }> = [];
  let refusal = "";

  for (let attempt = 1; attempt <= MAX_REPLACEMENT_ATTEMPTS; attempt += 1) {
    const reply = await router.reason({
      system: "You are LÉLU, repairing one verified span of your own TypeScript. Return only the replacement code.",
      prompt: attempt === 1 ? prompt : `${prompt}\n\nYOUR PREVIOUS REPLY COULD NOT BE USED: ${refusal}\nReturn only the replacement code, with the indentation you want kept.`,
      maxTokens: 900,
      temperature: 0,
    });
    attempts.push({
      attempt,
      ok: reply.ok,
      provider: reply.provider,
      model: reply.model,
      durationMs: reply.durationMs,
      chars: reply.text.length,
      usage: reply.usage ?? null,
      finishReason: reply.finishReason ?? null,
      truncated: reply.truncated ?? false,
      text: reply.text.slice(0, 4_000),
      error: reply.error ?? null,
    });
    if (!reply.ok) {
      refusal = reply.error ?? "the local model did not answer";
      continue;
    }
    replies.push({ purpose: `replacement-attempt-${attempt}`, text: reply.text });
    const parsed = parseReplacement(reply.text, task);
    if (!parsed.ok) {
      refusal = `${parsed.refusal.code}: ${parsed.refusal.detail}`;
      continue;
    }
    const applied = applyReplacement(copy.files, candidate.anchor, parsed.replacement, sha256);
    if (!applied.ok) {
      refusal = `${applied.refusal.code}: ${applied.refusal.detail}`;
      continue;
    }
    const revised = state.revise(copy, applied.files, `replacement attempt ${attempt}`);
    if (!revised.ok) {
      refusal = revised.refusal;
      continue;
    }
    copy = revised.copy;
    writeEvidence(`replacement-revision-${revision}.json`, {
      at: new Date().toISOString(),
      candidate,
      revision,
      prompt,
      attempts,
      acceptedAttempt: attempt,
      replacement: parsed.replacement.text,
      copyId: copy.id,
      copyDigest: state.digestOf(copy.files),
      anchors: copy.anchors,
      router: router.ledger(),
    });
    return { candidate, copy, attempts, replies };
  }

  writeEvidence(`replacement-revision-${revision}.json`, { at: new Date().toISOString(), candidate, revision, prompt, attempts, ok: false, refusal, router: router.ledger() });
  throw new Error(`Her replacement was refused ${MAX_REPLACEMENT_ATTEMPTS} times: ${refusal}`);
}

/**
 * The few lines of a check that say what failed.
 *
 * Dumping the whole TAP log into a 3B model's last prompt made it copy the
 * window instead of changing it. The assertion is the evidence; the runner's
 * bookkeeping is not, and the filter is deterministic.
 */
function failingEvidence(output: string): string {
  const lines = output
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => /✖|AssertionError|actual:|expected:|not ok|error TS\d+/.test(line))
    .slice(0, 10);
  return lines.length > 0 ? lines.join("\n").slice(0, 1_400) : output.slice(-1_200);
}

function namedTests(candidateId: string): string[] {
  const candidates = candidateId === "A1" ? ["tests/line-diff.test.ts"] : candidateId === "A2" ? ["tests/h1-21-independent-cycle.test.ts"] : ["tests/h1-24-reasoning-router.test.ts"];
  return candidates.filter((file) => existsSync(path.join(ROOT, file)));
}

interface CheckRun {
  runId: string;
  workspace: { id: string; root: string };
  checks: Array<{ name: string; ok: boolean; detail?: string; output: string }>;
  ok: boolean;
  startedAt: number;
  finishedAt: number;
  /** The failing text she is shown when she has to diagnose this run. */
  output: string;
}

/** The complete checks, in a fresh disposable copy of the real tree. */
async function checkInCopy(files: readonly CandidateFile[], candidate: CandidateRecord, tag: string): Promise<CheckRun> {
  const runId = `${LABEL_SAFE}-${candidate.id}-${tag}`;
  const startedAt = Date.now();
  const factory = createIsolatedCopyFactory({ adapter: createNodeEngineerAdapter("node"), root: path.join(RUNTIME, "workspaces") });
  const copy = await factory.create(runId);
  for (const file of files) await copy.write(file.path, file.text);
  await copy.write("tests/h28-probe.ts", PROBES.find((probe) => probe.id === candidate.id)?.probe ?? 'import test from "node:test";');
  const typecheck = await copy.run("typecheck", []);
  const tests = await copy.run("tests", ["tests/h28-probe.ts", ...namedTests(candidate.id)]);
  const checks = [
    { name: "typecheck", ok: typecheck.ok, detail: `${typecheck.command} → exit ${typecheck.exitCode ?? "?"}`, output: typecheck.output.slice(-3_000) },
    { name: "tests", ok: tests.ok, detail: `${tests.command} → exit ${tests.exitCode ?? "?"}`, output: tests.output.slice(-5_000) },
  ];
  return {
    runId,
    workspace: { id: copy.id, root: copy.root },
    checks,
    ok: checks.every((check) => check.ok),
    startedAt,
    finishedAt: Date.now(),
    output: `typecheck: exit ${typecheck.exitCode ?? "?"}\n${typecheck.output.slice(-2_000)}\ntests: exit ${tests.exitCode ?? "?"}\n${tests.output.slice(-5_000)}`,
  };
}

function verificationFrom(run: CheckRun): VerificationRecord {
  return {
    candidateDigest: "",
    runId: run.runId,
    requiredChecks: [...REQUIRED_CHECKS],
    checks: run.checks.map((check) => ({ ...check })),
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
  };
}

/** RUN: measure → select → implement → verify twice → promote. */
async function run(): Promise<void> {
  mkdirSync(dirFor(LABEL), { recursive: true });
  mkdirSync(path.join(RUNTIME, "runs"), { recursive: true });
  const candidates = await measure();
  process.stdout.write(`[h1.28:${LABEL}] measured ${candidates.length} defects: ${candidates.map((candidate) => candidate.id).join(", ")}\n`);

  const selection = await select(candidates);
  const candidate = candidates.find((entry) => entry.id === selection.selected) as CandidateRecord;
  process.stdout.write(`[h1.28:${LABEL}] she chose ${candidate.id}: ${candidate.title}\n  reason: ${selection.reason}\n  hypothesis: ${selection.hypothesis}\n`);

  const source: SourceText = { path: candidate.anchor.path, text: readFileSync(path.join(ROOT, candidate.anchor.path), "utf8") };
  const baseFiles: CandidateFile[] = [{ path: source.path, text: source.text }];
  const state = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  // Two repairs: the first answer plus two corrected ones. Still bounded.
  const cycle = new IndependentEngineeringCycle({ reason: router.reason, repairs: 2 });
  const step: PlanStep = {
    order: 1,
    goal: candidate.title,
    objective: `In ${source.path}, replace the measured span so that ${candidate.acceptance}`,
    target: source.path,
    verification: "tests/h28-probe.ts",
    done: candidate.acceptance,
  };

  let instruction = candidate.instruction;
  let accepted: Implementation | null = null;
  const revisions: Array<Record<string, unknown>> = [];

  for (let revision = 1; revision <= MAX_REVISIONS; revision += 1) {
    const implementation = await implement(candidate, source, baseFiles, revision, instruction);
    const digest = state.digestOf(implementation.copy.files);
    const check = await checkInCopy(implementation.copy.files, candidate, `r${revision}c1`);
    writeEvidence(`checks-revision-${revision}.json`, { at: new Date().toISOString(), revision, digest, check });
    process.stdout.write(`[h1.28:${LABEL}] revision ${revision}: ${check.checks.map((entry) => `${entry.name}=${entry.ok}`).join(" ")} (${implementation.copy.files[0].text.length} chars, digest ${digest.slice(0, 12)})\n`);
    const record: Record<string, unknown> = {
      revision,
      digest,
      copyId: implementation.copy.id,
      chars: implementation.copy.files[0].text.length,
      checks: check.checks.map((entry) => ({ name: entry.name, ok: entry.ok })),
      replacementAttempts: implementation.attempts.length,
    };
    revisions.push(record);
    if (check.ok) {
      accepted = implementation;
      break;
    }

    /**
     * A FAILED REVISION IS DIAGNOSED FROM THE REAL FAILURE, THEN RETRIED ONCE.
     *
     * Her first attempt at A1 (H1.28, h28a) dropped every blank line instead
     * of only the trailing artefact, and the probe caught it. The retry is not
     * another guess: she is given the failing assertion and has to name a cause
     * quoted from it before her corrected instruction is used.
     */
    const diagnosis = await cycle.diagnose(
      {
        step,
        attempt: revision,
        checks: check.checks.map((entry) => ({ name: entry.name, ok: entry.ok, detail: entry.detail, output: entry.output })),
        replyText: implementation.replies.map((reply) => reply.text).join("\n\n"),
        failure: `The complete checks failed in ${check.runId}.\n${check.output}`,
      },
      [source.path, "tests/h28-probe.ts"],
      [],
    );
    writeEvidence(`diagnosis-revision-${revision}.json`, {
      at: new Date().toISOString(),
      revision,
      failure: check.output.slice(-4_000),
      ok: diagnosis.ok,
      error: diagnosis.error,
      refusals: diagnosis.refusals,
      result: diagnosis.result,
      router: router.ledger(),
    });
    if (!diagnosis.ok || !diagnosis.result) {
      record.stopped = `her diagnosis was refused: ${diagnosis.error}`;
      process.stdout.write(`[h1.28:${LABEL}] revision ${revision} failed and her diagnosis was refused: ${diagnosis.error}\n`);
      break;
    }
    if (diagnosis.result.decision === "abandon") {
      record.stopped = `she abandoned the step: ${diagnosis.result.cause}`;
      process.stdout.write(`[h1.28:${LABEL}] she abandoned it: ${diagnosis.result.cause}\n`);
      break;
    }
    record.diagnosis = { decision: diagnosis.result.decision, cause: diagnosis.result.cause, evidence: diagnosis.result.evidence };
    process.stdout.write(`[h1.28:${LABEL}] revision ${revision} failed; her diagnosis (${diagnosis.result.decision}): ${diagnosis.result.cause}\n`);
    instruction = [
      candidate.instruction,
      "",
      "A previous attempt at this exact span failed its checks. The probe reported:",
      failingEvidence(check.output),
      "Do not return the current lines unchanged; that is refused as a no-op.",
      "",
      `Her diagnosis of that failure: ${diagnosis.result.cause}`,
      diagnosis.result.revisedObjective ? `Corrected objective: ${diagnosis.result.revisedObjective}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (!accepted) {
    writeEvidence("promotion.json", {
      at: new Date().toISOString(),
      ok: false,
      reason: `no revision passed the complete checks within ${MAX_REVISIONS}`,
      revisions,
      protected: state.lastKnownGood().candidate?.id ?? null,
    });
    throw new Error(`No revision passed the complete checks within ${MAX_REVISIONS}; the verified state was not touched.`);
  }

  const digest = state.digestOf(accepted.copy.files);
  const second = await checkInCopy(accepted.copy.files, candidate, `r${revisions.length}c2`);
  writeEvidence("checks.json", {
    at: new Date().toISOString(),
    candidateId: candidate.id,
    candidateDigest: digest,
    acceptedRevision: revisions.length,
    runs: [second],
    revisions,
    note: "A fresh disposable copy of the real tree, a different run id, the same bytes. It is not the run that wrote the change.",
  });
  process.stdout.write(`[h1.28:${LABEL}] independent check: ${second.checks.map((entry) => `${entry.name}=${entry.ok}`).join(" ")}\n`);
  if (!second.ok) {
    writeEvidence("promotion.json", { at: new Date().toISOString(), ok: false, reason: "the independent check failed", run: second, protected: state.lastKnownGood().candidate?.id ?? null });
    throw new Error(`The independent check failed in ${second.runId}; the verified state was not touched.`);
  }

  const verification = verificationFrom(second);
  verification.candidateDigest = digest;
  const promoted = state.promoteRevision(accepted.copy, verification);
  writeEvidence("accepted.json", {
    at: new Date().toISOString(),
    candidate,
    anchor: candidate.anchor,
    selection,
    revision: revisions.length,
    replacement: accepted.copy.files[0].text,
    copyId: accepted.copy.id,
    digest,
    workspace: second.workspace,
  });
  writeEvidence("promotion.json", {
    at: new Date().toISOString(),
    ok: promoted.ok,
    ...(promoted.ok ? { candidate: promoted.candidate } : { reason: promoted.refusal }),
    verification,
    selection,
    evidenceUsed: candidate.evidence,
    anchor: candidate.anchor,
    revisions,
  });
  if (!promoted.ok) throw new Error(`Promotion was refused: ${promoted.refusal}`);
  process.stdout.write(`[h1.28:${LABEL}] promoted ${promoted.candidate.id.slice(0, 12)} (parent ${promoted.candidate.parentId ?? "none"}, verified by ${verification.runId})\n`);
  process.stdout.write(`[h1.28:${LABEL}] next: apply --label ${LABEL}\n`);
}

/** APPLY: the promoted bytes go into the real tree through the existing applier. */
function apply(): void {
  const accepted = JSON.parse(readFileSync(path.join(dirFor(LABEL), "accepted.json"), "utf8")) as {
    candidate: CandidateRecord;
    digest: string;
    workspace: { id: string; root: string };
    replacement: string;
  };
  const checks = JSON.parse(readFileSync(path.join(dirFor(LABEL), "checks.json"), "utf8")) as { runs: CheckRun[] };
  const lastRun = checks.runs[checks.runs.length - 1];
  const runId = `${LABEL_SAFE}-apply`;
  const relative = accepted.candidate.anchor.path;
  const absolute = path.join(ROOT, relative);
  const original = readFileSync(absolute, "utf8");
  const verifiedCopyFile = path.join(accepted.workspace.root, relative);
  if (!existsSync(verifiedCopyFile)) throw new Error(`The verified copy ${accepted.workspace.root} no longer holds ${relative}; nothing can be applied from it.`);
  const next = readFileSync(verifiedCopyFile, "utf8");
  const counts = lineChangeCounts(original, next);
  writeFileSync(
    path.join(RUNTIME, "runs", `${runId}.json`),
    JSON.stringify(
      {
        runId,
        status: "awaiting-approval",
        filesChanged: [relative],
        diff: [{ path: relative, status: "modified", addedLines: counts.added, removedLines: counts.removed }],
        baseHashes: { [relative]: sha256(original) },
        workspace: lastRun.workspace,
        checks: lastRun.checks,
      },
      null,
      1,
    ),
    "utf8",
  );

  const principalStore = InternalEngineeringPrincipal.getInstance();
  const previous = principalStore.status();
  if (previous.installed) principalStore.revoke();
  const principal = principalStore.install({ issuedBy: "owner:h1-28-anchored-change", paths: ["src/", "tests/", "plugins/", "scripts/"] });
  const outcome = applyPersistedRun({ workspaceRoot: ROOT, persistRoot: RUNTIME, runId });
  writeEvidence("apply.json", {
    at: new Date().toISOString(),
    runId,
    relative,
    outcome,
    principal: { issuedBy: principal.issuedBy, scope: [...principal.scope.paths], previousInstalled: previous.installed },
    expectedDigest: accepted.digest,
    appliedDigest: existsSync(absolute) ? sha256(readFileSync(absolute, "utf8")) : null,
    nextChars: next.length,
  });
  process.stdout.write(`[h1.28:${LABEL}] apply ${runId}: ok=${outcome.ok} ${outcome.detail}\n`);
  if (!outcome.ok) process.exitCode = 1;
}

async function status(): Promise<void> {
  const state = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  const lkg = state.lastKnownGood();
  const measurements = await measureProbes();
  const payload = {
    at: new Date().toISOString(),
    label: LABEL,
    head: head(),
    lastKnownGood: lkg.candidate
      ? { id: lkg.candidate.id, label: lkg.candidate.label, parentId: lkg.candidate.parentId, verifiedByRunId: lkg.candidate.verifiedByRunId, files: lkg.candidate.files.map((file) => file.path), anchors: lkg.candidate.anchors ?? [] }
      : null,
    integrity: lkg.integrity,
    history: state.history(5),
    probes: measurements,
    note: "The probes are re-measured in a fresh process, so a change that landed is visible here.",
  };
  writeEvidence("status.json", payload);
  process.stdout.write(`${JSON.stringify(payload, null, 1)}\n`);
}

if (MODE === "measure") await measure();
else if (MODE === "run") await run();
else if (MODE === "apply") apply();
else await status();
