/**
 * ==========================================================
 * LÉLU — TEST ACCEPTANCE, DECIDED ON THE BYTES
 *
 * H1.21G measured this twice in a row: the source edit was
 * right, the test was inserted one level too deep (inside an
 * existing test), the test command exited zero, and the run
 * was accepted. Nothing in the acceptance step had asked where
 * the new assertion sits, so `exit 0` was the only evidence.
 *
 * This module answers the question the exit code cannot:
 *
 *   • Which `test(...)` / `it(...)` blocks does this file
 *     declare, and which of them are nested inside another
 *     test (so they are not top-level tests that run)?
 *   • Which assertion lines did this change ADD to a test file?
 *   • Is each added assertion inside a top-level test block —
 *     not inside another test, and not outside every test?
 *
 * Pure: no filesystem. The caller supplies the before and after
 * bytes. A refusal is named, so the repair prompt can act on it.
 * ==========================================================
 */

export interface TestSource {
  path: string;
  text: string;
}

export type AcceptanceRefusalCode =
  | "no-test-file"
  | "no-top-level-test"
  | "nested-assertion"
  /** Added inside a test that already existed: one level too deep relative to a new top-level test. */
  | "inside-existing-test"
  | "outside-test"
  | "no-added-assertion"
  /** An existing test file lost or changed a test case or an assertion (part 17). */
  | "removed-assertion";

/** How a change was accepted, so the record says which rule carried it. */
export type AcceptanceKind = "added-assertion" | "unchanged" | "suppression-removed";

export interface AcceptanceRefusal {
  code: AcceptanceRefusalCode;
  detail: string;
  path?: string;
  line?: number;
}

export type AcceptanceOutcome =
  | { ok: true; detail: string; assertions: number; files: string[]; kind?: AcceptanceKind }
  | { ok: false; refusal: AcceptanceRefusal };

/*
 * A TYPE SUPPRESSION IS ITS OWN KIND OF CHANGE (H1.21H part 6).
 *
 * "A changed test file that adds no assertion proves nothing" is right for a
 * code change and wrong for a cleanup: removing `@ts-ignore` adds no assertion
 * and is exactly what the repository wants. Such a change is accepted as
 * `suppression-removed`, and its proof is the typecheck, which runs as its own
 * check on the same bytes and needs no suppression left to pass.
 */
/*
 * A `: any` ANNOTATION IS ALSO A SUPPRESSION (H1.21H part 12).
 *
 * Measured: the objective was "in tests/OpenCodeBackend.test.ts line 8,
 * `init?: any` should be typed with the platform's `RequestInit`; change only
 * that declaration". The only honest change adds no assertion, so this gate
 * refused it as "proves nothing" AFTER syntax, the test and the typecheck had
 * all passed — and the typecheck is exactly what proves a type. `init?: any`
 * switches the checker off for that parameter in the same way `as any` does, so
 * removing it is accepted by the existing `suppression-removed` rule, whose
 * proof is the compiler on the same bytes.
 */
const TYPE_SUPPRESSION = /@ts-ignore|@ts-expect-error|@ts-nocheck|\bas\s+any\b|:\s*any\b/g;

function suppressionCount(text: string): number {
  return (text.match(TYPE_SUPPRESSION) ?? []).length;
}

const TEST_DECLARATION = /^\s*(?:test|it)(?:\.(?:only|skip|todo|concurrent))?\s*\(/;
const ASSERTION = /\bassert(?:\.\w+|Equal|DeepEqual|NotEqual|Match|Throws)?\s*\(|\bexpect\s*\(/;

export interface TestCaseRef {
  name: string;
  line: number;
}

export interface AssertionRef {
  text: string;
  line: number;
}

export interface TestCoverage {
  tests: TestCaseRef[];
  assertions: AssertionRef[];
}

/**
 * The test cases and assertions a test file declares, with their real lines.
 *
 * PART 17, MEASURED: cbf1d0aa replaced tests/SandboxFS.normalizePath.test.ts
 * (3 tests, 12 assertions) with 4 tests and 4 assertions, and the gate accepted
 * it as "4 added assertions" because the old bytes were never compared. This
 * reads both sides so a removal or a changed assertion can be named.
 */
export function testCoverage(text: string): TestCoverage {
  const rawLines = text.split("\n");
  const cleanLines = stripForScan(text).split("\n");
  const tests: TestCaseRef[] = [];
  const assertions: AssertionRef[] = [];
  rawLines.forEach((raw, index) => {
    const clean = cleanLines[index] ?? "";
    if (TEST_DECLARATION.test(clean)) {
      const title = raw.match(
        /^\s*(?:test|it)(?:\.\w+)?\s*\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`([^`]*)`)/,
      );
      const name = title ? (title[1] ?? title[2] ?? title[3] ?? "") : `(unnamed test at line ${index + 1})`;
      tests.push({ name, line: index + 1 });
    }
    if (ASSERTION.test(clean)) {
      assertions.push({ text: raw.trim().replace(/\s+/g, " "), line: index + 1 });
    }
  });
  return { tests, assertions };
}

export interface RemovedCoverage {
  tests: TestCaseRef[];
  assertions: AssertionRef[];
}

/**
 * What an existing test file lost or changed between two versions.
 *
 * Compared as multisets: an assertion or test case that still appears after
 * the change is kept, even on a different line. Anything whose count dropped
 * is removed or changed, and is returned with its old line and text.
 */
export function removedTestCoverage(before: string, after: string): RemovedCoverage {
  const old = testCoverage(before);
  const now = testCoverage(after);
  const counts = (items: string[]): Map<string, number> => {
    const map = new Map<string, number>();
    for (const item of items) map.set(item, (map.get(item) ?? 0) + 1);
    return map;
  };
  const afterTests = counts(now.tests.map((entry) => entry.name));
  const removedTests: TestCaseRef[] = [];
  for (const entry of old.tests) {
    const left = afterTests.get(entry.name) ?? 0;
    if (left > 0) afterTests.set(entry.name, left - 1);
    else removedTests.push(entry);
  }
  const afterAssertions = counts(now.assertions.map((entry) => entry.text));
  const removedAssertions: AssertionRef[] = [];
  for (const entry of old.assertions) {
    const left = afterAssertions.get(entry.text) ?? 0;
    if (left > 0) afterAssertions.set(entry.text, left - 1);
    else removedAssertions.push(entry);
  }
  return { tests: removedTests, assertions: removedAssertions };
}

/** The refusal sentence, naming every removed test case and assertion. */
export function describeRemovedCoverage(path: string, removed: RemovedCoverage): string {
  const parts: string[] = [];
  for (const entry of removed.tests) parts.push(`removed or renamed test case "${entry.name}" at line ${entry.line}`);
  for (const entry of removed.assertions) parts.push(`removed or changed assertion at line ${entry.line}: ${entry.text}`);
  return (
    `${path} removes or changes existing test coverage: ${parts.join("; ")}. ` +
    "A change that contradicts an existing assertion needs a human decision, so the run stops here; " +
    "keep every existing test case and assertion, or change the behaviour so the old assertion still holds."
  );
}

/**
 * The text with comments and string/template literals blanked out.
 *
 * Brace counting over raw source counts the braces inside a string or a
 * comment, which is how a line can look one level deeper than it is. The
 * replacement keeps every newline and every code character, so line numbers
 * and brace positions still describe the real file.
 */
export function stripForScan(text: string): string {
  const out: string[] = [];
  let index = 0;
  let quote: string | null = null;
  let lineComment = false;
  let blockComment = false;
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    if (lineComment) {
      if (char === "\n") {
        lineComment = false;
        out.push(char);
      } else out.push(" ");
      index += 1;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        out.push("  ");
        index += 2;
        continue;
      }
      out.push(char === "\n" ? "\n" : " ");
      index += 1;
      continue;
    }
    if (quote) {
      if (char === "\\") {
        out.push("  ");
        index += 2;
        continue;
      }
      if (char === quote) {
        quote = null;
        out.push(" ");
        index += 1;
        continue;
      }
      out.push(char === "\n" ? "\n" : " ");
      index += 1;
      continue;
    }
    if (char === "/" && next === "/") {
      lineComment = true;
      out.push("  ");
      index += 2;
      continue;
    }
    if (char === "/" && next === "*") {
      blockComment = true;
      out.push("  ");
      index += 2;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      out.push(" ");
      index += 1;
      continue;
    }
    out.push(char);
    index += 1;
  }
  return out.join("");
}

export interface TestBlock {
  /** 1-based line of the `test(` / `it(` declaration. */
  line: number;
  /** 1-based last line of the block body. */
  endLine: number;
  /** True when this block is declared inside another test block. */
  nested: boolean;
}

/**
 * The test blocks a file declares, with their body spans.
 *
 * A block ends at the first later line that starts at the declaration's own
 * brace depth and closes a brace. That is exact for the arrow-body and
 * function-body forms this repository uses, and it does not need a parser.
 */
export function testBlocks(text: string): TestBlock[] {
  const clean = stripForScan(text).split("\n");
  const depth: number[] = [];
  let running = 0;
  for (const line of clean) {
    depth.push(running);
    for (const char of line) {
      if (char === "{") running += 1;
      else if (char === "}") running = Math.max(0, running - 1);
    }
  }
  const afterDepth: number[] = [];
  running = 0;
  for (const line of clean) {
    for (const char of line) {
      if (char === "{") running += 1;
      else if (char === "}") running = Math.max(0, running - 1);
    }
    afterDepth.push(running);
  }
  const blocks: TestBlock[] = [];
  for (let index = 0; index < clean.length; index += 1) {
    if (!TEST_DECLARATION.test(clean[index])) continue;
    const startDepth = depth[index];
    const closesHere = clean[index].includes("}") && afterDepth[index] === startDepth;
    let end = index;
    if (!closesHere) {
      for (let scan = index + 1; scan < clean.length; scan += 1) {
        if (clean[scan].includes("}") && afterDepth[scan] === startDepth) {
          end = scan;
          break;
        }
        end = scan;
      }
    }
    blocks.push({ line: index + 1, endLine: end + 1, nested: startDepth > 0 });
  }
  /* A block is nested only when a TEST block encloses it; a test inside a
     describe() sits at depth 1 and is still a top-level test that runs. */
  return blocks.map((block) => ({
    ...block,
    nested: blocks.some(
      (other) => other !== block && other.line < block.line && other.endLine >= block.line,
    ),
  }));
}

function enclosing(blocks: TestBlock[], line: number): TestBlock | null {
  const inside = blocks.filter((block) => block.line <= line && line <= block.endLine);
  if (inside.length === 0) return null;
  return inside.sort((a, b) => a.endLine - a.line - (b.endLine - b.line))[0];
}

/** Lines present in `after` and not accounted for by `before`. */
export function addedLines(before: string, after: string): Array<{ line: number; text: string }> {
  const counts = new Map<string, number>();
  for (const text of before.split("\n")) counts.set(text, (counts.get(text) ?? 0) + 1);
  const added: Array<{ line: number; text: string }> = [];
  after.split("\n").forEach((text, index) => {
    const left = counts.get(text) ?? 0;
    if (left > 0) counts.set(text, left - 1);
    else added.push({ line: index + 1, text });
  });
  return added;
}

export interface ChangedTestInput {
  /** The bytes before this change, by path. Absent means "the file is new". */
  originals?: Readonly<Record<string, string>>;
  /** The bytes after this change, by path (the files the change produced). */
  files: readonly TestSource[];
  /** The test paths the run selected. Defaults to the test-shaped paths in `files`. */
  testFiles?: readonly string[];
}

const TEST_PATH = /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/;

/**
 * ACCEPT A TEST ONLY WHEN ITS NEW ASSERTION IS AT THE TOP LEVEL OF A TEST.
 *
 * A test file that this change created or modified must add at least one
 * assertion, and each added assertion must sit inside a test block that is not
 * itself inside another test. A test file that merely changed imports proves
 * nothing about the change, so it is refused by name.
 */
export function verifyChangedTestAssertions(input: ChangedTestInput): AcceptanceOutcome {
  const originals = input.originals ?? {};
  const byPath = new Map(input.files.map((file) => [file.path, file.text]));
  const selected = [
    ...new Set(
      input.testFiles && input.testFiles.length > 0
        ? input.testFiles.filter((path) => TEST_PATH.test(path))
        : input.files.map((file) => file.path).filter((path) => TEST_PATH.test(path)),
    ),
  ];
  if (selected.length === 0) {
    return {
      ok: false,
      refusal: {
        code: "no-test-file",
        detail: "No test file was selected, so zero tests ran and the change has no test evidence.",
      },
    };
  }

  /*
   * AN EXISTING TEST FILE MAY NOT LOSE OR CHANGE COVERAGE (PART 17).
   *
   * This runs before the added-assertion rule: a rewrite that adds four new
   * assertions and deletes twelve old ones is still a rewrite. Every removed
   * test case and every removed or changed assertion is named, and the run
   * stops for a human decision.
   */
  for (const file of input.files) {
    if (!TEST_PATH.test(file.path)) continue;
    const before = originals[file.path];
    if (before === undefined || before === file.text) continue;
    const removed = removedTestCoverage(before, file.text);
    if (removed.tests.length > 0 || removed.assertions.length > 0) {
      return {
        ok: false,
        refusal: {
          code: "removed-assertion",
          path: file.path,
          detail: describeRemovedCoverage(file.path, removed),
        },
      };
    }
  }

  let assertions = 0;
  const checked: string[] = [];
  for (const path of selected) {
    const after = byPath.get(path);
    if (after === undefined) continue;
    const before = originals[path];
    const changed = before === undefined || before !== after;
    if (!changed) continue;
    checked.push(path);

    const added = addedLines(before ?? "", after);
    const assertionLines = added.filter((entry) => ASSERTION.test(stripForScan(entry.text)));
    if (assertionLines.length === 0) {
      /*
       * A CLEANUP IS ACCEPTED BY ITS OWN EVIDENCE.
       * The file lost at least one type suppression and gained none, so the
       * change is the removal; the typecheck on these same bytes is what
       * proves it. Every assertion that was already there is untouched.
       */
      const removedBefore = suppressionCount(before ?? "");
      const removedAfter = suppressionCount(after);
      if (before !== undefined && removedAfter < removedBefore) {
        const removed = removedBefore - removedAfter;
        return {
          ok: true,
          detail:
            `${path} removes ${removed} type suppression(s) (${removedBefore} before, ${removedAfter} after). ` +
            "The proof is the typecheck on the same bytes: it passes with no suppression left, which is the " +
            "thing the suppression was hiding.",
          assertions: 0,
          files: [path],
          kind: "suppression-removed",
        };
      }
      return {
        ok: false,
        refusal: {
          code: "no-added-assertion",
          path,
          detail:
            `${path} was changed but adds no assertion, so the test command proves nothing about this change. ` +
            "Add one assertion that fails without the change.",
        },
      };
    }

    const blocks = testBlocks(after);
    if (blocks.length === 0) {
      return {
        ok: false,
        refusal: {
          code: "no-top-level-test",
          path,
          detail: `${path} declares no test(...) or it(...) block, so nothing in it runs as a test.`,
        },
      };
    }

    const addedLineNumbers = new Set(added.map((entry) => entry.line));
    for (const entry of assertionLines) {
      assertions += 1;
      const block = enclosing(blocks, entry.line);
      if (block === null) {
        /* An unknown "before" makes every line look added, so only the nesting
           rule is decisive there; a module-scope assertion in a new change is
           still refused. */
        if (before === undefined) continue;
        return {
          ok: false,
          refusal: {
            code: "outside-test",
            path,
            line: entry.line,
            detail:
              `${path}:${entry.line} adds an assertion outside every test(...) block, so it never runs: ` +
              `"${entry.text.trim().slice(0, 120)}".`,
          },
        };
      }
      if (block.nested) {
        return {
          ok: false,
          refusal: {
            code: "nested-assertion",
            path,
            line: entry.line,
            detail:
              `${path}:${entry.line} adds an assertion inside a test declared at line ${block.line}, ` +
              `which is itself inside another test. It is one level too deep, so it is not a top-level test ` +
              `and the exit code is not evidence that it ran: "${entry.text.trim().slice(0, 120)}".`,
          },
        };
      }
      /*
       * AN ASSERTION ADDED INSIDE A TEST THAT ALREADY EXISTED IS NOT THE NEW
       * TEST. H1.21G: the assertion was inserted into an existing test so that
       * it was one level too deep relative to a new top-level test, and the
       * run was accepted because the old test still passed. The acceptance is
       * the new test the change declares, not any passing test in the file.
       */
      if (!addedLineNumbers.has(block.line)) {
        return {
          ok: false,
          refusal: {
            code: "inside-existing-test",
            path,
            line: entry.line,
            detail:
              `${path}:${entry.line} adds an assertion inside the existing test declared at line ${block.line}, ` +
              `not in a new top-level test. It is one level too deep: the old test still passes, so the exit ` +
              `code is not evidence that the assertion ran. Add a new test(...) block at the top level: ` +
              `"${entry.text.trim().slice(0, 120)}".`,
          },
        };
      }
    }
  }

  if (checked.length === 0) {
    return {
      ok: true,
      detail: `No selected test file changed; ${selected.length} existing test file(s) ran unchanged.`,
      assertions: 0,
      files: selected,
      kind: "unchanged",
    };
  }
  return {
    ok: true,
    detail: `${assertions} added assertion(s) at the top level of a test in ${checked.join(", ")}.`,
    assertions,
    files: checked,
    kind: "added-assertion",
  };
}
