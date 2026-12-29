/**
 * ==========================================================
 * H1.29 — LEARNING THROUGH FAILURE (CONTROLLED EXPERIMENT)
 *
 * H1.28 proved the protection works and measured a boundary:
 * the local 3B model could select a measured defect, explain
 * it, and write compiling replacements, but none of its three
 * revisions satisfied the probe.
 *
 * H1.28 could not say WHY. A failed revision is one event; a
 * failed revision followed by a grounded diagnosis and a
 * CHANGED approach is a different one, and so is a model that
 * keeps restating the same wrong idea. This harness measures
 * the difference instead of assuming it:
 *
 *   per attempt   the replacement verbatim, whether it differs
 *                 from the previous attempt, its approach
 *                 signature, the failing assertions the probe
 *                 actually reported, whether that is fewer than
 *                 before, and the diagnosis with the real quote
 *                 it is grounded in
 *   control       the correct fix, applied by the harness in a
 *                 disposable copy, must pass the SAME probe and
 *                 typecheck. It proves the probe is satisfiable
 *                 and the toolchain runs — and it is explicitly
 *                 NOT counted as her achievement
 *
 * That is what separates "the model cannot" from "the harness,
 * the context or the execution is broken". Both outcomes are
 * recorded; nothing is promoted unless the complete checks pass
 * twice, under two run ids, through H1.28's verified state.
 *
 *   tsx scripts/h1-29/learning.ts measure
 *   tsx scripts/h1-29/learning.ts run --label h129a
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
import { createReasoningRouter, validateStructured } from "../../src/core/engineering/ReasoningRouter.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime", "h1-29");
const EVIDENCE_ROOT = path.join(ROOT, "docs/missions/h1-29/learning");
const LOCAL_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const REQUIRED_CHECKS = ["typecheck", "tests"] as const;
const MAX_REPLACEMENT_ATTEMPTS = 2;
/** Four uses of the same help: three retries after a grounded diagnosis. */
const MAX_REVISIONS = 4;

function arg(name: string, fallback = ""): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const MODE = (process.argv[2] ?? "measure").trim();
/**
 * ARM B: a refused replacement is a failed attempt too.
 *
 * h129b answered every revision with the anchored lines unchanged, so no check
 * ever ran and the repair loop — explain the failure, correct the objective,
 * try again — was never exercised. This flag routes the refusal through the
 * same grounded diagnosis, with the refusal text as the only thing a cause may
 * be quoted from. Without it, a refusal ends a revision silently.
 */
const DIAGNOSE_REFUSALS = process.argv.includes("--diagnose-refusals");

/**
 * Token usage the local backend actually reported.
 *
 * The router's ledger records calls and durations but not usage, and the
 * diagnosis stage runs inside the cycle where its replies are not returned
 * here — so this counts the calls this file sees and says so in the record.
 */
const usageTotals = { promptTokens: 0, completionTokens: 0, reported: false, countedCalls: 0 };
function noteUsage(usage?: { promptTokens?: number | null; completionTokens?: number | null } | null): void {
  usageTotals.countedCalls += 1;
  if (!usage) return;
  usageTotals.promptTokens += usage.promptTokens ?? 0;
  usageTotals.completionTokens += usage.completionTokens ?? 0;
  usageTotals.reported = true;
}
const LABEL = arg("label", "h129a").trim();
const LABEL_SAFE = LABEL.replace(/[^A-Za-z0-9_-]/g, "-");

function writeEvidence(name: string, payload: unknown): string {
  mkdirSync(EVIDENCE_ROOT, { recursive: true });
  const file = path.join(EVIDENCE_ROOT, name);
  writeFileSync(file, JSON.stringify(payload, null, 1), "utf8");
  return path.relative(ROOT, file);
}

const router = createReasoningRouter({
  order: ["local"],
  allowCloud: false,
  localModel: LOCAL_MODEL,
  localTimeoutMs: Number(process.env.H1_29_LOCAL_TIMEOUT_MS ?? 900_000),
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
  probe: string;
  /** The harness's own correct answer. Used ONLY for the control arm. */
  controlFix: string;
  namedTests: string[];
}

function head(): string {
  return String(execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" })).trim();
}

/**
 * THE TWO MEASURED CANDIDATES.
 *
 * Both are pure string functions with a deterministic invariant and a real
 * consequence when they are wrong. Neither was chosen by a model, and both
 * probes fail at this revision — `measure` writes that measurement, and a
 * probe that passed is dropped instead of offered.
 */
const PROBES: ProbeSpec[] = [
  {
    id: "A2",
    title: "cutOff() calls a complete reply truncated when a string holds a brace",
    defect:
      "src/core/selfdev/IndependentEngineeringCycle.ts: cutOff() counts every '{' and '}' in the raw reply, including braces inside JSON strings, so a complete object whose text contains a brace is reported as cut off.",
    why:
      "A cut-off verdict re-plans with a smaller step budget and a different prompt, and the evidence trail then says the reply was truncated when it was not.",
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
      '  assert.equal(cutOff(\'{"text":"}"}\'), false);',
      '  assert.equal(cutOff(\'{"a":{"b":1}}\'), false);',
      '});',
      '',
      'test("a reply that really stopped early is still truncated", () => {',
      '  assert.equal(cutOff(\'{"a":\'), true);',
      '  assert.equal(cutOff(\'{"a":{"b":1}\'), true);',
      '});',
      '',
    ].join("\n"),
    controlFix: [
      "export function cutOff(text: string): boolean {",
      "  let depth = 0;",
      "  let inString = false;",
      "  let escaped = false;",
      "  for (const char of text) {",
      "    if (inString) {",
      "      if (escaped) {",
      "        escaped = false;",
      '      } else if (char === "\\\\") {',
      "        escaped = true;",
      '      } else if (char === \'"\') {',
      "        inString = false;",
      "      }",
      "      continue;",
      "    }",
      '    if (char === \'"\') {',
      "      inString = true;",
      '    } else if (char === "{") {',
      "      depth += 1;",
      '    } else if (char === "}") {',
      "      depth -= 1;",
      "    }",
      "  }",
      "  return depth > 0;",
      "}",
    ].join("\n"),
    namedTests: ["tests/h1-21-independent-cycle.test.ts"],
  },
  {
    id: "A3",
    title: "validateStructured() rejects JSON followed by prose containing a brace",
    defect:
      "src/core/engineering/ReasoningRouter.ts: validateStructured() slices from the first '{' to the LAST '}' in the reply, so a valid object followed by prose that contains a brace is cut into invalid JSON.",
    why:
      "The router records that verdict as 'structured output invalid' and moves to another rung, so a usable reply is thrown away and the ledger blames the model.",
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
    controlFix: [
      "export function validateStructured(text: string): { valid: boolean; error?: string } {",
      '  const body = text.replace(/```(?:json)?/gi, "").trim();',
      '  const start = body.indexOf("{");',
      '  if (start < 0) return { valid: false, error: "no JSON object found" };',
      "  let depth = 0;",
      "  let inString = false;",
      "  let escaped = false;",
      "  let end = -1;",
      "  for (let index = start; index < body.length; index += 1) {",
      "    const char = body[index];",
      "    if (inString) {",
      "      if (escaped) escaped = false;",
      '      else if (char === "\\\\") escaped = true;',
      '      else if (char === \'"\') inString = false;',
      "      continue;",
      "    }",
      '    if (char === \'"\') { inString = true; continue; }',
      '    if (char === "{") depth += 1;',
      '    else if (char === "}") {',
      "      depth -= 1;",
      "      if (depth === 0) { end = index; break; }",
      "    }",
      "  }",
      '  if (end <= start) return { valid: false, error: "no JSON object found" };',
      "  let parsed: unknown;",
      "  try {",
      "    parsed = JSON.parse(body.slice(start, end + 1));",
      "  } catch (error) {",
      "    return { valid: false, error: `JSON did not parse: ${error instanceof Error ? error.message : String(error)}` };",
      "  }",
      "  if (parsed === null || typeof parsed !== \"object\" || Array.isArray(parsed)) {",
      '    return { valid: false, error: "top-level JSON is not an object" };',
      "  }",
      "  return { valid: true };",
      "}",
    ].join("\n"),
    namedTests: ["tests/h1-24-reasoning-router.test.ts"],
  },
];

/* ---------------------------- measurement ---------------------------- */

interface Measurement {
  id: string;
  pass: boolean;
  detail: string;
}

async function measureInProcess(): Promise<Measurement[]> {
  const results: Measurement[] = [];
  for (const spec of PROBES) {
    try {
      if (spec.id === "A2") {
        const cases: Array<[string, boolean]> = [
          ['{"text":"a { b"}', false],
          ['{"text":"}"}', false],
          ['{"a":{"b":1}}', false],
          ['{"a":', true],
          ['{"a":{"b":1}', true],
        ];
        const bad = cases.filter(([text, expected]) => cutOff(text) !== expected);
        results.push({
          id: spec.id,
          pass: bad.length === 0,
          detail: bad.length === 0
            ? "braces inside strings are structural content only when real"
            : bad.map(([text, expected]) => `cutOff(${text}) = ${cutOff(text)}, expected ${expected}`).join("; "),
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
          detail: bad.length === 0
            ? "the first balanced object is accepted"
            : bad.map(([text, expected]) => `validateStructured(${text}).valid = ${validateStructured(text).valid}, expected ${expected}`).join("; "),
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
 * Same rule as H1.28: found by text, closed by counting, then validated by
 * `resolveAnchor` against the bytes — never chosen from memory.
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
  controlFix: string;
  namedTests: string[];
}

async function measure(): Promise<CandidateRecord[]> {
  const measurements = await measureInProcess();
  const candidates: CandidateRecord[] = [];
  const rejected: Array<{ id: string; measurement: Measurement }> = [];
  for (const spec of PROBES) {
    const measurement = measurements.find((entry) => entry.id === spec.id);
    if (!measurement || measurement.pass) {
      rejected.push({ id: spec.id, measurement: measurement ?? { id: spec.id, pass: true, detail: "not measured" } });
      continue;
    }
    const source: SourceText = { path: spec.path, text: readFileSync(path.join(ROOT, spec.path), "utf8") };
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
      controlFix: spec.controlFix,
      namedTests: spec.namedTests,
    });
  }
  writeEvidence("measurement.json", {
    at: new Date().toISOString(),
    head: head(),
    model: LOCAL_MODEL,
    measurements,
    candidates: candidates.map((candidate) => ({ ...candidate, controlFix: "(withheld from the model)" })),
    rejected,
    note: "A probe that passed is not a candidate; nothing here was chosen by a model.",
  });
  return candidates;
}

/* ----------------------------- selection ----------------------------- */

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
    ...candidates.map((candidate) =>
      [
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
    noteUsage(reply.usage);
    attempts.push({ attempt, ok: reply.ok, provider: reply.provider, model: reply.model, durationMs: reply.durationMs, chars: reply.text.length, usage: reply.usage ?? null, text: reply.text.slice(0, 4_000), error: reply.error ?? null });
    if (!reply.ok) {
      previous = reply.error ?? "the local model did not answer";
      continue;
    }
    const parsed = parseSelection(reply.text, candidates);
    if (parsed.ok) {
      writeEvidence("selection.json", { at: new Date().toISOString(), attempts, selection: parsed.selection, candidate: candidates.find((candidate) => candidate.id === parsed.selection.selected)?.id, router: router.ledger() });
      return parsed.selection;
    }
    previous = parsed.refusal;
  }
  writeEvidence("selection.json", { at: new Date().toISOString(), attempts, ok: false, refusal: previous, router: router.ledger() });
  throw new Error(`Her selection was refused twice: ${previous}`);
}

/* --------------------------- implementation --------------------------- */

interface Implementation {
  attempts: Array<Record<string, unknown>>;
  replies: Array<{ purpose: string; text: string }>;
  copy: WorkingCopy;
  /** Exactly what she wrote for the anchored span. */
  replacement: string;
}

async function implement(candidate: CandidateRecord, source: SourceText, files: CandidateFile[], revision: number, instruction: string): Promise<Implementation | { refused: string; attempts: Array<Record<string, unknown>> }> {
  const began = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] })
    .beginRevision({ label: `${LABEL}-${candidate.id}-r${revision}`, files, anchors: [toAnchorRecord(candidate.anchor)], evidence: [candidate.evidence.line] });
  if (!began.ok) throw new Error(`The revision could not start from protected content: ${began.refusal}`);
  const state = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  let copy = began.copy;

  const held = anchorHolds(candidate.anchor, source, sha256);
  if (!held.ok) throw new Error(`The anchor was stale before the model was asked: ${held.refusal.code} — ${held.refusal.detail}`);

  /**
   * The task statement is part of the contract, not charity.
   *
   * h129a's first reply was the anchored window echoed back verbatim, twice,
   * and `parseReplacement` refused it as a no-op — correctly. A model that is
   * never told the lines must change can spend a whole revision restating the
   * bug. Saying so is a context fix; it does not relax any evidence rule.
   */
  const stated = `${instruction}\n\nReturn only the replacement lines for the >>> span, with the change made. Returning them unchanged is refused as a no-op.`;
  const task = { anchor: candidate.anchor, source, instruction: stated, acceptance: candidate.acceptance };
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
    noteUsage(reply.usage);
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
      candidateId: candidate.id,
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
    return { attempts, replies, copy, replacement: parsed.replacement.text };
  }

  writeEvidence(`replacement-revision-${revision}.json`, { at: new Date().toISOString(), candidateId: candidate.id, revision, prompt, attempts, ok: false, refusal, router: router.ledger() });
  return { refused: refusal, attempts };
}

/* ------------------------------- checks ------------------------------- */

interface CheckRun {
  runId: string;
  workspace: { id: string; root: string };
  checks: Array<{ name: string; ok: boolean; detail?: string; output: string }>;
  ok: boolean;
  startedAt: number;
  finishedAt: number;
  output: string;
  failing: string[];
}

/** The assertions the probe actually reported, not the runner's bookkeeping. */
function extractFailing(output: string): string[] {
  const lines = output.split("\n");
  const found: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trimEnd();
    if (/^✖|not ok \d+/.test(line.trim())) {
      found.push(line.trim().slice(0, 240));
      const detail = lines.slice(index + 1, index + 6).map((entry) => entry.trim()).filter((entry) => /actual|expected|AssertionError|message/i.test(entry));
      for (const entry of detail.slice(0, 2)) found.push(`    ${entry.slice(0, 240)}`);
    }
  }
  return [...new Set(found)].slice(0, 12);
}

async function checkInCopy(files: readonly CandidateFile[], candidate: CandidateRecord, tag: string): Promise<CheckRun> {
  const runId = `${LABEL_SAFE}-${candidate.id}-${tag}`;
  const startedAt = Date.now();
  const factory = createIsolatedCopyFactory({ adapter: createNodeEngineerAdapter("node"), root: path.join(RUNTIME, "workspaces") });
  const copy = await factory.create(runId);
  for (const file of files) await copy.write(file.path, file.text);
  await copy.write("tests/h129-probe.ts", PROBES.find((probe) => probe.id === candidate.id)?.probe ?? 'import test from "node:test";');
  const tests = await copy.run("test-files", ["tests/h129-probe.ts", ...candidate.namedTests]);
  const typecheck = await copy.run("typecheck", []);
  const checks = [
    { name: "tests", ok: tests.ok, detail: `${tests.command} → exit ${tests.exitCode ?? "?"}`, output: tests.output.slice(-6_000) },
    { name: "typecheck", ok: typecheck.ok, detail: `${typecheck.command} → exit ${typecheck.exitCode ?? "?"}`, output: typecheck.output.slice(-3_000) },
  ];
  return {
    runId,
    workspace: { id: copy.id, root: copy.root },
    checks,
    ok: checks.every((check) => check.ok),
    startedAt,
    finishedAt: Date.now(),
    output: `tests: exit ${tests.exitCode ?? "?"}\n${tests.output.slice(-6_000)}\ntypecheck: exit ${typecheck.exitCode ?? "?"}\n${typecheck.output.slice(-2_000)}`,
    failing: extractFailing(tests.output),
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

/* --------------------- what changed between attempts --------------------- */

/** Features that name an approach, so a rewrite is not mistaken for a change. */
function approachOf(replacement: string): string[] {
  const features: string[] = [];
  if (/inString|in_string|insideString/.test(replacement)) features.push("string-state flag");
  if (/escaped|escape/.test(replacement)) features.push("escape handling");
  if (/JSON\.parse/.test(replacement)) features.push("JSON.parse");
  if (/\.match\(|replace\(|lastIndexOf|indexOf/.test(replacement)) features.push("string scanning by index/regex");
  if (/for\s*\(|while\s*\(/.test(replacement)) features.push("loop");
  if (/depth|balance|stack/.test(replacement)) features.push("depth counter");
  if (/slice\(|substring\(/.test(replacement)) features.push("slice");
  if (/filter\(|split\(/.test(replacement)) features.push("split/filter");
  return features.length > 0 ? features : ["no recognisable approach"];
}

/** Did the diagnosis quote something the failure actually contains? */
function groundedIn(quote: string, failure: string): { grounded: boolean; matched: string } {
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
  const needle = normalize(quote).replace(/^["“']|["”']$/g, "");
  if (needle.length < 8) return { grounded: false, matched: "" };
  const haystack = normalize(failure);
  if (haystack.includes(needle)) return { grounded: true, matched: needle.slice(0, 120) };
  // A long quote must match in pieces; a paraphrase must not match at all.
  const words = needle.split(" ").filter((word) => word.length > 3);
  const covered = words.filter((word) => haystack.includes(word)).length;
  const grounded = words.length >= 6 && covered / words.length >= 0.9;
  return { grounded, matched: grounded ? `${covered}/${words.length} words of the quote appear verbatim` : "" };
}

/* --------------------------------- run --------------------------------- */

interface AttemptRecord {
  revision: number;
  replacement: string;
  chars: number;
  changedFromPrevious: boolean | null;
  approach: string[];
  approachChanged: boolean | null;
  failing: string[];
  failingCount: number;
  compileFailed: boolean;
  improvedOnPrevious: boolean | null;
  testsOk: boolean;
  typecheckOk: boolean;
  passed: boolean;
  diagnosis?: {
    decision: string;
    cause: string;
    evidence: string;
    grounded: boolean;
    matched: string;
    revisedObjective?: string;
    /** False when the reply never became a usable diagnosis. */
    ok?: boolean;
    error?: string;
  };
  stopped?: string;
  refused?: string;
}

async function run(): Promise<void> {
  mkdirSync(EVIDENCE_ROOT, { recursive: true });
  mkdirSync(path.join(RUNTIME, "runs"), { recursive: true });
  const startedAt = Date.now();
  const candidates = await measure();
  process.stdout.write(`[h1.29:${LABEL}] measured ${candidates.length} candidate(s): ${candidates.map((candidate) => candidate.id).join(", ")}\n`);
  if (candidates.length === 0) throw new Error("No probe fails; there is nothing to learn from and nothing to fix.");

  const selection = await select(candidates);
  const candidate = candidates.find((entry) => entry.id === selection.selected) as CandidateRecord;
  process.stdout.write(`[h1.29:${LABEL}] she chose ${candidate.id}: ${candidate.title}\n  reason: ${selection.reason}\n  hypothesis: ${selection.hypothesis}\n`);

  const source: SourceText = { path: candidate.anchor.path, text: readFileSync(path.join(ROOT, candidate.anchor.path), "utf8") };
  const baseFiles: CandidateFile[] = [{ path: source.path, text: source.text }];
  const state = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  const cycle = new IndependentEngineeringCycle({ reason: router.reason, repairs: 2 });
  const step: PlanStep = {
    order: 1,
    goal: candidate.title,
    objective: `In ${source.path}, replace the measured span so that ${candidate.acceptance}`,
    target: source.path,
    verification: "tests/h129-probe.ts",
    done: candidate.acceptance,
  };

  let instruction = candidate.instruction;
  let accepted: Implementation | null = null;
  let acceptedRevision = 0;
  const attempts: AttemptRecord[] = [];
  let previousText = "";
  let previousApproach: string[] = [];
  let previousFailingCount: number | null = null;

  for (let revision = 1; revision <= MAX_REVISIONS; revision += 1) {
    const implementation = await implement(candidate, source, baseFiles, revision, instruction);
    if (!("replacement" in implementation)) {
      attempts.push({
        revision,
        replacement: "",
        chars: 0,
        changedFromPrevious: null,
        approach: [],
        approachChanged: null,
        failing: [],
        failingCount: 0,
        compileFailed: false,
        improvedOnPrevious: null,
        testsOk: false,
        typecheckOk: false,
        passed: false,
        refused: implementation.refused,
      });
      process.stdout.write(`[h1.29:${LABEL}] revision ${revision}: her reply was refused before any check ran — ${implementation.refused}\n`);
      instruction = `${candidate.instruction}\n\nYOUR PREVIOUS REPLY WAS REFUSED: ${implementation.refused}\nReturn the replacement lines with the change made; do not repeat the original lines.`;
      if (DIAGNOSE_REFUSALS) {
        const refusalDiagnosis = await cycle.diagnose(
          {
            step,
            attempt: revision,
            checks: [{ name: "replacement", ok: false, detail: "refused before any check ran", output: implementation.refused }],
            replyText: implementation.attempts.map((entry) => String(entry.text ?? "")).join("\n\n"),
            failure: `No check ran: the replacement was refused.\n${implementation.refused}\nThe anchored lines she was asked to change:\n${candidate.anchor.text}`,
          },
          [source.path],
          [],
        );
        const grounding =
          refusalDiagnosis.ok && refusalDiagnosis.result
            ? groundedIn((refusalDiagnosis.result.evidence ?? []).join(" "), `${implementation.refused}\n${candidate.anchor.text}`)
            : { grounded: false, matched: "" };
        writeEvidence(`diagnosis-refusal-${revision}.json`, {
          at: new Date().toISOString(),
          revision,
          refusal: implementation.refused,
          ok: refusalDiagnosis.ok,
          error: refusalDiagnosis.error,
          refusals: refusalDiagnosis.refusals,
          result: refusalDiagnosis.result,
          grounding,
          router: router.ledger(),
        });
        const record = attempts[attempts.length - 1];
        if (!refusalDiagnosis.ok || !refusalDiagnosis.result) {
          // A refused diagnosis is still a measured attempt: it is counted, and
          // the reason it was unusable is kept next to the reply.
          record.diagnosis = {
            decision: "refused",
            cause: "",
            evidence: "",
            grounded: false,
            matched: "",
            ok: false,
            error: refusalDiagnosis.error ?? "no result",
          };
        }
        if (refusalDiagnosis.ok && refusalDiagnosis.result) {
          record.diagnosis = {
            decision: refusalDiagnosis.result.decision,
            cause: refusalDiagnosis.result.cause,
            evidence: (refusalDiagnosis.result.evidence ?? []).join(" | "),
            grounded: grounding.grounded,
            matched: grounding.matched,
            revisedObjective: refusalDiagnosis.result.revisedObjective,
          };
          process.stdout.write(`[h1.29:${LABEL}] refusal diagnosis (${refusalDiagnosis.result.decision}, grounded=${grounding.grounded}): ${refusalDiagnosis.result.cause}\n`);
          instruction = [
            candidate.instruction,
            "",
            "Your previous reply was refused and no check ran:",
            implementation.refused,
            "",
            `Her diagnosis of that refusal: ${refusalDiagnosis.result.cause}`,
            refusalDiagnosis.result.revisedObjective ? `Corrected objective: ${refusalDiagnosis.result.revisedObjective}` : "",
            "Return ONE replacement for the >>> span with the change made.",
          ]
            .filter(Boolean)
            .join("\n");
          if (refusalDiagnosis.result.decision === "abandon") break;
        } else {
          process.stdout.write(`[h1.29:${LABEL}] her refusal diagnosis was refused: ${refusalDiagnosis.error ?? "no result"}\n`);
        }
      }
      continue;
    }
    const replacement = implementation.replacement;
    const check = await checkInCopy(implementation.copy.files, candidate, `r${revision}`);
    writeEvidence(`checks-revision-${revision}.json`, { at: new Date().toISOString(), revision, check, router: router.ledger() });

    const approach = approachOf(replacement);
    const failingCount = check.failing.filter((line) => /^✖/.test(line)).length;
    const compileFailed = /error TS\d+/.test(check.output);
    const record: AttemptRecord = {
      revision,
      replacement,
      chars: implementation.copy.files[0].text.length,
      changedFromPrevious: previousText ? replacement.trim() !== previousText.trim() : null,
      approach,
      approachChanged: previousApproach.length > 0 ? approach.join("|") !== previousApproach.join("|") : null,
      failing: check.failing,
      failingCount,
      compileFailed,
      // A compile failure that prevents the probe from running is not progress.
      improvedOnPrevious: previousFailingCount === null || compileFailed ? null : failingCount < previousFailingCount,
      testsOk: check.checks.find((entry) => entry.name === "tests")?.ok ?? false,
      typecheckOk: check.checks.find((entry) => entry.name === "typecheck")?.ok ?? false,
      passed: check.ok,
    };
    previousText = replacement;
    previousApproach = approach;
    previousFailingCount = compileFailed ? previousFailingCount : failingCount;

    process.stdout.write(
      `[h1.29:${LABEL}] revision ${revision}: tests=${record.testsOk} typecheck=${record.typecheckOk} failing=${record.failingCount}` +
        ` approach=${approach.join("+")} changed=${String(record.changedFromPrevious)} improved=${String(record.improvedOnPrevious)}\n`,
    );

    if (check.ok) {
      accepted = implementation;
      acceptedRevision = revision;
      attempts.push(record);
      break;
    }

    const diagnosis = await cycle.diagnose(
      {
        step,
        attempt: revision,
        checks: check.checks.map((entry) => ({ name: entry.name, ok: entry.ok, detail: entry.detail, output: entry.output })),
        replyText: implementation.replies.map((reply) => reply.text).join("\n\n"),
        failure: `The complete checks failed in ${check.runId}.\n${check.output}`,
      },
      [source.path, "tests/h129-probe.ts"],
      [],
    );
    const grounding = diagnosis.ok && diagnosis.result ? groundedIn((diagnosis.result.evidence ?? []).join(" "), check.output) : { grounded: false, matched: "" };
    writeEvidence(`diagnosis-revision-${revision}.json`, {
      at: new Date().toISOString(),
      revision,
      failure: check.output.slice(-4_000),
      ok: diagnosis.ok,
      error: diagnosis.error,
      refusals: diagnosis.refusals,
      result: diagnosis.result,
      grounding,
      router: router.ledger(),
    });

    if (!diagnosis.ok || !diagnosis.result) {
      record.stopped = `her diagnosis was refused: ${diagnosis.error}`;
      attempts.push(record);
      process.stdout.write(`[h1.29:${LABEL}] revision ${revision} failed and her diagnosis was refused: ${diagnosis.error}\n`);
      break;
    }
    record.diagnosis = {
      decision: diagnosis.result.decision,
      cause: diagnosis.result.cause,
      evidence: (diagnosis.result.evidence ?? []).join(" | "),
      grounded: grounding.grounded,
      matched: grounding.matched,
      revisedObjective: diagnosis.result.revisedObjective,
    };
    attempts.push(record);
    process.stdout.write(`[h1.29:${LABEL}] revision ${revision} failed; diagnosis (${diagnosis.result.decision}, grounded=${grounding.grounded}): ${diagnosis.result.cause}\n`);

    if (diagnosis.result.decision === "abandon") break;
    instruction = [
      candidate.instruction,
      "",
      "A previous attempt at this exact span failed its checks. The probe reported:",
      record.failing.length > 0 ? record.failing.join("\n") : check.output.slice(-1_200),
      "Do not return the current lines unchanged; that is refused as a no-op.",
      "",
      `Her diagnosis of that failure: ${diagnosis.result.cause}`,
      diagnosis.result.revisedObjective ? `Corrected objective: ${diagnosis.result.revisedObjective}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  /* ------------------------------ control ------------------------------ */

  /**
   * THE CONTROL ARM.
   *
   * The same probe, the same copy factory, the same checks, with the
   * harness's own correct fix. If this passes, the probe is satisfiable and
   * the toolchain works; if it fails, the experiment measured a broken
   * instrument, not a model. Either way it is NOT her achievement.
   */
  const controlState = new VerifiedState({ vault: createFileVault({ root: path.join(RUNTIME, "vault") }), digest: sha256, requiredChecks: [...REQUIRED_CHECKS] });
  const controlReplacement = { text: candidate.controlFix };
  const controlApplied = applyReplacement(baseFiles, candidate.anchor, controlReplacement, sha256);
  let control: Record<string, unknown>;
  if (!controlApplied.ok) {
    control = { ok: false, reason: `the harness's own fix did not apply: ${controlApplied.refusal.code}`, countedAsLeluAchievement: false };
  } else {
    const before = await checkInCopy(baseFiles, candidate, "control-before");
    const after = await checkInCopy(controlApplied.files, candidate, "control-after");
    control = {
      ok: after.ok,
      by: "harness",
      countedAsLeluAchievement: false,
      note: "The correct fix was written by the harness, not the model. Its only job is to prove the probe is satisfiable and the checks run.",
      before: { runId: before.runId, testsOk: before.checks[0].ok, typecheckOk: before.checks[1].ok, failing: before.failing },
      after: { runId: after.runId, testsOk: after.checks[0].ok, typecheckOk: after.checks[1].ok, failing: after.failing },
      fix: candidate.controlFix,
      digest: controlState.digestOf(controlApplied.files),
    };
    writeEvidence("control.json", { at: new Date().toISOString(), ...control });
    process.stdout.write(`[h1.29:${LABEL}] control (harness fix, not hers): tests=${after.checks[0].ok} typecheck=${after.checks[1].ok}\n`);
  }

  /* ----------------------------- promotion ----------------------------- */

  let promotion: Record<string, unknown>;
  if (!accepted) {
    promotion = { ok: false, reason: `no revision passed the complete checks within ${MAX_REVISIONS}`, protected: state.lastKnownGood().candidate?.id ?? null };
    process.stdout.write(`[h1.29:${LABEL}] nothing promoted; the protected state was not touched.\n`);
  } else {
    const digest = state.digestOf(accepted.copy.files);
    const second = await checkInCopy(accepted.copy.files, candidate, `verify-r${acceptedRevision}`);
    if (!second.ok) {
      promotion = { ok: false, reason: "the independent check failed", run: second, protected: state.lastKnownGood().candidate?.id ?? null };
    } else {
      const verification = verificationFrom(second);
      verification.candidateDigest = digest;
      const promoted = state.promoteRevision(accepted.copy, verification);
      promotion = promoted.ok
        ? { ok: true, candidate: promoted.candidate, verification }
        : { ok: false, reason: promoted.refusal };
      writeEvidence("checks.json", { at: new Date().toISOString(), candidateId: candidate.id, digest, acceptedRevision, runs: [second], note: "A fresh copy under a different run id; not the run that wrote the change." });
    }
  }
  writeEvidence("promotion.json", { at: new Date().toISOString(), ...promotion });

  /* ------------------------------ verdict ------------------------------ */

  const groundedCount = attempts.filter((attempt) => attempt.diagnosis?.grounded).length;
  const diagnosedCount = attempts.filter((attempt) => attempt.diagnosis && attempt.diagnosis.ok !== false).length;
  const refusedDiagnoses = attempts.filter((attempt) => attempt.diagnosis?.ok === false).length;
  const changedCount = attempts.filter((attempt) => attempt.changedFromPrevious === true).length;
  const approachChanges = attempts.filter((attempt) => attempt.approachChanged === true).length;
  const improved = attempts.filter((attempt) => attempt.improvedOnPrevious === true).length;
  const controlOk = control.ok === true;

  const verdict = accepted
    ? "solved by the model: a revision passed the complete checks twice and was promoted"
    : controlOk
      ? "model limitation: the probe is satisfiable (the harness's own fix passes) and every check ran, but no revision the model wrote satisfied it"
      : "tooling or context failure: the harness's own correct fix did not pass the same checks, so the instrument — not the model — failed";

  const summary = {
    at: new Date().toISOString(),
    label: LABEL,
    head: head(),
    model: LOCAL_MODEL,
    provider: { order: ["local"], allowCloud: false, model: LOCAL_MODEL },
    task: { candidate: candidate.id, title: candidate.title, acceptance: candidate.acceptance, anchor: candidate.anchor, evidence: candidate.evidence },
    selection,
    attempts,
    metrics: {
      revisions: attempts.length,
      diagnoses: diagnosedCount,
      refusedDiagnoses,
      groundedDiagnoses: groundedCount,
      replacementsThatChanged: changedCount,
      approachChanges,
      attemptsThatImproved: improved,
      solved: Boolean(accepted),
      solvedRevision: accepted ? acceptedRevision : null,
      modelCalls: router.ledger().length,
      modelMs: router.ledger().reduce((total, entry) => total + (entry.durationMs ?? 0), 0),
      promptTokens: usageTotals.promptTokens,
      completionTokens: usageTotals.completionTokens,
      /** False means the backend reported no usage; calls and ms are still real. */
      tokensReported: usageTotals.reported,
      tokenCountedCalls: usageTotals.countedCalls,
    },
    control,
    promotion,
    verdict,
    totalMs: Date.now() - startedAt,
    router: router.ledger(),
  };
  writeEvidence("learning.json", summary);

  const lines = [
    `# H1.29 learning experiment — ${LABEL}`,
    `at: ${summary.at}`,
    `head: ${summary.head}`,
    `model: ${summary.model} (local only, allowCloud=false)`,
    `task: ${candidate.id} ${candidate.title}`,
    "",
    "| revision | changed? | approach changed? | diagnosis grounded? | failing assertions | improved? | tests | typecheck |",
    "|---|---|---|---|---|---|---|---|",
    ...attempts.map((attempt) =>
      `| ${attempt.revision} | ${attempt.refused ? "refused: echo" : String(attempt.changedFromPrevious)} | ${String(attempt.approachChanged)} | ${attempt.diagnosis ? (attempt.diagnosis.ok === false ? "refused" : String(attempt.diagnosis.grounded)) : "none"} | ${attempt.failingCount} | ${String(attempt.improvedOnPrevious)} | ${attempt.testsOk} | ${attempt.typecheckOk} |`),
    "",
    `control (harness, not hers): ${controlOk ? "passes the same probe and typecheck" : "FAILED — instrument, not model"}`,
    `promotion: ${JSON.stringify(promotion.ok === true ? { ok: true } : promotion.ok === false ? { ok: false, reason: promotion.reason } : promotion)}`,
    `verdict: ${verdict}`,
  ];
  writeFileSync(path.join(EVIDENCE_ROOT, "learning.log"), lines.join("\n") + "\n", "utf8");
  process.stdout.write(`[h1.29:${LABEL}] verdict: ${verdict}\n`);
  process.stdout.write(`[h1.29:${LABEL}] evidence: ${path.relative(ROOT, EVIDENCE_ROOT)}/\n`);
}

if (MODE === "run") {
  await run();
} else {
  // `measure` resolves the anchors too, so the record a reader checks has the
  // same verified spans a run would use — not a probe list without locations.
  const candidates = await measure();
  process.stdout.write(
    `${JSON.stringify(
      candidates.map((candidate) => ({ id: candidate.id, path: candidate.anchor.path, line: candidate.anchor.line, endLine: candidate.anchor.endLine, evidence: candidate.evidence.line })),
      null,
      1,
    )}\n`,
  );
}
