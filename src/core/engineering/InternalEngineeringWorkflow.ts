/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING WORKFLOW
 *
 * The restricted loop H1.4 requires, running INSIDE LÉLU's own
 * runtime with no browser and no signed-in page:
 *
 *   1. receive an authorized objective
 *   2. inspect the repository (an isolated copy of the tracked source)
 *   3. reason about the relevant code
 *   4. produce a structured plan and a proposed patch
 *   5. apply it to the isolated copy
 *   6. run syntax, relevant tests and a typecheck IN THAT COPY
 *   7. read the failures
 *   8. revise the patch once, with the real failure output
 *   9. produce a reviewable diff
 *  10. request owner approval — and STOP
 *
 * WHY THIS IS A MODULE AND NOT A ROUTE
 *
 * The policy (what may be inspected, what may be checked, when the
 * loop stops) belongs in src/core, where it can be tested without a
 * server. The transport (HTTP, copy creation, process spawning) is
 * injected: `CopyFactory` and `ReasonFn`. That is also what keeps
 * this file free of Node APIs, so nothing here can be pulled into a
 * browser bundle by accident.
 *
 * WHAT IT CANNOT DO
 *
 * It has no apply path. It cannot approve itself, write to the real
 * project, commit, push or raise autonomy. Approval is a separate
 * endpoint that refuses this identity, and application stays on the
 * owner's authenticated L5 path. That is a structural property, not
 * a convention: there is no callback here that writes outside the
 * copy.
 * ==========================================================
 */

import type { ReasonFn, ReasonResult } from "./InternalEngineeringReasoner.ts";

export type AttributionActor =
  /** The model actually reasoning about the objective. */
  | "lelu-reasoning"
  /** LÉLU's runtime reading/writing inside the isolated copy. */
  | "lelu-tool-execution"
  /** A real command whose exit code decided the outcome. */
  | "automated-validation"
  /** An owner decision recorded on their authenticated session. */
  | "human-approval"
  /** Whoever built this pathway — recorded so it is never confused with LÉLU. */
  | "external-harness";

export interface AttributionEntry {
  at: number;
  actor: AttributionActor;
  action: string;
  detail: string;
  provider?: string;
  model?: string;
  durationMs?: number;
}

export interface CheckResult {
  ok: boolean;
  command: string;
  exitCode: number | null;
  output: string;
  durationMs: number;
}

export interface DiffEntry {
  path: string;
  status: "added" | "modified" | "deleted";
  addedLines: number;
  removedLines: number;
  patch: string;
}

/** One isolated working copy, owned by the runtime adapter. */
export interface IsolatedCopy {
  id: string;
  /** Absolute path, reported so the owner can inspect the copy. */
  root: string;
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  /** Project-relative files under a prefix (src, tests). */
  list(prefix: string): Promise<string[]>;
  run(operation: "syntax-files" | "test-files" | "typecheck" | "score-assertions", files: string[]): Promise<CheckResult>;
  diff(paths: string[]): Promise<DiffEntry[]>;
}

export interface CopyFactory {
  create(id: string): Promise<IsolatedCopy>;
}

export interface WorkflowDeps {
  copyFactory: CopyFactory;
  reason?: ReasonFn;
  now?: () => number;
  /** Bounded, and counted in the evidence. */
  maxRevisionPasses?: number;
  maxFiles?: number;
  /**
   * SHA-256 of a file's text, injected by the caller.
   *
   * This module stays free of Node APIs, so the digest function is a
   * dependency rather than an import. The same function is used by the applier
   * when it checks for stale targets, which is why it must be the real one.
   */
  hash?: (text: string) => string;
  /**
   * The hash of a real path as it was when the run STARTED, for a file the run
   * did not inspect before writing it.
   *
   * H1.21: a step rewrote a test file that already existed in the tree but was
   * not among the inspected files, so `hashBase` recorded `null` ("absent") and
   * the applier — correctly — refused to overwrite a file it could not prove was
   * unchanged. The refusal was safe but wrong about the tree. The caller now
   * supplies a start-of-run snapshot of the real paths, so the base is honest
   * for every target, not only the ones that were read.
   */
  baselineHash?: (path: string) => string | null;
  /**
   * A tap on the attribution record, for a live view of a running run.
   *
   * The record is written at the end, so a run gives no sign of progress while
   * it holds a lane for minutes. The harness passes this to write each entry as
   * it is recorded, and a page can show the run while it runs. It changes no
   * behaviour: the callback is optional and errors in it are ignored.
   */
  onAttribution?: (entry: AttributionEntry) => void;
}

/**
 * AN OBJECTIVE THAT ASKS ONLY FOR A TEST.
 *
 * The phrase decides only when the objective asks for no code work. Measured
 * 2026-12-14: an objective that asked to fix two helpers and to assert them in a
 * test was read as test-only, so the source calls were skipped and the run
 * stopped as `red-test` with no source edit at all.
 */
export function isTestOnlyObjective(objective: string): boolean {
  const asksForCode = /\b(?:fix|repair|correct|change|update|modify|implement|must print|must read|must return)\b/i.test(objective);
  return !asksForCode && /\b(?:failing test|write the test|add a test|write a test|test only)\b/i.test(objective);
}

export type WorkflowStatus = "awaiting-approval" | "failed" | "blocked" | "red-test";

/**
 * HOW LONG A GENERATION MAY TAKE, FROM THE RATE THIS MACHINE JUST MEASURED.
 *
 * H1.33 measured the cost of a fixed deadline: the 7B wrote at 1.01 tokens/s,
 * the implementation ask was 2,400 tokens, and the fixed 600 s bound aborted it
 * with ZERO tokens returned. A deadline that ignores the rate is a deadline that
 * decides the outcome. The bound is the ask divided by the measured rate, with
 * 1.8x for the prefill, plus a minute; it is clamped so a broken measurement
 * cannot hang the run or cut it short.
 */
export function generationDeadlineMs(maxTokens: number, tokensPerSecond?: number): number {
  if (!tokensPerSecond || !Number.isFinite(tokensPerSecond) || tokensPerSecond <= 0) return 600_000;
  const outputMs = (maxTokens / tokensPerSecond) * 1000 * 1.8;
  /*
   * THE FLOOR IS FOR THE PROMPT, NOT THE ANSWER.
   *
   * Measured in the boundary run: a 48-token range ask at a measured 1.55
   * tokens/s was bounded at the old 120 s floor and the lane aborted inside it
   * while it was still reading its prompt. A small ask still carries a long
   * prompt, and prefill is not output: the floor is 240 s, and a lane that
   * aborts anyway is asked once more with twice the bound.
   */
  return Math.max(240_000, Math.min(1_800_000, Math.ceil(outputMs) + 60_000));
}

/** A symbol the objective names, and where its declaration really is. */
export interface SymbolSite {
  symbol: string;
  path: string;
  lineFrom: number;
  lineTo: number;
}

/**
 * THE DECLARATION RANGE OF ONE SYMBOL, MEASURED IN THE FILE.
 *
 * Returns null when the symbol is not declared there. Used to put a symbol's
 * real file and line numbers in the prompt before the model is asked about it.
 */
export function declarationRange(content: string, symbol: string): { lineFrom: number; lineTo: number } | null {
  const lines = content.split("\n");
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const declaration = new RegExp(
    `^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function\\*?|class|interface|type|enum|const|let|var)\\s+${escaped}\\b`,
  );
  const at = lines.findIndex((line) => declaration.test(line));
  if (at < 0) return null;
  let balance = 0;
  let opened = false;
  for (let index = at; index < lines.length; index += 1) {
    for (const char of lines[index]) {
      if (char === "{") {
        balance += 1;
        opened = true;
      } else if (char === "}") {
        balance -= 1;
      }
    }
    if (opened && balance <= 0) return { lineFrom: at + 1, lineTo: index + 1 };
  }
  return { lineFrom: at + 1, lineTo: at + 1 };
}

/**
 * THE RANGE A LINE EDIT REPLACES, AND WHAT OF THE DECLARATION IT HOLDS.
 *
 * H1.33 measured this twice on one lobe: her fix text was right
 * (`${Math.floor(ms / 3_600_000)}h ${...}m`), she named lines 266-270 — the
 * signature, the body and the closing brace — and sent a body-only replacement.
 * The applied result deleted the signature, the test failed for a reason that
 * was not the fix, and the next reply was a whole-file create, refused.
 *
 * A range is now something she states (`holdsDeclaration`: "whole" or "body"),
 * and the statement is checked against the real file before anything is
 * written. The lines at her range are printed into the run record first, so the
 * refusal and the re-ask carry the file's own numbers, not a description of
 * them. Nothing is repaired for her: the pick is hers.
 */
export interface StatedRange {
  holdsDeclaration: "whole" | "body";
}

export type RangeVerdict =
  | { ok: true; printed: string; declaration: { symbol: string; lineFrom: number; lineTo: number } | null }
  | {
      ok: false;
      printed: string;
      finding: string;
      declaration: { symbol: string; lineFrom: number; lineTo: number } | null;
    };

/** Every declaration in a file, with its real range. */
export function declarationsIn(content: string): Array<{ symbol: string; lineFrom: number; lineTo: number }> {
  const lines = content.split("\n");
  const header = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum|const|let|var)\s+([A-Za-z_$][\w$]*)\b/;
  const found: Array<{ symbol: string; lineFrom: number; lineTo: number }> = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(header);
    if (!match) continue;
    let balance = 0;
    let opened = false;
    let end = index;
    /*
     * A LINE THAT ENDS IN A SEMICOLON IS THE WHOLE DECLARATION.
     *
     * Measured while writing the range judge: `export const other = 1;` has no
     * brace, so the scan ran on to the next function's closing brace and
     * claimed lines 1-5 — a range report that named the wrong symbol. A
     * declaration that closes on its own line ends there.
     */
    if (/;\s*$/.test(lines[index])) {
      found.push({ symbol: match[1], lineFrom: index + 1, lineTo: index + 1 });
      continue;
    }
    for (let scan = index; scan < lines.length; scan += 1) {
      for (const char of lines[scan]) {
        if (char === "{") {
          balance += 1;
          opened = true;
        } else if (char === "}") {
          balance -= 1;
        }
      }
      if (opened && balance <= 0) {
        end = scan;
        break;
      }
    }
    found.push({ symbol: match[1], lineFrom: index + 1, lineTo: end + 1 });
    if (end > index) index = end;
  }
  return found;
}

/** The real lines at a range, numbered as the file numbers them. */
/**
 * The same lines as text alone, with no `N| ` prefixes.
 *
 * A replacement is copied into the file, so the numbers must not be in the text
 * it is asked to write. Measured 2026-12-14 (`h1-33-loop-k6`): her replacement
 * carried the `276| ` prefixes into the source and it stopped parsing.
 */
export function plainRange(content: string, lineFrom: number, lineTo: number): string {
  const lines = content.split("\n");
  const start = Math.max(1, Math.min(lineFrom, lines.length));
  const end = Math.max(start, Math.min(lineTo, lines.length));
  return lines.slice(start - 1, end).join("\n");
}

export function printedRange(content: string, lineFrom: number, lineTo: number): string {
  const lines = content.split("\n");
  const from = Math.max(1, lineFrom);
  const to = Math.min(lines.length, lineTo);
  return lines
    .slice(from - 1, to)
    .map((text, index) => `${from + index}| ${text}`)
    .join("\n");
}

/**
 * HER RANGE AS TWO LINES OF TEXT, MEASURED TO NUMBERS BY THE RUN.
 *
 * Measured 2026-12-14 (`h1-33-loop-k5/k6/k7`): she found the right file and the
 * right declaration every time, and then got the arithmetic wrong — 133-265 for
 * a 13-line function, 266-273 called a body, 180-182 for a declaration that
 * starts elsewhere. Counting lines is not the engineering being tested, so the
 * range call asks for the first and last line quoted from the file, and this
 * function finds them.
 *
 * A quote that matches nowhere is refused, and so is one that matches more than
 * once: the refusal shows every place it matches, so she can say which one she
 * means. A leading `N| ` prefix is stripped first, because the file is printed
 * with its numbers and she may copy one.
 */
export function resolveQuotedLines(
  path: string,
  content: string,
  firstLine: unknown,
  lastLine: unknown,
): { ok: true; lineFrom: number; lineTo: number; note?: string } | { ok: false; finding: string } {
  const lines = content.split("\n");
  const clean = (quote: unknown): string =>
    String(quote ?? "")
      .replace(/^\s*\d+\|\s?/, "")
      .trimEnd();
  const find = (quote: string): { ok: true; at: number } | { ok: false; finding: string } => {
    if (quote.trim().length === 0) {
      return { ok: false, finding: `One of the lines you quoted is empty. Quote the first and last line of your range exactly as they read in ${path}.` };
    }
    const hits = lines.map((text, index) => (text.trimEnd() === quote ? index + 1 : 0)).filter((line) => line > 0);
    if (hits.length === 0) {
      return {
        ok: false,
        finding: `The line you quoted, \`${quote.trim().slice(0, 120)}\`, does not appear in ${path}. Quote it exactly as it reads in the file.`,
      };
    }
    if (hits.length > 1) {
      const copies = hits.map((line) => `${line}| ${lines[line - 1]}`).join("\n");
      return {
        ok: false,
        finding:
          `The line you quoted, \`${quote.trim().slice(0, 120)}\`, appears ${hits.length} times in ${path}, so the range is ambiguous. ` +
          `Quote a line that appears once, or say which of these copies you mean:\n${copies}`,
      };
    }
    return { ok: true, at: hits[0] };
  };
  const first = find(clean(firstLine));
  if (!first.ok) return first;
  /*
   * A LAST LINE THAT REPEATS IS MEASURED, NOT REFUSED.
   *
   * Measured 2026-12-14 (`h1-33-text-k9`): she quoted the right first line and
   * `}` as the last line, which appears 24 times in the file, and the ambiguity
   * refusal ended the run after three identical asks. A closing brace is the
   * last line of almost every declaration, so the run takes the first copy at or
   * after her first line and records that it did. The first line must still be
   * unique: that is where a wrong guess changes which declaration she means.
   */
  const lastQuote = clean(lastLine);
  const lastHits = lines.map((text, index) => (text.trimEnd() === lastQuote ? index + 1 : 0)).filter((line) => line > 0);
  if (lastHits.length > 1) {
    const after = lastHits.find((line) => line >= first.at);
    if (after === undefined) {
      return {
        ok: false,
        finding: `The line you quoted as the last line, \`${lastQuote.trim().slice(0, 120)}\`, appears ${lastHits.length} times in ${path} and never after your first line. Quote the last line of your range.`,
      };
    }
    return {
      ok: true,
      lineFrom: first.at,
      lineTo: after,
      note: `her last line appears ${lastHits.length} times; the run took the first copy at or after her first line, line ${after}`,
    };
  }
  const last = find(lastQuote);
  if (!last.ok) return last;
  if (last.at < first.at) {
    return {
      ok: false,
      finding: `Your last line appears before your first line in ${path}. Quote the first line of the range first, then its last line.`,
    };
  }
  return { ok: true, lineFrom: first.at, lineTo: last.at };
}

/**
 * The range call's answer, measured: her two quoted lines, or the numbers she gave.
 *
 * The record keeps both, so a run shows the lines she quoted and the numbers the
 * run measured them to.
 */
export function measureStatedRange(
  path: string,
  content: string,
  reply: { lineFrom?: unknown; lineTo?: unknown; firstLine?: unknown; lastLine?: unknown },
): { ok: true; lineFrom: number; lineTo: number; note?: string } | { ok: false; finding: string; action: string } {
  if (typeof reply.lineFrom === "number") {
    const lineFrom = Number(reply.lineFrom);
    const lineTo = Number(reply.lineTo ?? reply.lineFrom);
    return { ok: true, lineFrom, lineTo };
  }
  const resolved = resolveQuotedLines(path, content, reply.firstLine, reply.lastLine);
  if (!resolved.ok) {
    const ambiguous = /appears \d+ times/.test(resolved.finding);
    return { ok: false, finding: resolved.finding, action: ambiguous ? "range.ambiguous" : "range.unmatched" };
  }
  return resolved;
}

/**
 * PART 24 — THE FAILING ASSERTIONS, EACH WITH ITS OWN DECLARATION.
 *
 * Measured 2026-12-14 (`h1-33-keep-k11/k12/k13`): every repair was asked for the
 * declaration she picked in the first pass, so `relativeTime` was never in front
 * of her and could not be repaired at all. A repair is now per failing
 * assertion, and its range is the declaration that assertion calls.
 */
export type FailingAssertion = {
  message: string;
  actual: string;
  expected: string;
  at: string;
  atPath: string;
  atLine: number;
  lines: string;
};

/** Every `AssertionError` block in a test run, in the order it printed. */
export function failingAssertions(output: string): FailingAssertion[] {
  const all = output.split("\n").map((line) => line.trimEnd());
  const found: FailingAssertion[] = [];
  for (let index = 0; index < all.length; index += 1) {
    const head = all[index].match(/AssertionError \[ERR_ASSERTION\]:\s*(.*)$/);
    if (!head) continue;
    let actual = "";
    let expected = "";
    let at = "";
    let atPath = "";
    let atLine = 0;
    const block: string[] = [all[index].trim()];
    for (let next = index + 1; next < all.length && next < index + 16; next += 1) {
      const line = all[next].trim();
      if (/^actual:/.test(line)) {
        actual = line;
        block.push(line);
      } else if (/^expected:/.test(line)) {
        expected = line;
        block.push(line);
      } else if (/^operator:/.test(line)) {
        block.push(line);
      } else if (/^at .*:\d+:\d+/.test(line) && !at) {
        at = line;
        block.push(line);
        const where = line.match(/([^\s()]+\.(?:ts|tsx|js|mjs)):(\d+):\d+/);
        if (where) {
          atPath = where[1];
          atLine = Number(where[2]);
        }
      }
    }
    found.push({ message: head[1].trim(), actual, expected, at, atPath, atLine, lines: block.join("\n") });
  }
  return found;
}

/**
 * The declaration an assertion calls, found in the source files.
 *
 * The name comes from the test's own line first (the call the assertion is on),
 * then from the assertion message. The declaration is looked up by that name in
 * the source files, so the range is the one the assertion names — never the
 * first declaration of the file and never the range she stated in the first pass.
 */
export function assertionDeclaration(
  assertion: FailingAssertion,
  sources: Array<{ path: string; content: string }>,
  testFiles: Array<{ path: string; content: string }>,
): { path: string; symbol: string; lineFrom: number; lineTo: number } | null {
  const names: string[] = [];
  const test = testFiles.find((file) => assertion.atPath.endsWith(file.path) || file.path.endsWith(assertion.atPath));
  if (test && assertion.atLine > 0) {
    const line = test.content.split("\n")[assertion.atLine - 1] ?? "";
    for (const match of line.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)) names.push(match[1]);
  }
  for (const match of assertion.message.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)) names.push(match[1]);
  for (const match of assertion.message.matchAll(/\b([A-Za-z_$][\w$]{2,})\b/g)) names.push(match[1]);
  for (const name of names) {
    for (const source of sources) {
      const declaration = declarationsIn(source.content).find((entry) => entry.symbol === name);
      if (declaration) {
        return { path: source.path, symbol: declaration.symbol, lineFrom: declaration.lineFrom, lineTo: declaration.lineTo };
      }
    }
  }
  return null;
}


/**
 * PART 25 — THE ASSERTION LIST COMES FROM HER TEST FILE, AND EACH ASSERTION IS
 * SCORED ON ITS OWN.
 *
 * Measured 2026-12-15 (`h1-33-perassert-k1`, `-k2`): her test is a script of
 * top-level `assert.strictEqual` calls, so node stops at the first one that
 * throws and the output names only `formatDuration`. The `relativeTime`
 * assertion was never in the output, so it could not be repaired. The list is
 * now read from the test file she wrote, in file order, and every assertion is
 * run on its own against the file at her current state.
 */
export type TestFileAssertion = { line: number; text: string; message: string };

/** Every top-level `assert.*(…)` line of a test file, in file order. */
export function assertionsInTestFile(content: string): TestFileAssertion[] {
  const lines = content.split("\n");
  const found: TestFileAssertion[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    if (!/^assert\.(?:strictEqual|equal|notStrictEqual|deepStrictEqual|ok|match)\(/.test(raw)) continue;
    const text = raw.trim();
    const quoted = [...text.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g)].map((match) => match[1] ?? match[2] ?? "");
    const message = quoted.length > 0 ? quoted[quoted.length - 1] : text;
    found.push({ line: index + 1, text, message });
  }
  return found;
}

/**
 * The test file whose top-level asserts are the assertion list.
 *
 * Measured 2026-12-15 (`h1-33-eachassert-k1`): the relevant tests were
 * `tests/001-useIntegration.test.ts` and `tests/useIntegration.test.ts`; the
 * first has no top-level `assert.*` line, so reading only the first file found
 * nothing. The list comes from the first relevant file that has such lines.
 */
export function pickAssertionTest(
  live: Record<string, string>,
  testPaths: string[],
): { path: string; listed: TestFileAssertion[] } {
  for (const path of testPaths) {
    const listed = assertionsInTestFile(live[path] ?? "");
    if (listed.length > 0) return { path, listed };
  }
  return { path: "", listed: [] };
}

/** One assertion's own result: the line, the call, what it gives, what it expects. */
export type AssertionScore = { line: number; call: string; pass: boolean; actual: string; expected: string; message: string };

/** The scorer's reply: one JSON object with an `assertions` array. */
export function readAssertionScores(output: string): AssertionScore[] | null {
  for (const line of output.split("\n").reverse()) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{") || !trimmed.includes('"assertions"')) continue;
    try {
      const parsed = JSON.parse(trimmed) as { assertions?: unknown };
      if (!Array.isArray(parsed.assertions)) return null;
      return parsed.assertions
        .filter((entry): entry is Record<string, unknown> => typeof entry === "object" && entry !== null)
        .map((entry) => ({
          line: Number(entry.line ?? 0),
          call: String(entry.call ?? ""),
          pass: entry.pass === true,
          actual: String(entry.actual ?? ""),
          expected: String(entry.expected ?? ""),
          message: String(entry.message ?? ""),
        }));
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * The text of a replacement, without whitespace and without comments.
 *
 * A repeat of her own last text for those lines, apart from whitespace and
 * comments, is not a repair and is not counted as one.
 */
export function normalizeCodeText(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1")
    .replace(/\s+/g, "")
    .trim();
}

/**
 * PART 29 — THE EXACT INPUT AND THE EXPECTED VALUE OF AN ASSERTION.
 *
 * Read from its line: `assert.strictEqual(<input>, <expected>, "message")`.
 * Measured 2026-12-15 (`h1-33-refusekeeps-k1`, `-k2`): the ask carried the
 * assertion and what it gave, but not the exact input with the expected value
 * beside the range. Now it does, every time.
 */
export function assertionInputAndExpected(text: string): { input: string; expected: string } | null {
  const trimmed = text.trim().replace(/;+$/, "");
  const open = trimmed.indexOf("(");
  if (open < 0 || !trimmed.endsWith(")")) return null;
  const inside = trimmed.slice(open + 1, -1);
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let current = "";
  for (let index = 0; index < inside.length; index += 1) {
    const char = inside[index];
    if (quote) {
      current += char;
      if (char === "\\") {
        current += inside[index + 1] ?? "";
        index += 1;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    if (char === ")" || char === "]" || char === "}") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);
  if (parts.length < 2) return null;
  const input = parts[0].trim();
  const expected = parts[1].trim();
  if (!input || !expected) return null;
  return { input, expected };
}

/**
 * PART 30 — THE LINE THAT ACTUALLY RETURNS FOR THIS INPUT.
 *
 * Measured 2026-12-15 (`h1-33-branchorder-k1`, `-k2`): four runs in a row read
 * the whole function with line numbers and still added the new branch below
 * `if (ms < 60_000) return ...`. `firstReturnForInput` reads the function's
 * top-level `if (...) return ...` lines in source order and evaluates each
 * numeric condition against the assertion's plain-number input with a tiny
 * evaluator: `<`, `<=`, `>`, `>=`, `===`, `!==`, `&&`, `||`, parentheses, plain
 * numbers and the function's own parameter. Any other condition is not a
 * match. When no condition matches, or the input is not a plain number, it
 * reports nothing — never a guess.
 */

/** The plain number in the first argument of an assertion input, or null. */
export function plainNumberInput(input: string): number | null {
  const trimmed = input.trim();
  const open = trimmed.indexOf("(");
  if (open <= 0 || !trimmed.endsWith(")")) return null;
  const inside = trimmed.slice(open + 1, -1);
  let depth = 0;
  let quote = "";
  let first = "";
  for (let index = 0; index < inside.length; index += 1) {
    const char = inside[index];
    if (quote) {
      first += char;
      if (char === "\\") {
        first += inside[index + 1] ?? "";
        index += 1;
      } else if (char === quote) {
        quote = "";
      }
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      first += char;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    if (char === ")" || char === "]" || char === "}") depth -= 1;
    if (char === "," && depth === 0) break;
    first += char;
  }
  const value = first.trim();
  if (!/^-?\d[\d_]*(?:\.\d+)?$/.test(value)) return null;
  return Number(value.replace(/_/g, ""));
}

/** The function name an assertion input calls: `formatDuration(59950)` → `formatDuration`. */
export function inputFunctionName(input: string): string {
  const match = /^([A-Za-z_$][\w$]*)\s*\(/.exec(input.trim());
  return match ? match[1] : "";
}

/** Evaluate one numeric condition against the parameter value; null means not readable. */
function evaluateNumericCondition(condition: string, params: Record<string, number>): boolean | null {
  const tokens: string[] = [];
  let index = 0;
  while (index < condition.length) {
    const rest = condition.slice(index);
    if (/^\s/.test(rest)) {
      index += 1;
      continue;
    }
    const op = /^(<=|>=|===|!==|&&|\|\||<|>|\(|\)|\*|\/)/.exec(rest);
    if (op) {
      tokens.push(op[1]);
      index += op[1].length;
      continue;
    }
    const number = /^-?\d[\d_]*(?:\.\d+)?/.exec(rest);
    if (number) {
      tokens.push(number[0]);
      index += number[0].length;
      continue;
    }
    const name = /^[A-Za-z_$][\w$]*/.exec(rest);
    if (name) {
      tokens.push(name[0]);
      index += name[0].length;
      continue;
    }
    return null;
  }
  let pos = 0;
  const peek = (): string | undefined => tokens[pos];
  const primary = (): number | boolean | null => {
    const token = peek();
    if (token === "(") {
      pos += 1;
      const inner = orExpr();
      if (peek() !== ")") return null;
      pos += 1;
      return inner;
    }
    if (token === undefined) return null;
    if (/^-?\d/.test(token)) {
      pos += 1;
      return Number(token.replace(/_/g, ""));
    }
    if (/^[A-Za-z_$]/.test(token)) {
      pos += 1;
      return Object.prototype.hasOwnProperty.call(params, token) ? params[token] : null;
    }
    return null;
  };
  const product = (): number | boolean | null => {
    let left = primary();
    while (peek() === "*" || peek() === "/") {
      const op = peek();
      pos += 1;
      const right = primary();
      if (typeof left !== "number" || typeof right !== "number") return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  };
  const compare = (): number | boolean | null => {
    const left = product();
    const op = peek();
    if (op === "<" || op === "<=" || op === ">" || op === ">=" || op === "===" || op === "!==") {
      pos += 1;
      const right = product();
      if (typeof left !== "number" || typeof right !== "number") return null;
      if (op === "<") return left < right;
      if (op === "<=") return left <= right;
      if (op === ">") return left > right;
      if (op === ">=") return left >= right;
      if (op === "===") return left === right;
      return left !== right;
    }
    return left;
  };
  const andExpr = (): number | boolean | null => {
    let left = compare();
    while (peek() === "&&") {
      pos += 1;
      const right = compare();
      if (left === false || right === false) left = false;
      else if (left === true && right === true) left = true;
      else left = null;
    }
    return left;
  };
  const orExpr = (): number | boolean | null => {
    let left = andExpr();
    while (peek() === "||") {
      pos += 1;
      const right = andExpr();
      if (left === true || right === true) left = true;
      else if (left === false && right === false) left = false;
      else left = null;
    }
    return left;
  };
  const result = orExpr();
  if (pos !== tokens.length) return null;
  return typeof result === "boolean" ? result : null;
}

/** The condition of a one-line `if (...) return ...;` statement, or null. */
function topLevelIfReturnCondition(line: string): string | null {
  if (!/^if\s*\(/.test(line)) return null;
  const open = line.indexOf("(");
  let depth = 0;
  let quote = "";
  for (let index = open; index < line.length; index += 1) {
    const char = line[index];
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        const rest = line.slice(index + 1).trim();
        return rest.startsWith("return") ? line.slice(open + 1, index) : null;
      }
    }
  }
  return null;
}

/**
 * The first top-level `if (...) return ...` line of a function whose numeric
 * condition is true for the assertion's input. Null when the input is not a
 * plain number, when no condition is readable and true, or when the line is
 * not a function declaration.
 */
export function firstReturnForInput(
  content: string,
  lineFrom: number,
  lineTo: number,
  input: string,
): { line: number; text: string } | null {
  const lines = content.split("\n");
  const signature = lines[lineFrom - 1] ?? "";
  const fn = /function\s+[A-Za-z_$][\w$]*\s*\(([^)]*)\)/.exec(signature);
  if (!fn) return null;
  const param = (fn[1].split(",")[0] ?? "").split(":")[0].trim().replace(/^\.\.\./, "");
  if (!/^[A-Za-z_$][\w$]*$/.test(param)) return null;
  const value = plainNumberInput(input);
  if (value === null) return null;
  const params: Record<string, number> = { [param]: value };
  let depth = 0;
  for (let index = lineFrom - 1; index < Math.min(lineTo, lines.length); index += 1) {
    const raw = lines[index];
    const line = raw.trim();
    if (depth === 1) {
      const condition = topLevelIfReturnCondition(line);
      if (condition !== null && evaluateNumericCondition(condition, params) === true) {
        return { line: index + 1, text: line };
      }
    }
    for (const char of raw) {
      if (char === "{") depth += 1;
      else if (char === "}") depth = Math.max(0, depth - 1);
    }
  }
  return null;
}

/**
 * PART 32 — ONE WORKED LINE, BESIDE THE NEIGHBOUR.
 *
 * Measured 2026-12-15 (`h1-33-firstline-k1`, `-k2`): with the returning line as
 * the only range and every fact in the ask, she returned the same line
 * unchanged, then the same line twice more. The ask stated the facts but not
 * the shape of a line that meets both values. This builds one worked line for
 * THAT line, from the line's own parameter and limit and from the two inputs
 * and the two expected values — general logic only, never the literal 59950.
 * Null when the line is not a plain `if (p < L) return EXPR;`.
 */
export function workedLineExample(
  namedLineText: string,
  inputExpected: { input: string; expected: string } | null,
  neighbour: { input: string; expected: string } | null,
): { line: string; rule: string; values: string } | null {
  if (!inputExpected || !neighbour) return null;
  const match = /^if\s*\(\s*([A-Za-z_$][\w$]*)\s*<\s*([\d_]+)\s*\)\s*return\s+(.+);\s*$/.exec(namedLineText.trim());
  if (!match) return null;
  const param = match[1];
  const limit = match[2];
  const keep = match[3];
  if (new RegExp(`\\b${param}\\b`).test(inputExpected.expected) || new RegExp(`\\b${param}\\b`).test(inputExpected.input)) return null;
  const limitNumber = Number(limit.replace(/_/g, ""));
  if (!Number.isFinite(limitNumber) || limitNumber <= 0) return null;
  const line = `if (${param} < ${limit}) return Math.round(${param} / 1000) * 1000 >= ${limit} ? ${inputExpected.expected} : ${keep};`;
  return {
    line,
    rule: `THE RULE IN WORDS: round the milliseconds to the nearest 1000 first, and only then compare with ${limit}.`,
    values: `For ${inputExpected.input} it returns ${inputExpected.expected}. For ${neighbour.input} it returns ${neighbour.expected}.`,
  };
}

/**
 * PART 33 — THE REPOSITORY'S OWN VERIFIER CASES JOIN THE SCORED LIST.
 *
 * Measured 2026-12-15 (`h1-33-workedline-k1`, `-k2`): her six assertions
 * passed 6/6, then the outer revision pass rewrote the declaration because
 * `tests/001-useIntegration.test.ts` (305_000 → "5m 5s") failed while the
 * repair loop scored only her six. The cases of the repository's own verifier
 * are now read from that file exactly as it states them and scored one by one
 * beside her assertions; the run is green only when every entry passes.
 */
export const REPOSITORY_VERIFIER_FILE = "tests/001-useIntegration.test.ts";

export type RepositoryCase = { line: number; text: string; call: string; input: string; expected: string; message: string };

/** Every `assert.equal(<call>, <expected>)` case of a repository test file, in file order, verbatim. */
export function repositoryCasesInFile(content: string): RepositoryCase[] {
  const lines = content.split("\n");
  const found: RepositoryCase[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const text = lines[index].trim();
    const match = /^assert\.(?:equal|strictEqual)\(\s*(.+),\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)\s*\);$/.exec(text);
    if (!match) continue;
    const call = match[1].trim();
    const expected = match[2];
    const parsed = assertionInputAndExpected(`assert.equal(${call}, ${expected})`);
    if (!parsed) continue;
    found.push({ line: index + 1, text, call, input: parsed.input, expected, message: `${call} should return ${expected}` });
  }
  return found;
}

/**
 * The repository-case scorer: reads every `assert.equal(<call>, <expected>)`
 * case of a test file, imports the module the cases call, and runs each case
 * on its own. One JSON line at the end, the same shape as ASSERTION_SCORE_SCRIPT.
 */
export const REPOSITORY_CASE_SCORE_SCRIPT = [
  "/* Score every assert.equal/assert.strictEqual case of a test file, one at a time, against the module it calls. */",
  'import { readFileSync } from "node:fs";',
  'import { pathToFileURL } from "node:url";',
  "",
  "const file = process.argv[2];",
  "const modulePath = process.argv[3];",
  'if (!file || !modulePath) { console.error("usage: score-repository-cases <test-file> <module-file>"); process.exit(2); }',
  'const lines = readFileSync(file, "utf8").split("\\n");',
  'const CASE = /^assert\\.(?:equal|strictEqual)\\(\\s*(.+),\\s*("(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\'|`(?:[^`\\\\]|\\\\.)*`)\\s*\\);$/;',
  "const picked = [];",
  "lines.forEach((line, index) => { const m = CASE.exec(line.trim()); if (m) picked.push({ line: index + 1, call: m[1].trim(), expected: m[2] }); });",
  "const scores = [];",
  "let mod = null;",
  'let loadError = "";',
  'try { mod = await import(pathToFileURL(modulePath).href + "?v=" + String(Date.now())); }',
  "catch (error) { loadError = error instanceof Error ? String(error.message).split(\"\\n\")[0] : String(error); }",
  "for (const entry of picked) {",
  '  const score = { line: entry.line, call: entry.call, pass: false, actual: "", expected: "", message: "" };',
  "  if (loadError !== \"\") { score.message = loadError; scores.push(score); continue; }",
  "  try {",
  '    const actual = new Function("mod", "with (mod) { return " + entry.call + "; }")(mod);',
  '    const want = new Function("return " + entry.expected)();',
  '    score.actual = String(actual);',
  '    score.expected = String(want);',
  "    if (actual === want) { score.pass = true; }",
  '    else { score.message = entry.call + " gave " + JSON.stringify(score.actual) + ", expected " + JSON.stringify(score.expected); }',
  "  } catch (error) {",
  '    score.actual = "";',
  '    score.expected = "";',
  "    score.message = error instanceof Error ? String(error.message).split(\"\\n\")[0] : String(error);",
  "  }",
  "  scores.push(score);",
  "}",
  'console.log(JSON.stringify({ assertions: scores }));',
].join("\n");

/**
 * PART 27 — A REPLACEMENT MUST STAY ON THE SURFACE OF THE OFFERED DECLARATION.
 *
 * Measured 2026-12-15 (`h1-33-history-k1`, `-k2`): her final-round text for the
 * `formatDuration` range also declared a second `export function relativeTime`,
 * so the module stopped loading and every assertion failed with no value. A
 * replacement for a whole declaration must declare exactly that one symbol,
 * with the export the range had and no other declaration at module scope.
 *
 * The finding says only what the rule is: it never names the text she wrote.
 */
type SurfaceDeclaration = { name: string; exported: boolean };

/** The declarations at module scope of a piece of text, with their export flag. */
function surfaceDeclarations(text: string): SurfaceDeclaration[] {
  const found: SurfaceDeclaration[] = [];
  let depth = 0;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (depth === 0) {
      const named = /^(export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/.exec(line);
      if (named) found.push({ name: named[2], exported: named[1] !== undefined });
      const listed = /^(export\s+)\{([^}]*)\}/.exec(line);
      if (listed) {
        for (const part of listed[2].split(",")) {
          const name = (part.trim().split(/\s+as\s+/).pop() ?? "").trim();
          if (name) found.push({ name, exported: true });
        }
      }
    }
    for (const char of line) {
      if (char === "{") depth += 1;
      else if (char === "}") depth = Math.max(0, depth - 1);
    }
  }
  return found;
}

/**
 * Why a replacement leaves the surface of the offered range, or null when it
 * stays on it. Refused, never repaired: an export added or dropped, a second
 * declaration at module scope, and the same name declared twice.
 */
export function offSurfaceFinding(symbol: string, rangeText: string, replacement: string): string | null {
  const before = surfaceDeclarations(rangeText);
  const after = surfaceDeclarations(replacement);
  const exportedBefore = [...new Set(before.filter((entry) => entry.exported).map((entry) => entry.name))].sort();
  const exportedAfter = [...new Set(after.filter((entry) => entry.exported).map((entry) => entry.name))].sort();
  if (exportedBefore.join(",") !== exportedAfter.join(",")) {
    return "the replacement must keep the export of the offered range and add no other";
  }
  if (after.some((entry) => entry.name !== symbol)) {
    return "the replacement must declare only the one symbol of the offered range";
  }
  const names = after.map((entry) => entry.name);
  if (new Set(names).size !== names.length) {
    return "the replacement declares the same name twice";
  }
  return null;
}

/**
 * Did the file stop loading? A transform error, a duplicate declaration, a
 * missing module or a syntax error means no assertion can be scored from it.
 */
export function moduleLoadFailure(output: string): boolean {
  return /Transform failed|Multiple exports with the same name|has already been declared|SyntaxError|ERR_MODULE_NOT_FOUND|Cannot find module|Unexpected token|Failed to load/i.test(output);
}

/**
 * The scorer: imports the test file once per assertion, with the other assertion
 * lines removed, so each one runs alone. One JSON line at the end.
 */
export const ASSERTION_SCORE_SCRIPT = [
  "/* Score every top-level assert.* line of a test file, one at a time. */",
  "import { readFileSync, writeFileSync, unlinkSync } from \"node:fs\";",
  "import { pathToFileURL } from \"node:url\";",
  "import path from \"node:path\";",
  "",
  "const file = process.argv[2];",
  "if (!file) { console.error(\"usage: score-assertions <test-file>\"); process.exit(2); }",
  "const text = readFileSync(file, \"utf8\");",
  "const lines = text.split(\"\\n\");",
  "const TOP = /^assert\\.(?:strictEqual|equal|notStrictEqual|deepStrictEqual|ok|match)\\(/;",
  "const picked = [];",
  "lines.forEach((line, index) => { if (TOP.test(line)) picked.push({ line: index + 1, text: line.trim() }); });",
  "const scores = [];",
  "if (picked.length === 0) {",
  "  console.log(JSON.stringify({ assertions: scores, note: \"no top-level assert.* line\" }));",
  "  process.exit(0);",
  "}",
  "const ext = path.extname(file);",
  "for (const entry of picked) {",
  "  const variant = lines.map((line, index) => (TOP.test(line) && index + 1 !== entry.line ? \"\" : line)).join(\"\\n\");",
  "  const variantPath = path.join(path.dirname(file), \".lelu-each-\" + String(entry.line) + ext);",
  "  writeFileSync(variantPath, variant, \"utf8\");",
  "  const score = { line: entry.line, call: entry.text, pass: true, actual: \"\", expected: \"\", message: \"\" };",
  "  try {",
  "    await import(pathToFileURL(variantPath).href + \"?v=\" + String(entry.line) + \"-\" + String(Date.now()));",
  "  } catch (error) {",
  "    score.pass = false;",
  "    score.actual = error && \"actual\" in error ? String(error.actual) : \"\";",
  "    score.expected = error && \"expected\" in error ? String(error.expected) : \"\";",
  "    score.message = error instanceof Error ? String(error.message).split(\"\\n\")[0] : String(error);",
  "  }",
  "  unlinkSync(variantPath);",
  "  scores.push(score);",
  "}",
  "console.log(JSON.stringify({ assertions: scores }));",
].join("\n");

/**
 * The failing assertion as plain lines: the message, the call's `at …:line`,
 * `actual:`, `expected:`, `operator:`. Nothing else.
 */
export function assertionLines(output: string): string {
  const all = output.split("\n").map((line) => line.trimEnd());
  const at = all.findIndex((line) => /AssertionError|ERR_ASSERTION/.test(line));
  if (at < 0) return firstLines(output, 12).split(" | ").join("\n");
  const picked: string[] = [];
  let stack = 0;
  for (let index = at; index < all.length && picked.length < 12; index += 1) {
    const line = all[index].trim();
    if (!line) continue;
    if (/AssertionError|ERR_ASSERTION/.test(line)) {
      picked.push(line);
    } else if (/^at .*:\d+:\d+/.test(line) && stack < 1) {
      picked.push(line);
      stack += 1;
    } else if (/^(actual|expected|operator|code):/.test(line)) {
      picked.push(line);
    }
  }
  return picked.join("\n");
}

/**
 * The declaration she stated in the first pass, found again in the edited file.
 *
 * A repair keeps the range she chose: the declaration is located by the text of
 * its first line she quoted, and its current bounds are the range. If the line
 * is gone (she rewrote the signature), there is no kept range and the run asks
 * her for one.
 */
export function rangeOfStatedDeclaration(
  _path: string,
  content: string,
  declared: { firstLineText: string; holdsDeclaration: string },
): { lineFrom: number; lineTo: number; holdsDeclaration: string } | null {
  const lines = content.split("\n");
  const wanted = declared.firstLineText.trimEnd();
  if (!wanted.trim()) return null;
  const decl = declarationsIn(content).find((entry) => (lines[entry.lineFrom - 1] ?? "").trimEnd() === wanted);
  if (!decl) return null;
  if (declared.holdsDeclaration === "body") {
    if (decl.lineTo <= decl.lineFrom) return null;
    return { lineFrom: decl.lineFrom + 1, lineTo: decl.lineTo, holdsDeclaration: "body" };
  }
  return { lineFrom: decl.lineFrom, lineTo: decl.lineTo, holdsDeclaration: "whole" };
}

/**
 * Does the range she stated hold what she said it holds?
 *
 * Refused, never repaired: a range that starts at a signature and carries only
 * the body, a range that cuts a declaration in half, a range that does not
 * exist, and a statement that does not match the file.
 */
export function judgeStatedRange(
  path: string,
  content: string,
  edit: { lineFrom?: unknown; lineTo?: unknown; replaceLines?: unknown; holdsDeclaration?: unknown },
): RangeVerdict {
  const lines = content.split("\n");
  const from = Number(edit.lineFrom);
  const to = Number(edit.lineTo ?? edit.lineFrom);
  const declares = declarationsIn(content);
  const covering = declares.filter((entry) => entry.lineFrom <= to && entry.lineTo >= from);
  const inside = covering.find((entry) => entry.lineFrom <= from && entry.lineTo >= to) ?? null;
  const declaration = inside ?? covering[0] ?? null;
  const printed = Number.isInteger(from) && Number.isInteger(to) && from >= 1
    ? printedRange(content, from, Math.min(to, lines.length))
    : "(the range is not a pair of whole numbers)";

  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > lines.length) {
    return {
      ok: false,
      printed,
      declaration,
      finding:
        `The range ${from}-${to} does not exist in ${path}, which has ${lines.length} lines.` +
        (declaration ? ` That range touches \`${declaration.symbol}\`, which does not hold it.` : ""),
    };
  }
  const stated = edit.holdsDeclaration;
  if (stated !== "whole" && stated !== "body") {
    return {
      ok: false,
      printed,
      declaration,
      finding:
        `Your edit does not say whether the range ${from}-${to} holds the whole declaration or only its body. ` +
        `State \`"holdsDeclaration": "whole"\` when the range is exactly a declaration, or \`"holdsDeclaration": "body"\` ` +
        `when it starts after the signature line.`,
    };
  }
  if (!declaration) {
    // Module-scope lines, not a declaration: nothing to compare against.
    return { ok: true, printed, declaration: null };
  }
  const name = declaration.symbol;
  const whole = declaration.lineFrom === from && declaration.lineTo === to;
  const body = from > declaration.lineFrom && to === declaration.lineTo;
  if (covering.length > 1 || (!inside && covering.length > 0)) {
    return {
      ok: false,
      printed,
      declaration,
      finding:
        /*
         * WHAT IS WRONG, NEVER WHERE TO END.
         *
         * Measured 2026-12-14: the refusal said "Start at 266 and end at 278",
         * which is the answer to the range call. A guard states the defect of
         * her range — which declaration it cuts, and that it starts inside one —
         * and never the declaration's true first or last line.
         */
        `The range ${from}-${to} cuts through a declaration: it starts inside \`${name}\` and ends after that declaration finishes, so part of it is inside the range and part is not. Choose a range that cuts no declaration.`,
    };
  }
  /*
   * PART 31 — the returning line is offered alone, so the replacement is that
   * one line: no line above it and no line below it.
   */
  if (stated === "body" && from === to && typeof edit.replaceLines === "string") {
    const replacementLines = edit.replaceLines.split("\n").map((line) => line.trim()).filter((line) => line.length > 0);
    if (replacementLines.length !== 1) {
      return {
        ok: false,
        printed,
        declaration,
        finding: `The range ${from}-${to} is one line, but your replacement has ${String(replacementLines.length)} lines. A replacement for that range must be that one line: no line above it and no line below it.`,
      };
    }
  }
  if (stated === "body" && from === declaration.lineFrom) {
    return {
      ok: false,
      printed,
      declaration,
      finding:
        `You said the range holds only the body, but it starts at the signature line of \`${name}\`. A body-only range starts after that line.`,
    };
  }
  if (stated === "whole" && !whole) {
    return {
      ok: false,
      printed,
      declaration,
      finding:
        `You said the range holds the whole declaration, but the range you stated ${body ? "covers only the body of" : "is part of"} \`${name}\` in ${path}: ` +
        `it does not run from the declaration's first line to its last.`,
    };
  }
  /*
   * THE HEADER CHECK NEEDS A REPLACEMENT, AND THE RANGE CALL HAS NONE.
   *
   * Measured while splitting the ask: call 1 states only the range, so
   * `replaceLines` is absent, and the header test refused every statement she
   * made three times. The statement is judged alone here; the replacement is
   * judged against the statement when it arrives.
   */
  if (from === declaration.lineFrom && typeof edit.replaceLines === "string") {
    const header = lines[declaration.lineFrom - 1];
    const replacement = typeof edit.replaceLines === "string" ? edit.replaceLines : "";
    const keepsHeader = replacement.split("\n").some((line) => line.trimEnd() === header.trimEnd() || line.includes(header.trim()));
    if (!keepsHeader) {
      return {
        ok: false,
        printed,
        declaration,
        finding:
          `The range starts at line ${from}, the first line of \`${name}\`, but your replacement does not carry that line ` +
          `(\`${header.trim()}\`). A range that starts at the signature must put the signature back.`,
      };
    }
  }
  return { ok: true, printed, declaration };
}

/** The identifiers an objective names in backticks, or as `function NAME`. */
export function namedSymbols(objective: string): string[] {
  const names = new Set<string>();
  for (const match of objective.matchAll(/`([A-Za-z_$][\w$]*)`/g)) names.add(match[1]);
  for (const match of objective.matchAll(/\b(?:function|class|interface|type|const)\s+([A-Za-z_$][\w$]*)/g)) names.add(match[1]);
  return [...names];
}

/**
 * Where every symbol the objective names is really declared.
 *
 * H1.33 measured the cost of omitting this: told to fix `formatDuration`, the
 * remote lane edited `scannerPosture` at line 250 because the prompt never said
 * where the function was. A symbol site is measured from the copy, printed with
 * its real range, and a symbol that cannot be found stops the run before the
 * model is asked about a file nobody located.
 */
export function symbolSites(
  objective: string,
  files: Readonly<Record<string, string>>,
): { sites: SymbolSite[]; missing: string[] } {
  const sites: SymbolSite[] = [];
  const missing: string[] = [];
  for (const symbol of namedSymbols(objective)) {
    const found = Object.keys(files)
      .sort()
      .map((path) => ({ path, range: declarationRange(files[path], symbol) }))
      .filter((entry): entry is { path: string; range: { lineFrom: number; lineTo: number } } => entry.range !== null);
    if (found.length === 0) missing.push(symbol);
    for (const entry of found) {
      sites.push({ symbol, path: entry.path, lineFrom: entry.range.lineFrom, lineTo: entry.range.lineTo });
    }
  }
  return { sites, missing };
}

/**
 * The window each inspected file contributes when a symbol's site is known: the
 * declaration and a little around it, with the file's own line numbers. A file
 * without a site keeps the ordinary budgeted window.
 */
export function siteWindows(
  paths: readonly string[],
  files: Readonly<Record<string, string>>,
  sites: readonly SymbolSite[],
  objective: string,
  budget: number,
): string[] {
  return paths.map((path) => {
    const content = files[path];
    if (content === undefined) return "";
    const site = sites.find((entry) => entry.path === path);
    if (!site) return budgetedWindows([path], files, objective, budget)[0] ?? "";
    const lines = content.split("\n");
    const from = Math.max(1, site.lineFrom - 3);
    const to = Math.min(lines.length, site.lineTo + 2);
    const body = lines
      .slice(from - 1, to)
      .map((text, index) => `${from + index}| ${text}`)
      .join("\n");
    return `\n=== ${path} lines ${from}-${to} (the declaration is ${site.symbol} at ${site.lineFrom}-${site.lineTo}) ===\n${body}`;
  });
}

/** The block a prompt shows before it asks for an edit. */
export function symbolSiteBlock(sites: readonly SymbolSite[]): string {
  if (sites.length === 0) return "";
  return [
    "SYMBOL SITES (measured in this copy: these are the real files and the real lines; a line edit must use them)",
    ...sites.map((site) => `  \`${site.symbol}\` is declared in ${site.path} at lines ${site.lineFrom}-${site.lineTo}`),
  ].join("\n");
}

export interface WorkflowCheck {
  name: "syntax" | "test" | "typecheck";
  ok: boolean | null;
  detail: string;
  command?: string;
  exitCode?: number | null;
  durationMs?: number;
}

export interface ApprovalRequest {
  required: true;
  requestedAt: number;
  /** What the owner is being asked to decide about. */
  subject: string;
  /** False by construction: this workflow has no apply path. */
  selfApproved: false;
  /** How the owner may apply it, if they approve. */
  applyVia: string;
}

export interface InternalRunResult {
  runId: string;
  objective: string;
  startedAt: number;
  finishedAt: number;
  status: WorkflowStatus;
  provider?: string;
  model?: string;
  /** LÉLU's explanation of what she found, in her own words. */
  issue: string;
  plan: string;
  filesInspected: string[];
  filesChanged: string[];
  checks: WorkflowCheck[];
  revisions: number;
  diff: DiffEntry[];
  patch: string;
  attribution: AttributionEntry[];
  approval: ApprovalRequest | null;
  workspace: { id: string; root: string } | null;
  summary: string;
  error?: string;
  /** Why the run stopped, classified rather than guessed from a message. */
  failure?: { kind: RunFailureKind; detail: string } | null;
  /** Every model reply, verbatim, so a failure can be diagnosed afterwards. */
  replies?: ModelReplyRecord[];
  /**
   * SHA-256 of each changed path BEFORE the run wrote anything, keyed by
   * path (null when the file did not exist). The applier refuses to write a
   * path whose current hash differs, so newer work is never overwritten.
   */
  baseHashes?: Record<string, string | null>;
}

export type RunFailureKind =
  | "objective"
  | "provider"
  | "truncated"
  | "malformed-output"
  /** A valid reply that proposed no edit at all: it was understood, not damaged. */
  | "no-edits"
  | "invalid-edits"
  | "checks-failed"
  /** Every revision the budget allowed was spent and the checks still fail. */
  | "revisions-exhausted"
  | "workspace";

/**
 * One model call, kept whole. Never summarised away.
 *
 * H1.11: the PROMPT is kept too. H1.10 recorded the reply text but not the
 * input, so "the model produced nothing" could not be told apart from "the
 * source window never reached it", and the run threw both away anyway.
 */
export interface ModelReplyRecord {
  at: number;
  purpose: "selection" | "implementation" | "target" | "range" | "replacement" | "test" | "revision" | "json-repair";
  ok: boolean;
  /** The system instruction sent, verbatim. */
  system?: string;
  /** The whole user prompt sent to the model, verbatim. */
  prompt?: string;
  maxTokens?: number;
  /**
   * What became of this reply, classified rather than left to a prose error:
   *  - `no-content`     the provider returned nothing to parse
   *  - `reasoning-only` text, but no JSON object at all
   *  - `malformed`      JSON found but unusable for an edit set
   *  - `no-edits`       a valid reply that proposed no edit
   *  - `rejected`       edits existed but the applier refused them
   *  - `proposed`       edits were produced (whether or not they were green)
   */
  outcome?: ReplyOutcome;
  provider?: string;
  model?: string;
  finishReason?: string;
  truncated?: boolean;
  /**
   * The output rate this answer was actually produced at, when the runtime can
   * count its own tokens. A caller sizes its next deadline from it.
   */
  tokensPerSecond?: number;
  usage?: { promptTokens: number | null; completionTokens: number | null };
  text: string;
  error?: string;
  durationMs?: number;
}

export type ReplyOutcome =
  | "no-content"
  | "reasoning-only"
  | "malformed"
  | "no-edits"
  | "rejected"
  | "proposed";

const DEFAULT_MAX_FILES = 3;
const DEFAULT_MAX_REVISIONS = 1;
/** Characters of one file that reach the model. Keeps a free-tier request inside its TPM. */
export const MAX_FILE_CHARS = 4_600;

/**
 * The prompt-sized view of a file. The whole file is kept in memory and is
 * what an edit is applied to: sending a 4,600-character window and then
 * writing that window back as the file would silently delete everything
 * after it, and no check could ever pass. Only the model's INPUT is bounded.
 */
const EXCERPT_STOPWORDS = new Set([
  "about", "after", "before", "every", "from", "into", "must", "only", "should", "that", "their", "there",
  "these", "this", "through", "using", "when", "where", "which", "while", "with", "would",
]);

/**
 * A bounded view of one file that keeps the region the objective is about.
 *
 * Measured in H1.8: ThreadStage is ~520 lines and its storage sites sit after
 * line 450. Only the first 4,600 characters reached the model, so she could
 * not see a single line she was asked to edit, and anchored on keys she
 * remembered (`thread-messages`) instead of the real ones
 * (`lelu.thread.immersive`). The head is still sent; on top of it, windows
 * around every line that shares a word with the objective are included, so
 * the lines she must quote are actually in front of her.
 */
function excerpt(content: string, focus = ""): string {
  if (content.length <= MAX_FILE_CHARS) return content;
  const headBudget = Math.floor(MAX_FILE_CHARS * 0.4);
  const head = content.slice(0, headBudget);
  const keywords = [...new Set((focus.toLowerCase().match(/[a-z]{5,}/g) ?? []))].filter(
    (word) => !EXCERPT_STOPWORDS.has(word),
  );
  const lines = content.split("\n");
  const hot: number[] = [];
  lines.forEach((line, index) => {
    if (hot.length >= 24) return;
    const lower = line.toLowerCase();
    if (keywords.some((word) => lower.includes(word))) hot.push(index);
  });
  if (hot.length === 0) {
    return `${head}\n… [truncated for the prompt; the full file is preserved and edits apply to it]`;
  }
  const windows: Array<[number, number]> = [];
  for (const index of hot) {
    const start = Math.max(0, index - 6);
    const end = Math.min(lines.length - 1, index + 6);
    const last = windows[windows.length - 1];
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end);
    else windows.push([start, end]);
  }
  let budget = MAX_FILE_CHARS - head.length;
  const parts: string[] = [];
  for (const [start, end] of windows) {
    if (budget <= 0) break;
    const block = lines.slice(start, end + 1).join("\n");
    const kept = block.length <= budget ? block : block.slice(0, budget);
    budget -= kept.length;
    parts.push(`… [lines ${start + 1}-${end + 1}, selected because they match this objective]\n${kept}`);
  }
  return `${head}\n… [start of file above; the regions the objective is about follow]\n${parts.join("\n…\n")}\n… [full file preserved; edits apply to it]`;
}
/** Characters of the candidate listing. Selection is a shortlist, not the tree. */
const MAX_CANDIDATE_LISTING = 40;

const SELECTION_SYSTEM = [
  "You are LÉLU, reasoning about your own TypeScript codebase.",
  "You choose the smallest set of real source files needed to address one engineering objective.",
  "You never invent a path: only the candidates listed are real.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const IMPLEMENTATION_SYSTEM = [
  "You are LÉLU's engineering agent, working on LÉLU's own TypeScript codebase.",
  "You implement ONE objective as a small, concrete, reviewable change.",
  "Never invent imports or APIs that are not in the files shown, except new files you create.",
  // H1.21 measured this: an objective phrased as a procedure ("read the file,
  // then append a test and save it") was answered with a tool call written as
  // text — no edit at all, twice, in under five seconds. There are no tools
  // here: the caller reads the files and writes the change. Saying so is what
  // turns a narrated tool call into an edit.
  "You have NO tools. You cannot read a file, run a command, search or save anything.",
  "Every file you may change is already included below, and the caller applies your edit: never narrate reading or saving.",
  // H1.25: told to add a function "directly after markerHits", the model put
  // one inside an object literal at line 702, then inside `readJson` at line
  // 130 — a new function's home is the line after a definition's closing
  // brace, and an edit that replaces an existing declaration is always wrong
  // here.
  "When the objective says to add something after a named function, insert it on the line after that function's closing brace; never replace, delete or re-indent an existing declaration.",
  // H1.33: a range copied from one file's numbered lines was sent with another
  // file's path, and a body replacement dropped the brace it covered. Both are
  // now named where the edit is asked for, not left to be discovered.
  "A line-range edit must carry measuredOn (the exact path whose numbered lines you copied lineFrom and lineTo from) and measuredLines (that file's line count from the prompt); a range whose measuredOn is not the path is refused.",
  "If replaceLines opens a block, it must still close every brace the range covered: send the whole body including its closing brace, or the caller will add the missing closer for you.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const NEW_FILE_PATTERN = /^(src|tests|plugins|scripts)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/;
const TEST_FILE_PATTERN = /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/;

/**
 * THE SHAPE THIS PATHWAY CAN APPLY, AS A JSON SCHEMA.
 *
 * It is the same shape the prompt asks for in prose, written down where a
 * backend can ENFORCE it while the reply is decoded. A field that carries a
 * file body is just a string: the grammar makes it a JSON string, so its line
 * breaks and quotes are escaped by the format instead of by the model.
 */
/**
 * ONE STATEMENT PER CALL.
 *
 * H1.33 measured that the 7B fills any single budget it is given: 1,601 of
 * 1,600 tokens, 2,401 of 2,400, the same edit cut off both times. The fix ask is
 * now two small calls with their own budgets and their own deadlines:
 *   call 1 states the range (lineFrom, lineTo, holdsDeclaration);
 *   call 2 receives that range and its printed lines and writes only the
 *   replacement text.
 * A call whose answer does not parse is a refusal of that call, recorded as
 * such, not a failure of the whole run.
 */
export const TARGET_OUTPUT_TOKENS = 64;
/*
 * A RANGE IS TWO QUOTED LINES, SO 48 TOKENS IS TOO SMALL.
 *
 * Measured 2026-12-14 (`h1-33-text-k8`): the range call was cut off at 48 tokens
 * before it could finish quoting one signature line, and the run failed as
 * `truncated` at 316.5 s with no edit. Two quoted lines need room; 200 tokens is
 * still a small ask next to the 600-token replacement.
 */
export const RANGE_OUTPUT_TOKENS = 200;
export const REPLACEMENT_OUTPUT_TOKENS = 600;
export const TEST_OUTPUT_TOKENS = 900;

/** Call 1 when no symbol is named: which file the change belongs in. */
export const TARGET_REPLY_SCHEMA = {
  type: "object",
  properties: { path: { type: "string" } },
  required: ["path"],
  additionalProperties: false,
} as const;

/** Call 4: the test file, as one create edit. */
export const TEST_FILE_REPLY_SCHEMA = {
  type: "object",
  properties: { path: { type: "string" }, create: { type: "string" } },
  required: ["path", "create"],
  additionalProperties: false,
} as const;

export const RANGE_REPLY_SCHEMA = {
  type: "object",
  properties: {
    firstLine: { type: "string" },
    lastLine: { type: "string" },
    holdsDeclaration: { enum: ["whole", "body"] },
  },
  required: ["firstLine", "lastLine", "holdsDeclaration"],
  additionalProperties: false,
} as const;

export const REPLACEMENT_REPLY_SCHEMA = {
  type: "object",
  properties: { replaceLines: { type: "string" } },
  required: ["replaceLines"],
  additionalProperties: false,
} as const;

export const EDIT_REPLY_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    plan: { type: "string" },
    edits: {
      type: "array",
      minItems: 1,
      maxItems: 2,
      /*
       * One edit is ONE of the four shapes the applier accepts, not a blend.
       * Measured without this: the model emitted an object carrying `create`,
       * `lineFrom`, `text`, `search` and `replace` at once — valid JSON, and
       * meaningless to apply.
       */
      /*
       * ONE FLAT OBJECT, NOT A `oneOf` UNION.
       *
       * H1.33 measured this: with the four edit shapes written as `oneOf`, the
       * 7B's reply was still an unterminated JSON string (`constrained: true` in
       * the ledger, invalid JSON in the text) — the union branch did not carry
       * the string escaping into the grammar. The same runtime with a schema of
       * one object and one string field returned valid JSON on the first try. The
       * shape is enforced where the grammar can express it; which of the fields
       * an edit uses is validated by `applyGeneratedEdits`, with a refusal that
       * names the mistake.
       */
      items: {
        type: "object",
        properties: {
          path: { type: "string" },
          lineFrom: { type: "number" },
          lineTo: { type: "number" },
          replaceLines: { type: "string" },
          /*
           * THE FILE THE NUMBERS CAME FROM.
           *
           * H1.33 measured what its absence cost: two edit sets in one reply
           * carried a range measured on one file and a `path` naming another,
           * and the only thing that stopped it was a line-count error that
           * named the wrong file and read like the model's mistake.
           */
          measuredOn: { type: "string" },
          measuredLines: { type: "number" },
          create: { type: "string" },
          insertAfterLine: { type: "number" },
          text: { type: "string" },
          search: { type: "string" },
          replace: { type: "string" },
          /*
           * WHAT THE RANGE HOLDS, STATED BY HER.
           *
           * H1.33 measured the cost of not asking: she named 266-270 (signature,
           * body, brace), said nothing about it, and sent a body-only string. The
           * work was right and the range was wrong. `judgeStatedRange` checks the
           * statement against the real file before anything is written.
           */
          holdsDeclaration: { enum: ["whole", "body"] },
        },
        required: ["path"],
        additionalProperties: false,
      },
    },
    tests: { type: "array", maxItems: 4, items: { type: "string" } },
  },
  required: ["plan", "edits"],
  additionalProperties: false,
};

/** One new test file, for the repair that only the test is missing. */
export const TEST_ONLY_REPLY_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: { path: { type: "string" }, create: { type: "string" } },
  required: ["path", "create"],
  additionalProperties: false,
};

/** Which files the objective is about. */
export const SELECTION_REPLY_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    files: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" } },
    issue: { type: "string" },
    plan: { type: "string" },
    tests: { type: "array", maxItems: 4, items: { type: "string" } },
  },
  required: ["files", "issue", "plan"],
  additionalProperties: false,
};

/**
 * A file body written with REAL line breaks inside a JSON string.
 *
 * H1.33 measured this exactly: her reply carried the right change and the right
 * test, then wrote the test file as
 *
 *     "content": `
 *             import …
 *
 * A raw newline cannot sit inside a JSON string, so the parser died at char 474
 * and five runs changed nothing. Escaping those control characters is the
 * READER's job — the model is not the one who knows the wire format — so this
 * walks the candidate, tracks string state and escapes only what JSON requires,
 * inside string literals, and leaves everything else byte-identical. It cannot
 * turn prose into a file: a reply with no object still yields nothing.
 */
export function escapeRawControlCharactersInStrings(candidate: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const char of candidate) {
    if (inString) {
      if (escaped) {
        out += char;
        escaped = false;
      } else if (char === "\\") {
        out += char;
        escaped = true;
      } else if (char === '"') {
        inString = false;
        out += char;
      } else if (char === "\n") {
        out += "\\n";
      } else if (char === "\r") {
        out += "\\r";
      } else if (char === "\t") {
        out += "\\t";
      } else {
        out += char;
      }
      continue;
    }
    if (char === '"') inString = true;
    out += char;
  }
  return out;
}

/** The first balanced JSON object in a model reply (fenced or bare). */
export function extractJsonObject(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < body.length; index += 1) {
    const char = body[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        const candidate = body.slice(start, index + 1);
        const accept = (raw: string): Record<string, unknown> | null => {
          try {
            const parsed = JSON.parse(raw) as unknown;
            return parsed && typeof parsed === "object" && !Array.isArray(parsed)
              ? (parsed as Record<string, unknown>)
              : null;
          } catch {
            return null;
          }
        };
        /* Strict first: a reply that is already valid JSON is never rewritten.
         * Only a reply that fails is read again with the raw control characters
         * inside its strings escaped. */
        return accept(candidate) ?? accept(escapeRawControlCharactersInStrings(candidate));
      }
    }
  }
  return null;
}

export function normalizeProjectPath(path: string): string {
  return path.trim().replace(/^\.?\/+/, "");
}

/**
 * The import specifier from one project file to another.
 *
 * She reads file CONTENTS, not a directory listing, so a correct change was
 * lost three times to a guessed import path (`../storage/MediatedStore`,
 * `../../storage/MediatedStore`, `../../storage`). The specifier is a measured
 * fact about two real paths, so it is given to her instead of guessed.
 */
export function importSpecifier(fromFile: string, toFileWithoutExtension: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFileWithoutExtension.split("/");
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) shared += 1;
  const up = from.length - shared;
  const prefix = up === 0 ? "./" : "../".repeat(up);
  const specifier = `${prefix}${to.slice(shared).join("/")}`;
  /**
   * `plugins/` and `scripts/` are compiled with node16/nodenext resolution, where
   * a relative ESM import must name the emitted file. H1.21: the right module was
   * found for labEngine.ts and the edit still failed with TS2835 because the
   * specifier had no `.js` — a fact about this repository's compiler settings,
   * so it is measured here rather than guessed by her.
   */
  return /^(plugins|scripts)\//.test(fromFile) ? `${specifier}.js` : specifier;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map(normalizeProjectPath)
    : [];
}

/**
 * Choose the candidate files to show the model.
 *
 * Sending 1,334 source paths to a free-tier model is neither possible
 * nor useful. This is deterministic retrieval first — path tokens that
 * overlap the objective — and the model still makes the final choice
 * from the shortlist. It never sees a path it cannot open.
 */
export function rankCandidatePaths(objective: string, paths: string[], limit = MAX_CANDIDATE_LISTING): string[] {
  const tokens = [...new Set(objective.toLowerCase().split(/[^a-z0-9]+/))].filter((token) => token.length > 2);
  const scored = paths.map((path) => {
    const lower = path.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (lower.includes(token)) score += lower.endsWith(`${token}.ts`) || lower.endsWith(`${token}.tsx`) ? 3 : 1;
    }
    return { path, score };
  });
  const matched = scored.filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  if (matched.length >= limit) return matched.slice(0, limit).map((entry) => entry.path);
  // The shortlist is topped up with the entry points of the tree so a
  // model is never limited to a keyword coincidence.
  const chosen = new Set(matched.map((entry) => entry.path));
  const filler = paths.filter((path) => !chosen.has(path) && /^src\/(core|app)\/[^/]+\.tsx?$/.test(path)).slice(0, limit - chosen.size);
  return [...chosen, ...filler];
}

export interface GeneratedEdit {
  path: string;
  /** Exact-anchor form (kept: it is the strictest one when it hits). */
  search?: string;
  replace?: string;
  create?: string;
  /**
   * LINE-ADDRESSED form, 1-based and inclusive, in the file's own numbering.
   *
   * H1.9 measured why this exists: a 3B local model chose a real objective and
   * produced a grounded plan, then invented its `search` anchors
   * (`useSyncExternalStore(...)` with the wrong arguments) and matched zero
   * times in five attempts. Asking a small model to reproduce a long line
   * character-for-character is asking it to copy; letting it name the lines and
   * write only their replacement is the same edit with the copy removed.
   */
  lineFrom?: number;
  lineTo?: number;
  /** The exact text the range must become. "" deletes the range. */
  replaceLines?: string;
  /**
   * THE FILE THESE LINE NUMBERS WERE MEASURED ON.
   *
   * H1.33 measured why: a reply carried `lineFrom: 148, lineTo: 150` copied from
   * a file she had planned to create, and named `tests/001-useIntegration.test.ts`
   * — a 28-line file — as its target. The applier refused it as "the range is
   * outside this file", which is true and blames the wrong thing. When present,
   * a range is checked against the file it was measured on before anything else.
   */
  measuredOn?: string;
  /** The line count of `measuredOn` at the moment the range was copied. */
  measuredLines?: number;
  /**
   * INSERT form: add lines after a line number without consuming any existing
   * line.
   *
   * H1.25 measured why this exists: told to add one function after another, a 3B
   * model used the line-range form twice and both times removed the following
   * declarations instead of inserting before them (the two `LAB_DIR` exports
   * disappeared), because "replace line 57 with the function" asks it to retype
   * line 57 at the end of its own replacement. An insert has no such
   * arithmetic.
   */
  insertAfterLine?: number;
  /** The lines an insert adds, verbatim. */
  text?: string;
  /**
   * Optional staleness guard: the exact first line of the range, as printed in
   * the prompt. When present it must match, so an edit built against a file
   * that has since changed is refused rather than applied at the wrong place.
   */
  expectFirst?: string;
}

/** A single edit range may not swallow a whole file: it would not be reviewable. */
const MAX_EDIT_LINES = 60;

/**
 * A contiguous, LINE-NUMBERED view of the region an objective is about.
 *
 * The numbers are the file's real ones (1-based), so a line-addressed edit can
 * be checked against them without the model having to count or copy. One
 * contiguous window, not scattered fragments: a small model loses track of
 * fragments, and a fragment's local numbering is not the file's.
 */
export function numberedWindow(
  content: string,
  focus = "",
  maxLines = 150,
): { text: string; from: number; to: number; totalLines: number } {
  const lines = content.split("\n");
  const totalLines = lines.length;
  const keywords = [...new Set((focus.toLowerCase().match(/[a-z]{5,}/g) ?? []))].filter(
    (word) => !EXCERPT_STOPWORDS.has(word),
  );
  const hits: number[] = [];
  lines.forEach((line, index) => {
    const lower = line.toLowerCase();
    if (keywords.some((word) => lower.includes(word))) hits.push(index);
  });
  /**
   * AN OBJECTIVE THAT NAMES A LINE IS NOT A GUESS.
   *
   * H1.21: LÉLU's own objectives say "replace the local regex at line 273". The
   * window was centred on the MEDIAN keyword hit instead, landed on lines
   * 155-204 of a 300-line file, and she reported that she could not see the line
   * she was told to change. A number the objective states outranks a keyword
   * coincidence, so it is used as the anchor when it is inside the file.
   */
  const named =
    focus.match(/\bline\s+(\d{1,6})\b/i) ?? focus.match(/\b[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|cjs):(\d{1,6})\b/);
  const namedLine = named ? Number(named[1]) - 1 : -1;
  /**
   * A DIRECTIVE THAT SAYS "AFTER <symbol>" HAS ALREADY NAMED THE ANCHOR.
   *
   * H1.25: the objective read "add the new function directly after
   * markerHits". The median keyword hit was line 702 of a 1,600-line file,
   * inside an unrelated object literal, so the model — told to add a function —
   * put an `async function` inside that object and a constructor into the
   * import list: three syntax errors over three passes. The definition of a
   * symbol the objective names is a location, not a coincidence.
   */
  const relative = focus.match(/\b(?:directly\s+)?(?:after|before|below|above|following)\s+`?([A-Za-z_$][A-Za-z0-9_$]{2,})/i);
  let symbolLine = -1;
  if (relative) {
    const name = relative[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const declaration = new RegExp(
      `^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|const|let|var|class|interface|type|enum)\\s+${name}\\b`,
    );
    symbolLine = lines.findIndex((line) => declaration.test(line));
  }
  const anchor =
    namedLine >= 0 && namedLine < totalLines
      ? namedLine
      : symbolLine >= 0
        ? symbolLine
        : hits.length > 0
          ? hits[Math.floor(hits.length / 2)]
          : 0;
  /**
   * A RELATIVE ANCHOR NARROWS THE WINDOW.
   *
   * H1.25: with the right anchor the 150-line window still showed an unrelated
   * `readJson` at line 130 in the same window, and the model inserted the new
   * function inside it — twice. When the directive names a symbol ("after
   * markerHits"), the only lines needed are that definition and its
   * neighbours, so the window is one screen instead of the whole file head.
   */
  const limit = Math.max(20, Math.min(relative && symbolLine >= 0 && namedLine < 0 ? 60 : maxLines, totalLines));
  const half = Math.floor(limit / 2);
  let from = Math.max(0, anchor - half);
  const to = Math.min(totalLines - 1, from + limit - 1);
  from = Math.max(0, to - limit + 1);
  const text = lines
    .slice(from, to + 1)
    .map((line, index) => `${from + index + 1}| ${line}`)
    .join("\n");
  return { text, from: from + 1, to: to + 1, totalLines };
}

/**
 * The lines around a number a check named, for a prompt.
 *
 * `numberedWindow` picks its anchor from words in the objective. When the
 * compiler gives a line number there is nothing to infer: show that line.
 */
function windowAroundLine(content: string, line: number, span: number): string {
  const lines = content.split("\n");
  const half = Math.floor(span / 2);
  const from = Math.max(0, Math.min(lines.length - 1, line - 1) - half);
  const to = Math.min(lines.length - 1, from + span - 1);
  return lines
    .slice(from, to + 1)
    .map((text, index) => `${from + index + 1}| ${text}`)
    .join("\n");
}

/** Every import specifier a file declares. */
function importSpecifiersOf(text: string): Set<string> {
  const specifiers = new Set<string>();
  for (const match of text.matchAll(/(?:^|[\s;])(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']/g)) {
    specifiers.add(match[1]);
  }
  for (const match of text.matchAll(/import\s*\(\s*["']([^"']+)["']\s*\)/g)) {
    specifiers.add(match[1]);
  }
  return specifiers;
}

/**
 * Does the snippet cover whole lines?
 *
 * A search that starts or ends in the middle of a line replaces only PART of
 * that line, and the rest of it is whatever the model guessed. That is exactly
 * how one run duplicated a type-import block and left a file unparseable: it
 * searched for `import SupabasePersistence, {` and replaced it with a whole
 * four-line import plus a second copy of the lines that followed. The file is
 * preserved, the syntax check catches it, but the edit should never be staged.
 */
export function takesWholeLines(content: string, search: string): boolean {
  const at = content.indexOf(search);
  if (at < 0) return false;
  const lineStart = content.lastIndexOf("\n", at - 1) + 1;
  if (content.slice(lineStart, at).trim() !== "") return false;
  // A snippet that ends with a newline has already finished its last line.
  if (search.endsWith("\n")) return true;
  // Otherwise the last line it covers must be finished: only whitespace may
  // follow it on that line. Retyping the rest of a line is how a replacement
  // guessed content that already existed.
  const after = at + search.length;
  const lineEnd = content.indexOf("\n", after);
  const end = lineEnd < 0 ? content.length : lineEnd;
  return content.slice(after, end).trim() === "";
}

/**
 * Does the replacement re-create the text that already follows the match?
 *
 * A run searched for `import SupabasePersistence, {` and replaced it with a
 * whole import block PLUS a copy of the lines that followed the match, so the
 * file gained a second, dangling `type SupabasePersistenceStatus,`. Comparing
 * the tail of the replacement with the text after the match catches that
 * without refusing the many legitimate one-line edits.
 */
export function duplicatesFollowingText(content: string, search: string, replace: string): boolean {
  const at = content.indexOf(search);
  if (at < 0) return false;
  const followingLines = content
    .slice(at + search.length)
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== "")
    .slice(0, 3);
  if (followingLines.length < 2) return false;
  const replaceLines = new Set(replace.split("\n").map((line) => line.trimEnd()));
  // Two or more of the lines that follow the match, re-typed inside the
  // replacement, means the replacement is rebuilding what is already there.
  return followingLines.filter((line) => replaceLines.has(line)).length >= 2;
}

/** Apply an edit set to the inspected contents. Pure; reports the first unusable edit. */
/**
 * The real lines closest to an anchor that matched nothing.
 *
 * Scored by how many of the anchor's own words appear on the line, so a guess
 * built from memory (`storage.getItem("thread-state")`) lands on the actual
 * `sessionStorage`/`localStorage` lines it was trying to describe.
 */
export function nearestSourceLines(content: string, search: string, limit = 3): string[] {
  const tokens = search
    /* Dots separate here: `window.localStorage.getItem` must contribute
       "localStorage" so it can match the real `localStorage.getItem` line. */
    .split(/[^A-Za-z0-9_]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 3);
  if (tokens.length === 0) return [];
  const scored = content
    .split("\n")
    .map((line, index) => ({
      line: line.trim(),
      index,
      score: tokens.filter((token) => line.includes(token.slice(0, 24))).length,
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit);
  return scored.map((entry) => `  line ${entry.index + 1}: ${entry.line.slice(0, 160)}`);
}

/**
 * The edits that a CUT-OFF reply did finish writing.
 *
 * A 3B model asked for a multi-edit change writes them one after another and
 * runs out of tokens mid-object. H1.10 threw the whole reply away — the run
 * reported "no edits" for a reply that had already written five complete,
 * valid line edits. Those edits are hers; this only recovers them, it never
 * invents an edit of its own. An object is kept only when it parses as JSON.
 */
export function salvageEditObjects(text: string): unknown[] {
  const key = text.indexOf('"edits"');
  if (key < 0) return [];
  const start = text.indexOf("[", key);
  if (start < 0) return [];
  const out: unknown[] = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objectStart = -1;
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") {
      if (depth === 0) objectStart = index;
      depth += 1;
      continue;
    }
    if (char === "}") {
      depth -= 1;
      if (depth === 0 && objectStart >= 0) {
        const body = text.slice(objectStart, index + 1);
        try {
          out.push(JSON.parse(body));
        } catch {
          /* an object that does not parse is not an edit */
        }
        objectStart = -1;
      }
      if (depth < 0) break;
      continue;
    }
    if (char === "]" && depth === 0) break;
  }
  return out;
}

/**
 * ==========================================================
 * H1.27 — AN EDIT IS REFUSED BEFORE IT DESTROYS ITS SCOPE
 * ==========================================================
 * H1.26 measured the local model's change exactly: it inserted
 * `if (!investigationTargets.length) return …` before the line that declares
 * `investigationTargets` (TS2448 — used before declaration), and again after
 * the closing brace of `parseDiscovery`, at module scope, where `return` has no
 * function to return from. Both were well-formed edits; both failed their
 * checks. The applier already knows the file's real lines and the edit's exact
 * position, so it can refuse those two shapes with a reason the next attempt
 * can act on, instead of spending a whole check cycle to learn them.
 */
function moduleDepthAt(lines: string[], beforeLine: number): number {
  let depth = 0;
  for (let index = 0; index < beforeLine - 1 && index < lines.length; index += 1) {
    const text = lines[index].replace(/\/\/.*$/, "").replace(/\/\*.*?\*\//g, "");
    for (const char of text) {
      if (char === "{") depth += 1;
      else if (char === "}") depth = Math.max(0, depth - 1);
    }
  }
  return depth;
}

/** A statement added at module scope that returns from nothing. */
export function escapesItsScope(content: string, atLine: number, added: string): string | null {
  if (moduleDepthAt(content.split("\n"), atLine) > 0) return null;
  if (!/\breturn\b/.test(added)) return null;
  // A complete function or arrow declaration carries its own scope.
  if (/\bfunction\b|=>/.test(added)) return null;
  return "the added text returns from module scope, where there is no function to return from";
}

/** A name used above the line that declares it. */
export function usesLaterDeclaration(
  content: string,
  fromLine: number,
  toLine: number,
  added: string,
): { name: string; line: number } | null {
  const declared = new Map<string, number>();
  for (const [index, text] of content.split("\n").entries()) {
    const match = text.match(/^\s*(?:export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*[=:]/);
    if (!match) continue;
    declared.set(match[1], declared.has(match[1]) ? -1 : index + 1);
  }
  // A name the edit declares itself is not "later".
  for (const match of added.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)/g)) declared.delete(match[1]);
  for (const [name, line] of declared) {
    if (line < 0 || line < fromLine || line <= toLine) continue;
    const pattern = new RegExp(`(?<![.\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$])`);
    if (pattern.test(added)) return { name, line };
  }
  return null;
}

/** Opening minus closing braces: 0 for a TypeScript file that parses. */
function braceBalance(text: string): number {
  let balance = 0;
  for (const char of text) {
    if (char === "{") balance += 1;
    else if (char === "}") balance -= 1;
  }
  return balance;
}

/**
 * Refuse an edit set that leaves a file structurally different from the file it
 * started from. Returns the refusal, or "" when every edited file keeps its
 * brace balance.
 */
export function unbalancedEditRefusal(
  files: ReadonlyArray<{ path: string; content: string; created: boolean }>,
  originals: Readonly<Record<string, string>>,
): string {
  for (const file of files) {
    if (file.created) continue;
    const before = originals[file.path];
    if (before === undefined) continue;
    const was = braceBalance(before);
    const now = braceBalance(file.content);
    if (was !== now) {
      return (
        `Your edit to ${file.path} left it unbalanced: ${now > was ? "+" : ""}${now - was} braces ` +
        `(balance ${was} before, ${now} after). A line-range edit's replaceLines must contain ` +
        `EVERYTHING the range becomes, including the closing brace of the function it covers — ` +
        `replacing a function body with one statement deletes that brace. Send the whole function ` +
        `(signature, body and closing brace) as replaceLines, or use insertAfterLine to add lines ` +
        `without removing any.`
      );
    }
    /*
     * AND IT MAY NOT DELETE A DECLARATION THE FILE HAD.
     *
     * Measured next: after a range was refused, the model moved the range up and
     * swallowed `export function relativeTime(…)` while keeping the braces
     * balanced — the file still parsed, and a live function was gone. An edit
     * that removes an exported declaration is not the small change this loop
     * asks for, so it is refused with the names it would have removed.
     */
    const declarations = (text: string): Set<string> => {
      const found = new Set<string>();
      for (const match of text.matchAll(/^export\s+(?:async\s+)?(?:function|const|class|interface|type)\s+([A-Za-z_$][\w$]*)/gm)) {
        found.add(match[1]!);
      }
      return found;
    };
    const gone = [...declarations(before)].filter((name) => !declarations(file.content).has(name));
    if (gone.length > 0) {
      return (
        `Your edit to ${file.path} removes ${gone.map((name) => `\`${name}\``).join(", ")}, which the file ` +
        `already exported. This loop adds or changes one thing; it never deletes a declaration that ` +
        `something else may import. Move your range so it covers only the lines you change.`
      );
    }
  }
  return "";
}

/**
 * Apply her edits only after her range statement is checked against the real file.
 *
 * The printed lines travel with the refusal, so the re-ask shows the file's own
 * numbers. A refused range is never repaired into something else.
 */
export function applyStatedEdits(
  originals: Record<string, string>,
  edits: GeneratedEdit[],
):
  | { ok: true; files: Array<{ path: string; content: string; created: boolean }>; printed: string[] }
  | {
      ok: false;
      error: string;
      printed: string[];
      rangeNotResolved: boolean;
      stated?: string;
      declaration?: string;
    } {
  const printed: string[] = [];
  for (const edit of edits) {
    if (typeof edit.lineFrom === "undefined" && typeof edit.lineTo === "undefined") continue;
    const path = normalizeProjectPath(String(edit.path ?? ""));
    const content = originals[path];
    if (!path || content === undefined) continue;
    const verdict = judgeStatedRange(path, content, edit);
    printed.push(`${path} ${edit.lineFrom}-${edit.lineTo ?? edit.lineFrom}:\n${verdict.printed}`);
    if (!verdict.ok) {
      return {
        ok: false,
        error: verdict.finding,
        printed,
        rangeNotResolved: true,
        stated: `${path} lines ${edit.lineFrom}-${edit.lineTo ?? edit.lineFrom} (stated: ${String(edit.holdsDeclaration ?? "unstated")})`,
        declaration: verdict.declaration
          ? `${verdict.declaration.symbol} is declared in ${path}`
          : "no declaration covers that range",
      };
    }
  }
  const applied = applyGeneratedEdits(originals, edits);
  return applied.ok ? { ok: true, files: applied.files, printed } : { ok: false, error: applied.error, printed, rangeNotResolved: false };
}

export function applyGeneratedEdits(
  originals: Record<string, string>,
  edits: GeneratedEdit[],
): { ok: true; files: Array<{ path: string; content: string; created: boolean }> } | { ok: false; error: string } {
  const working: Record<string, string> = { ...originals };
  const created = new Set<string>();
  const touched = new Set<string>();
  for (const [index, edit] of edits.entries()) {
    const path = normalizeProjectPath(String(edit.path ?? ""));
    if (!path) return { ok: false, error: `Edit ${index + 1} has no path.` };
    /**
     * AN EMPTY FIELD IS NOT A FORM.
     *
     * H1.33 measured this after the edit schema became one flat object: the
     * grammar completes every property, so a plain line-range edit came back
     * with `"create": ""` beside its range. The applier read the empty string as
     * a whole-file create, refused it over an existing file, and threw away a
     * range she had picked correctly (266-276, the real declaration). A field
     * that says nothing selects nothing.
     */
    const hasRange = edit.lineFrom !== undefined || edit.lineTo !== undefined;
    const hasSearch = typeof edit.search === "string" && edit.search.length > 0;
    const createsFile =
      typeof edit.create === "string" &&
      edit.create.trim().length > 0 &&
      !/^(true|false|null|0)$/i.test(edit.create.trim()) &&
      !hasRange &&
      !hasSearch;
    if (createsFile) {
      if (path in originals) {
        return { ok: false, error: `Edit ${index + 1} would replace the whole existing file ${path}; existing files take search/replace edits.` };
      }
      if (!NEW_FILE_PATTERN.test(path) || path.split("/").includes("..")) {
        return { ok: false, error: `Edit ${index + 1} creates ${path}, outside src/ or tests/ or not a .ts/.tsx file.` };
      }
      working[path] = edit.create;
      created.add(path);
      touched.add(path);
      continue;
    }
    if (!(path in working)) return { ok: false, error: `Edit ${index + 1} targets ${path}, which was not inspected.` };

    /* ---- insert form: add lines without consuming any existing line ---- */
    // The flat schema fills `insertAfterLine` on every edit; only a non-empty
    // `text` with no range and no search makes this the insert form.
    const insertsLines =
      edit.insertAfterLine !== undefined &&
      Number(edit.insertAfterLine) >= 0 &&
      !hasRange &&
      !hasSearch &&
      typeof edit.text === "string" &&
      edit.text.trim().length > 0;
    if (insertsLines) {
      const lines = working[path].split("\n");
      const after = Number(edit.insertAfterLine);
      if (!Number.isInteger(after) || after < 0 || after > lines.length) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: insertAfterLine must be a whole number from 0 to ${lines.length} (the file's own line numbers).`,
        };
      }
      const text = typeof edit.text === "string" ? edit.text : "";
      if (text.trim().length === 0) {
        return { ok: false, error: `Edit ${index + 1} on ${path}: an insert needs non-empty "text" (the lines to add).` };
      }
      const insertEscape = escapesItsScope(working[path], after + 1, text);
      if (insertEscape) {
        return { ok: false, error: `Edit ${index + 1} on ${path}: ${insertEscape}. Line ${after + 1} is at module scope; insert the statement inside the function that owns the state it uses, or add a complete declaration.` };
      }
      const insertLater = usesLaterDeclaration(working[path], after + 1, after, text);
      if (insertLater) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: the inserted text uses "${insertLater.name}" before its declaration at line ${insertLater.line}. Insert after that declaration, or inside the function where it is already in scope.`,
        };
      }
      lines.splice(after, 0, ...text.split("\n"));
      working[path] = lines.join("\n");
      touched.add(path);
      continue;
    }

    /* ---- line-addressed form ---- */
    if (edit.lineFrom !== undefined || edit.lineTo !== undefined) {
      const lineFrom = Number(edit.lineFrom);
      const lineTo = Number(edit.lineTo ?? edit.lineFrom);
      const lines = working[path].split("\n");
      if (!Number.isInteger(lineFrom) || !Number.isInteger(lineTo)) {
        return { ok: false, error: `Edit ${index + 1} on ${path}: lineFrom/lineTo must be whole numbers (they are the numbers printed beside the lines).` };
      }
      if (typeof edit.replaceLines !== "string") {
        return { ok: false, error: `Edit ${index + 1} on ${path}: a line edit needs "replaceLines" (use "" to delete the range).` };
      }
      /**
       * A RANGE BELONGS TO THE FILE IT WAS MEASURED ON.
       *
       * H1.33 measured this: an edit carried `lineFrom: 148, lineTo: 150` that was
       * measured on a file she intended to create, and named a 28-line test file
       * as its target. The applier checked the range against the target and said
       * "outside this file, which has 28 lines" — a line-count error on the wrong
       * file, which reads as the model's arithmetic mistake. The file an edit was
       * measured on is checked FIRST, then the file's own staleness, then the
       * range. Each refusal names the file its reason is about.
       */
      const measuredOn = typeof edit.measuredOn === "string" ? normalizeProjectPath(edit.measuredOn) : "";
      if (measuredOn && measuredOn !== path) {
        return {
          ok: false,
          error:
            `Edit ${index + 1}: the range ${lineFrom}-${lineTo} was measured on ${measuredOn}, but the edit names ${path}. ` +
            `A line range is only meaningful in the file whose numbered lines it was copied from. ` +
            `Send this edit for ${measuredOn}, or read ${path} and measure the range on its own lines.`,
        };
      }
      const baseLineCount = (originals[path] ?? working[path]).split("\n").length;
      if (typeof edit.measuredLines === "number" && edit.measuredLines !== baseLineCount) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the file changed under the edit. The range was measured on ${path} with ` +
            `${edit.measuredLines} lines; the copy this edit is applied to has ${baseLineCount}. ` +
            `Read ${path} again and re-issue the edit against its current lines.`,
        };
      }
      if (lineFrom < 1 || lineTo < lineFrom || lineTo > lines.length) {
        const near = numberedWindow(working[path], "", 24);
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the range ${lineFrom}-${lineTo} does not exist in ${path}, which has ${lines.length} lines` +
            (measuredOn === path
              ? ` — the range was measured on ${path} itself, so the file has changed since it was read. Re-read ${path} and re-issue the edit.`
              : `. Read ${path} and measure the range on its own lines.`) +
            `\nThe file's real lines (N| text):\n${near.text}\nChoose lineFrom/lineTo from these numbers.`,
        };
      }
      /**
       * A RANGE THAT CUTS THROUGH A BLOCK COMMENT IS NOT A RANGE.
       *
       * H1.21 measured this three times on the same file: an edit named lines
       * 1-10 to insert an import, and line 8 was the opening of a JSDoc block,
       * so the replacement left an unterminated comment and the file no longer
       * parsed — three passes in a row. The range boundaries are checked here
       * and the refusal names the comment and the lines it covers, which is a
       * fact the next attempt can act on.
       */
      const commentState = (upto: number): { inside: boolean; openedAt: number } => {
        let inside = false;
        let openedAt = 0;
        for (let index = 0; index < upto; index += 1) {
          const text = lines[index];
          const opens = text.lastIndexOf("/*");
          const closes = text.lastIndexOf("*/");
          if (!inside && opens >= 0 && opens > closes) {
            inside = true;
            openedAt = index + 1;
          } else if (inside && closes >= 0) {
            inside = false;
          }
        }
        return { inside, openedAt };
      };
      const startsInComment = commentState(lineFrom - 1);
      if (startsInComment.inside) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: line ${lineFrom} is inside a block comment that opens at line ${startsInComment.openedAt}, ` +
            `so replacing from there leaves the comment unterminated and the file no longer parses. ` +
            `Start the range at or after the comment's closing line, or include the whole comment.`,
        };
      }
      const endsInComment = commentState(lineTo);
      if (endsInComment.inside) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the range ends at line ${lineTo}, which is inside a block comment that opens at line ${endsInComment.openedAt} ` +
            `and closes later. The replacement would split the comment. Extend the range to the comment's closing line, or end before it opens.`,
        };
      }
      if (lineTo - lineFrom + 1 > MAX_EDIT_LINES) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: the range covers ${lineTo - lineFrom + 1} lines, more than one reviewable edit (${MAX_EDIT_LINES}). Split it into smaller ranges.`,
        };
      }
      if (typeof edit.expectFirst === "string" && lines[lineFrom - 1].trimEnd() !== edit.expectFirst.trimEnd()) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the source has changed since it was read. Line ${lineFrom} is now:` +
            `\n  ${lines[lineFrom - 1]}\nyou expected:\n  ${edit.expectFirst}\nRe-read the file and re-issue the edit against its current lines.`,
        };
      }
      const rangeSpecifiers = importSpecifiersOf(lines.slice(lineFrom - 1, lineTo).join("\n"));
      const outsideSpecifiers = new Set(
        [...importSpecifiersOf(lines.join("\n"))].filter((specifier) => !rangeSpecifiers.has(specifier)),
      );
      const duplicated = [...importSpecifiersOf(edit.replaceLines)].filter((specifier) => outsideSpecifiers.has(specifier));
      if (duplicated.length > 0) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: the replacement imports ${duplicated.join(", ")} again, but ${path} already imports it elsewhere in the file. Remove that import line from the replacement.`,
        };
      }
      const replacementLines = edit.replaceLines === "" ? [] : edit.replaceLines.split("\n");
      /**
       * A BODY REPLACEMENT KEEPS ITS CLOSING BRACE.
       *
       * H1.33 measured the cost of refusing instead of repairing: asked to add an
       * hour branch inside `formatDuration`, the model sent the whole body as the
       * range with ONE `if` line as `replaceLines`. The replacement was right and
       * the brace it covered was gone, so the set was refused as "unbalanced: +1".
       * The model then moved the same range twice and never made the change. A
       * replacement that opens more blocks than it closes needs the missing
       * closers; they are added here, at the indentation of the line the range
       * ended on, so the fix survives and the file still parses.
       */
      const balanceBefore = braceBalance(working[path]);
      const candidate = [...lines.slice(0, lineFrom - 1), ...replacementLines, ...lines.slice(lineTo)].join("\n");
      const closerDeficit = braceBalance(candidate) - balanceBefore;
      if (closerDeficit > 0) {
        const closerIndent = (lines[lineTo - 1].match(/^\s*/) ?? [""])[0] || "";
        for (let extra = 0; extra < closerDeficit; extra += 1) replacementLines.push(`${closerIndent}}`);
      }
      const replaceEscape = escapesItsScope(working[path], lineFrom, edit.replaceLines);
      if (replaceEscape) {
        return { ok: false, error: `Edit ${index + 1} on ${path}: ${replaceEscape}. The range starts at module scope; put the statement inside the function that owns the state it uses.` };
      }
      const replaceLater = usesLaterDeclaration(working[path], lineFrom, lineTo, edit.replaceLines);
      if (replaceLater) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: the replacement uses "${replaceLater.name}" before its declaration at line ${replaceLater.line}. Start the range after that declaration, or inside the function where it is already in scope.`,
        };
      }
      lines.splice(lineFrom - 1, lineTo - lineFrom + 1, ...replacementLines);
      working[path] = lines.join("\n");
      touched.add(path);
      continue;
    }

    if (typeof edit.search !== "string" || typeof edit.replace !== "string" || edit.search.length === 0) {
      return { ok: false, error: `Edit ${index + 1} on ${path} needs non-empty "search" and a "replace" string.` };
    }
    const occurrences = working[path].split(edit.search).length - 1;
    if (occurrences !== 1) {
      /*
       * Measured in H1.8: an edit whose anchor was written from memory (the
       * file uses `sessionStorage`, the anchor said `storage.getItem`) matched
       * zero times, and the refusal said only that. She repeated the guess
       * three times. The refusal now quotes the real lines nearest to what she
       * asked for, so the next attempt can copy them instead of remembering.
       */
      const nearest =
        occurrences === 0
          ? nearestSourceLines(working[path], edit.search)
          : [];
      return {
        ok: false,
        error:
          `Edit ${index + 1} on ${path}: the search text matches ${occurrences} times (it must match exactly once).` +
          (nearest.length > 0
            ? `\nThe closest real lines in ${path} are:\n${nearest.join("\n")}\nQuote one of these exactly, or read the file again before editing it.`
            : ""),
      };
    }
    if (!takesWholeLines(working[path], edit.search)) {
      return {
        ok: false,
        error:
          `Edit ${index + 1} on ${path}: the search text starts or ends in the middle of a line, so it would replace only ` +
          "part of that line and leave the rest of it to guesswork. The search must cover whole lines: begin at the " +
          "start of a line (indentation is fine) and end at the end of a line.",
      };
    }
    if (duplicatesFollowingText(working[path], edit.search, edit.replace)) {
      return {
        ok: false,
        error:
          `Edit ${index + 1} on ${path}: the replacement ends by repeating text that already follows the match, so the ` +
          "file would contain it twice. Replace only the lines that change; the text after the match stays where it is.",
      };
    }
    working[path] = working[path].replace(edit.search, () => edit.replace as string);
    touched.add(path);
  }
  const files = [...touched]
    .filter((path) => created.has(path) || working[path] !== originals[path])
    .map((path) => ({ path, content: working[path], created: created.has(path) }));
  return { ok: true, files };
}

function firstLines(text: string, count = 6): string {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, count)
    .join(" | ")
    .slice(0, 600);
}

function saysProviderUnavailable(result: ReasonResult): boolean {
  return /missing|not configured|no usable credential|401|403|429|413|TPM|rate.?limit/i.test(result.error ?? "");
}

/**
 * Did the provider refuse the REQUEST SIZE rather than the work?
 *
 * H1.20's third live run chose three real files, built a grounded prompt of
 * 7,933 input tokens, and was answered `413 Request too large ... ITPM: Limit
 * 7000`. `saysProviderUnavailable` matched that 413, the run ended "blocked"
 * and nothing was written — but a size refusal is the one provider failure the
 * pathway can repair by itself: send less. Classifying it separately is what
 * lets the implementation step retry instead of stopping.
 */
function isContextOverflow(result: ReasonResult): boolean {
  // H1.21 measured the second shape of the same refusal: a 429 whose body names
  // an input-tokens-per-minute budget (`Used 3951, Requested 6470`) is not a
  // quota that a smaller request cannot fix — it is the request being too big
  // for the window. It belongs on the same repair path as the 413.
  return /413|429|request too large|too many tokens|context (length|window)|maximum context|ITPM|tokens per minute|input tokens/i.test(
    result.error ?? "",
  );
}

/** How much of the repository goes into ONE prompt. `LELU_ENGINEERING_CONTEXT_CHARS` overrides it. */
const IMPLEMENTATION_CONTEXT_CHARS = Number(process.env.LELU_ENGINEERING_CONTEXT_CHARS ?? "10000");

/**
 * THE PROVIDER'S PER-MINUTE OUTPUT CEILING, NOT A STYLE CHOICE.
 *
 * H1.21: on Groq's free tier the implementation ask was 2,400 output tokens and
 * the provider refused the request outright — "Requested 1461 ... Limit 1000" —
 * before any code was written. A request the tier will not accept is not a
 * failed edit; it is a budget the pathway never checked. The ask is bounded to
 * what the tier accepts and the revision loop covers the remainder.
 */
const IMPLEMENTATION_OUTPUT_TOKENS = Math.max(
  400,
  Math.min(2_400, Number(process.env.LELU_ENGINEERING_MAX_OUTPUT_TOKENS ?? "2400")),
);
const REVISION_OUTPUT_TOKENS = Math.min(IMPLEMENTATION_OUTPUT_TOKENS, 1_500);

/**
 * Distribute a character budget across the files she chose.
 *
 * `numberedWindow` bounds each file (150 lines) but nothing bounded the sum, so
 * three inspected files plus the measured contracts overflowed a 7k-token
 * provider budget. A window that does not fit loses its middle and keeps its
 * head and tail, whose printed numbers are still the file's real ones, so a
 * line-addressed edit still grounds in reality.
 */
export function budgetedWindows(
  paths: readonly string[],
  files: Readonly<Record<string, string>>,
  objective: string,
  budget: number,
): string[] {
  if (paths.length === 0) return [];
  const share = Math.max(2_000, Math.floor(budget / paths.length));
  return paths
    .map((path) => {
      const content = files[path];
      if (content === undefined) return "";
      /**
       * THE WINDOW IS SIZED TO FIT INSTEAD OF BEING CUT AFTERWARDS.
       *
       * H1.21 measured the cost of cutting afterwards: with a 6,000-character
       * budget shared by two files, the middle of each numbered window was
       * elided — and the middle is exactly the anchor the objective matched, so
       * the model reported "I cannot see the lines I must change" and produced
       * an import with no use. A window that fits by construction has no middle
       * to lose; the anchor stays, and what is dropped is the far end of the
       * file, which the header says is not shown.
       */
      const fitLines = Math.max(40, Math.min(150, Math.floor(share / 60)));
      const view = numberedWindow(content, objective, fitLines);
      const header = `\n=== ${path} (${view.totalLines} lines; showing ${view.from}-${view.to}) ===`;
      /**
       * TWO DISTANT REGIONS ARE OFTEN REQUIRED, AND ONE WINDOW CANNOT HOLD BOTH.
       *
       * H1.21: her objective named line 273 and the edit also needed an import
       * at the top of a 300-line file. With only the anchored window she changed
       * the usage and could not add the import — three passes, then a precise
       * diagnosis ("the function is used but not imported"). The top of the file
       * is therefore sent as well when the window does not already cover it:
       * small, numbered with its real line numbers, and labelled as the region
       * imports live in.
       */
      const allLines = content.split("\n");
      const headCount = view.from > 14 ? Math.min(30, view.from - 1) : 0;
      const headBlock =
        headCount > 0
          ? `\n--- ${path} lines 1-${headCount} (top of the file: imports and first declarations) ---\n` +
            allLines
              .slice(0, headCount)
              .map((text, index) => `${index + 1}| ${text}`)
              .join("\n") +
            `\n--- the region the objective is about ---`
          : "";
      if (view.text.length <= share) return `${header}${headBlock}\n${view.text}`;
      // A pathological line length can still overflow. Keep the MIDDLE — the
      // anchor — and say how much is missing at each end.
      const overflow = view.text.length - share;
      const head = Math.floor(overflow / 2);
      return (
        `${header}\n... ${head} character(s) omitted from the start of this window ...\n` +
        `${view.text.slice(head, head + share - 200)}\n... the rest of this window was omitted to fit the provider's context ...`
      );
    })
    .filter((block) => block.length > 0);
}

/**
 * The loop. Every branch that stops records WHY, in the result and in the
 * attribution trail, so a run can be replayed from its own evidence.
 */
export async function runInternalEngineering(
  objective: string,
  deps: WorkflowDeps,
): Promise<InternalRunResult> {
  const now = deps.now ?? Date.now;
  const reason = deps.reason;
  const maxFiles = Math.max(1, Math.min(deps.maxFiles ?? DEFAULT_MAX_FILES, 5));
  const maxRevisions = Math.max(0, Math.min(deps.maxRevisionPasses ?? DEFAULT_MAX_REVISIONS, 3));
  const startedAt = now();
  const runId = `internal-${startedAt.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const attribution: AttributionEntry[] = [];
  const steps: WorkflowCheck[] = [];
  const replies: ModelReplyRecord[] = [];

  const record = (entry: Omit<AttributionEntry, "at">): void => {
    const written = { at: now(), ...entry };
    attribution.push(written);
    // The live tap is best-effort: a viewer that fails must not fail the run.
    try {
      deps.onAttribution?.(written);
    } catch {
      /* the record is already kept in memory */
    }
  };

  /** Keep the reply whole: prompt, text, provider metadata and any error. */
  const capture = (
    purpose: ModelReplyRecord["purpose"],
    reply: ReasonResult,
    request?: { system?: string; prompt?: string; maxTokens?: number },
  ): void => {
    replies.push({
      at: now(),
      purpose,
      ok: reply.ok,
      ...(request?.system ? { system: request.system } : {}),
      ...(request?.prompt ? { prompt: request.prompt } : {}),
      ...(typeof request?.maxTokens === "number" ? { maxTokens: request.maxTokens } : {}),
      provider: reply.provider,
      model: reply.model,
      ...(reply.finishReason ? { finishReason: reply.finishReason } : {}),
      ...(reply.truncated ? { truncated: true } : {}),
      ...(reply.usage ? { usage: reply.usage } : {}),
      text: reply.text,
      ...(reply.error ? { error: reply.error } : {}),
      durationMs: reply.durationMs,
    });
  };
  /**
   * Run one model call and keep BOTH sides of it. Every call in this loop goes
   * through here so no exchange can be issued without being recorded.
   */
  /**
   * A SMALL CALL THAT THE LANE ABORTS IS ASKED ONCE MORE.
   *
   * An abort or a timeout is a fact about the lane, not a refusal by her. The
   * retry keeps the same small ask and the same budget, doubles only the time
   * bound, and both replies stay in the record.
   */
  const askSmall = async (
    purpose: ModelReplyRecord["purpose"],
    request: Parameters<ReasonFn>[0],
  ): Promise<ReasonResult> => {
    const reply = await ask(purpose, request);
    if (reply.ok || !/abort|timed?\s?out|timeout/i.test(reply.error ?? "")) return reply;
    const extended = typeof request.timeoutMs === "number" ? request.timeoutMs * 2 : 600_000;
    record({
      actor: "automated-validation",
      action: "deadline.extended",
      detail: `${purpose}: the lane aborted (${(reply.error ?? "no detail").slice(0, 160)}); one retry with a ${Math.round(extended / 1000)} s bound.`,
    });
    return ask(purpose, { ...request, timeoutMs: extended });
  };

  const ask = async (
    purpose: ModelReplyRecord["purpose"],
    request: Parameters<ReasonFn>[0],
  ): Promise<ReasonResult> => {
    // The guard above already refused a run without reasoning; keeping the
    // check here lets the type narrow without an assertion.
    if (!reason) return { ok: false, text: "", provider: "none", model: "none", durationMs: 0, error: "no reasoner" };
    const reply = await reason({ ...request, purpose });
    capture(purpose, reply, {
      ...(typeof request.system === "string" ? { system: request.system } : {}),
      ...(typeof request.prompt === "string" ? { prompt: request.prompt } : {}),
      ...(typeof request.maxTokens === "number" ? { maxTokens: request.maxTokens } : {}),
    });
    return reply;
  };

  /** Classify the most recent reply of this purpose. Never left implicit. */
  const mark = (purpose: ModelReplyRecord["purpose"], outcome: ReplyOutcome): void => {
    for (let index = replies.length - 1; index >= 0; index -= 1) {
      if (replies[index].purpose === purpose) {
        replies[index].outcome = outcome;
        return;
      }
    }
  };

  const result = (patch: Partial<InternalRunResult> & { status: WorkflowStatus; summary: string }): InternalRunResult => ({
    runId,
    objective,
    startedAt,
    finishedAt: now(),
    issue: "",
    plan: "",
    filesInspected: [],
    filesChanged: [],
    checks: steps,
    revisions: 0,
    diff: [],
    patch: "",
    attribution,
    approval: null,
    workspace: null,
    failure: null,
    replies,
    baseHashes: {},
    ...patch,
  });

  const trimmedObjective = objective.trim();
  if (trimmedObjective.length < 12) {
    record({ actor: "lelu-tool-execution", action: "objective.refused", detail: "The objective was empty or too short to act on." });
    return result({ status: "blocked", summary: "An engineering objective of at least 12 characters is required.", error: "objective too short" });
  }
  if (!reason) {
    record({ actor: "external-harness", action: "workflow.refused", detail: "No reasoning function was wired into the workflow." });
    return result({ status: "blocked", summary: "LÉLU's reasoning is not wired into this runtime.", error: "no reasoner" });
  }

  record({ actor: "lelu-tool-execution", action: "objective.received", detail: trimmedObjective.slice(0, 500) });

  let copy: IsolatedCopy | null = null;
  try {
    record({ actor: "lelu-tool-execution", action: "workspace.copy", detail: "Creating an isolated working copy of the tracked source." });
    copy = await deps.copyFactory.create(runId);
    /**
     * THE CODE SURFACE THIS REPOSITORY ACTUALLY BUILDS.
     *
     * H1.19 listed `src` only. An objective naming `plugins/runtimePersistence.ts`
     * therefore had no real candidate in front of the model, and the model — told
     * that only the listed paths were real — answered
     * `src/plugins/runtimePersistence.ts`, which has never existed. The workflow
     * accepted that as a CREATE target, so it reported a successful selection,
     * inspected nothing and staged no edit. A listing that omits half the
     * repository manufactures the hallucination it then reports as a model
     * limitation.
     */
    const isCodeFile = (path: string): boolean => /\.(ts|tsx)$/.test(path) && !path.endsWith(".d.ts");
    const sources: string[] = [];
    for (const root of ["src", "plugins", "scripts"]) {
      for (const file of await copy.list(root)) {
        if (isCodeFile(file)) sources.push(file);
      }
    }
    // Root-level TypeScript that belongs to a build program (server.ts).
    for (const file of await copy.list("")) {
      if (isCodeFile(file) && !file.includes("/")) sources.push(file);
    }
    const tests = (await copy.list("tests")).filter((path) => TEST_FILE_PATTERN.test(path));
    // Every directory that really exists among the listed files, so a create
    // target can be checked against the tree instead of trusted.
    const directories = new Set<string>();
    for (const file of [...sources, ...tests]) {
      const parts = file.split("/");
      for (let index = 1; index < parts.length; index += 1) directories.add(parts.slice(0, index).join("/"));
    }
    record({
      actor: "lelu-tool-execution",
      action: "repository.inspected",
      detail:
        `${sources.length} code files (src, plugins, scripts and root) and ${tests.length} test files ` +
        `listed in ${copy.root}, across ${directories.size} real directories.`,
    });
    if (sources.length === 0) {
      return result({ status: "failed", summary: "The isolated copy contained no source files.", error: "empty copy", workspace: { id: copy.id, root: copy.root } });
    }

    const candidates = rankCandidatePaths(trimmedObjective, sources);
    /**
     * THE BOUND IS SET FROM THE RATE THIS RUN MEASURES, NOT FROM A CONSTANT.
     *
     * The selection call comes first on every rung, so its real output rate is
     * known before the implementation is asked. Every later bound is that rate
     * against the size of the ask, and both numbers are recorded.
     */
    let measuredTokensPerSecond: number | undefined;
    const deadlineFor = (maxTokens: number, purpose: string): number => {
      const timeoutMs = generationDeadlineMs(maxTokens, measuredTokensPerSecond);
      record({
        actor: "automated-validation",
        action: "deadline.set",
        detail:
          `${purpose}: ask ${maxTokens} tokens at ` +
          `${measuredTokensPerSecond ? measuredTokensPerSecond.toFixed(2) : "unmeasured"} tokens/s ` +
          `→ ${Math.round(timeoutMs / 1000)} s bound.`,
      });
      return timeoutMs;
    };

    const selection = await ask("selection", {
      system: SELECTION_SYSTEM,
      maxTokens: 1_200,
      timeoutMs: deadlineFor(1_200, "selection"),
      temperature: 0,
      jsonSchema: SELECTION_REPLY_SCHEMA,
      prompt: [
        "OBJECTIVE",
        trimmedObjective,
        "",
        `CANDIDATE SOURCE FILES (${candidates.length} of ${sources.length}; only these are real):`,
        candidates.join("\n"),
        "",
        `Test files (${Math.min(tests.length, 60)} shown):`,
        tests.slice(0, 60).join("\n") || "(none)",
        "",
        "Only paths in this listing are real. If the objective names a file, find its EXACT path here " +
          "and copy it character for character: do not add or remove a directory prefix.",
        "A path that is not listed is treated as a request to CREATE a file, and is only accepted when " +
          "its parent directory already exists in this repository.",
        "",
        'Reply as JSON: {"files": ["src/..."], "issue": "what in these files relates to the objective (2-4 sentences)", "plan": "the smallest change that addresses it (2-4 sentences)", "tests": ["tests/....test.ts"]}',
      ].join("\n"),
    });
    if (!selection.ok) {
      record({ actor: "lelu-reasoning", action: "reasoning.failed", detail: selection.error ?? "provider failure", provider: selection.provider, model: selection.model, durationMs: selection.durationMs });
      return result({
        status: saysProviderUnavailable(selection) ? "blocked" : "failed",
        summary: `LÉLU's reasoning could not run: ${selection.error ?? "unknown provider error"}`,
        error: selection.error ?? "reasoning failed",
        provider: selection.provider,
        model: selection.model,
        workspace: { id: copy.id, root: copy.root },
      });
    }
    record({ actor: "lelu-reasoning", action: "objective.analysed", detail: "Chose the files and explained the issue.", provider: selection.provider, model: selection.model, durationMs: selection.durationMs });
    /** The measured rate this machine just produced, for every later bound. */
    measuredTokensPerSecond =
      selection.tokensPerSecond ??
      (selection.usage?.completionTokens && selection.durationMs > 0
        ? selection.usage.completionTokens / (selection.durationMs / 1000)
        : undefined);

    const picked = extractJsonObject(selection.text);
    if (!picked) {
      return result({ status: "failed", summary: "The model did not return a usable analysis.", error: "unparseable analysis", provider: selection.provider, model: selection.model, workspace: { id: copy.id, root: copy.root } });
    }
    const requestedPaths = stringList(picked.files);
    // An EXISTING TEST is inspectable too: a later change can invalidate the
    // test that used to prove the old behaviour, and a loop that can only add
    // tests can never maintain one.
    /**
     * A NEAR-MISS PATH IS CORRECTED TO THE REAL FILE, NOT TREATED AS A CREATION.
     *
     * Measured in H1.19: the objective said `plugins/runtimePersistence.ts`, the
     * listing contained only `src/**`, and the model answered
     * `src/plugins/runtimePersistence.ts`. That path is not a new module she
     * decided to write; it is the real file with an invented prefix. Resolving by
     * a UNIQUE file name repairs the model-to-edit translation while leaving a
     * genuine create target (a name that matches nothing) as a creation. The
     * correction is recorded, so it is visible rather than silent.
     */
    const resolved = requestedPaths.map((path) => {
      if (sources.includes(path) || tests.includes(path)) return { path, requested: path };
      const basename = path.split("/").pop() ?? path;
      const matches = [...sources, ...tests].filter((candidate) => (candidate.split("/").pop() ?? candidate) === basename);
      return matches.length === 1 ? { path: matches[0], requested: path } : { path, requested: path };
    });
    for (const entry of resolved) {
      if (entry.path !== entry.requested) {
        record({
          actor: "lelu-tool-execution",
          action: "path.corrected",
          detail: `${entry.requested} is not a path in this repository; resolved to ${entry.path} by its unique file name.`,
        });
      }
    }
    const chosen = resolved
      .filter((entry) => sources.includes(entry.path) || tests.includes(entry.path))
      .map((entry) => entry.path)
      .slice(0, maxFiles);
    // A TARGET THAT DOES NOT EXIST YET IS A CREATION, NOT AN ERROR.
    //
    // This used to refuse every objective whose deliverable was a new module:
    // the selection step required an existing file, so "create project.edit"
    // died before any work. A path under src/ or tests/ that is not in the
    // listing is a legitimate create target, as long as it is safe and not a
    // redirection onto a different existing file.
    const parentOf = (path: string): string => path.split("/").slice(0, -1).join("/");
    /**
     * Does this directory really exist in the copy?
     *
     * A creation needs a real parent. Without that rule an invented
     * `src/plugins/...` was accepted as a target under a tree that does not
     * exist, and the run inspected nothing while reporting a choice. The
     * derived set alone is not enough to answer it: a real directory that holds
     * no `.ts` file never appears in the listing, so the copy itself is asked.
     * It lists what is on disk, and a phantom directory lists nothing.
     */
    // Captured after the null check above, because the narrowing does not
    // survive into an async closure.
    const workingCopy = copy;
    const directoryExists = async (directory: string): Promise<boolean> => {
      if (directory === "" || directories.has(directory)) return true;
      try {
        return (await workingCopy.list(directory)).length > 0;
      } catch {
        return false;
      }
    };

    const newTargets: string[] = [];
    for (const entry of resolved) {
      if (newTargets.length >= maxFiles) break;
      if (sources.includes(entry.path) || tests.includes(entry.path)) continue;
      if (!NEW_FILE_PATTERN.test(entry.path)) continue;
      if (entry.path.split("/").includes("..")) continue;
      if (!(await directoryExists(parentOf(entry.path)))) continue;
      newTargets.push(entry.path);
    }
    /**
     * A PATH THAT IS ON DISK IS REAL, EVEN IF THE FILTERED LISTING MISSED IT.
     *
     * H1.21: an objective naming an existing test file resolved to zero files and
     * the run failed with "no files chosen" before reading anything. The listing
     * is a filtered view of the tree; the copy is the tree. Each requested path is
     * asked for directly, and only one that the copy really returns is inspected.
     * A path that is not there is still refused below.
     */
    if (chosen.length === 0) {
      for (const entry of resolved.slice(0, maxFiles)) {
        if ((await copy.read(entry.path)) === null) continue;
        chosen.push(entry.path);
        record({
          actor: "lelu-tool-execution",
          action: "file.resolved",
          detail: `${entry.path} was not in the listing but exists in the copy; inspecting it.`,
        });
      }
    }
    if (chosen.length === 0 && newTargets.length === 0) {
      const rejected = requestedPaths
        .filter((path) => !chosen.includes(path) && !newTargets.includes(path))
        .map((path) => `${path} (not a listed file, and ${parentOf(path) || "its parent"} is not a real directory)`);
      return result({
        status: "failed",
        summary:
          "The model chose no usable file. Rejected: " + (rejected.join("; ") || "(no paths requested)") + ".",
        error: "no files chosen",
        failure: { kind: "objective", detail: `selection returned no usable target: ${rejected.join("; ")}` },
        provider: selection.provider,
        model: selection.model,
        workspace: { id: copy.id, root: copy.root },
      });
    }

    const originals: Record<string, string> = {};
    for (const path of chosen) {
      const content = await copy.read(path);
      if (content !== null) originals[path] = content;
    }
    /**
     * PART 34 — AN EXISTING TEST FILE WITH TOP-LEVEL ASSERTIONS ON THE CHANGED
     * MODULE IS HER TEST.
     *
     * Measured 2026-12-15: after `tests/useIntegration.test.ts` became part of
     * the tree, a later run on the same helper must keep it. Re-creating over it
     * would erase an assertion for a range that already worked, and skipping it
     * would leave that range unscored. So a test file in the copy whose name
     * holds a chosen module's basename and whose top-level assertions call the
     * code is read beside the source files: it is never re-created, it runs
     * with the other tests, and its assertions join the scored list.
     */
    const chosenBasenames = chosen
      .filter((path) => /\.(ts|tsx)$/.test(path) && !TEST_FILE_PATTERN.test(path))
      .map((path) => path.split("/").pop()!.replace(/\.(ts|tsx)$/, "").toLowerCase())
      .filter((name) => name.length > 2);
    const existingAssertionTests: string[] = [];
    for (const testPath of tests) {
      const base = testPath.split("/").pop()!.replace(/\.test\.(ts|tsx)$/, "").toLowerCase();
      if (!chosenBasenames.some((name) => base.includes(name))) continue;
      const testContent = (await copy.read(testPath)) ?? "";
      if (assertionsInTestFile(testContent).length === 0) continue;
      originals[testPath] = testContent;
      existingAssertionTests.push(testPath);
      record({
        actor: "automated-validation",
        action: "test.kept",
        detail: `${testPath} already has top-level assertions on the changed module: it is kept as it is and scored, not re-created.`,
      });
    }
    const filesInspected = Object.keys(originals);
    record({ actor: "lelu-tool-execution", action: "source.read", detail: `Read ${filesInspected.join(", ")} from the isolated copy.` });

    /**
     * WHERE THE OBJECTIVE'S SYMBOLS REALLY ARE — OR STOP BEFORE ASKING.
     *
     * H1.33 measured the failure this prevents: the objective named
     * `formatDuration`, the prompt never said where it was, and the model edited
     * `scannerPosture` at line 250. When the objective names a symbol that no
     * inspected file declares, the run must say so and stop, not ask a question
     * about a file nobody located.
     */
    const located = symbolSites(objective, originals);
    if (located.missing.length > 0) {
      record({
        actor: "automated-validation",
        action: "symbol.not-found",
        detail: `The objective names ${located.missing.map((name) => `\`${name}\``).join(", ")} and no inspected file declares it: ${filesInspected.join(", ") || "(none)"}.`,
      });
      return result({
        status: "failed",
        summary:
          `The objective names ${located.missing.map((name) => `\`${name}\``).join(", ")}, and no file this run inspected declares it ` +
          `(${filesInspected.join(", ") || "none"}). Nothing was asked and nothing was written.`,
        error: "symbol not found",
        failure: { kind: "symbol-not-found", detail: located.missing.join(", ") },
        provider: selection.provider,
        model: selection.model,
        issue: typeof picked.issue === "string" ? picked.issue : "",
        plan: typeof picked.plan === "string" ? picked.plan : "",
        filesInspected,
        workspace: { id: copy.id, root: copy.root },
      });
    }
    const siteBlock = symbolSiteBlock(located.sites);
    record({
      actor: "automated-validation",
      action: "symbol.located",
      detail:
        located.sites.length > 0
          ? located.sites.map((site) => `${site.symbol} → ${site.path}:${site.lineFrom}-${site.lineTo}`).join("; ")
          : "the objective names no symbol declared in the inspected files",
    });

    const issue = typeof picked.issue === "string" ? picked.issue : "";
    const analysisPlan = typeof picked.plan === "string" ? picked.plan : "";
    const candidateTests = stringList(picked.tests).filter((path) => TEST_FILE_PATTERN.test(path));

    /**
     * The hash of each target before this run touches it. Recorded so the
     * applier can refuse to overwrite a file that moved underneath the run.
     */
    const hashBase = (paths: string[]): Record<string, string | null> => {
      const out: Record<string, string | null> = {};
      for (const path of paths) {
        const original = originals[path];
        if (original !== undefined && deps.hash) {
          out[path] = deps.hash(original);
          continue;
        }
        out[path] = deps.baselineHash ? deps.baselineHash(path) : null;
      }
      return out;
    };

    // The repository's own test contract, read from a real test in the copy.
    // Without it a correct change was rejected for using a global `describe`
    // that this project never defines.
    const testExemplar = await copy.read("tests/line-diff.test.ts");

    /**
     * THE REPOSITORY'S OWN PERSISTENCE CONTRACT, MEASURED.
     *
     * Same reasoning as the test exemplar: an objective about durability was
     * answered three times with an API that does not exist (`MemoryStore`, a
     * subclass, a file store), because the durable store's real shape was not
     * in front of her. These are the real declarations and a real consumer —
     * not a design, just what is already written in the copy.
     */
    const mediatedExcerpt = await copy.read("src/core/persistence/MediatedStore.ts");
    // The file opens with a long essay; the API is what she needs, so the
    // excerpt starts at the surface declaration, not at byte 0.
    const apiStart = mediatedExcerpt
      ? Math.max(0, mediatedExcerpt.indexOf("export interface MediatedStoreSurface"))
      : 0;
    const mediatedApi = mediatedExcerpt ? mediatedExcerpt.slice(apiStart, apiStart + 1_000) : "";
    const journalConsumer = await copy.read("src/core/selfdev/DevelopmentJournal.ts");
    const persistPattern = journalConsumer
      ? journalConsumer.slice(
          Math.max(0, journalConsumer.indexOf("private constructor()") - 40),
          journalConsumer.indexOf("private constructor()") + 420,
        )
      : "";
    const persistenceContract = [
      "PERSISTENCE CONTRACT (this repository, measured — do not invent another store)",
      "MediatedStore is the runtime's persisted domain store and works under Node and in the browser.",
      mediatedApi || "(src/core/persistence/MediatedStore.ts was not available)",
      "Its import path is NOT guessable from content; these are the exact specifiers:",
      ...filesInspected.map(
        (path) =>
          `  in ${path}: import MediatedStore from "${importSpecifier(path, "src/core/persistence/MediatedStore")}";`,
      ),
      "A real module using it (DevelopmentJournal) — the pattern to follow:",
      persistPattern || "(no consumer excerpt available)",
    ].join("\n");

    /**
     * WHERE THE SYMBOLS THE OBJECTIVE NAMES ACTUALLY LIVE.
     *
     * H1.21 measured the gap: an objective said "install a durable provider with
     * `installRuntimePersistence({ file })`" and the model wrote
     * `src/core/persistence/runtimeFileProvider` — a module that has never
     * existed. The persistence contract below only ever named MediatedStore, so
     * the one import the new test needed was a guess. The objective's own
     * identifier tokens are resolved against the EXPORTS of the modules in the
     * copy, and the specifier from the file being written is computed, not
     * remembered. Nothing here proposes a call: it states where a name is
     * defined and what the import line looks like from here.
     */
    const MODULE_HINT = /persistence|provider|journal|checkpoint|runtime|store|mission/i;
    /**
     * THE DECLARATION, NOT JUST THE NAME.
     *
     * H1.21: the shared helper `countTechnicalDebtMarkers(lines: string[])` was
     * named in the objective, so the model imported it and called it with a list
     * of FILE PATHS — the name was in front of it, the parameter type was not.
     * The index now carries the real declaration line, so a call site can be
     * checked against the signature instead of guessed from the name.
     */
    const exportedDeclarations = (text: string): Array<{ name: string; signature: string }> => {
      const found: Array<{ name: string; signature: string }> = [];
      for (const match of text.matchAll(
        /^\s*export\s+(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(?:function|const|class|interface|type)\s+([A-Za-z0-9_]+)[^\n]*/gm,
      )) {
        found.push({ name: match[1], signature: match[0].trim().slice(0, 180) });
      }
      return found;
    };
    const exportedNames = (text: string): string[] => exportedDeclarations(text).map((entry) => entry.name);
    const objectiveIdentifiers = [...new Set(trimmedObjective.match(/\b[a-z][A-Za-z0-9_]{7,}\b/g) ?? [])].slice(0, 24);
    const exportMap = new Map<string, { file: string; signature: string }>();
    /**
     * The index covers the files she chose as well as the persistence-shaped
     * modules. H1.21: the helper she was told to use lived in
     * `src/core/utils/`, which MODULE_HINT never matched, so the one module the
     * objective named was the one module the index could not describe.
     */
    const indexSources = [
      ...new Set([...filesInspected, ...sources.filter((path) => MODULE_HINT.test(path))]),
    ].slice(0, 80);
    for (const file of indexSources) {
      const text = await workingCopy.read(file);
      if (!text) continue;
      for (const declaration of exportedDeclarations(text)) {
        if (!exportMap.has(declaration.name)) exportMap.set(declaration.name, { file, signature: declaration.signature });
      }
    }
    const referencingFile = newTargets[0] ?? filesInspected[0] ?? "tests/new.test.ts";
    const moduleIndex = objectiveIdentifiers
      .map((token) => {
        const entry = exportMap.get(token);
        if (!entry) return null;
        return `  ${token} is declared in ${entry.file} as \`${entry.signature}\`; from ${referencingFile}: import { ${token} } from "${importSpecifier(referencingFile, entry.file.replace(/\.ts$/, ""))}";`;
      })
      .filter((line): line is string => line !== null)
      .slice(0, 8);
    /**
     * The persistence stack's REAL import surface.
     *
     * H1.21: an objective about durability kept producing invented modules
     * (`src/core/persistence/runtimeFileProvider`, `src/core/persistence/persistence`)
     * because the only specifier the prompt ever named was MediatedStore's. These
     * are the five modules that own durability in this repository and their
     * actual exports, with the specifier from the file being written. It is a
     * symbol index, not a design: which of them to use is the objective's job.
     */
    const INFRASTRUCTURE_MODULES = [
      "plugins/runtimePersistence.ts",
      "src/core/persistence/defaultProviders.ts",
      "src/core/persistence/MediatedStore.ts",
      "src/core/selfdev/DevelopmentJournal.ts",
      "src/core/selfdev/MissionCheckpoint.ts",
    ];
    const infrastructureLines: string[] = [];
    for (const file of INFRASTRUCTURE_MODULES) {
      const text = await workingCopy.read(file);
      if (!text) continue;
      const specifier = importSpecifier(referencingFile, file.replace(/\.ts$/, ""));
      const names = exportedNames(text).slice(0, 4);
      const defaultName = text.match(/export\s+default\s+(?:class|function|const)\s+([A-Za-z0-9_]+)/)?.[1];
      const parts = [
        defaultName ? `import ${defaultName} from "${specifier}"` : "",
        names.length > 0 ? `import { ${names.join(", ")} } from "${specifier}"` : "",
      ].filter(Boolean);
      if (parts.length > 0) infrastructureLines.push(`  ${file}: ${parts.join(" | ")}`);
    }
    const moduleIndexBlock = [
      "MODULES THE OBJECTIVE NAMES (export names measured from this copy — do not invent a path)",
      moduleIndex.length > 0 ? moduleIndex.join("\n") : "(no symbol named in the objective is exported by a module this search covered)",
      "",
      "THE PERSISTENCE STACK'S REAL IMPORTS (measured; these paths exist, no others do)",
      infrastructureLines.length > 0 ? infrastructureLines.join("\n") : "(none of these modules were found in the copy)",
    ].join("\n");

    /* ---- implement ---- */
    // One prompt, built from a bounded context. The retry below is why this is a
    // closure: the same request is made again with less context rather than a
    // second, differently-worded one.
    /**
     * SMALL CALLS FOR EVERY IMPLEMENTATION OBJECTIVE.
     *
     * H1.33 measured that the 7B fills any single budget it is given (1,601 of
     * 1,600; 2,401 of 2,400) and that the edit is cut off. The implementation ask
     * is therefore a sequence of small calls for EVERY objective, not only when
     * one symbol is named:
     *
     *   1. the file, when the objective named no symbol (candidates printed with
     *      what each holds);
     *   2. the range she picks in that file, and what it holds;
     *   3. the replacement text for exactly that range;
     *   4. the test file, unless the objective names one that already exists.
     *
     * Each call has its own budget, its own deadline from the measured rate, and
     * its own record. A call whose answer does not parse is that call's refusal.
     */
    // The declaration she chose in the first pass, kept by the text of its first
    // line so a repair finds it again in the edited file (PART 23).
    let declaredRepair: { path: string; firstLineText: string; holdsDeclaration: string } | null = null;
    const askSmallEdit = async (): Promise<
      { reply: ReasonResult } | { failure: { kind: RunFailureKind; summary: string; detail: string } }
    > => {
      /*
       * AN OBJECTIVE THAT ASKS FOR THE FAILING TEST ASKS ONLY FOR THE TEST.
       *
       * H1.33 measured this on every "write the failing test" call: the run sent
       * one ask that could produce code or a test, and the answer was code. The
       * test-only objective now skips the source edit and asks the test call
       * alone.
       */
      /*
       * A TEST-ONLY OBJECTIVE ASKS FOR CODE AND THE TEST IS ONLY ITS WITNESS.
       *
       * Measured 2026-12-14: the objective "Two helpers print a wrong value ...
       * Write a test with cases for 59950 and 90000000" matched "write a test",
       * so the run skipped the file, range and replacement calls, wrote the test
       * alone, and stopped as `red-test` with no source edit at all. The phrase
       * now makes a run test-only only when the objective asks for no code work.
       */
      const testOnly = isTestOnlyObjective(objective);
      /* ---- call 1: the file, when the objective named no symbol ---- */
      let path = located.sites.length === 1 ? located.sites[0].path : "";
      if (!path && !testOnly) {
        const candidates = (filesInspected.length > 0
          ? filesInspected
          : Object.keys(originals).filter((entry) => /\.(ts|tsx)$/.test(entry)).slice(0, 6)
        ).filter((entry) => originals[entry] !== undefined);
        const described = candidates.map((entry) => {
          const names = declarationsIn(originals[entry]).slice(0, 3).map((decl) => decl.symbol);
          return `- ${entry} holds ${names.length > 0 ? names.join(", ") : "(no top-level declaration)"}`;
        });
        const reply = await askSmall("target", {
          system: IMPLEMENTATION_SYSTEM,
          jsonSchema: TARGET_REPLY_SCHEMA as unknown as Record<string, unknown>,
          maxTokens: TARGET_OUTPUT_TOKENS,
          timeoutMs: deadlineFor(TARGET_OUTPUT_TOKENS, "target"),
          temperature: 0,
          prompt: [
            "OBJECTIVE",
            trimmedObjective,
            "",
            "YOUR ANALYSIS",
            issue || "(none recorded)",
            "",
            "THE FILES THIS RUN READ. Pick the ONE file the change belongs in:",
            ...described,
            "",
            'Reply as JSON: {"path": "<one of the paths above>"}',
          ].join("\n"),
        });
        const parsed = reply.ok ? extractJsonObject(reply.text) : null;
        /*
         * The file call can also carry a whole edit set: her answer is bigger than
         * the ask but usable, so it is taken as hers and judged by the guards.
         */
        const wholeSet = Array.isArray((parsed as { edits?: unknown } | null)?.edits)
          ? ((parsed as unknown as { edits: GeneratedEdit[] }).edits)
          : [];
        if (wholeSet.length > 0) {
          record({ actor: "lelu-reasoning", action: "change.stated", detail: `The file call answered with a complete edit set (${wholeSet.length} edit(s)); it is used as hers.` });
          return { reply };
        }
        const chosen = typeof parsed?.path === "string" ? normalizeProjectPath(parsed.path) : "";
        if (!chosen || originals[chosen] === undefined) {
          /*
           * A REPLY THAT NAMES NO FILE GOES TO THE REPAIR PATH, NOT TO A FAILURE.
           *
           * Measured on the older pathway tests: an unparseable reply and a reply
           * cut off at the token limit must still be classified by the pipeline
           * (one bounded json repair, truncation recorded, edits salvaged).
           * Failing here would report every such reply as malformed output.
           */
          mark("target", "malformed");
          record({ actor: "automated-validation", action: "target.unparsed", detail: `call 1 (file) returned no inspected path (${reply.truncated ? "cut off at the token limit" : "no usable JSON"}); the reply goes to the repair path.` });
          return { reply };
        }
        path = chosen;
        record({ actor: "lelu-reasoning", action: "target.chosen", detail: `She chose ${path}.` });
      }
      const content = path ? originals[path] : "";
      const totalLines = content ? content.split("\n").length : 0;
      const site = located.sites.find((entry) => entry.path === path) ?? null;

      /* ---- call 2: the range she picks ---- */
      const edits: GeneratedEdit[] = [];
      let replaceLines = "";
      let verdict: RangeVerdict | null = null;
      let statedRange = "";
      if (!testOnly) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const printed =
          attempt === 0 || !verdict || verdict.ok
            ? ""
            : `\nTHE REAL LINES AT THE RANGE YOU STATED:\n${verdict.printed}\n${verdict.finding}`;
        /*
         * THE RE-ASK DOES NOT CARRY THE ANSWER.
         *
         * Measured 2026-12-21: the first prompt names the symbol's real lines,
         * which is a lookup. A RE-ASK after a refused range must not repeat
         * them, or the guard hands her the range it just refused. The re-ask
         * shows the file with its own line numbers and her refusal, nothing more.
         */
        const retrying = attempt > 0 && verdict !== null && !verdict.ok;
        const reply = await askSmall("range", {
          system: IMPLEMENTATION_SYSTEM,
          jsonSchema: RANGE_REPLY_SCHEMA as unknown as Record<string, unknown>,
          maxTokens: RANGE_OUTPUT_TOKENS,
          timeoutMs: deadlineFor(RANGE_OUTPUT_TOKENS, "range"),
          temperature: 0,
          prompt: [
            "OBJECTIVE",
            trimmedObjective,
            "",
            retrying
              ? `The change belongs in ${path}.`
              : site
                ? `${site.symbol} is declared in ${path} at lines ${site.lineFrom}-${site.lineTo}.`
                : `The change belongs in ${path}.`,
            "",
            ...(retrying || !siteBlock ? [] : [siteBlock, ""]),
            "Its real lines, written `N| text`:",
            retrying
              ? budgetedWindows([path], originals, objective, 8_000)[0] ?? ""
              : siteWindows([path], originals, located.sites, objective, 8_000).join("\n"),
            printed,
            "",
            "State ONLY the range you will replace. Do not count lines: quote its first line and its last line exactly as they read in the file.",
            "firstLine is the first line of your range, lastLine is its last line, and holdsDeclaration is",
            '"whole" when that exact range is the declaration (signature line to closing brace) or "body" when it starts after the signature line.',
            'Reply as JSON: {"firstLine": "<the first line, exactly as it reads>", "lastLine": "<the last line, exactly as it reads>", "holdsDeclaration": "whole" | "body"}',
          ].join("\n"),
        });
        const parsed = reply.ok ? extractJsonObject(reply.text) : null;
        /*
         * A REPLY THAT IS NEITHER A RANGE NOR AN EDIT SET GOES TO THE REPAIR PATH.
         *
         * Measured on the older pathway tests: an unparseable reply and a reply
         * cut off at the token limit are both classified by the pipeline below
         * (one bounded json repair, truncation recorded, complete edits
         * salvaged). Failing the run here would hide that distinction.
         */
        const hasRangeFields =
          parsed !== null &&
          (typeof (parsed as { lineFrom?: unknown }).lineFrom === "number" ||
            typeof (parsed as { firstLine?: unknown }).firstLine === "string");
        if (!hasRangeFields) {
          mark("range", "malformed");
          record({ actor: "automated-validation", action: "range.unparsed", detail: `call 2 (range) returned neither a range nor an edit set (${reply.truncated ? "cut off at the token limit" : "no usable JSON"}); the reply goes to the repair path.` });
          return { reply };
        }
        /*
         * AN ANSWER THAT IS A WHOLE EDIT SET IS STILL HERS.
         *
         * Measured on the nine older pathway tests: their stubs answer the range
         * call with a complete edit set, and the run threw it away because it was
         * not a range. The call is small; if the answer is bigger and usable, it
         * is used as her edit and the guards still judge it.
         */
        const asEditSet = Array.isArray((parsed as { edits?: unknown }).edits)
          ? ((parsed as { edits: GeneratedEdit[] }).edits)
          : [];
        if (asEditSet.length > 0) {
          record({
            actor: "lelu-reasoning",
            action: "change.stated",
            detail: `The range call answered with a complete edit set (${asEditSet.length} edit(s)); it is used as hers and judged by the same guards.`,
          });
          return { reply };
        }
        /*
         * HER TWO LINES BECOME THE NUMBERS; SHE DOES NOT COUNT.
         *
         * A quote that matches nowhere, or more than once, is the re-ask: the
         * refusal shows every place it matched, and the next ask is the same
         * range call. Numbers are still accepted from a reply that gives them.
         */
        const measured = measureStatedRange(path, content, parsed);
        if (!measured.ok) {
          mark("range", "invalid-edits");
          record({ actor: "automated-validation", action: measured.action, detail: `${path} — ${measured.finding}` });
          if (attempt === 2) {
            return {
              failure: {
                kind: "range-not-resolved",
                summary: `Her range could not be measured three times: ${measured.finding}`,
                detail: `she quoted ${JSON.stringify(String((parsed as { firstLine?: unknown }).firstLine ?? "")).slice(0, 120)} … ${JSON.stringify(String((parsed as { lastLine?: unknown }).lastLine ?? "")).slice(0, 120)}; ${measured.finding}`,
              },
            };
          }
          continue;
        }
        statedRange = `lines ${String(measured.lineFrom)}-${String(measured.lineTo)} (${String(parsed.holdsDeclaration)})`;
        verdict = judgeStatedRange(path, content, { ...parsed, lineFrom: measured.lineFrom, lineTo: measured.lineTo });
        if (verdict.ok) {
          // The declaration she chose, kept by the text of its first line so a
          // repair can find it again after her edit.
          declaredRepair = {
            path,
            firstLineText: (content.split("\n")[measured.lineFrom - 1] ?? "").trimEnd(),
            holdsDeclaration: String(parsed.holdsDeclaration),
          };
        }
        record({
          actor: "automated-validation",
          action: "range.printed",
          detail: `${path} ${String(measured.lineFrom)}-${String(measured.lineTo)} (she quoted ${JSON.stringify(String((parsed as { firstLine?: unknown }).firstLine ?? "")).slice(0, 120)} … ${JSON.stringify(String((parsed as { lastLine?: unknown }).lastLine ?? "")).slice(0, 120)}${measured.note ? `; ${measured.note}` : ""}):\n${verdict.printed}`,
        });
        if (verdict.ok) break;
        mark("range", "invalid-edits");
        record({ actor: "automated-validation", action: "range.refused", detail: `${path} ${statedRange} — ${verdict.finding}` });
        if (attempt === 2) {
          return {
            failure: {
              kind: "range-not-resolved",
              summary: `She stated ${statedRange} three times and it does not hold what she said: ${verdict.finding} The declaration is ${site ? `${site.symbol} in ${path}` : `not located in ${path}`}.`,
              detail: `she stated ${path} ${statedRange}; ${site ? `the declaration is ${site.symbol} in ${path}` : "no declaration"}; ${verdict.finding}`,
            },
          };
        }
      }
      if (!verdict || !verdict.ok) {
        return { failure: { kind: "range-not-resolved", summary: `The range was not resolved for ${path}.`, detail: statedRange } };
      }
      /*
       * NUMBERS ARE FOR READING, NOT FOR COPYING.
       *
       * Measured 2026-12-14 (`h1-33-loop-k6`): the replacement prompt showed the
       * range as `N| text`, and her replacement carried the `276| ` prefixes
       * into the file, so the source stopped parsing and revision 1 was spent
       * on that. The replacement call is given the lines as text alone.
       */
      const statedBounds = statedRange.match(/lines (\d+)-(\d+)/);
      const linesAtRange = plainRange(originals[path] ?? "", Number(statedBounds?.[1] ?? 1), Number(statedBounds?.[2] ?? 1));
      const heldFrom = statedRange.match(/lines (\d+)-(\d+)/);
      const lineFrom = heldFrom ? Number(heldFrom[1]) : 1;
      const lineTo = heldFrom ? Number(heldFrom[2]) : 1;
      const holds = statedRange.includes("(whole)") ? "whole" : "body";

      /* ---- call 3: the replacement for that range ---- */
      /*
       * THE LAST REFUSAL IS KEPT IN A VARIABLE, NOT READ FROM `reply`.
       *
       * Measured 2026-12-14: the re-ask read `reply.error` inside the call that
       * declares `reply`, so a second replacement attempt threw "Cannot access
       * 'reply' before initialization" and the run failed on my bug, not hers.
       */
      let lastReplacementError = "";
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const reply = await askSmall("replacement", {
          system: IMPLEMENTATION_SYSTEM,
          jsonSchema: REPLACEMENT_REPLY_SCHEMA as unknown as Record<string, unknown>,
          maxTokens: REPLACEMENT_OUTPUT_TOKENS,
          timeoutMs: deadlineFor(REPLACEMENT_OUTPUT_TOKENS, "replacement"),
          temperature: 0,
          prompt: [
            "OBJECTIVE",
            trimmedObjective,
            "",
            `YOU STATED THE RANGE ${lineFrom}-${lineTo} OF ${path} (holdsDeclaration: ${holds}).`,
            "",
            "THE REAL LINES AT THAT RANGE, written `N| text`:",
            linesAtRange,
            "",
            attempt === 0 ? "" : `Your last answer could not be used: ${lastReplacementError.slice(0, 160)}`,
            "Write ONLY the text those lines become. Do not write a test. Do not write a file. Do not repeat the line numbers.",
            holds === "whole"
              ? "Your range starts at the signature line, so the replacement MUST start with that same first line."
              : "Your range starts after the signature line: replace only those lines.",
            'Reply as JSON: {"replaceLines": "<what those lines become>"}',
          ].join("\n"),
        });
        const parsed = reply.ok ? extractJsonObject(reply.text) : null;
        const text = typeof parsed?.replaceLines === "string" ? parsed.replaceLines : "";
        /*
         * HER REPLACEMENT CARRIES NO LINE NUMBERS.
         *
         * Measured 2026-12-14 (`h1-33-loop-k6`): she copied the page's `276| `
         * prefixes into the source and it stopped parsing. The ask now shows the
         * lines as text alone, and a replacement that still carries a `N| `
         * prefix is refused and asked again.
         */
        if (text.trim().length > 0 && /^\s*\d+\|\s/m.test(text)) {
          mark("replacement", "invalid-edits");
          lastReplacementError = "Your replacement carries line numbers from the listing. Write only the text those lines become, with no `N| ` prefix.";
          record({ actor: "automated-validation", action: "replacement.numbered", detail: lastReplacementError });
          continue;
        }
        if (text.trim().length > 0) {
          replaceLines = text;
          break;
        }
        mark("replacement", "malformed");
        lastReplacementError = reply.error ?? "no JSON with replaceLines";
        record({ actor: "automated-validation", action: "replacement.unparsed", detail: `call 3 (replacement) returned no usable JSON: ${(reply.error ?? reply.text).slice(0, 200)}` });
        if (attempt === 1) return { failure: { kind: "malformed-output", summary: "The replacement call returned no usable JSON after two asks.", detail: reply.text.slice(0, 400) } };
      }
      const edit: GeneratedEdit = {
        path,
        lineFrom,
        lineTo,
        replaceLines,
        measuredOn: path,
        measuredLines: totalLines,
        holdsDeclaration: holds,
      };
      const finalVerdict = judgeStatedRange(path, content, edit);
      if (!finalVerdict.ok) {
        mark("replacement", "invalid-edits");
        record({ actor: "automated-validation", action: "replacement.refused", detail: finalVerdict.finding });
        return { failure: { kind: "range-not-resolved", summary: `Her replacement does not match the range she stated: ${finalVerdict.finding}`, detail: finalVerdict.finding } };
      }

      edits.push(edit);
      }
      /* ---- call 4: the test file, unless one that already exists is named ---- */
      const existingTest = candidateTests.find((entry) => originals[entry] !== undefined) ?? existingAssertionTests[0];
      if (!existingTest) {
        const reply = await askSmall("test", {
          system: IMPLEMENTATION_SYSTEM,
          jsonSchema: TEST_FILE_REPLY_SCHEMA as unknown as Record<string, unknown>,
          maxTokens: TEST_OUTPUT_TOKENS,
          timeoutMs: deadlineFor(TEST_OUTPUT_TOKENS, "test"),
          temperature: 0,
          prompt: [
            "OBJECTIVE",
            trimmedObjective,
            "",
            "YOUR CHANGE AS IT NOW STANDS:",
            replaceLines,
            "",
            "TEST CONTRACT (this repository, measured): this repository is ES modules.",
            "NEVER use require(). Import { test } from \"node:test\" and assert from \"node:assert/strict\".",
            "global describe/it/expect DO NOT EXIST.",
            '  import { describe, it } from "node:test";',
            '  import assert from "node:assert/strict";',
            "A real example from this repository:",
            testExemplar ? excerpt(testExemplar).slice(0, 900) : "(example unavailable)",
            "",
            "Write ONE test file at tests/<name>.test.ts that fails on the code before this change and passes on it.",
            "It imports the module under test by a REAL relative specifier from tests/.",
            'Reply as JSON: {"path": "tests/<name>.test.ts", "create": "<full content of the test file>"}',
          ].join("\n"),
        });
        const parsed = reply.ok ? extractJsonObject(reply.text) : null;
        let testPath = typeof parsed?.path === "string" ? normalizeProjectPath(parsed.path) : "";
        let testContent = typeof parsed?.create === "string" ? parsed.create : "";
        /*
         * THIS REPOSITORY IS ESM. H1.33 measured the cost of not saying so:
         * her test opened with `const assert = require('assert')`, and the run
         * failed with "require is not defined in ES module scope" after her
         * correct fix. The form is a fact of the repository, so it is checked
         * before the file is written, and she is asked once to correct it.
         */
        const testForm = testContent.trim().length > 0 && (/\brequire\s*\(/.test(testContent) || !/from\s+["']node:test["']/.test(testContent))
          ? "This repository is ES modules: `require()` is not defined, and the test framework is `node:test`. " +
            "Import { test } from \"node:test\" and assert from \"node:assert/strict\"."
          : "";
        if (testForm) {
          mark("test", "invalid-edits");
          record({ actor: "automated-validation", action: "test.refused", detail: testForm });
          const retry = await askSmall("test", {
            system: IMPLEMENTATION_SYSTEM,
            jsonSchema: TEST_FILE_REPLY_SCHEMA as unknown as Record<string, unknown>,
            maxTokens: TEST_OUTPUT_TOKENS,
            timeoutMs: deadlineFor(TEST_OUTPUT_TOKENS, "test"),
            temperature: 0,
            prompt: [
              "OBJECTIVE",
              trimmedObjective,
              "",
              testForm,
              "",
              "Your previous test file:",
              testContent.slice(0, 1_500),
              "",
              'Reply as JSON: {"path": "tests/<name>.test.ts", "create": "<full content of the test file>"}',
            ].join("\n"),
          });
          const again = retry.ok ? extractJsonObject(retry.text) : null;
          testPath = typeof again?.path === "string" ? normalizeProjectPath(again.path) : "";
          testContent = typeof again?.create === "string" ? again.create : "";
        }
        if (!testPath || !TEST_FILE_PATTERN.test(testPath) || testContent.trim().length === 0) {
          mark("test", "malformed");
          record({ actor: "automated-validation", action: "test.unparsed", detail: `call 4 (test) returned no usable test file: ${(reply.error ?? reply.text).slice(0, 200)}` });
          return { failure: { kind: "malformed-output", summary: "The test call returned no usable test file.", detail: reply.text.slice(0, 400) } };
        }
        if (originals[testPath] !== undefined) {
          mark("test", "invalid-edits");
          record({ actor: "automated-validation", action: "test.refused", detail: `${testPath} already exists; a tracked file is never re-created over itself.` });
          return { failure: { kind: "invalid-edits", summary: `She named ${testPath}, which already exists.`, detail: testPath } };
        }
        edits.push({ path: testPath, create: testContent });
        record({ actor: "lelu-reasoning", action: "test.written", detail: `She wrote ${testPath} in the test call.` });
      }

      record({
        actor: "lelu-reasoning",
        action: "change.stated",
        detail: `Small calls produced ${edits.length} edit(s): ${edits
          .map((entry) => (typeof entry.create === "string" ? `create ${entry.path}` : `${entry.path} ${String(entry.lineFrom)}-${String(entry.lineTo)}`))
          .join("; ")}.`,
      });
      const last = replies[replies.length - 1];
      return {
        reply: {
          ok: true,
          text: JSON.stringify({ plan: `The change in ${path}, stated in small calls.`, edits }),
          provider: last?.provider ?? "local",
          model: last?.model ?? "local",
          durationMs: last?.durationMs ?? 0,
          finishReason: last?.finishReason,
          usage: last?.usage,
          truncated: false,
        },
      };
    };

    let implementation: ReasonResult;
    const smallAttempt = await askSmallEdit();
    if ("failure" in smallAttempt) {
      const failure = smallAttempt.failure;
      return result({
        status: "failed",
        summary: failure.summary,
        error: failure.kind,
        failure: { kind: failure.kind, detail: failure.detail },
        provider: selection.provider,
        model: selection.model,
        issue,
        plan: analysisPlan,
        filesInspected,
        workspace: { id: copy.id, root: copy.root },
      });
    }
    implementation = smallAttempt.reply;
    if (!implementation.ok) {
      record({ actor: "lelu-reasoning", action: "reasoning.failed", detail: implementation.error ?? "provider failure", provider: implementation.provider, model: implementation.model, durationMs: implementation.durationMs });
      return result({
        status: saysProviderUnavailable(implementation) ? "blocked" : "failed",
        summary: `LÉLU's reasoning could not produce a change: ${implementation.error ?? "unknown provider error"}`,
        error: implementation.error ?? "implementation failed",
        provider: implementation.provider,
        model: implementation.model,
        issue,
        plan: analysisPlan,
        filesInspected,
        workspace: { id: copy.id, root: copy.root },
      });
    }
    const provider = implementation.provider;
    const model = implementation.model;
    record({ actor: "lelu-reasoning", action: "change.proposed", detail: "Produced a structured plan and edit set.", provider, model, durationMs: implementation.durationMs });
    /** The implementation's own rate is the best evidence for the bound that follows. */
    if (implementation.tokensPerSecond) measuredTokensPerSecond = implementation.tokensPerSecond;

    let answer = extractJsonObject(implementation.text);
    if (!answer) {
      // ONE BOUNDED REPAIR, WITH THE REPLY KEPT.
      //
      // A long change used to vanish here: the reply could not be parsed, the
      // text was thrown away, and the run reported an unparseable change with
      // no way to tell truncation from prose. The reply is now retained in the
      // record and the model is asked once to re-emit only the JSON.
      const repair = await ask("json-repair", {
        system: IMPLEMENTATION_SYSTEM,
        jsonSchema: EDIT_REPLY_SCHEMA,
        maxTokens: Math.min(REVISION_OUTPUT_TOKENS, 1_200),
        timeoutMs: deadlineFor(Math.min(REVISION_OUTPUT_TOKENS, 1_200), "json-repair"),
        temperature: 0,
        prompt: [
          implementation.truncated
            ? "Your previous reply was CUT OFF by the token limit, so its JSON is incomplete."
            : "Your previous reply could not be parsed as ONE JSON object.",
          // H1.11: a truncated reply used to be repaired with "return the JSON",
          // and the model answered with a plan and no edits — the cut-off edit
          // was lost and the run reported "no edits". Ask for ONE complete edit.
          implementation.truncated
            ? "Return ONLY this JSON, with ONE complete edit and no prose and no code fences:"
            : "Return ONLY the JSON object, with no prose and no code fences. Keep it compact.",
          // H1.25: the reply was the right change with every value in
          // backticks, so it could not be parsed at all; the retry repeated it
          // word for word. The quoting rule is stated where the repair is asked.
          "Every string value MUST be double-quoted JSON. Never wrap a value in backticks or template literals; write a line break inside a string as \\n.",
          implementation.truncated
            ? '{"plan": "one sentence", "edits": [{"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<those lines become>"}]}'
            : "",
          "Your previous reply (the end of it is where it stopped):",
          implementation.text.slice(-4_000),
        ].join("\n"),
      });
      if (repair.ok) answer = extractJsonObject(repair.text);
      if (!answer && implementation.truncated) {
        // A cut-off reply's finished edits are still hers: recover them before
        // declaring that nothing was proposed (H1.11, measured: 35 complete
        // line edits survived a reply cut off at the token limit).
        const salvaged = salvageEditObjects(implementation.text) as GeneratedEdit[];
        if (salvaged.length > 0) {
          answer = { plan: analysisPlan, edits: salvaged };
          record({
            actor: "automated-validation",
            action: "truncation.salvaged",
            detail: `The reply was cut off at ${implementation.usage?.completionTokens ?? "unknown"} completion tokens; ${salvaged.length} complete edit(s) it had already written were kept.`,
          });
        }
      }
      if (!answer) {
        const kind: RunFailureKind = implementation.truncated ? "truncated" : "malformed-output";
        mark(
          "implementation",
          implementation.text.trim().length === 0
            ? "no-content"
            : implementation.truncated
              ? "malformed"
              : "reasoning-only",
        );
        return result({
          status: "failed",
          summary: implementation.truncated
            ? `The reply was cut off at the token limit (${implementation.usage?.completionTokens ?? "unknown"} completion tokens). The raw reply is kept in this record.`
            : `The model (${provider}/${model}) did not return a usable JSON change. The raw reply is kept in this record.`,
          error: implementation.truncated ? "truncated reply" : "unparseable change",
          failure: { kind, detail: implementation.text.slice(0, 400) },
          provider,
          model,
          issue,
          plan: analysisPlan,
          filesInspected,
          workspace: { id: copy.id, root: copy.root },
        });
      }
      record({ actor: "lelu-reasoning", action: "change.repaired", detail: "The unparseable reply was recovered by one bounded repair call." });
    }
    const plan = typeof answer.plan === "string" ? answer.plan : analysisPlan;
    let edits = Array.isArray(answer.edits) ? (answer.edits as GeneratedEdit[]) : [];
    // A reply cut off mid-edit still contains the edits it finished. Recover
    // them rather than reporting an empty change; nothing is added by hand.
    if (edits.length === 0 && implementation.truncated) {
      const salvaged = salvageEditObjects(implementation.text) as GeneratedEdit[];
      if (salvaged.length > 0) {
        edits = salvaged;
        record({
          actor: "automated-validation",
          action: "truncation.salvaged",
          detail: `The reply was cut off at ${implementation.usage?.completionTokens ?? "unknown"} completion tokens; ${salvaged.length} complete edit(s) it had already written were kept.`,
        });
      }
    }
    if (edits.length === 0) {
      // A VALID REPLY THAT PROPOSED NOTHING IS ITS OWN OUTCOME.
      //
      // H1.10 lost this distinction: a reply that parsed, carried reasoning and
      // named no edit was reported as "no files (0 revisions)", exactly like a
      // provider failure, so nobody could tell what the model had actually done.
      mark("implementation", "no-edits");
      record({
        actor: "lelu-reasoning",
        action: "change.empty",
        detail: `The reply parsed (${plan.slice(0, 160) || "no plan"}) but its edits array was empty.`,
        provider,
        model,
        durationMs: implementation.durationMs,
      });
      return result({
        status: "failed",
        summary: `The model (${provider}/${model}) returned a usable reply that proposed no edits.`,
        error: "no edits",
        failure: { kind: "no-edits", detail: implementation.text.slice(0, 400) },
        provider,
        model,
        issue,
        plan,
        filesInspected,
        workspace: { id: copy.id, root: copy.root },
      });
    }
    mark("implementation", "proposed");

    /**
     * HOW MANY TIMES SHE HAS STATED A RANGE THAT DOES NOT HOLD WHAT SHE SAID.
     *
     * Two re-asks, then the run stops with `range-not-resolved` and both ranges
     * printed: the one she gave and the one that holds the declaration.
     */
    let rangeRefusals = 0;
    const staged = applyStatedEdits(originals, edits);
    /**
     * A LINE-RANGE EDIT MAY NOT LEAVE THE FILE UNBALANCED.
     *
     * H1.33 measured why this is checked before anything is written: asked to
     * add an hour branch inside `formatDuration`, the model sent
     * `lineFrom: 267, lineTo: 271` — the whole function body — with ONE `if`
     * line as `replaceLines`, so the closing brace it covered was gone. The file
     * no longer parsed, and the revision drove the `if` statement at the end of
     * the file instead. A brace count is crude, but a valid edit to a TypeScript
     * file keeps its braces balanced, so a change in the balance is a real
     * defect of the edit rather than something to discover from a parser at line
     * 420. The refusal names what to send instead.
     */
    const balanceProblem = staged.ok ? unbalancedEditRefusal(staged.files, originals) : "";
    if (staged.ok && balanceProblem) {
      mark("implementation", "rejected");
      record({ actor: "automated-validation", action: "change.rejected", detail: balanceProblem });
    }
    /* The real lines at her range go into the record BEFORE anything is written. */
    for (const entry of staged.printed) {
      record({ actor: "automated-validation", action: "range.printed", detail: entry });
    }
    if (!staged.ok) {
      if (staged.rangeNotResolved) {
        rangeRefusals += 1;
        record({ actor: "automated-validation", action: "range.refused", detail: `${staged.stated ?? ""} — ${staged.error}` });
        if (rangeRefusals > 2) {
          return result({
            status: "failed",
            summary:
              `She stated ${staged.stated ?? "a range"}, and it does not hold what she said: ${staged.error} ` +
              `The declaration is ${staged.declaration ?? "not located"}.`,
            error: "range-not-resolved",
            failure: {
              kind: "range-not-resolved",
              detail: `she stated ${staged.stated ?? "nothing"}; ${staged.declaration ?? "no declaration covers it"}; ${staged.error}`,
            },
            provider,
            model,
            issue,
            plan,
            filesInspected,
            filesChanged: [],
            revisions: 0,
            workspace: { id: copy.id, root: copy.root },
          });
        }
      }
    }
    /**
     * AN EDIT THAT LEAVES THE FILE AS IT WAS IS NOT A CHANGE.
     *
     * Measured 2026-12-14: asked to fix two helpers, she stated range 123-133 in
     * `useIntegration.ts`, sent the same text back, and created her test. The
     * run staged the test alone, the test failed on the untouched code, and the
     * path called that `red-test` — success — while no source edit existed. A
     * replacement identical to the lines it replaces is now refused, and the
     * refusal is what the revision is asked to repair.
     */
    const changedSources = staged.ok
      ? staged.files.filter(
          (file) => !TEST_FILE_PATTERN.test(file.path) && (file.created || originals[file.path] !== file.content),
        )
      : [];
    const statedSourceEdit = edits.some((edit) => !TEST_FILE_PATTERN.test(normalizeProjectPath(edit.path)));
    const unchangedRefusal =
      staged.ok && !balanceProblem && statedSourceEdit && changedSources.length === 0 && !isTestOnlyObjective(objective)
        ? "Your replacement leaves every source file exactly as it was, so no line changed. The text you send must differ from the lines it replaces: pick the declaration that holds the wrong value and change it."
        : "";
    if (unchangedRefusal) {
      mark("implementation", "rejected");
      record({ actor: "automated-validation", action: "change.unchanged", detail: unchangedRefusal });
    }
    const accepted = staged.ok && !balanceProblem && !unchangedRefusal ? staged : null;
    /**
     * A REFUSED FIRST EDIT SET IS A FAILURE TO READ, NOT THE END OF THE RUN.
     *
     * This used to return immediately, so an edit refused for a safety reason
     * (a half-line anchor, an unsafe path) killed the objective with zero
     * revisions — the one thing a refusal is supposed to start. The refusal is
     * now carried into the repair loop, with the files she was reading still
     * in front of her, so she can correct the anchor herself.
     */
    let currentFiles: Array<{ path: string; content: string; created: boolean }> = [];
    let initialRefusal = "";
    if (accepted) {
      currentFiles = accepted.files;
      for (const file of currentFiles) await copy.write(file.path, file.content);
      record({ actor: "lelu-tool-execution", action: "change.staged", detail: `Wrote ${currentFiles.map((file) => file.path).join(", ")} into ${copy.root}.` });
    } else {
      initialRefusal =
        unchangedRefusal ||
        balanceProblem ||
        (staged.ok
          ? ""
          : [staged.error, ...(staged.printed.length > 0 ? ["THE REAL LINES AT THE RANGE YOU STATED (N| text):", ...staged.printed] : [])].join("\n"));
      if (!balanceProblem) mark("implementation", "rejected");
      if (!balanceProblem) record({ actor: "automated-validation", action: "change.rejected", detail: staged.ok ? "" : staged.error });
    }

    const copyTests = new Set(tests);
    // Every test path she names, including in a repair: the loop reports the
    // ones that never became a file instead of quietly running nothing.
    const namedTests: string[] = [...new Set([
      ...candidateTests,
      ...stringList(answer.tests).filter((path) => TEST_FILE_PATTERN.test(path)),
    ])];
    /** A test that exists in the copy, or that this run just created. */
    const testIsRunnable = (path: string): boolean =>
      copyTests.has(path) || currentFiles.some((file) => file.path === path && file.created);
    /*
     * An existing test only counts when it actually exercises something this
     * change touched. Measured in H1.8: the selection named
     * `tests/chat-panel-persistence.test.ts` as the relevant test for a change
     * in ThreadStage, and the run reported a green test while the production
     * file still had every bypass — a false green. A test that shares nothing
     * with the change is not evidence and is reported as excluded.
     */
    const changedModules = currentFiles
      .filter((file) => /\.(ts|tsx)$/.test(file.path) && !TEST_FILE_PATTERN.test(file.path))
      .map((file) => file.path);
    const changedBasenames = changedModules
      .map((path) => path.split("/").pop()!.replace(/\.(ts|tsx)$/, ""))
      .filter((name) => name.length > 2);
    const relatedTest = (testPath: string): boolean => {
      const content = originals[testPath] ?? currentFiles.find((file) => file.path === testPath)?.content ?? "";
      const base = testPath.split("/").pop()!.replace(/\.test\.(ts|tsx)$/, "");
      if (changedBasenames.some((name) => base.toLowerCase().includes(name.toLowerCase()))) return true;
      return changedBasenames.some((name) => new RegExp(`(?:^|[/"'\\s])${name}(?:["'./\\s]|$)`).test(content));
    };
    const unrelatedCandidates = candidateTests.filter((path) => copyTests.has(path) && !relatedTest(path));
    if (unrelatedCandidates.length > 0) {
      record({
        actor: "automated-validation",
        action: "test.excluded",
        detail: `${unrelatedCandidates.join(", ")} excluded: it does not reference any changed module (${changedModules.join(", ") || "none"}), so passing it would prove nothing about this change.`,
      });
    }
    let relevantTests = [...new Set([
      ...namedTests.filter(testIsRunnable),
      ...candidateTests.filter((path) => copyTests.has(path) && relatedTest(path)),
      ...existingAssertionTests.filter((path) => copyTests.has(path)),
      ...currentFiles.filter((file) => file.created && TEST_FILE_PATTERN.test(file.path)).map((file) => file.path),
    ])];
    /**
     * A test the model promised but never wrote used to be handed to the test
     * command, which answered `Could not find 'tests/...'` — a real failure
     * that said nothing about the fix. It is now the input to the repair.
     */
    const missingNamedTests = (): string[] =>
      namedTests.filter((path) => !testIsRunnable(path) && !currentFiles.some((file) => file.path === path));
    /** A test path that is not `tests/<name>.test.ts` can never be run. */
    const invalidNamedTests = stringList(answer.tests).filter((path) => !TEST_FILE_PATTERN.test(path));

    /* ---- check, then revise at most `maxRevisions` times ---- */
    let revisions = 0;
    /** Why her last edit set was refused, fed into the next repair. */
    let lastEditRefusal = initialRefusal || (invalidNamedTests.length
      ? `You named ${invalidNamedTests.join(", ")} as a test, but a test in this repository lives at tests/<name>.test.ts (no subdirectories). Name it there and create it with a create edit.`
      : missingNamedTests().length
        ? `You named ${missingNamedTests().join(", ")} as the test for this change, but that file does not exist and no create edit produced it. Create it in the same reply with {"path": "...", "create": "..."}.`
        : "");
    /**
     * ONE BOUNDED TEST-ONLY CALL.
     *
     * "Add a test" inside a code-repair prompt was answered with code alone
     * four runs in a row: the module passed syntax and typecheck and the run
     * still failed because zero tests ran, and the only thing left to ask for
     * was the test. When that is the ONLY failure, she is asked once, alone,
     * to write it — the same bounded pattern as the JSON repair.
     */
    let testOnlyRepairUsed = false;
    /** PART 24: the per-assertion repairs run once, after the first failing check. */
    let assertionRepairsUsed = false;
    for (let pass = 0; ; pass += 1) {
      const codeFiles = currentFiles.map((file) => file.path).filter((path) => /\.(ts|tsx)$/.test(path));
      const syntax = await copy.run("syntax-files", codeFiles);
      steps.push({ name: "syntax", ok: syntax.ok, detail: syntax.ok ? `exit 0 in ${syntax.durationMs}ms` : firstLines(syntax.output), command: syntax.command, exitCode: syntax.exitCode, durationMs: syntax.durationMs });
      record({ actor: "automated-validation", action: "check.syntax", detail: syntax.ok ? "passed" : firstLines(syntax.output), durationMs: syntax.durationMs });

      const testRun = relevantTests.length > 0
        ? await copy.run("test-files", relevantTests)
        : { ok: false, command: "(none)", exitCode: null, output: "No relevant test file was identified or created — zero tests ran.", durationMs: 0 };
      steps.push({ name: "test", ok: testRun.ok, detail: relevantTests.length > 0 ? (testRun.ok ? `passed in ${testRun.durationMs}ms` : firstLines(testRun.output)) : testRun.output, command: testRun.command, exitCode: testRun.exitCode, durationMs: testRun.durationMs });
      record({ actor: "automated-validation", action: "check.test", detail: testRun.ok ? `passed: ${relevantTests.join(", ")}` : firstLines(testRun.output), durationMs: testRun.durationMs });

      const typecheck = await copy.run("typecheck", []);
      steps.push({ name: "typecheck", ok: typecheck.ok, detail: typecheck.ok ? `exit 0 in ${typecheck.durationMs}ms` : firstLines(typecheck.output), command: typecheck.command, exitCode: typecheck.exitCode, durationMs: typecheck.durationMs });
      record({ actor: "automated-validation", action: "check.typecheck", detail: typecheck.ok ? "passed" : firstLines(typecheck.output), durationMs: typecheck.durationMs });

      // Nothing staged cannot be green: an empty change would otherwise pass the
      // checks of an untouched copy and be handed over as validated work.
      /**
       * A RED TEST WRITTEN ON PURPOSE IS A SUCCESS, NOT A BROKEN RUN.
       *
       * H1.33 measured this on every "write the failing test" call: the new test
       * ran and failed, which is exactly the objective, and the run reported
       * `checks-failed` because the test check wants green. The state now has a
       * name of its own. The condition is narrow: ONLY test files were created,
       * syntax and typecheck are green, a test really ran, and it failed with
       * assertions rather than a crash or a missing module.
       */
      const createdOnlyTests =
        currentFiles.length > 0 &&
        currentFiles.every((file) => file.created && TEST_FILE_PATTERN.test(file.path));
      const assertionFailure = /✖|failing tests/i.test(testRun.output) && !/Cannot find module|SyntaxError|ERR_MODULE_NOT_FOUND/i.test(testRun.output);
      const testOnlyObjective = isTestOnlyObjective(objective);
      if (createdOnlyTests && testOnlyObjective && syntax.ok && typecheck.ok && testRun.ok === false && assertionFailure) {
        const filesChanged = currentFiles.map((file) => file.path);
        const diff = await copy.diff(filesChanged);
        record({
          actor: "automated-validation",
          action: "test.red-by-design",
          detail: `Wrote ${filesChanged.join(", ")} and ran it: it fails on the current code, which is what this call asked for.`,
        });
        return result({
          status: "red-test",
          summary:
            `The test was written and it fails on the current code, which is what this call asked for. ` +
            `Failing assertions: ${firstLines(testRun.output, 12)}`,
          provider,
          model,
          issue,
          plan,
          filesInspected,
          filesChanged,
          revisions,
          diff,
          patch: diff.map((entry) => entry.patch).join("\n"),
          checks: steps,
          baseHashes: hashBase(filesChanged),
          workspace: { id: copy.id, root: copy.root },
        });
      }

      /*
       * PART 34 — THE SCORED LIST AND ITS SCORE ARE RECORDED EVEN WHEN THE
       * CHECKS PASS.
       *
       * Measured 2026-12-15 (`h1-33-hourrange-k1`): her first-pass text passed
       * node:test and the run went straight to approval with no scored list and
       * no final score. The list and its score are the evidence for "every
       * scored entry passes", so they are taken here for every state that
       * passes syntax and typecheck with a green test run. A scored entry that
       * fails here is not green. A scorer that returns no answer (as in the
       * scripted test copies) leaves the node:test result standing.
       */
      let scoredAllPass = true;
      if (testRun.ok && currentFiles.length > 0 && syntax.ok && typecheck.ok) {
        const live: Record<string, string> = { ...originals };
        for (const file of currentFiles) live[file.path] = file.content;
        const scoredTest = pickAssertionTest(live, relevantTests.filter((path) => TEST_FILE_PATTERN.test(path)));
        const listed = scoredTest.listed;
        const sources = currentFiles
          .filter((file) => !TEST_FILE_PATTERN.test(file.path))
          .map((file) => ({ path: file.path, content: live[file.path] ?? file.content }));
        const repoVerifierContent = listed.length > 0 ? ((await copy.read(REPOSITORY_VERIFIER_FILE)) ?? "") : "";
        const repoCases = repositoryCasesInFile(repoVerifierContent);
        const repoModule = (() => {
          for (const repoCase of repoCases) {
            const name = inputFunctionName(repoCase.input);
            const found = sources.find((source) => declarationsIn(source.content).some((entry) => entry.symbol === name));
            if (found) return found.path;
          }
          return "";
        })();
        if (listed.length > 0 || repoCases.length > 0) {
          record({
            actor: "automated-validation",
            action: "assertions.listed",
            detail: `${String(listed.length)} assertion(s) read from ${scoredTest.path} in file order: ${listed.map((assertion) => `line ${String(assertion.line)}`).join(", ")}. Each is scored on its own, so a later one is scored even when an earlier one fails.${repoCases.length > 0 ? ` The repository's own ${REPOSITORY_VERIFIER_FILE} adds ${String(repoCases.length)} case(s) to the same scored list: ${repoCases.map((repoCase) => `line ${String(repoCase.line)} ${repoCase.message}`).join("; ")}. The run must pass every entry.` : ""}`,
          });
          let herScores: AssertionScore[] = [];
          let herMs = 0;
          if (listed.length > 0 && scoredTest.path) {
            await copy.write("scripts/h1-33-score-assertions.mjs", ASSERTION_SCORE_SCRIPT);
            const scored = await copy.run("score-assertions", ["scripts/h1-33-score-assertions.mjs", scoredTest.path]);
            herScores = readAssertionScores(scored.output) ?? [];
            herMs = scored.durationMs;
          }
          let repoScores: AssertionScore[] = [];
          let repoMs = 0;
          if (repoCases.length > 0 && repoModule !== "") {
            await copy.write("scripts/h1-33-score-repository-cases.mjs", REPOSITORY_CASE_SCORE_SCRIPT);
            const scored = await copy.run("score-assertions", ["scripts/h1-33-score-repository-cases.mjs", REPOSITORY_VERIFIER_FILE, repoModule]);
            repoScores = readAssertionScores(scored.output) ?? [];
            repoMs = scored.durationMs;
          }
          const verdictOf = (score: AssertionScore | undefined): string =>
            score === undefined
              ? "not scored"
              : score.pass
                ? "pass"
                : `FAIL, gives ${JSON.stringify(score.actual)}, expects ${JSON.stringify(score.expected)}`;
          const summary = [
            listed.map((assertion) => `line ${String(assertion.line)} ${assertion.message}: ${verdictOf(herScores.find((entry) => entry.line === assertion.line))}`).join("; "),
            repoCases.map((repoCase) => `line ${String(repoCase.line)} ${repoCase.message}: ${verdictOf(repoScores.find((entry) => entry.line === repoCase.line))}`).join("; "),
          ].filter((part) => part !== "").join("; ");
          const passing = herScores.filter((entry) => entry.pass === true).length + repoScores.filter((entry) => entry.pass === true).length;
          const total = listed.length + repoCases.length;
          record({
            actor: "automated-validation",
            action: "assertions.scored",
            detail: `${String(passing)}/${String(total)} pass. ${summary}. Each assertion runs on its own against the file at her current state.`,
            durationMs: herMs + repoMs,
          });
          scoredAllPass =
            (herScores.length === 0 && repoScores.length === 0) ||
            ((listed.length === 0 || (herScores.length === listed.length && herScores.every((score) => score.pass === true))) &&
              (repoCases.length === 0 || (repoScores.length === repoCases.length && repoScores.every((score) => score.pass === true))));
          record({
            actor: "automated-validation",
            action: scoredAllPass ? "assertions.final" : "assertions.failed",
            detail: scoredAllPass
              ? `Final score: ${String(passing)}/${String(total)} pass. Every scored entry passes: syntax, test and typecheck are green.`
              : `Final score: ${String(passing)}/${String(total)} pass. Not every scored entry passes, so this state is not green.`,
          });
        }
      }

      const green = currentFiles.length > 0 && syntax.ok && testRun.ok && typecheck.ok && scoredAllPass;
      if (green) break;

      /*
       * PART 24 — ONE REPAIR PER FAILING ASSERTION, EACH WITH ITS OWN RANGE.
       *
       * Measured 2026-12-14 (`h1-33-keep-k11/k12/k13`): every repair was asked
       * for the declaration she picked in the first pass, so `relativeTime` was
       * never in front of her and could not be repaired. Here each failing
       * assertion is read from the test output, the declaration it calls is
       * found in the source, and one replacement is asked for that declaration's
       * lines after her edit. No range is asked. Two repairs per assertion, and
       * the whole loop stops at twenty minutes.
       */
      if (!assertionRepairsUsed && currentFiles.length > 0 && syntax.ok && typecheck.ok && testRun.ok === false) {
        /*
         * THE LIVE TEXT OF EVERY FILE, BUILT HERE.
         *
         * `current` is declared further down for the revision path; reading it
         * here threw "Cannot access 'current' before initialization" and the run
         * failed on my bug, not hers.
         */
        const live: Record<string, string> = { ...originals };
        for (const file of currentFiles) live[file.path] = file.content;
        const sources = currentFiles
          .filter((file) => !TEST_FILE_PATTERN.test(file.path))
          .map((file) => ({ path: file.path, content: live[file.path] ?? file.content }));
        const testFiles = currentFiles
          .filter((file) => TEST_FILE_PATTERN.test(file.path))
          .map((file) => ({ path: file.path, content: live[file.path] ?? file.content }));
        /*
         * PART 25 — THE ASSERTION LIST FROM HER TEST FILE, SCORED ONE BY ONE.
         *
         * Her test is a script of top-level asserts, so node's output stops at
         * the first throw and names one assertion. The list comes from the file
         * she wrote, in file order, and the scorer runs each assertion alone.
         */
        const scoreScript = "scripts/h1-33-score-assertions.mjs";
        const picked = pickAssertionTest(live, relevantTests.filter((path) => TEST_FILE_PATTERN.test(path)));
        const scoredTest = picked.path;
        const listed = picked.listed;
        let scores: AssertionScore[] = [];
        /*
         * PART 33 — THE REPOSITORY'S OWN VERIFIER CASES JOIN THE SCORED LIST.
         *
         * The cases come from `tests/001-useIntegration.test.ts` exactly as it
         * states them, scored one by one beside her assertions against the
         * module they call. The run is green only when every entry passes.
         */
        const repoVerifierContent = listed.length > 0 ? ((await copy.read(REPOSITORY_VERIFIER_FILE)) ?? "") : "";
        const repoCases = repositoryCasesInFile(repoVerifierContent);
        const repoModule = (() => {
          for (const repoCase of repoCases) {
            const name = inputFunctionName(repoCase.input);
            const found = sources.find((source) => declarationsIn(source.content).some((entry) => entry.symbol === name));
            if (found) return found.path;
          }
          return "";
        })();
        let repoScores: AssertionScore[] = [];
        /*
         * PART 27 — a score is taken, then recorded, so a file that stopped
         * loading can be reverted before any score is written down for it.
         */
        const scoreOnce = async (): Promise<{ entries: AssertionScore[]; durationMs: number }> => {
          if (listed.length === 0 || !scoredTest) return { entries: [], durationMs: 0 };
          await copy.write(scoreScript, ASSERTION_SCORE_SCRIPT);
          const scored = await copy.run("score-assertions", [scoreScript, scoredTest]);
          return { entries: readAssertionScores(scored.output) ?? [], durationMs: scored.durationMs };
        };
        const repoScoreScript = "scripts/h1-33-score-repository-cases.mjs";
        const scoreRepoOnce = async (): Promise<{ entries: AssertionScore[]; durationMs: number }> => {
          if (repoCases.length === 0 || repoModule === "") return { entries: [], durationMs: 0 };
          await copy.write(repoScoreScript, REPOSITORY_CASE_SCORE_SCRIPT);
          const scored = await copy.run("score-assertions", [repoScoreScript, REPOSITORY_VERIFIER_FILE, repoModule]);
          return { entries: readAssertionScores(scored.output) ?? [], durationMs: scored.durationMs };
        };
        const scoreAll = async (): Promise<{ entries: AssertionScore[]; repoEntries: AssertionScore[]; durationMs: number }> => {
          const her = await scoreOnce();
          const repo = await scoreRepoOnce();
          return { entries: her.entries, repoEntries: repo.entries, durationMs: her.durationMs + repo.durationMs };
        };
        const scoreFor = (path: string, line: number): AssertionScore | undefined =>
          path === REPOSITORY_VERIFIER_FILE ? repoScores.find((entry) => entry.line === line) : scores.find((entry) => entry.line === line);
        const listedTextAt = (path: string, line: number): string =>
          (path === REPOSITORY_VERIFIER_FILE ? repoCases : listed).find((entry) => entry.line === line)?.text ?? "";
        const entriesListed = (): Array<{ path: string; line: number; score: AssertionScore | undefined }> => [
          ...listed.map((entry) => ({ path: scoredTest, line: entry.line, score: scores.find((score) => score.line === entry.line) })),
          ...repoCases.map((entry) => ({ path: REPOSITORY_VERIFIER_FILE, line: entry.line, score: repoScores.find((score) => score.line === entry.line) })),
        ];
        const recordScores = (entries: AssertionScore[], repoEntries: AssertionScore[], durationMs: number): void => {
          const verdictOf = (score: AssertionScore | undefined): string =>
            score === undefined
              ? "not scored"
              : score.pass
                ? "pass"
                : `FAIL, gives ${JSON.stringify(score.actual)}, expects ${JSON.stringify(score.expected)}`;
          const herSummary = listed
            .map((assertion) => `line ${String(assertion.line)} ${assertion.message}: ${verdictOf(entries.find((entry) => entry.line === assertion.line))}`)
            .join("; ");
          const repoSummary = repoCases
            .map((repoCase) => `line ${String(repoCase.line)} ${repoCase.message}: ${verdictOf(repoEntries.find((entry) => entry.line === repoCase.line))}`)
            .join("; ");
          const summary = [herSummary, repoSummary].filter((part) => part !== "").join("; ");
          const passing =
            entries.filter((entry) => entry.pass === true).length + repoEntries.filter((entry) => entry.pass === true).length;
          record({
            actor: "automated-validation",
            action: "assertions.scored",
            detail: `${String(passing)}/${String(listed.length + repoCases.length)} pass. ${summary}. Each assertion runs on its own against the file at her current state.`,
            durationMs,
          });
        };
        const scoreNow = async (): Promise<void> => {
          const taken = await scoreAll();
          scores = taken.entries;
          repoScores = taken.repoEntries;
          recordScores(taken.entries, taken.repoEntries, taken.durationMs);
        };
        const failingNow = (output: string): FailingAssertion[] => {
          if (listed.length === 0 && repoCases.length === 0) return failingAssertions(output);
          if (scores.length === 0 && repoScores.length === 0) return failingAssertions(output);
          const herFails = listed
            .map((assertion) => ({ assertion, score: scores.find((entry) => entry.line === assertion.line) }))
            .filter((entry): entry is { assertion: TestFileAssertion; score: AssertionScore } => entry.score !== undefined && entry.score.pass === false)
            .map(({ assertion, score }) => ({
              message: assertion.message,
              actual: score.actual ? `actual: ${JSON.stringify(score.actual)}` : "",
              expected: score.expected ? `expected: ${JSON.stringify(score.expected)}` : "",
              at: `${scoredTest}:${String(assertion.line)}`,
              atPath: scoredTest,
              atLine: assertion.line,
              lines: [
                assertion.text,
                ...(score.actual ? [`actual: ${JSON.stringify(score.actual)}`] : []),
                ...(score.expected ? [`expected: ${JSON.stringify(score.expected)}`] : []),
              ].join("\n"),
            }));
          const repoFails = repoCases
            .map((repoCase) => ({ repoCase, score: repoScores.find((entry) => entry.line === repoCase.line) }))
            .filter((entry): entry is { repoCase: RepositoryCase; score: AssertionScore } => entry.score !== undefined && entry.score.pass === false)
            .map(({ repoCase, score }) => ({
              message: repoCase.message,
              actual: score.actual ? `actual: ${JSON.stringify(score.actual)}` : "",
              expected: score.expected ? `expected: ${JSON.stringify(score.expected)}` : "",
              at: `${REPOSITORY_VERIFIER_FILE}:${String(repoCase.line)}`,
              atPath: REPOSITORY_VERIFIER_FILE,
              atLine: repoCase.line,
              lines: [
                repoCase.text,
                ...(score.actual ? [`actual: ${JSON.stringify(score.actual)}`] : []),
                ...(score.expected ? [`expected: ${JSON.stringify(score.expected)}`] : []),
              ].join("\n"),
            }));
          return [...herFails, ...repoFails];
        };
        let initialUnloadable = false;
        if (listed.length > 0) {
          record({
            actor: "automated-validation",
            action: "assertions.listed",
            detail: `${String(listed.length)} assertion(s) read from ${scoredTest} in file order: ${listed.map((assertion) => `line ${String(assertion.line)}`).join(", ")}. Each is scored on its own, so a later one is scored even when an earlier one fails.${repoCases.length > 0 ? ` The repository's own ${REPOSITORY_VERIFIER_FILE} adds ${String(repoCases.length)} case(s) to the same scored list: ${repoCases.map((repoCase) => `line ${String(repoCase.line)} ${repoCase.message}`).join("; ")}. The run must pass every entry.` : ""}`,
          });
          await scoreNow();
          /*
           * PART 27 — no repair may start from a file that does not load.
           */
          initialUnloadable =
            scores.length === listed.length &&
            scores.every((score) => score.pass === false && score.actual === "" && score.expected === "");
          if (initialUnloadable) {
            record({
              actor: "automated-validation",
              action: "module.unloadable",
              detail: `The file does not load at the start, so no repair is asked and no score is taken from it: ${firstLines(testRun.output, 6)}`,
            });
          }
        }
        const firstPlan = failingNow(testRun.output)
          .map((assertion) => ({ assertion, target: assertionDeclaration(assertion, sources, testFiles) }))
          .filter((entry) => entry.target !== null);
        if (firstPlan.length > 0 && !initialUnloadable) {
          assertionRepairsUsed = true;
          const startedAt = Date.now();
          const WALL_MS = 25 * 60 * 1000;
          const MAX_REPAIRS = 12;
          /*
           * PART 26 — HER OWN LAST TEXT, REPEATS THAT DO NOT COUNT, A FINAL ROUND.
           *
           * Measured 2026-12-15 (`h1-33-eachassert-k1`, `-k2`): the second repair
           * on `formatDuration` repeated the first word for word, because nothing
           * in the ask said what she had already written. Now her last text for
           * those lines and what it gave are in the second ask; the same text
           * again is `repair.repeated` (not applied, not counted); and after every
           * failing assertion has had its turn, the still-failing ones get one
           * more attempt in a final round, one at a time.
           */
          const appliedCount = new Map<string, number>();
          const triedInRound: Array<Set<string>> = [new Set<string>(), new Set<string>()];
          const stoppedAsking = new Set<string>();
          const lastText = new Map<string, string>();
          const lastGave = new Map<string, { actual: string; expected: string }>();
          const repeated = new Map<string, number>();
          const noChange = new Map<string, { actual: string }>();
          const noChangeCount = new Map<string, number>();
          const escalated = new Set<string>();
          const escalatedUsed = new Set<string>();
          const brokeNeighbourAsked = new Set<string>();
          const brokeNote = new Map<string, { text: string; sentence: string }>();
          const leftRange = new Map<string, number>();
          const refusedByRange = new Map<string, number>();
          const didNotLoad = new Set<string>();
          let appliedTotal = 0;
          let round = 0;
          let latestTest = testRun;
          let latestSyntax = syntax;
          let latestTypecheck = typecheck;
          let stopped: string | null = null;

          const runChecks = async (): Promise<void> => {
            const codeFiles = currentFiles.map((file) => file.path).filter((path) => /\.(ts|tsx)$/.test(path));
            latestSyntax = await copy.run("syntax-files", codeFiles);
            steps.push({ name: "syntax", ok: latestSyntax.ok, detail: latestSyntax.ok ? `exit 0 in ${latestSyntax.durationMs}ms` : firstLines(latestSyntax.output), command: latestSyntax.command, exitCode: latestSyntax.exitCode, durationMs: latestSyntax.durationMs });
            record({ actor: "automated-validation", action: "check.syntax", detail: latestSyntax.ok ? "passed" : firstLines(latestSyntax.output), durationMs: latestSyntax.durationMs });
            latestTest = relevantTests.length > 0
              ? await copy.run("test-files", relevantTests)
              : { ok: false, command: "(none)", exitCode: null, output: "No relevant test file was identified or created — zero tests ran.", durationMs: 0 };
            steps.push({ name: "test", ok: latestTest.ok, detail: latestTest.ok ? `passed in ${latestTest.durationMs}ms` : firstLines(latestTest.output), command: latestTest.command, exitCode: latestTest.exitCode, durationMs: latestTest.durationMs });
            record({ actor: "automated-validation", action: "check.test", detail: latestTest.ok ? `passed: ${relevantTests.join(", ")}` : firstLines(latestTest.output), durationMs: latestTest.durationMs });
            latestTypecheck = await copy.run("typecheck", []);
            steps.push({ name: "typecheck", ok: latestTypecheck.ok, detail: latestTypecheck.ok ? `exit 0 in ${latestTypecheck.durationMs}ms` : firstLines(latestTypecheck.output), command: latestTypecheck.command, exitCode: latestTypecheck.exitCode, durationMs: latestTypecheck.durationMs });
            record({ actor: "automated-validation", action: "check.typecheck", detail: latestTypecheck.ok ? "passed" : firstLines(latestTypecheck.output), durationMs: latestTypecheck.durationMs });
          };

          for (let step = 0; step < 24 && !stopped; step += 1) {
            if (Date.now() - startedAt > WALL_MS) {
              stopped = "wall-time-cap";
              record({ actor: "automated-validation", action: "repair.capped", detail: `The per-assertion repairs stopped at the 25-minute wall cap after ${Math.round((Date.now() - startedAt) / 1000)} s.` });
              break;
            }
            if (appliedTotal >= MAX_REPAIRS) {
              stopped = "repair-cap";
              record({ actor: "automated-validation", action: "repair.capped", detail: `The run applied ${MAX_REPAIRS} repairs and the test still fails; it stops on the whole-run cap.` });
              break;
            }
            const assertions = failingNow(latestTest.output);
            if (assertions.length === 0) break;
            const candidates = assertions.map((entry) => ({ entry, target: assertionDeclaration(entry, sources, testFiles), key: "" }));
            const withTarget = candidates
              .filter((candidate) => candidate.target !== null)
              .map((candidate) => ({ ...candidate, key: `${candidate.target!.symbol}|${candidate.entry.message}` }));
            const eligible = (): typeof withTarget =>
              withTarget.filter((candidate) => {
                if (stoppedAsking.has(candidate.key)) return false;
                /*
                 * PART 30 — after a second `repair.no-change` the assertion gets
                 * one escalated ask with the narrow range around the line that
                 * returns for this input, even though two repairs were applied.
                 */
                if (escalated.has(candidate.key)) return !escalatedUsed.has(candidate.key);
                return (appliedCount.get(candidate.key) ?? 0) < 2 && !triedInRound[round].has(candidate.key);
              });
            let usable = eligible();
            if (usable.length === 0 && round === 0) {
              round = 1;
              usable = eligible();
              if (usable.length > 0) {
                record({
                  actor: "automated-validation",
                  action: "repair.final-round",
                  detail: `Every failing assertion has had its turn. Final round, one at a time, for ${usable.map((candidate) => `"${candidate.entry.message}"`).join(", ")}; each carries your last text and what it gave.`,
                });
              }
            }
            if (usable.length === 0) {
              stopped = "assertion-cap";
              /*
               * PART 28 — the cap record says what was true for each assertion:
               * applied, refused, left the range, repeated. No sentence claims
               * "repaired twice" when nothing was written.
               */
              const perAssertion = assertions.map((entry) => {
                const found = withTarget.find(
                  (candidate) => candidate.entry.atLine === entry.atLine && candidate.entry.message === entry.message,
                );
                if (!found) return `"${entry.message}": no declaration`;
                const k = found.key;
                const applied = appliedCount.get(k) ?? 0;
                const refused = refusedByRange.get(k) ?? 0;
                const left = leftRange.get(k) ?? 0;
                const rep = repeated.get(k) ?? 0;
                return `"${entry.message}": ${String(applied)} applied, ${String(refused)} refused, ${String(left)} left the range, ${String(rep)} repeat${rep === 1 ? "" : "s"}`;
              });
              record({
                actor: "automated-validation",
                action: "repair.capped",
                detail: `The per-assertion cap: ${perAssertion.join("; ")}. The run stops here and asks none of them again.`,
              });
              break;
            }
            const chosen = usable[0];
            const assertion = chosen.entry;
            const target = chosen.target as NonNullable<(typeof usable)[number]["target"]>;
            const key = chosen.key;
            triedInRound[round].add(key);
            const used = appliedCount.get(key) ?? 0;
            const beforeActual = scoreFor(assertion.atPath, assertion.atLine)?.actual;
            const listedLine = listedTextAt(assertion.atPath, assertion.atLine);
            const inputExpected = assertionInputAndExpected(listedLine);
            const content = live[target.path] ?? "";
            const lines = content.split("\n");
            const declaration = declarationsIn(content).find((entry) => entry.symbol === target.symbol);
            if (!declaration) {
              stopped = "no-declaration";
              break;
            }
            /*
             * PART 30 — the line that returns first for this input, and the
             * nearest passing assertion for the same function in her test file.
             */
            const namedLine = inputExpected
              ? firstReturnForInput(content, declaration.lineFrom, declaration.lineTo, inputExpected.input)
              : null;
            const escalating = escalated.has(key) && namedLine !== null;
            if (escalated.has(key)) escalatedUsed.add(key);
            /*
             * PART 31 — the returning line is the range on the FIRST ask, not
             * only after two no-changes. Measured 2026-12-15 (`-k1`, `-k2`):
             * with the whole declaration offered, she changed the body of that
             * line and broke a passing assertion in the same text.
             */
            /*
             * PART 33 — the range: the one line when that line computes its
             * value from the parameter (the under-a-minute branch), the whole
             * declaration when the failing behaviour is in a later branch whose
             * body is a constant (for example `if (ms < 60_000 * 60) return "1m 0s";`).
             */
            const declarationLine = content.split("\n")[declaration.lineFrom - 1] ?? "";
            const paramMatch = /function\s+[A-Za-z_$][\w$]*\s*\(\s*([A-Za-z_$][\w$]*)/.exec(declarationLine);
            const paramName = paramMatch ? paramMatch[1] : "";
            const namedReturn = namedLine ? namedLine.text.replace(/^if\s*\([^)]*\)\s*return\s+/, "") : "";
            const singleLine = namedLine !== null && paramName !== "" && new RegExp(`\\b${paramName}\\b`).test(namedReturn);
            const range = singleLine && namedLine
              ? { lineFrom: namedLine.line, lineTo: namedLine.line, holdsDeclaration: "body" as const }
              : { lineFrom: declaration.lineFrom, lineTo: declaration.lineTo, holdsDeclaration: "whole" as const };
            /* The assertions that pass before this text: a text that breaks one is not a repair. */
            const passingBefore = entriesListed()
              .filter((entry) => entry.score?.pass === true)
              .map((entry) => ({ path: entry.path, line: entry.line }));
            const neighbour = (() => {
              if (!inputExpected) return null;
              const fnName = inputFunctionName(inputExpected.input);
              const value = plainNumberInput(inputExpected.input);
              const candidates = entriesListed()
                .filter((entry) => !(entry.path === assertion.atPath && entry.line === assertion.atLine))
                .map((entry) => {
                  const text = listedTextAt(entry.path, entry.line);
                  return {
                    entry: { line: entry.line, text },
                    parsed: assertionInputAndExpected(text),
                    pass: entry.score?.pass === true,
                  };
                })
                .filter((item) => item.pass && item.parsed !== null && inputFunctionName(item.parsed.input) === fnName);
              if (candidates.length === 0) return null;
              candidates.sort((left, right) => {
                const leftValue = plainNumberInput(left.parsed!.input);
                const rightValue = plainNumberInput(right.parsed!.input);
                if (value !== null && leftValue !== null && rightValue !== null) {
                  return Math.abs(leftValue - value) - Math.abs(rightValue - value);
                }
                return Math.abs(left.entry.line - assertion.atLine) - Math.abs(right.entry.line - assertion.atLine);
              });
              const best = candidates[0];
              return { text: best.entry.text, input: best.parsed!.input, expected: best.parsed!.expected };
            })();
            /* PART 32 — one worked line for THIS line, beside the neighbour. It stays for the one-line range, as it worked. */
            const worked = singleLine && namedLine !== null ? workedLineExample(namedLine.text, inputExpected, neighbour) : null;
            const historyText = lastText.get(key);
            const historyGave = lastGave.get(key);
            const withHistory = historyText !== undefined && historyGave !== undefined;
            record({
              actor: "automated-validation",
              action: "repair.planned",
              detail: `${escalating ? `Repair ${used + 1} (escalated to line ${String((namedLine as { line: number }).line)})` : `Repair ${used + 1}${round === 1 ? " (final round)" : ""}`} for "${assertion.message}": ${target.path} ${String(range.lineFrom)}-${String(range.lineTo)} (${target.symbol}), ${singleLine ? "the line that returns first for this input" : "the declaration this assertion calls"}. No range is asked.${assertion.atPath === REPOSITORY_VERIFIER_FILE ? ` This entry is the repository's own case at ${REPOSITORY_VERIFIER_FILE}:${String(assertion.atLine)}.` : ""}${withHistory ? " Your last text for these lines and what it gave are in this ask." : ""}${noChange.has(key) ? " The value did not change after that text; the re-ask says so." : ""}${namedLine ? ` The line that returns for this input is ${String(namedLine.line)} and the ask says so.` : " The line that returns for this input could not be found."}${worked ? ` The worked example in the ask: ${worked.line}` : ""}`,
            });
            /* PART 27 — the whole file's bytes, saved before anything is written. */
            const saved = (await copy.read(target.path)) ?? content;
            let text = "";
            let applied = false;
            /* PART 28 — how many texts in this ask left the range, so the rule goes into the next ask. */
            let chainLeftRange = 0;
            for (let chain = 0; chain < 5; chain += 1) {
              const chainHistory = lastText.get(key);
              const chainGave = lastGave.get(key);
              const chainHasHistory = chainHistory !== undefined && chainGave !== undefined;
              const chainDidNotLoad = didNotLoad.has(key);
              const chainNoChange = noChange.get(key);
              /*
               * PART 29 — one rule sentence for a repair that must change a
               * value; after `repair.no-change` a different sentence, because
               * the same one already stood and was followed.
               */
              const valueRule =
                chainNoChange !== undefined
                  ? `Your last text gave ${JSON.stringify(chainNoChange.actual)} for this input, the same value it gave before that text. The new text must make this input return the expected value.`
                  : escalating
                    ? "The new text must make this input return the expected value."
                    : "The replacement must make this input return the expected value. If a branch earlier in the function already returns for this input, change that branch or its condition.";
              const answer = await askSmall("replacement", {
                system: IMPLEMENTATION_SYSTEM,
                jsonSchema: REPLACEMENT_REPLY_SCHEMA as unknown as Record<string, unknown>,
                maxTokens: REPLACEMENT_OUTPUT_TOKENS,
                timeoutMs: deadlineFor(REPLACEMENT_OUTPUT_TOKENS, `repair ${target.symbol}`),
                temperature: 0,
                prompt: [
                  "OBJECTIVE",
                  trimmedObjective,
                  "",
                  "THE CHANGE FAILED ITS CHECKS. THE FAILING ASSERTION, VERBATIM:",
                  assertion.lines,
                  "",
                  ...(neighbour
                    ? [
                        "NEIGHBOURING ASSERTION, ALREADY PASSING:",
                        neighbour.text,
                        `input: ${neighbour.input}`,
                        `expected: ${neighbour.expected}`,
                        `YOUR NEW LINE MUST ALSO KEEP \`${neighbour.input}\` RETURNING ${neighbour.expected}.`,
                        "",
                      ]
                    : []),
                  ...(worked
                    ? [
                        "EXAMPLE OF THE SHAPE, NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:",
                        worked.line,
                        worked.rule,
                        worked.values,
                        "",
                      ]
                    : []),
                  "THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:",
                  ...(inputExpected
                    ? [`input: ${inputExpected.input}`, `expected: ${inputExpected.expected}`]
                    : [`assertion: ${listedLine}`]),
                  "",
                  ...(namedLine
                    ? [
                        `THE VALUE FOR THIS INPUT IS PRODUCED BY LINE ${String(namedLine.line)}: ${namedLine.text}${namedLine.text.endsWith(";") ? "" : "."}`,
                        "THE EXPECTED VALUE IS DIFFERENT, SO THAT LINE OR ITS CONDITION MUST CHANGE. ADDING A BRANCH BELOW IT CANNOT WORK, BECAUSE THAT LINE RETURNS FIRST.",
                        "",
                      ]
                    : ["THE LINE THAT PRODUCES THE VALUE FOR THIS INPUT COULD NOT BE FOUND.", ""]),
                  ...(namedLine && inputExpected
                    ? [
                        `TODAY LINE ${String(namedLine.line)} RETURNS ${JSON.stringify(beforeActual ?? "")} FOR ${inputExpected.input}: THAT IS WRONG.${neighbour ? ` IT RETURNS ${neighbour.expected} FOR ${neighbour.input}, WHICH IS RIGHT AND MUST STAY.` : ""}`,
                        `YOUR NEW LINE MUST RETURN ${inputExpected.expected} FOR ${inputExpected.input}${neighbour ? ` AND ${neighbour.expected} FOR ${neighbour.input}` : ""}.`,
                        "",
                      ]
                    : []),
                  ...(chainHasHistory
                    ? [
                        "YOUR LAST TEXT FOR THESE LINES",
                        chainHistory as string,
                        "",
                        "WHAT THAT TEXT GAVE FOR THIS ASSERTION:",
                        `actual: ${JSON.stringify((chainGave as { actual: string; expected: string }).actual)}`,
                        `expected: ${JSON.stringify((chainGave as { actual: string; expected: string }).expected)}`,
                        ...(chainDidNotLoad ? ["", "YOUR LAST TEXT FOR THESE LINES DID NOT LOAD."] : []),
                        ...(chainNoChange !== undefined ? ["", "THE VALUE DID NOT CHANGE."] : []),
                        "",
                      ]
                    : []),
                  ...(brokeNote.get(key) !== undefined
                    ? [
                        "YOUR LAST TEXT FOR THIS LINE BROKE AN ASSERTION THAT PASSED, SO IT WAS NOT KEPT:",
                        (brokeNote.get(key) as { text: string; sentence: string }).text,
                        (brokeNote.get(key) as { text: string; sentence: string }).sentence,
                        "",
                      ]
                    : []),
                  `YOUR RANGE ${String(range.lineFrom)}-${String(range.lineTo)} OF ${target.path} (holdsDeclaration: ${range.holdsDeclaration}): ${singleLine ? "the line that returns first for this input" : "the declaration this assertion calls"}, printed after your edit.`,
                  "",
                  "THE REAL LINES AT THAT RANGE AFTER YOUR EDIT. Copy only the text, never a line number:",
                  plainRange(content, range.lineFrom, range.lineTo),
                  "",
                  "THE WHOLE FUNCTION THIS RANGE BELONGS TO, EVERY LINE IN ORDER, WITH LINE NUMBERS. Read it to see the order of the branches; copy only the text, never a line number:",
                  printedRange(content, declaration.lineFrom, declaration.lineTo),
                  "",
                  ...(chainLeftRange > 0
                    ? [
                        "A RULE FOR YOUR ANSWER: a replacement for a declaration must declare exactly that one symbol, with the same export the range had, and no other declaration.",
                        "",
                      ]
                    : []),
                  `RULE FOR YOUR ANSWER: ${valueRule}`,
                  "",
                  "Write ONLY the text those lines become. Your text must fix the failing assertion above.",
                  ...(range.holdsDeclaration === "whole"
                    ? ["Your range starts at the signature line, so the replacement MUST start with that same first line."]
                    : ["Your range is one statement inside the function body, so the replacement MUST be only what that statement becomes."]),
                  'Reply as JSON: {"replaceLines": "..."}',
                ].join("\n"),
              });
              const parsed = answer.ok ? extractJsonObject(answer.text) : null;
              const candidate = parsed && typeof parsed.replaceLines === "string" ? parsed.replaceLines : "";
              if (!candidate || /^\s*\d+\|\s/m.test(candidate)) {
                record({ actor: "automated-validation", action: "repair.unusable", detail: `Repair ${used + 1} for "${assertion.message}" returned no usable replacement${candidate ? " (it carried line numbers)" : ""}.` });
                break;
              }
              const judged = judgeStatedRange(target.path, content, { lineFrom: range.lineFrom, lineTo: range.lineTo, holdsDeclaration: range.holdsDeclaration, replaceLines: candidate });
              if (!judged.ok) {
                refusedByRange.set(key, (refusedByRange.get(key) ?? 0) + 1);
                record({ actor: "automated-validation", action: "repair.refused", detail: `Repair ${used + 1} for "${assertion.message}" was refused: ${judged.finding}` });
                break;
              }
              const offSurface = range.holdsDeclaration === "whole" ? offSurfaceFinding(target.symbol, plainRange(content, range.lineFrom, range.lineTo), candidate) : null;
              if (offSurface !== null) {
                chainLeftRange += 1;
                const left = (leftRange.get(key) ?? 0) + 1;
                leftRange.set(key, left);
                if (left >= 2) {
                  stoppedAsking.add(key);
                  record({
                    actor: "automated-validation",
                    action: "repair.off-surface",
                    detail: `Repair ${used + 1} for "${assertion.message}" was refused: ${offSurface}. It was not applied and does not count. That assertion has now produced twice a text that left the range, so it is not asked again.`,
                  });
                  break;
                }
                record({
                  actor: "automated-validation",
                  action: "repair.off-surface",
                  detail: `Repair ${used + 1} for "${assertion.message}" was refused: ${offSurface}. It was not applied and does not count; the assertion keeps its turn and is asked again in the same round.`,
                });
                continue;
              }
              if (chainHistory !== undefined && normalizeCodeText(candidate) === normalizeCodeText(chainHistory)) {
                const times = (repeated.get(key) ?? 0) + 1;
                repeated.set(key, times);
                if (times >= 2) {
                  stoppedAsking.add(key);
                  record({ actor: "automated-validation", action: "repair.repeated", detail: `Repair ${used + 1} for "${assertion.message}" repeated your own last text for those lines a second time; it was not applied, it does not count, and that assertion is not asked again.` });
                  break;
                }
                record({ actor: "automated-validation", action: "repair.repeated", detail: `Repair ${used + 1} for "${assertion.message}" was the same as your own last text for those lines, apart from whitespace and comments; it was not applied and does not count. The assertion is asked once more with the history beside it.` });
                continue;
              }
              text = candidate;
              applied = true;
              break;
            }
            if (!applied) continue;
            const next = [...lines.slice(0, range.lineFrom - 1), ...text.split("\n"), ...lines.slice(range.lineTo)].join("\n");
            await copy.write(target.path, next);
            live[target.path] = next;
            const entry = currentFiles.find((file) => file.path === target.path);
            if (entry) entry.content = next;
            else currentFiles.push({ path: target.path, content: next, created: false });
            await runChecks();
            /*
             * PART 27 — load and score before anything is counted. A file that
             * does not load gives no score: it is reverted to the saved bytes,
             * the repair does not count, and the assertion is asked once more
             * with her text and the fact that it did not load.
             */
            const scoredAfter = listed.length > 0 || repoCases.length > 0
              ? await scoreAll()
              : { entries: [] as AssertionScore[], repoEntries: [] as AssertionScore[], durationMs: 0 };
            const everyEmpty =
              listed.length > 0 &&
              scoredAfter.entries.length === listed.length &&
              scoredAfter.entries.every((score) => score.pass === false && score.actual === "" && score.expected === "");
            if (moduleLoadFailure(latestTest.output) || everyEmpty) {
              record({
                actor: "lelu-tool-execution",
                action: "repair.applied",
                detail: `Repair ${used + 1}${round === 1 ? " (final round)" : ""} for "${assertion.message}" applied to ${target.path} ${String(range.lineFrom)}-${String(range.lineTo)} (${target.symbol}).`,
              });
              record({
                actor: "automated-validation",
                action: "module.unloadable",
                detail: `Repair ${used + 1}${round === 1 ? " (final round)" : ""} for "${assertion.message}" left ${target.path} unable to load, so no score is taken from it: ${firstLines(latestTest.output, 6)}`,
              });
              await copy.write(target.path, saved);
              live[target.path] = saved;
              const restored = currentFiles.find((file) => file.path === target.path);
              if (restored) restored.content = saved;
              record({
                actor: "automated-validation",
                action: "repair.reverted",
                detail: `Repair ${used + 1} for "${assertion.message}" was reverted: ${target.path} was put back to the bytes saved before it was applied. It does not count against this assertion, and the assertion is asked once more with that text and what it gave.`,
              });
              await runChecks();
              if (listed.length > 0 || repoCases.length > 0) {
                const back = await scoreAll();
                scores = back.entries;
                repoScores = back.repoEntries;
                recordScores(back.entries, back.repoEntries, back.durationMs);
              }
              lastText.set(key, text);
              lastGave.set(key, { actual: "", expected: "" });
              didNotLoad.add(key);
              continue;
            }
            scores = scoredAfter.entries;
            repoScores = scoredAfter.repoEntries;
            if (listed.length > 0 || repoCases.length > 0) recordScores(scoredAfter.entries, scoredAfter.repoEntries, scoredAfter.durationMs);
            /*
             * PART 31 — a text that breaks an assertion which passed before it
             * is not a repair. It is reverted, it does not count, and the
             * assertion is asked once more in the same round with the same
             * single line as the range and both inputs in the ask.
             */
            const broken = passingBefore
              .map((entry) => ({ ...entry, now: scoreFor(entry.path, entry.line) }))
              .find((item) => item.now !== undefined && item.now.pass === false && item.now.actual !== "");
            if (broken !== undefined && broken.now !== undefined) {
              const brokenLine = broken.line;
              const brokenText = listedTextAt(broken.path, brokenLine);
              const brokenInput = assertionInputAndExpected(brokenText)?.input ?? `line ${String(brokenLine)}`;
              const brokenWhere = broken.path === REPOSITORY_VERIFIER_FILE ? `line ${String(brokenLine)} of ${REPOSITORY_VERIFIER_FILE}` : `line ${String(brokenLine)}`;
              const brokenGave = JSON.stringify(broken.now.actual);
              const brokenExpected = JSON.stringify(broken.now.expected);
              const sentence = `THE NEW TEXT MADE \`${brokenInput}\` RETURN ${brokenGave} INSTEAD OF ${brokenExpected}. THAT IS NOT A REPAIR FOR THIS ASSERTION.`;
              await copy.write(target.path, saved);
              live[target.path] = saved;
              const restored = currentFiles.find((file) => file.path === target.path);
              if (restored) restored.content = saved;
              brokeNote.set(key, { text, sentence });
              const askedAgain = brokeNeighbourAsked.has(key);
              if (askedAgain) stoppedAsking.add(key);
              else {
                brokeNeighbourAsked.add(key);
                triedInRound[round].delete(key);
              }
              record({
                actor: "automated-validation",
                action: "repair.broke-neighbour",
                detail: `Repair ${used + 1} for "${assertion.message}" was not kept: ${brokenWhere} (${brokenInput}) now gives ${brokenGave} instead of ${brokenExpected}. ${sentence} It was reverted to the bytes saved before it, it does not count against this assertion, and ${askedAgain ? "that assertion is not asked again" : "the assertion is asked once more in the same round with the same line as the range and both inputs in the ask"}.`,
              });
              await runChecks();
              if (listed.length > 0 || repoCases.length > 0) {
                const back = await scoreAll();
                scores = back.entries;
                repoScores = back.repoEntries;
                recordScores(back.entries, back.repoEntries, back.durationMs);
              }
              continue;
            }
            record({
              actor: "lelu-tool-execution",
              action: "repair.applied",
              detail: `Repair ${used + 1}${round === 1 ? " (final round)" : ""} for "${assertion.message}" applied to ${target.path} ${String(range.lineFrom)}-${String(range.lineTo)} (${target.symbol}).`,
            });
            appliedCount.set(key, used + 1);
            appliedTotal += 1;
            brokeNote.delete(key);
            lastText.set(key, text);
            didNotLoad.delete(key);
            if (listed.length > 0 || repoCases.length > 0) {
              const after = scoreFor(assertion.atPath, assertion.atLine);
              if (after) lastGave.set(key, { actual: after.actual, expected: after.expected });
              /*
               * PART 29 — `repair.no-change`: the applied text left the
               * assertion's actual exactly as it was. The next ask carries
               * her text, the value, and that the value did not change.
               */
              if (after && after.actual !== "" && beforeActual !== undefined && beforeActual !== "" && after.actual === beforeActual) {
                noChange.set(key, { actual: after.actual });
                const times = (noChangeCount.get(key) ?? 0) + 1;
                noChangeCount.set(key, times);
                record({
                  actor: "automated-validation",
                  action: "repair.no-change",
                  detail: `Repair ${used + 1}${round === 1 ? " (final round)" : ""} for "${assertion.message}" was applied and the assertion still gives ${JSON.stringify(after.actual)} — the same value as before this repair. The next ask carries that fact beside your text.`,
                });
                /*
                 * PART 30 — the second no-change for an assertion escalates: the
                 * next ask offers only the line that returns for this input.
                 */
                if (times >= 2 && !escalated.has(key) && !escalatedUsed.has(key)) {
                  const nowContent = live[target.path] ?? "";
                  const nowDeclaration = declarationsIn(nowContent).find((item) => item.symbol === target.symbol);
                  const found = nowDeclaration && inputExpected ? firstReturnForInput(nowContent, nowDeclaration.lineFrom, nowDeclaration.lineTo, inputExpected.input) : null;
                  if (found !== null) {
                    escalated.add(key);
                    record({
                      actor: "automated-validation",
                      action: "repair.escalated-to-line",
                      detail: `The value did not change twice for "${assertion.message}". Escalated to line ${String(found.line)} of ${target.path}: ${found.text} — the next ask offers that line alone.`,
                    });
                  }
                }
              } else {
                noChange.delete(key);
              }
            }
            /*
             * PART 33 — the run may stop only when every scored entry passes:
             * her assertions AND the repository's own verifier cases.
             */
            const repoGreen = repoScores.length === 0 || (repoScores.length === repoCases.length && repoScores.every((score) => score.pass === true));
            if (latestSyntax.ok && latestTest.ok && latestTypecheck.ok && repoGreen) {
              const filesChanged = currentFiles.map((file) => file.path);
              const diff = await copy.diff(filesChanged);
              record({ actor: "human-approval", action: "approval.requested", detail: "Stopped at the approval boundary; nothing was applied to the real project." });
              return result({
                status: "awaiting-approval",
                summary: `Verified ${filesChanged.length} file(s) in an isolated copy after ${used + 1} per-assertion repair(s); application needs an authorized apply.real-project.`,
                provider,
                model,
                issue,
                plan,
                filesInspected,
                filesChanged,
                revisions,
                diff,
                patch: diff.map((item) => item.patch).join("\n"),
                checks: steps,
                approval: {
                  required: true,
                  requestedAt: now(),
                  subject: `${filesChanged.length} file(s) verified in ${copy.id}`,
                  selfApproved: false,
                  applyVia: "An owner-authenticated decision (POST /api/self/engineering/approve) followed by the existing L5 apply path. This workflow has no apply capability and cannot approve itself.",
                },
                baseHashes: hashBase(filesChanged),
                workspace: { id: copy.id, root: copy.root },
              });
            }
          }

          if (stopped) {
            const filesChanged = currentFiles.map((file) => file.path);
            const diff = await copy.diff(filesChanged);
            return result({
              status: "failed",
              summary: `The per-assertion repairs stopped (${stopped}) after ${Math.round((Date.now() - startedAt) / 1000)} s; the test check still fails.`,
              error: stopped,
              failure: { kind: stopped === "wall-time-cap" ? "wall-time-cap" : "revisions-exhausted", detail: `${stopped}; ${firstLines(latestTest.output, 12)}` },
              provider,
              model,
              issue,
              plan,
              filesInspected,
              filesChanged,
              revisions,
              diff,
              patch: diff.map((item) => item.patch).join("\n"),
              checks: steps,
              baseHashes: hashBase(filesChanged),
              workspace: { id: copy.id, root: copy.root },
            });
          }
        }
      }

      const onlyTheTestIsMissing =
        !testOnlyRepairUsed &&
        relevantTests.length === 0 &&
        currentFiles.length > 0 &&
        syntax.ok &&
        typecheck.ok;
      if (onlyTheTestIsMissing) {
        testOnlyRepairUsed = true;
        const named = missingNamedTests()[0] ?? invalidNamedTests[0];
        const target = named
          ? `tests/${named.split("/").pop()!.replace(/\.test\.tsx?$/, "").replace(/[^A-Za-z0-9_-]/g, "")}.test.ts`
          : "tests/engineering-change.test.ts";
        const filesSoFar: Record<string, string> = { ...originals };
        for (const file of currentFiles) filesSoFar[file.path] = file.content;
        const testReply = await ask("revision", {
          system: IMPLEMENTATION_SYSTEM,
          jsonSchema: TEST_ONLY_REPLY_SCHEMA,
          maxTokens: REVISION_OUTPUT_TOKENS,
          timeoutMs: deadlineFor(REVISION_OUTPUT_TOKENS, "test-only repair"),
          temperature: 0,
          prompt: [
            "OBJECTIVE",
            trimmedObjective,
            "",
            "THE CHANGE IS WRITTEN AND PASSES SYNTAX AND TYPECHECK. The only thing missing is its test.",
            "",
            "CURRENT CONTENT OF THE CHANGE:",
            ...currentFiles.map((file) => `\n=== ${file.path} ===\n${excerpt(filesSoFar[file.path], objective)}`),
            "",
            "TEST CONTRACT (this repository, measured): this repository is ES modules.",
            "NEVER use require(). Import { test } from \"node:test\" and assert from \"node:assert/strict\".",
            "global describe/it/expect DO NOT EXIST.",
            '  import { describe, it } from "node:test";',
            '  import assert from "node:assert/strict";',
            testExemplar ? `A real example:\n${excerpt(testExemplar).slice(0, 900)}` : "",
            "",
            `Write ONE test file at ${target} that exercises exactly this change.`,
            'Reply as JSON: {"path": "' + target + '", "create": "full content of the test file"}',
          ].join("\n"),
        });
        const testAnswer = testReply.ok ? extractJsonObject(testReply.text) : null;
        const createdPath = typeof testAnswer?.path === "string" ? testAnswer.path : target;
        const createdContent = typeof testAnswer?.create === "string" ? testAnswer.create : "";
        if (testReply.ok && createdContent && TEST_FILE_PATTERN.test(normalizeProjectPath(createdPath))) {
          const path = normalizeProjectPath(createdPath);
          const written = applyGeneratedEdits(filesSoFar, [{ path, create: createdContent }]);
          if (written.ok) {
            for (const file of written.files) await copy.write(file.path, file.content);
            currentFiles = [
              ...currentFiles,
              ...written.files
                .filter((file) => !currentFiles.some((entry) => entry.path === file.path))
                .map((file) => ({ path: file.path, content: file.content, created: true })),
            ];
            relevantTests = [...new Set([...relevantTests, ...written.files.map((file) => file.path)])];
            record({
              actor: "lelu-tool-execution",
              action: "test.written",
              detail: `Wrote ${written.files.map((file) => file.path).join(", ")} after the code passed syntax and typecheck with no test.`,
            });
            continue;
          }
          record({ actor: "automated-validation", action: "test.rejected", detail: written.error });
        }
      }

      if (revisions >= maxRevisions) {
        /*
         * NAME THE REAL FAILURE.
         *
         * Measured 2026-12-14 (run `h1-33-loop-k4`): after two revisions her
         * edit set was refused twice — she stated 266-273 as "whole" for a
         * declaration of 266-278 — no check ever failed, so the run ended with
         * `detail: ""` and nothing but the count. A refusal is the failure, and
         * it is named here when no check is.
         */
        const failedChecks = steps.filter((step) => step.ok === false).map((step) => step.name).join(", ");
        const failing = failedChecks || (lastEditRefusal ? "edit set refused" : "");
        const filesChanged = currentFiles.map((file) => file.path);
        const diff = await copy.diff(filesChanged);
        return result({
          status: "failed",
          summary:
            `The change did not pass its checks after ${revisions} revision(s): ${failing}.` +
            (failedChecks || !lastEditRefusal ? "" : ` Last refusal: ${lastEditRefusal.slice(0, 400)}`),
          error: `checks failed: ${failing}`,
          /*
           * THE BUDGET IS SPENT, NOT THE RUN'S PATIENCE.
           *
           * Measured 2026-12-14: after two revisions the same `describe is not
           * defined` failure came back, and the run reported `checks-failed`,
           * which is the same name a first-attempt failure gets. `revisions-
           * exhausted` says the repair path itself ran out: two different facts.
           */
          failure: { kind: revisions > 0 ? "revisions-exhausted" : "checks-failed", detail: failedChecks || lastEditRefusal.slice(0, 400) || "no check ran" },
          provider,
          model,
          issue,
          plan,
          filesInspected,
          filesChanged,
          revisions,
          diff,
          patch: diff.map((entry) => entry.patch).join("\n"),
          baseHashes: hashBase(filesChanged),
          workspace: { id: copy.id, root: copy.root },
        });
      }

      /* The failure is the input to the revision: real output, real files. */
      revisions += 1;
      record({ actor: "lelu-reasoning", action: "failure.read", detail: `Reading the real failures before revision ${revisions}.` });
      // More of the real failure than a six-line summary: a test's assertion
      // message and the compiler's `TSxxxx` line are what a repair needs, and
      // truncating them to a headline made revisions guess.
      const failureText = [
        `SYNTAX (exit ${syntax.exitCode}): ${syntax.ok ? "ok" : firstLines(syntax.output, 30)}`,
        `TEST (exit ${testRun.exitCode ?? "n/a"}): ${testRun.ok ? "ok" : firstLines(testRun.output, 40)}`,
        `TYPECHECK (exit ${typecheck.exitCode ?? "n/a"}): ${typecheck.ok ? "ok" : firstLines(typecheck.output, 30)}`,
        lastEditRefusal ? `YOUR LAST EDIT SET WAS REFUSED: ${lastEditRefusal}` : "",
        relevantTests.length === 0
          ? `NO TEST RAN. A change is only accepted with a node:test file at tests/<name>.test.ts (no subdirectories) that exercises it. ` +
            (missingNamedTests().length
              ? `You named ${missingNamedTests().join(", ")} but no such file exists in the working copy: add a create edit for it in this reply.`
              : "Create it in the same reply with a create edit.")
          : "",
      ].join("\n");
      // A repair edits the LATEST known text: what she wrote this run, over the
      // files she read. Starting from an empty map when nothing was staged made
      // every correction "targets a file that was not inspected".
      const current: Record<string, string> = { ...originals };
      for (const file of currentFiles) current[file.path] = file.content;
      /*
       * Show her the lines the checks actually named.
       *
       * The window below is centred on words from the objective, which is right
       * for finding the code to change and wrong for a syntax error: the parser
       * named line 467, the window showed the objective's lines, and three
       * revisions rewrote the wrong region of the file.
       */
      const failureAnchors = new Map<string, number[]>();
      for (const match of failureText.matchAll(/([\w./-]+\.tsx?):(\d+)/g)) {
        const list = failureAnchors.get(match[1]) ?? [];
        if (!list.includes(Number(match[2]))) list.push(Number(match[2]));
        failureAnchors.set(match[1], list);
      }
      // Same bounded context as the implementation step, for the same measured
      // reason: the revision prompt carried every written file plus the lines
      // the checks named, and the provider answered 413 with an empty reply.
      const askRevision = (budget: number): ReturnType<typeof ask> =>
        ask("revision", {
        system: IMPLEMENTATION_SYSTEM,
        jsonSchema: EDIT_REPLY_SCHEMA,
        maxTokens: REVISION_OUTPUT_TOKENS,
        timeoutMs: deadlineFor(REVISION_OUTPUT_TOKENS, "revision"),
        temperature: 0,
        prompt: [
          "OBJECTIVE",
          trimmedObjective,
          "",
          "YOUR PLAN",
          plan,
          "",
          "THE CHANGE FAILED ITS CHECKS. Real output:",
          failureText.slice(0, 6_000),
          "",
          "CURRENT CONTENT OF THE FILES YOU WROTE (real line numbers, `N| text`):",
          ...budgetedWindows(Object.keys(current), current, objective, budget),
          // The anchored windows are the most valuable part of a repair, so they
          // are added only to the full-budget request; the reduced retry keeps
          // room for them by citing the failure text alone.
          ...(budget >= IMPLEMENTATION_CONTEXT_CHARS
            ? Object.keys(current).flatMap((path) =>
                (failureAnchors.get(path) ?? []).slice(0, 3).map((line) => {
                  const around = windowAroundLine(current[path], line, 50);
                  return `\n=== ${path} AROUND THE LINE THE CHECK NAMED (line ${line}) ===\n${around}`;
                }),
              )
            : []),
          // When nothing was staged, she still needs the files she read.
          ...(currentFiles.length === 0
            ? [
                "NO FILE WAS WRITTEN YET. THE FILES YOU WERE READING:",
                ...filesInspected.map((path) => `\n=== ${path} ===\n${excerpt(originals[path], objective)}`),
              ]
            : []),
          "",
          persistenceContract,
          "",
          "Correct it with the SAME edit contract as before:",
          '- Edit by LINE RANGE: {"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<what those lines become>", "holdsDeclaration": "whole" | "body"}.',
          "  The numbers above are the file's current lines. Copy the whole range into replaceLines.",
          "  State what your range holds: \"whole\" when it is exactly the declaration (signature line to closing brace), \"body\" when it starts after the signature. A body-only string over a range that starts at the signature is refused.",
          "- Or search/replace: `search` is an exact, unique snippet of the current content shown; `replace` is its new text.",
          '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
          '- To ADD lines without changing any existing line: {"path": "...", "insertAfterLine": <line>, "text": "<the new lines>"}.',
          "- A line-range edit must leave the function it touches COMPLETE: `replaceLines` is everything the range becomes, so a range that held a function body must still be a closed function. Replacing a function's body lines with one `if` statement deletes its closing brace and the file stops parsing.",
          "",
          // H1.33 measured this: the revision prompt did not carry the test
          // contract, so the same awaiting test was re-emitted twice with
          // `describe/it/expect` globals and a guessed import, and failed on the
          // module not being found. The contract is stated where the fix is asked.
          "TEST CONTRACT (this repository, measured): global describe/it/expect DO NOT EXIST.",
          "Every test imports them:",
          '  import { describe, it } from "node:test";',
          '  import assert from "node:assert/strict";',
          "A test in tests/<name>.test.ts imports the module under test by a REAL relative specifier from tests/ — for example `../src/app/scene/genesis/integration/useIntegration.ts`.",
          "",
          'Reply as JSON: {"plan": "what you corrected and why (2-5 sentences)", "edits": [{"path": "...", "lineFrom": 30, "lineTo": 32, "replaceLines": "..."}], "tests": ["tests/..."]}',
        ].join("\n"),
        });

      /**
       * §23.7 — A REPAIR IS ASKED IN SMALL CALLS TOO.
       *
       * Measured 2026-12-14 (`h1-33-loop-k4`): revision 1 was a 1,500-token
       * whole-edit-set ask, and she answered it with the right function and the
       * wrong end line twice. The repair is now the same shape as the first
       * edit: the range alone (48 tokens) with the failing check, the refusal
       * and the real lines in front of her, then the replacement alone (600).
       * No revision ask carries a whole edit set when a source file is at hand.
       * If she gives no usable range, the old whole-set ask runs as a fallback.
       */
      const repairFile = (() => {
        const changed = currentFiles
          .map((file) => file.path)
          .filter((path) => !TEST_FILE_PATTERN.test(path) && current[path] !== undefined);
        const read = filesInspected.filter((path) => !TEST_FILE_PATTERN.test(path) && current[path] !== undefined);
        return [...new Set([...changed, ...read])][0] ?? "";
      })();
      const repairBySmallCalls = async (): Promise<ReasonResult | null> => {
        if (!repairFile) return null;
        const content = current[repairFile];
        const failureForAsk = failureText.slice(0, 5_000);
        /*
         * THE FAILING ASSERTION, PLAINLY, LINE BY LINE.
         *
         * Measured 2026-12-14 (`h1-33-text-k10`): her replacement put the new
         * branch after `if (ms < 60_000)`, and the test she wrote said exactly
         * what it called, what it got and what it wanted. The repair ask prints
         * those lines: the assertion message, the `at …:line` of the call, and
         * `actual:` / `expected:`. Nothing else from me.
         */
        const assertionBlock = assertionLines(testRun.output || typecheck.output || syntax.output);
        let stated: { lineFrom: number; lineTo: number; holdsDeclaration: string; replaceLines: string } | null = null;
        let lastRepairError = "";

        type RepairRange = { lineFrom: number; lineTo: number; holdsDeclaration: string };

        /*
         * ONE REPLACEMENT ASK FOR A RANGE SHE ALREADY STATED.
         *
         * The range is the declaration she named in the first pass, found again
         * in the edited file. She answers with the replacement only. If her
         * reply also quotes two lines, that is how she changes the range, and
         * the run measures and judges them like any other quotes.
         */
        const askReplacementFor = async (startRange: RepairRange): Promise<{ lineFrom: number; lineTo: number; holdsDeclaration: string; replaceLines: string } | null> => {
          let range = startRange;
          for (let replacementAttempt = 0; replacementAttempt < 2; replacementAttempt += 1) {
            const answer = await askSmall("replacement", {
              system: IMPLEMENTATION_SYSTEM,
              jsonSchema: REPLACEMENT_REPLY_SCHEMA as unknown as Record<string, unknown>,
              maxTokens: REPLACEMENT_OUTPUT_TOKENS,
              timeoutMs: deadlineFor(REPLACEMENT_OUTPUT_TOKENS, `revision ${revisions}: replacement`),
              temperature: 0,
              prompt: [
                "OBJECTIVE",
                trimmedObjective,
                "",
                "THE CHANGE FAILED ITS CHECKS. THE FAILING ASSERTION, VERBATIM:",
                assertionBlock,
                "",
                `YOUR RANGE ${String(range.lineFrom)}-${String(range.lineTo)} OF ${repairFile} (holdsDeclaration: ${range.holdsDeclaration}): the declaration you stated, printed again after your edit.`,
                "",
                "THE REAL LINES AT THAT RANGE AFTER YOUR EDIT. Copy only the text, never a line number:",
                plainRange(content, range.lineFrom, range.lineTo),
                "",
                replacementAttempt === 0 ? "" : `Your last answer could not be used: ${lastRepairError.slice(0, 160)}`,
                "Write ONLY the text those lines become. Your text must fix the failing assertion above.",
                range.holdsDeclaration === "whole"
                  ? "Your range starts at the signature line, so the replacement MUST start with that same first line."
                  : "Your range starts after the signature line: replace only those lines.",
                'To use a different range, add "firstLine" and "lastLine" quoted from the file and "holdsDeclaration" to the same JSON.',
                "If the failing assertion is about a different declaration than this range, quote that declaration's first and last line to change the range.",
                'Reply as JSON: {"replaceLines": "..."}',
              ].join("\n"),
            });
            const replacement = answer.ok ? extractJsonObject(answer.text) : null;
            const text = replacement && typeof replacement.replaceLines === "string" ? replacement.replaceLines : "";
            if (!text) {
              lastRepairError = answer.error ?? "no JSON with replaceLines";
              continue;
            }
            let active = range;
            if (typeof (replacement as { firstLine?: unknown })?.firstLine === "string" && typeof (replacement as { lastLine?: unknown })?.lastLine === "string") {
              const quoted = measureStatedRange(repairFile, content, replacement as { firstLine?: unknown; lastLine?: unknown });
              if (!quoted.ok) {
                lastRepairError = quoted.finding;
                lastEditRefusal = quoted.finding;
                record({ actor: "automated-validation", action: quoted.action, detail: `${repairFile} — ${quoted.finding}` });
                continue;
              }
              const holds = String((replacement as { holdsDeclaration?: unknown }).holdsDeclaration ?? range.holdsDeclaration);
              const judged = judgeStatedRange(repairFile, content, { ...(replacement as object), lineFrom: quoted.lineFrom, lineTo: quoted.lineTo, holdsDeclaration: holds });
              if (!judged.ok) {
                lastRepairError = judged.finding;
                lastEditRefusal = judged.finding;
                record({ actor: "automated-validation", action: "range.refused", detail: `${repairFile} lines ${String(quoted.lineFrom)}-${String(quoted.lineTo)} — ${judged.finding}` });
                continue;
              }
              active = { lineFrom: quoted.lineFrom, lineTo: quoted.lineTo, holdsDeclaration: holds };
              record({ actor: "automated-validation", action: "range.changed", detail: `Revision ${revisions}: she changed her repair range to ${repairFile} ${String(active.lineFrom)}-${String(active.lineTo)} (${active.holdsDeclaration}) by quoting two lines.` });
            }
            if (/^\s*\d+\|\s/m.test(text)) {
              const numbered = "Your replacement carries line numbers from the listing. Write only the text those lines become, with no `N| ` prefix.";
              lastRepairError = numbered;
              lastEditRefusal = numbered;
              record({ actor: "automated-validation", action: "replacement.numbered", detail: numbered });
              continue;
            }
            const original = content
              .split("\n")
              .slice(active.lineFrom - 1, active.lineTo)
              .join("\n");
            if (text.trimEnd() === original.trimEnd()) {
              const noop = "Your replacement is identical to the lines it replaces, so the check still fails with the same output. Change the value that is wrong.";
              lastRepairError = noop;
              lastEditRefusal = noop;
              record({ actor: "automated-validation", action: "change.unchanged", detail: noop });
              continue;
            }
            return { lineFrom: active.lineFrom, lineTo: active.lineTo, holdsDeclaration: active.holdsDeclaration, replaceLines: text };
          }
          return null;
        };

        /*
         * A REPAIR KEEPS THE RANGE SHE ALREADY STATED.
         *
         * Measured 2026-12-14 (`h1-33-text-k10`): she picked 266-278, the whole
         * declaration, with no re-ask, and the run then asked her for the range
         * again in the repair; she quoted `}` and measured 266-271 twice. The
         * declaration she chose is found again in the edited file by its first
         * line, so the repair never asks her to count or to pick it again.
         */
        if (declaredRepair && declaredRepair.path === repairFile) {
          const kept = rangeOfStatedDeclaration(repairFile, content, declaredRepair);
          if (kept) {
            record({
              actor: "automated-validation",
              action: "range.kept",
              detail: `Revision ${revisions}: the range is ${repairFile} ${String(kept.lineFrom)}-${String(kept.lineTo)} (${kept.holdsDeclaration}), the declaration she stated, found again after her edit. Only the replacement is asked.`,
            });
            stated = await askReplacementFor(kept);
          }
        }

        for (let attempt = 0; attempt < 2 && !stated; attempt += 1) {
          const reply = await askSmall("range", {
            system: IMPLEMENTATION_SYSTEM,
            jsonSchema: RANGE_REPLY_SCHEMA as unknown as Record<string, unknown>,
            maxTokens: RANGE_OUTPUT_TOKENS,
            timeoutMs: deadlineFor(RANGE_OUTPUT_TOKENS, `revision ${revisions}: range`),
            temperature: 0,
            prompt: [
              "OBJECTIVE",
              trimmedObjective,
              "",
              "THE CHANGE FAILED ITS CHECKS. THE FAILING ASSERTION, VERBATIM:",
              assertionBlock,
              "",
              lastEditRefusal ? `WHAT WAS WRONG WITH YOUR LAST EDIT: ${lastEditRefusal.slice(0, 1_500)}` : "",
              "",
              `THE FILE YOU ARE REPAIRING, ${repairFile}, written as \`N| text\` with its real line numbers:`,
              budgetedWindows([repairFile], current, objective, IMPLEMENTATION_CONTEXT_CHARS)[0] ?? excerpt(content, objective),
              "",
              "State ONLY the range you will replace. Do not count lines: quote its first line and its last line exactly as they read in the file.",
              "Say also whether that range is the whole declaration or only its body.",
              'Reply as JSON: {"firstLine": "<the first line, exactly as it reads>", "lastLine": "<the last line, exactly as it reads>", "holdsDeclaration": "whole" | "body"}',
            ].join("\n"),
          });
          const parsed = reply.ok ? extractJsonObject(reply.text) : null;
          /*
           * AN ANSWER THAT IS A WHOLE EDIT SET IS STILL HERS.
           *
           * The same rule as the first pass: the call is small, and a bigger
           * usable answer is taken as hers and judged by the same guards. The
           * ask she receives is still the range alone.
           */
          const revisionSet = Array.isArray((parsed as { edits?: unknown } | null)?.edits)
            ? ((parsed as unknown as { edits: GeneratedEdit[] }).edits)
            : [];
          if (revisionSet.length > 0) {
            record({ actor: "lelu-reasoning", action: "change.revised", detail: `Revision ${revisions}: the range call answered with a complete edit set (${revisionSet.length}); it is used as hers.` });
            return { ...reply, finishReason: reply.finishReason ?? "stop" } as ReasonResult;
          }
          if (!parsed || (typeof parsed.lineFrom !== "number" && typeof (parsed as { firstLine?: unknown }).firstLine !== "string")) {
            record({ actor: "automated-validation", action: "revision.range-unparsed", detail: `revision ${revisions}: the range call returned no range (${(reply.error ?? "no JSON").slice(0, 160)}).` });
            continue;
          }
          const measured = measureStatedRange(repairFile, content, parsed);
          if (!measured.ok) {
            lastEditRefusal = measured.finding;
            record({ actor: "automated-validation", action: measured.action, detail: `${repairFile} — ${measured.finding}` });
            continue;
          }
          const verdict = judgeStatedRange(repairFile, content, { ...parsed, lineFrom: measured.lineFrom, lineTo: measured.lineTo });
          record({ actor: "automated-validation", action: "range.printed", detail: `${repairFile} ${String(measured.lineFrom)}-${String(measured.lineTo)}${measured.note ? ` (${measured.note})` : ""}:\n${verdict.printed}` });
          if (!verdict.ok) {
            lastEditRefusal = verdict.finding;
            record({ actor: "automated-validation", action: "range.refused", detail: `${repairFile} lines ${String(measured.lineFrom)}-${String(measured.lineTo)} — ${verdict.finding}` });
            continue;
          }
          stated = await askReplacementFor({ lineFrom: measured.lineFrom, lineTo: measured.lineTo, holdsDeclaration: String(parsed.holdsDeclaration) });
        }
        if (!stated) return null;
        record({
          actor: "lelu-reasoning",
          action: "change.revised",
          detail: `Revision ${revisions} is her range ${repairFile} ${stated.lineFrom}-${stated.lineTo} and her replacement; no whole edit set was asked.`,
        });
        return {
          ok: true,
          text: JSON.stringify({
            plan: `Repair on ${repairFile} at her range ${stated.lineFrom}-${stated.lineTo}`,
            edits: [
              {
                path: repairFile,
                lineFrom: stated.lineFrom,
                lineTo: stated.lineTo,
                replaceLines: stated.replaceLines,
                holdsDeclaration: stated.holdsDeclaration,
              },
            ],
            tests: [],
          }),
          provider: "lelu-reasoning",
          model: "small-calls",
          durationMs: 0,
          finishReason: "stop",
        };
      };
      const smallRepair = await repairBySmallCalls();
      /*
       * NO WHOLE EDIT SET IS ASKED IN A REVISION.
       *
       * Measured 2026-12-14 (`h1-33-loop-k7`): her two refused ranges in
       * revision 1 fell through to the old 1,500-token whole-set ask. The repair
       * is the range and the replacement, so a repair with no usable range ends
       * the revision with the refusal, and the next revision asks the range
       * again. Nothing else is asked.
       */
      if (!smallRepair) {
        mark("revision", "range-unresolved");
        lastEditRefusal =
          "Your range could not be used for a repair. State the range of the declaration that holds the wrong value: its first line, its last line, and whether that range is the whole declaration or only its body.";
        record({ actor: "automated-validation", action: "revision.range-unresolved", detail: lastEditRefusal });
        if (revisions >= maxRevisions) {
          const filesChanged = currentFiles.map((file) => file.path);
          const failedChecks = steps.filter((step) => step.ok === false).map((step) => step.name).join(", ");
          return result({
            status: "failed",
            summary: `No usable range for a repair after ${revisions} revision(s). ${failedChecks ? `Failing checks: ${failedChecks}. ` : ""}${lastEditRefusal}`,
            error: "range-unresolved",
            failure: { kind: "revisions-exhausted", detail: lastEditRefusal },
            provider,
            model,
            issue,
            plan,
            filesInspected,
            filesChanged,
            revisions,
            diff: await copy.diff(filesChanged),
            workspace: { id: copy.id, root: copy.root },
          });
        }
        continue;
      }
      const revision = smallRepair;
      if (!revision.ok && isContextOverflow(revision)) {
        record({
          actor: "lelu-reasoning",
          action: "reasoning.retried",
          detail: `The revision request was refused for size (${(revision.error ?? "").slice(0, 180)}); retrying with a third of the context.`,
        });
        revision = await askRevision(Math.max(2_500, Math.floor(IMPLEMENTATION_CONTEXT_CHARS / 3)));
      }
      if (!revision.ok) {
        return result({
          status: "failed",
          summary: `The revision could not be generated: ${revision.error ?? "provider failure"}`,
          error: revision.error ?? "revision failed",
          provider,
          model,
          issue,
          plan,
          filesInspected,
          filesChanged: currentFiles.map((file) => file.path),
          revisions: revisions - 1,
          workspace: { id: copy.id, root: copy.root },
        });
      }
      record({ actor: "lelu-reasoning", action: "change.revised", detail: `Revision ${revisions} produced.`, provider: revision.provider, model: revision.model, durationMs: revision.durationMs });
      let revisionAnswer = extractJsonObject(revision.text);
      let revisionEdits = revisionAnswer && Array.isArray(revisionAnswer.edits)
        ? (revisionAnswer.edits as GeneratedEdit[])
        : [];
      /*
       * A REPAIR CAN BE CUT OFF TOO.
       *
       * H1.11 taught the implementation call to keep the complete edits a
       * truncated reply had already written. Measured in the next run: the same
       * limit hit a REVISION (1,500 tokens, 4,872 characters), the generic JSON
       * parse failed, and the workflow recorded `no-edits` — throwing away every
       * edit she had finished and calling a transport limit a refusal to repair.
       */
      if (revisionEdits.length === 0 && revision.truncated) {
        const salvaged = salvageEditObjects(revision.text) as GeneratedEdit[];
        if (salvaged.length > 0) {
          revisionAnswer = { ...(revisionAnswer ?? {}), edits: salvaged };
          revisionEdits = salvaged;
          record({
            actor: "automated-validation",
            action: "truncation.salvaged",
            detail: `The revision was cut off at ${revision.usage?.completionTokens ?? "unknown"} completion tokens; ${salvaged.length} complete edit(s) it had already written were kept.`,
          });
        }
      }
      // A test path named in a REPAIR is held to the same contract: silently
      // dropping an unrunnable one let a run believe it had added a test.
      const revisionTests = stringList(revisionAnswer?.tests);
      for (const path of revisionTests) {
        if (TEST_FILE_PATTERN.test(path) && !namedTests.includes(path)) namedTests.push(path);
      }
      const invalidRevisionTests = revisionTests.filter((path) => !TEST_FILE_PATTERN.test(path));
      if (invalidRevisionTests.length > 0) {
        lastEditRefusal = `You named ${invalidRevisionTests.join(", ")} as a test, but a test in this repository lives at tests/<name>.test.ts (no subdirectories). Name it there and create it with a create edit.`;
      }
      if (revisionEdits.length === 0) {
        mark("revision", "no-edits");
        // "No code changes were required" is an answer, not a repair. It is
        // fed back once more (bounded by the same revision budget) instead of
        // ending the run on the spot.
        lastEditRefusal =
          "The revision proposed no edits. " +
          (relevantTests.length === 0
            ? "No test has been created yet: create tests/<name>.test.ts with a create edit, exercising the change."
            : "Propose the edits that address the failure above.");
        if (revisions > maxRevisions) {
          return result({
            status: "failed",
            summary: `The revision proposed no usable edits. ${lastEditRefusal}`,
            error: "unusable revision",
            provider,
            model,
            issue,
            plan,
            filesInspected,
            filesChanged: currentFiles.map((file) => file.path),
            revisions,
            workspace: { id: copy.id, root: copy.root },
          });
        }
        continue;
      }
      const reapplied = applyStatedEdits(current, revisionEdits);
      /*
       * THE SAME STRUCTURAL GUARD AS THE FIRST EDIT SET.
       *
       * H1.33 measured what its absence cost: the first edit set was refused for
       * deleting `export function relativeTime(…)`, so the model moved the same
       * range into the REVISION, where nothing checked it, and the function was
       * gone. A guard that only the first reply passes is not a guard.
       */
      const revisionStructure = reapplied.ok ? unbalancedEditRefusal(reapplied.files, current) : "";
      if (reapplied.ok && revisionStructure) {
        mark("revision", "rejected");
        lastEditRefusal = revisionStructure;
        record({ actor: "automated-validation", action: "revision.refused", detail: revisionStructure });
        if (revisions >= maxRevisions + 1) {
          return result({
            status: "failed",
            summary: `The revision is structurally unsafe: ${revisionStructure}`,
            error: revisionStructure,
            failure: { kind: "invalid-edits", detail: revisionStructure },
            provider,
            model,
            issue,
            plan,
            filesInspected,
            revisions,
            workspace: { id: copy.id, root: copy.root },
          });
        }
        continue;
      }
      for (const entry of reapplied.printed) {
        record({ actor: "automated-validation", action: "range.printed", detail: entry });
      }
      if (!reapplied.ok) {
        mark("revision", "rejected");
        if (reapplied.rangeNotResolved) {
          rangeRefusals += 1;
          record({ actor: "automated-validation", action: "range.refused", detail: `${reapplied.stated ?? ""} — ${reapplied.error}` });
          if (rangeRefusals > 2) {
            return result({
              status: "failed",
              summary:
                `She stated ${reapplied.stated ?? "a range"} twice more and it still does not hold what she said: ${reapplied.error} ` +
                `The declaration is ${reapplied.declaration ?? "not located"}.`,
              error: "range-not-resolved",
              failure: {
                kind: "range-not-resolved",
                detail: `she stated ${reapplied.stated ?? "nothing"}; ${reapplied.declaration ?? "no declaration covers it"}; ${reapplied.error}`,
              },
              provider,
              model,
              issue,
              plan,
              filesInspected,
              revisions,
              workspace: { id: copy.id, root: copy.root },
            });
          }
          lastEditRefusal = [
            reapplied.error,
            "THE REAL LINES AT THE RANGE YOU STATED (N| text):",
            ...reapplied.printed,
          ].join("\n");
          continue;
        }
        // A revision with one unusable edit used to end the run and throw away
        // every good edit in it. The refusal is now the input to the next
        // repair, so a bad path costs one pass instead of the whole objective.
        lastEditRefusal = reapplied.error;
        record({ actor: "automated-validation", action: "revision.refused", detail: reapplied.error });
        if (revisions >= maxRevisions + 1) {
          return result({
            status: "failed",
            summary: `The revision's edits are unusable: ${reapplied.error}`,
            error: reapplied.error,
            failure: { kind: "invalid-edits", detail: reapplied.error },
            provider,
            model,
            issue,
            plan,
            filesInspected,
            revisions,
            workspace: { id: copy.id, root: copy.root },
          });
        }
        continue;
      }
      lastEditRefusal = "";
      mark("revision", "proposed");
      for (const file of reapplied.files) await copy.write(file.path, file.content);
      currentFiles = [
        ...currentFiles.map((file) => {
          const revised = reapplied.files.find((entry) => entry.path === file.path);
          return revised ? { ...file, content: revised.content } : file;
        }),
        ...reapplied.files
          .filter((file) => !currentFiles.some((stagedFile) => stagedFile.path === file.path))
          // A file that already existed is modified, not created: saying
          // otherwise would make the applier demand that the path be absent.
          .map((file) => ({ path: file.path, content: file.content, created: !(file.path in originals) })),
      ];
      relevantTests = [...new Set([
        ...relevantTests,
        ...stringList(revisionAnswer?.tests).filter((path) => TEST_FILE_PATTERN.test(path) && testIsRunnable(path)),
      ])];
      if (missingNamedTests().length === 0 && invalidNamedTests.length === 0) lastEditRefusal = "";
      record({ actor: "lelu-tool-execution", action: "change.restaged", detail: `Rewrote ${reapplied.files.map((file) => file.path).join(", ")} in the isolated copy.` });
    }

    const filesChanged = currentFiles.map((file) => file.path);
    const diff = await copy.diff(filesChanged);
    const patch = diff.map((entry) => entry.patch).join("\n");
    record({ actor: "lelu-tool-execution", action: "diff.produced", detail: `${diff.length} file(s), ${diff.reduce((sum, entry) => sum + entry.addedLines, 0)} added / ${diff.reduce((sum, entry) => sum + entry.removedLines, 0)} removed line(s).` });
    record({ actor: "human-approval", action: "approval.requested", detail: "Stopped at the approval boundary; nothing was applied to the real project." });

    const approval: ApprovalRequest = {
      required: true,
      requestedAt: now(),
      subject: `${filesChanged.length} file(s) verified in ${copy.id}`,
      selfApproved: false,
      applyVia:
        "An owner-authenticated decision (POST /api/self/engineering/approve) followed by the existing L5 apply path. " +
        "This workflow has no apply capability and cannot approve itself.",
    };

    return result({
      status: "awaiting-approval",
      summary: `Verified ${filesChanged.length} file(s) in an isolated copy; application needs an authorized apply.real-project.`,
      provider,
      model,
      issue,
      plan,
      filesInspected,
      filesChanged,
      revisions,
      diff,
      patch,
      approval,
      baseHashes: hashBase(filesChanged),
      workspace: { id: copy.id, root: copy.root },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    record({ actor: "lelu-tool-execution", action: "workflow.failed", detail: message });
    return result({
      status: "failed",
      summary: `The internal workflow failed: ${message}`,
      error: message,
      workspace: copy ? { id: copy.id, root: copy.root } : null,
    });
  }
}
