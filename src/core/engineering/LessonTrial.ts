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
}

function git(root: string, args: string[]): string {
  return String(execFileSync("git", args, { cwd: root, encoding: "utf8" }));
}

/** The commit message without the tooling footer, which is not a requirement. */
export function briefOf(message: string): string {
  return message
    .split("\n")
    .filter((line) => !/^(Generated with|Co-Authored-By:|Claude-Session:)/i.test(line.trim()))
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
export function importLine(task: MinedTask): string {
  const specifier = moduleSpecifier(task);
  if (task.defaultExport) {
    const named = task.exports.length > 0 ? `, { ${task.exports.join(", ")} }` : "";
    return `import ${task.defaultExport}${named} from "${specifier}";`;
  }
  return `import { ${task.exports.join(", ")} } from "${specifier}";`;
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
    `IMPORT IT EXACTLY AS: ${importLine(task)}`,
    ...(task.types.length > 0 ? [`TYPES GO ON THEIR OWN LINE: import type { ${task.types.join(", ")} } from "${specifier}";`] : []),
    "",
    "THE MODULE AS IT IS NOW (the broken copy):",
    "```ts",
    task.parentText.trimEnd(),
    "```",
    "",
    "THE BRIEF (the commit message that describes the fix):",
    task.brief,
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
