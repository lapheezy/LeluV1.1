/**
 * ==========================================================
 * LÉLU — THE LESSON TRIAL (H1.33, PART 36)
 *
 * One task, two arms, five trials each:
 *
 *   control  the brief, the module at its broken state, no lesson
 *   lesson   the same brief and module, with lesson-09 injected verbatim
 *
 * The task is MINED from her own git history, never invented: the parent
 * commit is the incomplete state, the fix commit is the correct one, its
 * commit message is the brief, and its own test is the proof. A task is only
 * usable when that proof is real — the test must fail on the parent module and
 * pass on the fix module BEFORE any trial runs.
 *
 * A trial is scored on the five lesson steps, so a score of 5 is a test file
 * that numbers every requirement sentence, writes one block per sentence,
 * copies every quoted string whole, puts type imports on an `import type`
 * line, and is red on the broken copy and green on the good one. A trial
 * passes only at 5/5.
 *
 * This module is pure: it reads git, builds prompts and scores text. Running a
 * test file needs a real copy of the project, so the caller injects that
 * runner and this file never writes to the project.
 * ==========================================================
 */

import { execFileSync } from "node:child_process";

/** A task mined from one commit pair. */
export interface MinedTask {
  /** "task-10" for the first record, "task-11" for the second. */
  id: string;
  fix: string;
  parent: string;
  /** The module the commit changed, relative to the project root. */
  path: string;
  /** The commit's own test file, the proof the task is real. */
  testPath: string;
  /** The commit message, verbatim: the brief. */
  brief: string;
  parentText: string;
  fixText: string;
  /** Exported value names (functions, consts, classes). */
  exports: string[];
  /** The default export's name, when the module has one. */
  defaultExport?: string;
  /** Exported type names (interfaces, types). */
  types: string[];
  /** The requirement sentences the brief is scored against. */
  requirements: string[];
  /** The part of the broken module the prompt shows (defaults to parentText). */
  promptText?: string;
  /** The exported names the commit's own test uses; the import line names only these. */
  testedNames?: string[];
  /** PART 38 — the red/green lines from the fix commit's own test: literal call -> expected value. */
  expectedLines?: string[];
  /** The exported type names the commit's own test imports; the lesson fill names only these. */
  testedTypes?: string[];
}

function git(root: string, args: string[]): string {
  return String(execFileSync("git", args, { cwd: root, encoding: "utf8" }));
}

/** The commit message without the tooling footer, which is not a requirement. */
export function briefOf(message: string): string {
  return message
    .split("\n")
    .filter((line) => !/^(?:🤖\s*)?(Generated with|Co-Authored-By:|Claude-Session:)/i.test(line.trim()))
    .join("\n")
    .trim();
}

/** Exported value names, the default export's name, and exported type names. */
export function exportsOf(text: string): { exports: string[]; types: string[]; defaultExport?: string } {
  const types = [...text.matchAll(/^export\s+(?:interface|type)\s+([A-Za-z_$][\w$]*)/gm)].map((match) => match[1]!);
  const defaults = [...text.matchAll(/^export\s+default\s+(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/gm)].map(
    (match) => match[1]!,
  );
  const values = [
    ...text.matchAll(/^export\s+(?!default\b)(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm),
  ].map((match) => match[1]!);
  return { exports: [...new Set(values)], types: [...new Set(types)], defaultExport: defaults[0] };
}

/**
 * The requirement sentences of a brief.
 *
 * A sentence is a requirement when it names something the module exports, or
 * the module's own file name, or says what the code must do (must, never,
 * only, returns, reads, keeps, refuses, records, carries, consumes). A
 * sentence about the commit's bookkeeping ("also adds the regression tests")
 * names none of those and is not scored, so the count is the same for both
 * arms and for every trial.
 */
export function requirementSentences(brief: string, moduleText: string, modulePath = ""): string[] {
  const { exports, types } = exportsOf(moduleText);
  const names = [...exports, ...types];
  const base = modulePath.split("/").pop()?.replace(/\.tsx?$/, "") ?? "";
  // The subject line states the requirement too, so it is scored; wrapped
  // lines are one sentence, so paragraphs are joined before they are split.
  const body = brief.replace(/\r/g, "");
  const sentences = body
    .split(/\n\s*\n/)
    .flatMap((paragraph) =>
      paragraph
        .replace(/^\s*[-*]\s+/gm, "")
        .replace(/\n/g, " ")
        .split(/(?<=[.!?])\s+/),
    )
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 12);
  const behaviour = /\b(must|never|only|returns?|reads?|keeps?|refuses?|records?|carries|consumes?)\b/i;
  return sentences.filter(
    (sentence) =>
      names.some((name) => new RegExp(`\\b${name.replace(/[$]/g, "\\$&")}\\b`).test(sentence)) ||
      (base.length > 2 && sentence.includes(base)) ||
      behaviour.test(sentence),
  );
}

/** Mine one task from a commit pair. Throws when the pair cannot be a task. */
export function mineTask(root: string, fix: string, modulePath: string, id: string): MinedTask {
  const parent = git(root, ["rev-parse", `${fix}^`]).trim();
  const message = git(root, ["show", "-s", "--format=%B", fix]);
  const files = git(root, ["show", "--name-only", "--pretty=format:", fix]).split("\n").map((line) => line.trim()).filter(Boolean);
  if (!files.includes(modulePath)) throw new Error(`${modulePath} is not changed by ${fix}`);
  const tests = files.filter((file) => file.startsWith("tests/") && file.endsWith(".ts"));
  if (tests.length !== 1) throw new Error(`${fix} changes ${tests.length} test files; a task needs exactly one`);
  const parentText = git(root, ["show", `${parent}:${modulePath}`]);
  const fixText = git(root, ["show", `${fix}:${modulePath}`]);
  if (!parentText.trim() || !fixText.trim()) throw new Error(`${modulePath} does not exist on both sides of ${fix}`);
  const brief = briefOf(message);
  const { exports, types, defaultExport } = exportsOf(fixText);
  return {
    id,
    fix,
    parent,
    path: modulePath,
    testPath: tests[0]!,
    brief,
    parentText,
    fixText,
    exports,
    defaultExport,
    types,
    requirements: requirementSentences(brief, fixText, modulePath),
  };
}

/** The import specifier a test in `tests/` uses for the module. */
export function moduleSpecifier(task: MinedTask): string {
  return `../${task.path.replace(/\.tsx?$/, "")}`;
}

/** The ask. The lesson, when given, is printed first and verbatim. */
/** The exact import line for the module: default import, named import, or both. */
export function importLine(task: MinedTask, only?: string[]): string {
  const specifier = moduleSpecifier(task);
  const named = only && only.length > 0 ? only.filter((name) => task.exports.includes(name)) : task.exports;
  if (task.defaultExport && (!only || only.includes(task.defaultExport))) {
    const list = named.length > 0 ? `, { ${named.join(", ")} }` : "";
    return `import ${task.defaultExport}${list} from "${specifier}";`;
  }
  return `import { ${(named.length > 0 ? named : task.exports).join(", ")} } from "${specifier}";`;
}

export function buildTrialPrompt(task: MinedTask, lesson?: string): string {
  const specifier = moduleSpecifier(task);
  return [
    ...(lesson ? [lesson, ""] : []),
    "YOU ARE WRITING ONE TEST FILE FOR A BRIEF.",
    `MODULE: ${task.path} (the state before the fix).`,
    ...(task.defaultExport ? [`DEFAULT EXPORT: ${task.defaultExport} (a default export, not a named one)`] : []),
    `EXPORTS: ${task.exports.join(", ") || "(none named)"}`,
    `TYPES: ${task.types.join(", ") || "(none)"}`,
    `IMPORT IT EXACTLY AS: ${importLine(task, task.testedNames)}`,
    ...(task.types.length > 0 ? [`TYPES GO ON THEIR OWN LINE: import type { ${task.types.join(", ")} } from "${specifier}";`] : []),
    "",
    "THE MODULE AS IT IS NOW (the broken copy):", 
    "```ts",
    (task.promptText ?? task.parentText).trimEnd(),
    "```",
    "",
    "THE BRIEF (the commit message that describes the fix):",
    task.brief,
    ...(task.expectedLines && task.expectedLines.length > 0
      ? [
          "",
          "THE STATED LINES (copied from the fix commit's own test; literal arguments -> expected return value on the good copy):",
          ...task.expectedLines.map((line) => `- ${line}`),
        ]
      : []),
    "",
    "Write the whole test file for this brief with node:test and node:assert/strict.",
    "Reply with the file in one ```ts block and nothing else.",
  ].join("\n");
}

/**
 * The commit's own test, filtered to the tests that name the module's exports.
 *
 * A commit's test file often covers more than the module it changed, and in a
 * copy of the project at a later revision the unrelated tests can fail for
 * reasons this task never touched. The proof that the task is real is the
 * module's own tests: they must fail on the broken copy and pass on the good
 * one. The header (imports and helpers) is kept as it is.
 */
export function moduleTests(testText: string, exports: string[]): { text: string; kept: number; total: number } {
  const lines = testText.split("\n");
  const firstTest = lines.findIndex((line) => /^test\s*\(/.test(line));
  if (firstTest < 0) return { text: testText, kept: 0, total: 0 };
  const header = lines.slice(0, firstTest).join("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  for (const line of lines.slice(firstTest)) {
    if (/^test\s*\(/.test(line) && current.length > 0) {
      blocks.push(current.join("\n"));
      current = [];
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current.join("\n"));
  const kept = blocks.filter((block) => exports.some((name) => new RegExp(`\\b${name.replace(/[$]/g, "\\$&")}\\b`).test(block)));
  return { text: [header, ...kept].join("\n"), kept: kept.length, total: blocks.length };
}

/** The test file from a reply: the first ```ts block, else the whole reply. */
export function extractTestFile(text: string): string {
  const fenced = text.match(/```(?:ts|typescript|js|javascript)?\s*\n([\s\S]*?)```/);
  return (fenced ? fenced[1]! : text).trim();
}

export interface TrialChecks {
  /** One numbered comment per requirement sentence. */
  numbered: boolean;
  /** One test block per requirement sentence. */
  blocks: boolean;
  /** Every quoted string of the brief appears whole. */
  strings: boolean;
  /** Type imports are on an `import type` line. */
  importType: boolean;
  /** Red on the broken copy, green on the good copy. */
  redGreen: boolean;
}

export interface TrialScore {
  checks: TrialChecks;
  score: number;
  pass: boolean;
  detail: Record<string, string>;
}

/** The quoted strings of a brief, in order, without duplicates. */
export function quotedStrings(brief: string): string[] {
  const found = [...brief.matchAll(/"([^"\n]{2,})"|'([^'\n]{2,})'|`([^`\n]{2,})`/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
  return [...new Set(found.filter(Boolean))];
}

/**
 * Score one written test file on the five lesson steps.
 *
 * `redGreen` is measured by the caller (it needs a real copy), so this stays a
 * pure function of the text plus that one measured fact.
 */
function normaliseWords(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * A requirement is numbered when a numbered comment names it: the exported
 * name the sentence is about, or at least half of its long words. A paraphrase
 * that names the same function counts; a number on an unrelated sentence does
 * not. Verbatim copying is what step 3 asks for QUOTED STRINGS, not for the
 * sentence itself.
 */
export function requirementCovered(requirement: string, comments: string[], exports: string[] = []): boolean {
  if (comments.length === 0) return false;
  const named = exports.filter((name) => new RegExp(`\\b${name.replace(/[$]/g, "\\$&")}\\b`).test(requirement));
  if (named.length > 0) {
    return comments.some((comment) => named.some((name) => new RegExp(`\\b${name.replace(/[$]/g, "\\$&")}\\b`, "i").test(comment)));
  }
  const words = normaliseWords(requirement).split(" ").filter((word) => word.length >= 5);
  if (words.length === 0) return true;
  const needed = Math.ceil(words.length / 2);
  return comments.some((comment) => {
    const norm = ` ${normaliseWords(comment)} `;
    return words.filter((word) => norm.includes(` ${word} `)).length >= needed;
  });
}

export function scoreTestFile(task: MinedTask, testText: string, redGreen: boolean): TrialScore {
  const wanted = task.requirements.length;
  const comments = [...testText.matchAll(/^\s*\/\/\s*\d+[.)]\s*(.*)$/gm)].map((match) => match[1] ?? "");
  const covered = task.requirements.filter((requirement) => requirementCovered(requirement, comments, task.exports));
  // The lesson says "number every requirement sentence": a numbered comment
  // that quotes the sentence counts, and numbering an extra sentence does not
  // unnumber the requirements. "One test block per numbered sentence" is
  // checked against the file's own numbers, so every number has its block.
  const numbered = wanted > 0 && covered.length === wanted;
  const blocks = [...testText.matchAll(/\btest\s*\(/g)].length;
  const blockCheck = comments.length > 0 && blocks === comments.length;
  const strings = quotedStrings(task.brief);
  const missing = strings.filter((value) => !testText.includes(value));
  const typeImports = [...testText.matchAll(/import\s*\{([^}]*)\}\s*from/g)].flatMap((match) =>
    match[1]!.split(",").map((name) => name.trim()),
  );
  const typeOnValueLine = task.types.filter((name) => typeImports.includes(name));
  const checks: TrialChecks = {
    numbered,
    blocks: blockCheck,
    strings: missing.length === 0,
    importType: typeOnValueLine.length === 0,
    redGreen,
  };
  const score = Object.values(checks).filter(Boolean).length;
  return {
    checks,
    score,
    pass: score === 5,
    detail: {
      numbered: `${covered.length}/${wanted} requirement sentences numbered (${comments.length} numbered comment(s))`,
      blocks: `${blocks} block(s) for ${comments.length} numbered comment(s)`,
      strings: missing.length === 0 ? `${strings.length}/${strings.length} quoted strings whole` : `missing: ${missing.join(" | ")}`,
      importType: typeOnValueLine.length === 0 ? "no type on a value import" : `on a value import: ${typeOnValueLine.join(", ")}`,
      redGreen: redGreen ? "red on the broken copy, green on the good copy" : "not red-then-green",
    },
  };
}

/** True when a reply stops mid-file: an open string, brace or parenthesis. */
export function testFileComplete(text: string): boolean {
  const file = extractTestFile(text);
  if (!file.trim()) return false;
  let brace = 0;
  let paren = 0;
  let inString: string | null = null;
  for (let index = 0; index < file.length; index += 1) {
    const char = file[index]!;
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === inString) inString = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") inString = char;
    else if (char === "{") brace += 1;
    else if (char === "}") brace -= 1;
    else if (char === "(") paren += 1;
    else if (char === ")") paren -= 1;
  }
  return inString === null && brace === 0 && paren === 0;
}

/** The exported function signatures of a module: name, params and return type, no body. */
export function exportSignatures(text: string, only?: string[]): string[] {
  const out: string[] = [];
  const re = /^export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const name = match[1]!;
    if (only && !only.includes(name)) continue;
    const start = match.index;
    let index = re.lastIndex - 1;
    let depth = 0;
    for (; index < text.length; index += 1) {
      const char = text[index]!;
      if (char === "(") depth += 1;
      else if (char === ")") {
        depth -= 1;
        if (depth === 0) {
          index += 1;
          break;
        }
      }
    }
    while (index < text.length && text[index] !== "{") index += 1;
    out.push(text.slice(start, index).replace(/\s+/g, " ").trim());
  }
  return out;
}

/** The names the commit's own test imports from the module. */
export function testedExports(task: MinedTask, testText: string): string[] {
  const base = task.path.replace(/\.tsx?$/, "");
  const names: string[] = [];
  for (const match of testText.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    const spec = match[2]!;
    if (!base.endsWith(spec.replace(/^\.\.\//, ""))) continue;
    for (const part of match[1]!.split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0]!.trim();
      if (name && !name.startsWith("type ")) names.push(name);
    }
  }
  return [...new Set(names)];
}

/** The string literals the commit's own test asserts as expected values, in order. */
export function testLiterals(testText: string): string[] {
  const found: string[] = [];
  for (const line of testText.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    if (!/\bassert\.(?:equal|strictEqual|deepEqual|match|throws)\s*\(/.test(line)) continue;
    const quoted = [...line.matchAll(/"([^"\n]{2,60})"|'([^'\n]{2,60})'|`([^`$\n]{2,60})`/g)].map(
      (match) => match[1] ?? match[2] ?? match[3] ?? "",
    );
    const value = quoted.find((text) => text.length >= 2 && !text.startsWith("../") && text !== "node:assert/strict");
    if (value && !found.includes(value)) found.push(value);
  }
  return found.slice(0, 10);
}

/* ------------------ PART 38 — stated red/green lines ------------------ */

function skipString(text: string, index: number): number {
  const quote = text[index]!;
  index += 1;
  while (index < text.length) {
    const char = text[index]!;
    if (char === "\\") index += 2;
    else if (char === quote) return index + 1;
    else index += 1;
  }
  return index;
}

/** Collapse code whitespace outside string literals, so a copied line stays exact. */
function compactCode(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '"' || char === "'" || char === "`") {
      const end = skipString(text, index);
      out += text.slice(index, end);
      index = end;
      continue;
    }
    if (/\s/.test(char)) {
      if (out.length > 0 && !out.endsWith(" ")) out += " ";
      index += 1;
      continue;
    }
    out += char;
    index += 1;
  }
  return out.trim();
}

/** Code with whitespace removed outside strings and string quotes normalised for comparison. */
function squeezeCode(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === '"' || char === "'" || char === "`") {
      const end = skipString(text, index);
      const inner = text.slice(index + 1, Math.max(index + 1, end - 1));
      out += `"${inner.replace(/"/g, '\\"')}"`;
      index = end;
      continue;
    }
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    out += char;
    index += 1;
  }
  return out;
}

function splitTopLevel(inner: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index]!;
    if (char === '"' || char === "'" || char === "`") {
      index = skipString(inner, index) - 1;
      continue;
    }
    if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(inner.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(inner.slice(start));
  return parts;
}

const LITERAL_VALUE = /^(?:'[^'\n]*'|"[^"\n]*"|`[^`\n$]*`|-?\d+(?:\.\d+)?(?:_\d+)*|true|false|null|undefined)$/;

export interface DirectAssertion {
  /** The call text, with code whitespace collapsed: `formatDuration(60000)`. */
  call: string;
  /** The literal expected value as written: `'1m 0s'`. */
  expected: string;
}

/** Direct `assert.equal(fn(args), literal)` pairs in a test file, in order. */
export function directAssertions(testText: string): DirectAssertion[] {
  const found: DirectAssertion[] = [];
  const re = /\bassert\.(?:equal|strictEqual)\s*\(/g;
  while (re.exec(testText) !== null) {
    const open = re.lastIndex - 1;
    let depth = 0;
    let end = -1;
    for (let index = open; index < testText.length; index += 1) {
      const char = testText[index]!;
      if (char === '"' || char === "'" || char === "`") {
        index = skipString(testText, index) - 1;
        continue;
      }
      if (char === "(") depth += 1;
      else if (char === ")") {
        depth -= 1;
        if (depth === 0) {
          end = index;
          break;
        }
      }
    }
    if (end < 0) break;
    re.lastIndex = end + 1;
    const args = splitTopLevel(testText.slice(open + 1, end));
    if (args.length < 2) continue;
    const call = compactCode(args[0]!);
    const expected = compactCode(args[1]!);
    if (!/^[A-Za-z_$][\w$]*\s*\([\s\S]*\)$/.test(call)) continue;
    if (!LITERAL_VALUE.test(expected)) continue;
    found.push({ call, expected });
  }
  return found;
}

/**
 * PART 38 — the red/green lines copied from the fix commit's own test.
 * Each line is written `call -> expected`, for example
 * `formatDuration(60000) -> '1m 0s'`. Only functions the test imports from the
 * module are taken, so an assertion about another helper is not stated as
 * this module's behaviour.
 */
export function expectedLines(testText: string, names: string[] = []): string[] {
  const lines: string[] = [];
  for (const assertion of directAssertions(testText)) {
    const fn = assertion.call.slice(0, assertion.call.indexOf("(")).trim();
    if (names.length > 0 && !names.includes(fn)) continue;
    const line = `${assertion.call} -> ${assertion.expected}`;
    if (!lines.includes(line)) lines.push(line);
  }
  return lines;
}

export interface StatedLineResult {
  line: string;
  passed: boolean;
  detail: string;
  /** PART 40 — the executed value and the stated expected value. */
  actual?: string;
  expected?: string;
}

export interface StatedLineScore {
  /** One result per stated line, in order. */
  lines: StatedLineResult[];
  /** How many stated lines were asserted in the written test file. */
  score: number;
  /** How many stated lines the brief gave. */
  total: number;
  /** True only when every stated line is asserted and the test is red then green. */
  pass: boolean;
  /** Red on the broken copy, green on the good copy. */
  redGreen: boolean;
  detail: Record<string, string>;
}

function expectedLineParts(line: string): { call: string; value: string; literal: string } {
  const at = line.lastIndexOf(" -> ");
  const call = at > 0 ? line.slice(0, at) : line;
  const literal = at > 0 ? line.slice(at + 4) : "";
  return { call: squeezeCode(call), value: literalKey(literal), literal };
}

function literalKey(token: string): string {
  const text = compactCode(token);
  const quote = text[0];
  if ((quote === "'" || quote === '"' || quote === "`") && text.endsWith(quote) && text.indexOf(quote, 1) === text.length - 1) {
    return `str:${text.slice(1, -1).replace(/\\(['"`\\])/g, "$1")}`;
  }
  if (/^-?\d+(?:\.\d+)?(?:_\d+)*$/.test(text)) return `num:${Number(text.replace(/_/g, ""))}`;
  return `lit:${text}`;
}

/**
 * PART 38 — score a written test file on the stated lines only.
 *
 * A line passes when the file asserts that exact call with that exact
 * expected value. The trial passes only when every stated line is asserted
 * AND the file is red on the broken copy and green on the good copy.
 */
export function scoreStatedLines(expected: string[], testText: string, redGreen: boolean): StatedLineScore {
  const assertions = directAssertions(testText);
  const lines: StatedLineResult[] = expected.map((line) => {
    const wanted = expectedLineParts(line);
    const found = assertions.some(
      (assertion) => squeezeCode(assertion.call) === wanted.call && literalKey(assertion.expected) === wanted.value,
    );
    return {
      line,
      passed: found,
      detail: found ? "the stated call and value are asserted" : "no assertion with this exactly stated call and expected value",
    };
  });
  const score = lines.filter((line) => line.passed).length;
  const detail: Record<string, string> = {};
  lines.forEach((line, index) => {
    detail[`line ${index + 1}`] = `${line.line}: ${line.passed ? "pass" : "fail"}`;
  });
  detail.redGreen = redGreen ? "red on the broken copy, green on the good copy" : "not red-then-green";
  return {
    lines,
    score,
    total: expected.length,
    pass: redGreen && expected.length > 0 && score === expected.length,
    redGreen,
    detail,
  };
}

/* ------------------ PART 40 — execute the stated lines ------------------ */

export interface ParsedStatedLine {
  call: string;
  fn: string;
  args: string;
  expected: string;
}

export interface ExecutedLineRow {
  index: number;
  passed: boolean;
  actual?: string;
  expected?: string;
  error?: string;
}

/** Split `call(args) -> expected` into the function name, arguments and literal. */
export function parseStatedLine(line: string): ParsedStatedLine | null {
  const at = line.lastIndexOf(" -> ");
  if (at <= 0) return null;
  const call = line.slice(0, at).trim();
  const expected = line.slice(at + 4).trim();
  const name = /^([A-Za-z_$][\w$]*)\s*\(/.exec(call)?.[1];
  if (!name) return null;
  const open = call.indexOf("(");
  let depth = 0;
  let close = -1;
  for (let index = open; index < call.length; index += 1) {
    const char = call[index]!;
    if (char === '"' || char === "'" || char === "`") {
      index = skipString(call, index) - 1;
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        close = index;
        break;
      }
    }
  }
  if (close !== call.length - 1) return null;
  return { call, fn: name, args: call.slice(open + 1, close).trim(), expected };
}

/**
 * PART 40 — build a real probe file for the stated lines. It imports the
 * module, calls each function with the stated literal arguments and compares
 * the returned value with the stated literal expected value. It does not read
 * a candidate test file's source text.
 */
export function buildStatedProbe(task: MinedTask, lines: string[]): string {
  const parsed = lines.map((line) => {
    const entry = parseStatedLine(line);
    if (!entry) throw new Error(`cannot parse stated line: ${line}`);
    return entry;
  });
  const blocks = parsed
    .map(
      (entry, index) => `  {
    // stated line ${index + 1}: ${entry.call}
    try {
      const actual = mod[${JSON.stringify(entry.fn)}](${entry.args});
      const expected = ${entry.expected};
      const pass = Object.is(actual, expected) || isDeepStrictEqual(actual, expected);
      rows.push({ index: ${index + 1}, passed: pass, actual: show(actual), expected: show(expected) });
    } catch (error) {
      rows.push({ index: ${index + 1}, passed: false, error: String(error) });
    }
  }`,
    )
    .join("\n");
  return [
    'import { isDeepStrictEqual } from "node:util";',
    "",
    "const show = (value: unknown): string =>",
    '  typeof value === "string" ? JSON.stringify(value) : typeof value === "undefined" ? "undefined" : Object.is(value, -0) ? "-0" : String(value);',
    "",
    "async function main(): Promise<void> {",
    "  const rows: Array<{ index: number; passed: boolean; actual?: string; expected?: string; error?: string }> = [];",
    "  let mod: any;",
    "  try {",
    `    mod = await import(${JSON.stringify(moduleSpecifier(task))});`,
    '    console.log("STATED_PROBE_IMPORT=ok");',
    "  } catch (error) {",
    '    console.log("STATED_PROBE_IMPORT=failed: " + String(error));',
    `    console.log("STATED_PROBE=" + JSON.stringify(Array.from({ length: ${lines.length} }, (_, i) => ({ index: i + 1, passed: false, error: "module import failed: " + String(error) }))));`,
    "    return;",
    "  }",
    blocks,
    '  console.log("STATED_PROBE=" + JSON.stringify(rows));',
    "}",
    "void main();",
  ].join("\n");
}

/** Read the JSON rows a probe printed; null when no probe result was printed. */
export function parseStatedProbeOutput(output: string): ExecutedLineRow[] | null {
  const marker = "STATED_PROBE=";
  const line = output
    .split(/\r?\n/)
    .reverse()
    .find((entry) => entry.trim().startsWith(marker));
  if (!line) return null;
  try {
    const rows = JSON.parse(line.trim().slice(marker.length));
    if (!Array.isArray(rows)) return null;
    return rows.filter((row) => row && typeof row === "object" && typeof row.index === "number") as ExecutedLineRow[];
  } catch {
    return null;
  }
}

export interface ProbeImportStatus {
  ok: boolean;
  error?: string;
}

/** PART 41 — read whether the probe's module import succeeded; null when no marker was printed. */
export function parseStatedProbeImport(output: string): ProbeImportStatus | null {
  const marker = "STATED_PROBE_IMPORT=";
  const line = output
    .split(/\r?\n/)
    .reverse()
    .find((entry) => entry.trim().startsWith(marker));
  if (!line) return null;
  const value = line.trim().slice(marker.length);
  if (value === "ok") return { ok: true };
  return { ok: false, error: value.replace(/^failed:\s*/, "") || "module import failed" };
}

/** Score a trial from the executed probe rows and the red/green test run. */
export function scoreExecutedLines(
  expected: string[],
  rows: ExecutedLineRow[] | null,
  redGreen: boolean,
  note = "",
): StatedLineScore {
  const lines: StatedLineResult[] = expected.map((line, position) => {
    const row = rows?.find((entry) => entry.index === position + 1);
    if (!row) {
      return { line, passed: false, detail: note || "the stated call was not executed" };
    }
    const passed = row.passed === true;
    const actual = row.actual ?? "(no value)";
    const wanted = row.expected ?? expectedLineParts(line).literal;
    const detail = passed
      ? `returned ${actual}; expected ${wanted}`
      : row.error
        ? `execution failed: ${row.error}`
        : `returned ${actual}; expected ${wanted}`;
    return { line, passed, detail, actual, expected: wanted };
  });
  const score = lines.filter((line) => line.passed).length;
  const detail: Record<string, string> = {};
  lines.forEach((line, index) => {
    detail[`line ${index + 1}`] = `${line.line}: ${line.passed ? "pass" : "fail"} (${line.detail})`;
  });
  detail.redGreen = redGreen ? "red on the broken copy, green on the good copy" : "not red-then-green";
  return {
    lines,
    score,
    total: expected.length,
    // PART 40: the trial pass comes from the executed test (red on the broken
    // copy, exit 0 on the good copy); the stated lines are the per-line report.
    pass: redGreen && rows !== null,
    redGreen,
    detail,
  };
}

export interface ContractBrief {
  brief: string;
  apiSentences: string[];
  lineSentences: string[];
  expectedLines: string[];
}

/**
 * PART 37/38 — a fair brief: the commit message facts plus the public name and
 * signature of the functions its test calls, and the red/green lines copied
 * from that test: literal arguments -> expected return value. No body, no
 * branch order, no file edit. The reader can check every fact is stated.
 */
export function contractBrief(task: MinedTask, testText: string, linesOverride?: string[]): ContractBrief {
  const used = testedExports(task, testText);
  const signatures = exportSignatures(task.fixText, used.length > 0 ? used : undefined);
  const lines = linesOverride ?? expectedLines(testText, used.length > 0 ? used : task.exports);
  const parsedLines = lines.map((line) => {
    const parsed = parseStatedLine(line);
    if (!parsed) throw new Error(`cannot parse stated line: ${line}`);
    if (!task.exports.includes(parsed.fn)) throw new Error(`stated line calls ${parsed.fn}, which is not exported by ${task.path}`);
    return parsed;
  });
  const called: string[] = [];
  for (const parsed of parsedLines) if (!called.includes(parsed.fn)) called.push(parsed.fn);
  const callSummary = called
    .map((name) => {
      const indices = parsedLines.map((parsed, index) => (parsed.fn === name ? index + 1 : 0)).filter((index) => index > 0);
      return `${name} (line${indices.length > 1 ? "s" : ""} ${indices.join(", ")})`;
    })
    .join(", ");
  const topSentence = `The module path is ${task.path}. The stated lines call these exported names from the good copy: ${callSummary}.`;
  const apiSentence = signatures.length
    ? `The public API, same name and signature: ${signatures.join("; ")}.`
    : "";
  const lineSentences = lines.map((line) => `The test must assert ${line}.`);
  const lineBlock = lines.length
    ? [
        "On the good copy, the test must assert these self-contained lines (each is a literal call with literal arguments and the expected return value):",
        ...lines.map((line) => `- ${line}`),
      ].join("\n")
    : "";
  const brief = [topSentence, task.brief.trim(), ...(apiSentence ? [apiSentence] : []), ...(lineBlock ? [lineBlock] : [])].join("\n\n");
  return {
    brief,
    apiSentences: apiSentence ? [apiSentence] : [],
    lineSentences,
    expectedLines: lines,
  };
}

/** The exported type names the commit's own test imports from the module. */
export function testedTypeImports(task: MinedTask, testText: string): string[] {
  const base = task.path.replace(/\.tsx?$/, "");
  const names: string[] = [];
  for (const match of testText.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    const spec = match[2]!;
    if (!base.endsWith(spec.replace(/^\.\.\//, ""))) continue;
    for (const part of match[1]!.split(",")) {
      const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!.trim();
      if (name && task.types.includes(name)) names.push(name);
    }
  }
  return [...new Set(names)];
}

/** A contract-briefed task: the brief states the API and the red/green lines. */
export function mineContractTask(
  root: string,
  fix: string,
  modulePath: string,
  id: string,
  linesOverride?: string[],
): MinedTask & { apiSentences: string[]; lineSentences: string[]; expectedLines: string[] } {
  const task = mineTask(root, fix, modulePath, id);
  const testText = git(root, ["show", `${fix}:${task.testPath}`]);
  const contract = contractBrief(task, testText, linesOverride);
  const commitSentences = requirementSentences(task.brief, task.fixText, modulePath);
  const requirements = [
    ...commitSentences,
    ...contract.apiSentences.filter((sentence) => !commitSentences.includes(sentence)),
    ...contract.lineSentences.filter((sentence) => !commitSentences.includes(sentence)),
  ];
  return {
    ...task,
    brief: contract.brief,
    requirements,
    apiSentences: contract.apiSentences,
    lineSentences: contract.lineSentences,
    expectedLines: contract.expectedLines,
    promptText: promptExcerpt(task.parentText, testedExports(task, testText)),
    testedNames: testedExports(task, testText),
    testedTypes: testedTypeImports(task, testText),
  };
}

/** The source of one exported function: from its `export` line to its closing brace. */
export function functionSource(text: string, name: string): string | null {
  const start = text.search(new RegExp("^export\\s+(?:async\\s+)?function\\s+" + name + "\\s*\\(", "m"));
  if (start < 0) return null;
  const braceStart = text.indexOf("{", start);
  if (braceStart < 0) return null;
  let depth = 0;
  let inString: string | null = null;
  for (let index = braceStart; index < text.length; index += 1) {
    const char = text[index]!;
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === inString) inString = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") inString = char;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}

/** The tested functions' source only, so a large module stays inside the prompt budget. */
export function promptExcerpt(text: string, names: string[]): string {
  if (text.length <= 6_000 || names.length === 0) return text;
  const parts = names.map((name) => functionSource(text, name)).filter((part): part is string => Boolean(part));
  if (parts.join("\n\n").length > text.length * 0.6) return text;
  return parts.length > 0 ? parts.join("\n\n") : `${text.slice(0, 4_000)}\n// … (the rest of the module is omitted here)`;
}
