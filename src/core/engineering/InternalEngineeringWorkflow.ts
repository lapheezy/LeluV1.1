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
import { chooseLane, emptyLaneDay, laneBudget, LANE_CANDIDATES, refreshExpiredLimits, type LaneBudget, type LaneDay, type LaneUse } from "./LaneLedger.ts";
import { verifyChangedTestAssertions } from "./TestAcceptance.ts";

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
  run(operation: "syntax-files" | "test-files" | "typecheck", files: string[]): Promise<CheckResult>;
  diff(paths: string[]): Promise<DiffEntry[]>;
}

export interface CopyFactory {
  create(id: string): Promise<IsolatedCopy>;
}

/**
 * WHAT STARTED THIS CYCLE (PART 17).
 *
 * The master order asks for two cycles in a row that she starts herself. After
 * a commit the loop starts the next cycle on its own: no goal typed, no button
 * pressed. The trigger is recorded in the run so the start is provable.
 */
export interface CycleTrigger {
  kind: "auto-after-commit" | "manual-goal" | "manual-objective";
  /** When the cycle started (ms since epoch). */
  at: number;
  /** The commit whose completion started this cycle (auto-after-commit). */
  previousCommit?: string;
  previousRunId?: string;
  /** True when the page's task field was empty at the start. */
  taskFieldEmpty?: boolean;
  /** False when no start button was pressed. */
  pressed?: boolean;
}

export interface WorkflowDeps {
  copyFactory: CopyFactory;
  reason?: ReasonFn;
  /** Who or what started this cycle (part 17). */
  trigger?: CycleTrigger;
  /**
   * Files changed in the last cycle (part 17). They are not candidates this
   * cycle, so she picks a different real defect or gap instead of editing the
   * same file again. This is a rotation rule, not a hint about any defect.
   */
  excludePaths?: string[];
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
   * One lane's use, written to the day's ledger by the caller.
   *
   * PART 13: the lanes ran out mid-turn twice and no run knew how much was
   * left. The workflow stays free of Node APIs, so the record is a callback;
   * the API plugin writes `.lelu-runtime/self-engineering/lanes/<day>.json` and
   * the day's note beside it.
   */
  lane?: (use: LaneUse) => void;
  /**
   * The day's lane use, read before the run starts (part 15).
   *
   * The loop no longer starts on whatever the environment names: it reads the
   * ledger, picks the model with room, and records the reason and the remaining
   * room. When nothing has room it does not start, and it says how long.
   */
  laneDay?: () => LaneDay;
}

export type WorkflowStatus = "awaiting-approval" | "failed" | "blocked";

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
  /** What started this cycle, when the caller recorded it (part 17). */
  trigger?: CycleTrigger;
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
  /** An existing test file lost or changed a test case or assertion: a human decides. */
  | "removed-assertion"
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
  purpose: "selection" | "implementation" | "revision" | "json-repair";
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
/*
 * TWO REVISIONS BY DEFAULT (PART 13).
 *
 * Measured on her own task: she chose a real defect in `OpenCodeBackend.run()`,
 * her first edit was refused for quoting lines that already read as they are, and
 * her ONE revision then broke the file's syntax (`OpenCodeBackend.ts:131`,
 * `Expected '=' for property initializer`). The run ended failed with no second
 * chance, on a repair the compiler had already named. One pass is enough for a
 * repair whose cause is known; it is not enough for a change she chose herself.
 */
const DEFAULT_MAX_REVISIONS = 2;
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
  /*
   * PART 15: her first behaviour run chose one file it only meant to check,
   * found it correct and stopped with no edits. A file she cannot state a
   * defect in is not a choice; the reason below has to carry the expectation.
   */
  "When the objective asks you to find a defect, choose the file or files where your reason states what is likely wrong there and what behaviour would change; never choose a file you only intend to inspect. Prefer a short file with one small function that can be changed in a single edit.",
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
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const NEW_FILE_PATTERN = /^(src|tests|plugins|scripts)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/;
const TEST_FILE_PATTERN = /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/;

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
        try {
          const parsed = JSON.parse(body.slice(start, index + 1)) as unknown;
          return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
        } catch {
          return null;
        }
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

/**
 * The real file a relative import names, from the importing file's directory.
 * `tests/a.test.ts` + `../src/core/x` → `src/core/x.ts`.
 */
export function resolveImportPath(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const parts = fromFile.split("/").slice(0, -1);
  for (const segment of specifier.replace(/\.(js|mjs|cjs)$/, "").split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else parts.push(segment);
  }
  const joined = parts.join("/");
  return /\.(ts|tsx)$/.test(joined) ? joined : `${joined}.ts`;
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

/**
 * PART 21: a candidate that cannot be imported and tested under plain Node is
 * never offered. Bun-only APIs, `import.meta.env` and top-level `process.exit`
 * in a script all make a Node test impossible.
 */
export function nodeTestBlocker(content: string, path: string): string | null {
  if (/\bfrom\s+["']bun(?::[^"']*)?["']|\brequire\(\s*["']bun(?::|["'])|\bBun\s*\./.test(content)) {
    return "uses Bun-only APIs";
  }
  if (/\bimport\.meta\.env\b/.test(content)) {
    return "uses import.meta.env, which plain Node does not define";
  }
  if (/^scripts\//.test(path) && /^\s*process\.exit\s*\(/m.test(content)) {
    return "script calls process.exit and cannot be imported by the Node test runner";
  }
  return null;
}

const BUN_USE = /\bfrom\s+["']bun(?::[^"']*)?["']|\brequire\(\s*["']bun(?::|["')])|\bBun\s*\./;
const TOP_LEVEL_TEST = /^(?:export\s+)?(?:await\s+)?(?:test|it|describe)\s*\(/m;
const TEST_IMPORT = /\b(?:from\s*|import\s*\(\s*|require\s*\(\s*)(["'])([^"']+)\1/g;

/** PART 22: a changed file may not declare the same function or export twice. */
export function duplicateDeclaration(content: string): string | null {
  const functions = new Map<string, number>();
  for (const match of content.matchAll(/\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) {
    functions.set(match[1], (functions.get(match[1]) ?? 0) + 1);
  }
  for (const [name, count] of functions) {
    if (count > 1) return `declares duplicate function "${name}"`;
  }
  const exports = new Map<string, number>();
  for (const match of content.matchAll(/^\s*export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm)) {
    exports.set(match[1], (exports.get(match[1]) ?? 0) + 1);
  }
  for (const [name, count] of exports) {
    if (count > 1) return `declares duplicate export "${name}"`;
  }
  return null;
}

/**
 * PART 21: the model writes test imports as if from the repository root
 * (`../../src/app/x`). Every import of `src/` or `scripts/` in a test file is
 * rewritten to the real path from `tests/` (`../src/app/x`).
 */
export function rewriteTestImports(content: string): string {
  return content.replace(TEST_IMPORT, (whole, quote: string, specifier: string) => {
    const target = specifier.replace(/^(?:\.\.?\/)+/, "");
    if (!/^(src|scripts)\//.test(target)) return whole;
    return whole.replace(`${quote}${specifier}${quote}`, `${quote}../${target}${quote}`);
  });
}

/** Resolve every test import of src/ or scripts/ before the check runs. */
export function testImportBlocker(path: string, content: string, existing?: ReadonlySet<string>): string | null {
  for (const match of content.matchAll(new RegExp(TEST_IMPORT.source, "g"))) {
    const specifier = match[2];
    const target = specifier.replace(/^(?:\.\.?\/)+/, "");
    if (!/^(src|scripts)\//.test(target)) continue;
    if (!specifier.startsWith(".")) {
      return `The test file ${path} imports ${specifier}; tests must use a path relative to tests/ (../${target}).`;
    }
    const resolved = resolveImportPath(path, specifier);
    if (!resolved || !/^(src|scripts)\//.test(resolved)) {
      return `The test file ${path} imports ${specifier}, which resolves outside the repository; from tests/ it must be ../${target}.`;
    }
    if (existing && !existing.has(resolved) && !existing.has(resolved.replace(/\.ts$/, ".tsx"))) {
      return `The test file ${path} imports ${specifier}, which resolves to ${resolved}, and that file does not exist.`;
    }
  }
  return null;
}

/**
 * PART 21: refused before checks. A new or changed test file needs a top-level
 * test block, and no edit may add a Bun-only import or `import.meta.env`.
 */
export function precheckChangedFiles(
  files: ReadonlyArray<{ path: string; content: string; created: boolean }>,
  originals: Record<string, string>,
  existing?: ReadonlySet<string>,
): string | null {
  for (const file of files) {
    const before = originals[file.path] ?? "";
    if (BUN_USE.test(file.content) && !BUN_USE.test(before)) {
      return `The edit to ${file.path} adds Bun-only APIs; code and tests must use Node APIs only.`;
    }
    if (/\bimport\.meta\.env\b/.test(file.content) && !/\bimport\.meta\.env\b/.test(before)) {
      return `The edit to ${file.path} adds import.meta.env, which plain Node does not define.`;
    }
    const duplicate = duplicateDeclaration(file.content);
    if (duplicate && duplicate !== duplicateDeclaration(before)) {
      return `The edit to ${file.path} ${duplicate}; each function and export name may be declared only once.`;
    }
    if (TEST_FILE_PATTERN.test(file.path)) {
      if (!TOP_LEVEL_TEST.test(file.content)) {
        return `The test file ${file.path} has no top-level test() block; a test must be test("name", () => { ... }) from node:test.`;
      }
      const importProblem = testImportBlocker(file.path, file.content, existing);
      if (importProblem) return importProblem;
    }
  }
  return null;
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
  const namedBlock = namedLine < 0 && symbolLine < 0 ? focusNamesDeclaration(focus, content) : null;
  const anchor =
    namedLine >= 0 && namedLine < totalLines
      ? namedLine
      : symbolLine >= 0
        ? symbolLine
        : namedBlock !== null
          ? namedBlock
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
 * THE DECLARATION THE OBJECTIVE NAMES, WHEN IT NAMES NO LINE (PART 16).
 *
 * A generic goal has no line number, so the anchor was the median keyword hit —
 * a blind slice: LÉLU named `normalizePath` at line 57 of `SandboxFS.ts` and
 * the window was lines 83-165, which did not contain it. A top-level function
 * the objective (or her own statement of the defect) names is a location, not a
 * keyword coincidence, so its first line anchors the window.
 *
 * Returns the 0-based index of the declaration's first line, or null.
 */
export function focusNamesDeclaration(focus: string, content: string): number | null {
  const words = new Set(focus.match(/[A-Za-z_$][\w$]{3,}/g) ?? []);
  if (words.size === 0) return null;
  const block = declaredBlocks(content).find((candidate) => words.has(candidate.name));
  return block ? block.from - 1 : null;
}

/**
 * THE FILES THAT DECLARE A NAME HER OWN STATEMENT USES (PART 16).
 *
 * Measured: after the window fix LÉLU selected `SandboxRuntime.ts`, then stated
 * in her plan that the defect is in `normalizePath` in `SandboxFS.ts`, which was
 * not in the window — so she stopped with "I cannot make a targeted fix to code
 * I cannot see". A named function is the code search the objective implies:
 * every source file is checked for a declaration of a distinctive name in the
 * statement (camelCase, an acronym, an underscore, or a backticked word), or a
 * file whose own name is that word. Returns the path and the name for each hit.
 */
export function declarationSources(
  statement: string,
  files: Readonly<Record<string, string>>,
): Array<{ path: string; name: string }> {
  const spans = statement.match(/`[^`]+`/g) ?? [];
  const names = [...new Set(statement.match(/[A-Za-z_$][\w$]{2,}/g) ?? [])].filter(
    (token) =>
      /[a-z][A-Z]/.test(token) ||
      /[A-Z]{2,}/.test(token) ||
      token.includes("_") ||
      spans.some((span) => span.includes(token)),
  );
  if (names.length === 0) return [];
  const found: Array<{ path: string; name: string }> = [];
  for (const [path, content] of Object.entries(files)) {
    const base = (path.split("/").pop() ?? "").replace(/\.tsx?$/, "");
    for (const name of names) {
      const escaped = name.replace(/\$/g, "\\$");
      const declares = new RegExp(
        `^\\s*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?(?:function|const|let|var|class|interface|type|enum)\\s+${escaped}\\b`,
        "m",
      ).test(content);
      if (declares || base === name) found.push({ path, name });
    }
  }
  return found;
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

/**
 * A name used above the line that declares it, IN THE SCOPE THAT CAN SEE IT.
 *
 * H1.21H part 7: this check refused a correct edit because it collected every
 * `const` in the file and ignored where each one lives. `whole` is a local of
 * `budgetedWindows`; an edit inside `applyGeneratedEdits` cannot see it, so it
 * was never "later". A name is only a candidate when its declaration is
 * visible at the edit point: at module scope, or inside the same top-level
 * declaration the edit sits in. A real use-before-declaration in the same
 * scope is still refused.
 */
export function usesLaterDeclaration(
  content: string,
  fromLine: number,
  toLine: number,
  added: string,
): { name: string; line: number } | null {
  const blocks = declaredBlocks(content);
  /* The innermost block: one bad outer span must not swallow a whole function's scope. */
  const narrowest = (line: number): DeclaredBlock | null =>
    blocks
      .filter((block) => block.from <= line && line <= block.to)
      .sort((a, b) => a.to - a.from - (b.to - b.from))[0] ?? null;
  const host = narrowest(fromLine);
  const scopeOf = (line: number): DeclaredBlock | null => narrowest(line);
  /*
   * A name that appears only in a comment or a string is prose, not a use.
   * Her revision said "creates are used first" and was refused because some
   * function elsewhere declares `let used = 0`.
   */
  /* One lexer for both jobs: the same code view the brace count uses. */
  const code = scanCode(added);
  const declared = new Map<string, number>();
  for (const [index, text] of content.split("\n").entries()) {
    const match = text.match(/^\s*(?:export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*[=:]/);
    if (!match) continue;
    const line = index + 1;
    const scope = scopeOf(line);
    /* A local of another function is not in scope here, so it is not a candidate. */
    if (scope !== host) continue;
    declared.set(match[1], declared.has(match[1]) ? -1 : line);
  }
  // A name the edit declares itself is not "later".
  for (const match of added.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)/g)) declared.delete(match[1]);
  for (const [name, line] of declared) {
    if (line < 0 || line < fromLine || line <= toLine) continue;
    const pattern = new RegExp(`(?<![.\\w$])${name.replace(/\$/g, "\\$")}(?![\\w$])`);
    if (pattern.test(code)) return { name, line };
  }
  return null;
}

export function applyGeneratedEdits(
  originals: Record<string, string>,
  edits: GeneratedEdit[],
): { ok: true; files: Array<{ path: string; content: string; created: boolean }> } | { ok: false; error: string } {
  const working: Record<string, string> = { ...originals };
  const created = new Set<string>();
  const touched = new Set<string>();
  /* Ranges that already read as their replacement: confirmations, not changes. */
  const confirmedRanges: Array<{ path: string; lineFrom: number; lineTo: number }> = [];
  for (const [index, edit] of edits.entries()) {
    const path = normalizeProjectPath(String(edit.path ?? ""));
    if (!path) return { ok: false, error: `Edit ${index + 1} has no path.` };
    if (typeof edit.create === "string") {
      if (path in originals) {
        /*
         * AN EXISTING TEST FILE IS REPLACED THROUGH THE GATE (PART 17).
         *
         * cbf1d0aa replaced tests/SandboxFS.normalizePath.test.ts with a
         * `create` edit because the file was not in `originals`; the gate saw
         * no before bytes and accepted the rewrite. The workflow now reads the
         * existing test file into `originals` first, so the gate compares the
         * two versions and refuses any removed or changed test or assertion.
         * Other existing files still take search/replace edits.
         */
        if (!TEST_FILE_PATTERN.test(path)) {
          return { ok: false, error: `Edit ${index + 1} would replace the whole existing file ${path}; existing files take search/replace edits.` };
        }
        working[path] = edit.create;
        touched.add(path);
        continue;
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
    if (edit.insertAfterLine !== undefined) {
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
      /*
       * A REVERSED RANGE IS NAMED, NOT LUMPED IN WITH "OUTSIDE THE FILE".
       *
       * H1.21G: a range whose end came before its start was reported as "outside
       * this file, which has N lines", which is false and sends the next attempt
       * looking for a line that exists. The two refusals are now different.
       */
      if (lineTo < lineFrom) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the range ${lineFrom}-${lineTo} is reversed (it starts after it ends), ` +
            `so it names no lines. Nothing was applied and no other edit in this set was kept.`,
        };
      }
      if (lineFrom < 1 || lineTo > lines.length) {
        const near = numberedWindow(working[path], "", 24);
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the range ${lineFrom}-${lineTo} is outside this file, which has ${lines.length} lines.` +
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
        /*
         * THE UNIT OF REVIEW IS THE DECLARATION, NOT THE LINE COUNT.
         *
         * H1.21H part 8: her fix was a ten-line reorder inside a 257-line
         * function, and any edit touching that function was refused because
         * the range was longer than 60 lines. Replacing one whole top-level
         * declaration is one reviewable edit whatever its length: its tests
         * and its typecheck review it, not its size. A file-wide or
         * multi-declaration rewrite is still refused, and so is a range with
         * no declaration at its boundaries.
         */
        if (!coversOnlyOneDeclaration(working[path], lineFrom, lineTo)) {
          return {
            ok: false,
            error: `Edit ${index + 1} on ${path}: the range covers ${lineTo - lineFrom + 1} lines, more than one reviewable edit (${MAX_EDIT_LINES}). A range may be longer only when it is exactly one whole top-level declaration; split everything else into smaller ranges.`,
          };
        }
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
      /*
       * A QUOTE OF THE CURRENT LINES IS A CONFIRMATION, NOT A REFUSAL (PART 14).
       *
       * Part 13 measured the cost of refusing it: she chose a real defect in
       * `OpenCodeBackend.run()` and her first edit quoted lines 80-84 as they
       * already read, so the whole set was refused — her real edit never ran.
       * Part 12's rule only spared an edit that stated `expectFirst`, and she did
       * not state it. A range whose replacement equals the range is now skipped,
       * whether or not it states `expectFirst`, and the rest of the set applies.
       *
       * The guarantee that mattered is kept at the end of the function: a set
       * that changes nothing at all is still refused by name, so a run can never
       * report success while nothing was written.
       */
      const replacedRange = lines.slice(lineFrom - 1, lineTo);
      if (
        replacedRange.length === replacementLines.length &&
        replacedRange.every((line, at) => line === replacementLines[at])
      ) {
        confirmedRanges.push({ path, lineFrom, lineTo });
        continue;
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
    if (edit.replace === edit.search) {
      return {
        ok: false,
        error:
          `Edit ${index + 1} on ${path}: the replacement is identical to the search text, so this edit changes nothing. ` +
          "Nothing was applied from this edit set; replace the text that changes.",
      };
    }
    working[path] = working[path].replace(edit.search, () => edit.replace as string);
    touched.add(path);
  }
  const files = [...touched]
    .filter((path) => created.has(path) || working[path] !== originals[path])
    .map((path) => ({
      path,
      content: TEST_FILE_PATTERN.test(path) ? rewriteTestImports(working[path]) : working[path],
      created: created.has(path),
    }));
  /*
   * A SET OF CONFIRMATIONS CHANGES NOTHING, AND SAYS SO.
   *
   * Skipping a no-op edit must not turn "nothing happened" into a success: the
   * refusal that used to guard every set now guards the one set that deserves
   * it — the set in which every edit quoted the file back.
   */
  if (files.length === 0 && confirmedRanges.length > 0) {
    return {
      ok: false,
      error:
        `No edit in this set changes anything: ${confirmedRanges
          .map((range) => `lines ${range.lineFrom}-${range.lineTo} of ${range.path}`)
          .join(", ")} already read exactly as the replacement, so this set changes nothing. ` +
        "Nothing was applied from this edit set; replace the lines that change.",
    };
  }
  /*
   * A TEST MAY BE EDITED, BUT NOT WEAKENED — AND THAT IS CHECKED, NOT ASKED.
   *
   * PART 12: an objective that names a line inside a test ("in
   * tests/OpenCodeBackend.test.ts line 8, `init?: any` should be typed") can
   * only be done in that file, so the file is editable. The price of allowing
   * it is this guard: an edit set that removes an assertion, removes a test, or
   * marks one skipped is refused with the counts, whatever the objective said.
   */
  /*
   * PART 17: removing a test or an assertion is decided by the acceptance gate,
   * which names every removed assertion and stops the run for a human decision.
   * The skip guard stays here: a skipped test is never an accepted change.
   */
  for (const file of files) {
    if (!TEST_FILE_PATTERN.test(file.path)) continue;
    const before = originals[file.path] ?? "";
    const count = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;
    const skips =
      count(file.content, /\b(?:it|test|describe)\.(?:skip|todo)\s*\(/g) -
      count(before, /\b(?:it|test|describe)\.(?:skip|todo)\s*\(/g);
    if (skips > 0) {
      return {
        ok: false,
        error:
          `The edit to ${file.path} marks ${skips} test(s) as skipped. A test may be changed, but not made weaker: ` +
          "keep every assertion and every test, and add no skip. Nothing was applied from this edit set.",
      };
    }
  }
  return { ok: true, files };
}

/**
 * THE LINES THE OBJECTIVE DID NOT NAME (PART 13).
 *
 * She was asked to change one declaration and deleted the comment above it. The
 * acceptance gate took the change — the type was removed, the typecheck passed —
 * and nothing said that a line she was not asked about had gone. Every added and
 * removed line is now compared with the objective's own words, and a line that
 * shares none of them is reported by name and number instead of passing
 * silently. It is a report, not a refusal: a small honest cleanup must stay
 * possible, but it can no longer be invisible.
 */
export function unrequestedChanges(
  objective: string,
  /** The file the lines belong to. Named by the caller, reported by the caller. */
  _path: string,
  before: string,
  after: string,
): Array<{ line: number; kind: "added" | "removed"; text: string }> {
  const words = new Set(
    (objective.toLowerCase().match(/[a-z][a-z0-9_$]{3,}/g) ?? []).filter(
      (word) => !EXCERPT_STOPWORDS.has(word),
    ),
  );
  /** A line is named by the objective when it shares one of its words. */
  const named = (text: string): boolean => {
    const own = (text.toLowerCase().match(/[a-z][a-z0-9_$]{3,}/g) ?? []).filter(
      (word) => !EXCERPT_STOPWORDS.has(word),
    );
    return own.length === 0 || own.some((word) => words.has(word));
  };
  const beforeLines = before.split("\n").map((line) => line.trim());
  const afterLines = after.split("\n").map((line) => line.trim());
  const beforeSet = new Set(beforeLines.filter(Boolean));
  const afterSet = new Set(afterLines.filter(Boolean));
  const found: Array<{ line: number; kind: "added" | "removed"; text: string }> = [];
  afterLines.forEach((text, index) => {
    if (text.length === 0 || beforeSet.has(text) || named(text)) return;
    found.push({ line: index + 1, kind: "added", text: text.slice(0, 160) });
  });
  beforeLines.forEach((text, index) => {
    if (text.length === 0 || afterSet.has(text) || named(text)) return;
    found.push({ line: index + 1, kind: "removed", text: text.slice(0, 160) });
  });
  return found;
}

/** Why an edit would make a test weaker, or null when it changes nothing about its strength. */
export function weakensTest(before: string, after: string): string | null {
  const count = (text: string, pattern: RegExp): number => (text.match(pattern) ?? []).length;
  const assertions = count(after, /\bassert\./g) - count(before, /\bassert\./g);
  if (assertions < 0) return `removes ${-assertions} assertion(s) (${count(before, /\bassert\./g)} before, ${count(after, /\bassert\./g)} after)`;
  const tests = count(after, /^\s*(?:it|test)\s*\(/gm) - count(before, /^\s*(?:it|test)\s*\(/gm);
  if (tests < 0) return `removes ${-tests} test(s)`;
  const skips = count(after, /\b(?:it|test|describe)\.(?:skip|todo)\s*\(/g) - count(before, /\b(?:it|test|describe)\.(?:skip|todo)\s*\(/g);
  if (skips > 0) return `marks ${skips} test(s) as skipped`;
  return null;
}

export interface CheckError {
  path: string;
  line: number;
  column: number | null;
  message: string;
}

/**
 * The compiler's own words, with the place they name.
 *
 * H1.21H part 10: her revision added one `}` too many and the run only said
 * "syntax, test, typecheck" — she was never shown the parser's message, so she
 * could not answer it. Both shapes are read: `path:line:col: message` and
 * `path:line:col - error TSxxxx: message`.
 */
/** PART 23: strip terminal colour codes from every check output. */
export function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "").replace(/\u001b/g, "");
}

/**
 * PART 24: the measured way to run a .ts script in a test.
 * `node -r tsx/register` fails on tsx v4 with ERR_PACKAGE_PATH_NOT_EXPORTED;
 * existing passing script tests spawn node_modules/.bin/tsx with cwd=ROOT.
 */
export function scriptTestGuide(scriptPath: string): string {
  return [
    "SCRIPT TEST GUIDE (measured in this repository: `node -r tsx/register` fails with ERR_PACKAGE_PATH_NOT_EXPORTED; existing passing script tests use node_modules/.bin/tsx):",
    '  import test from "node:test";',
    '  import assert from "node:assert/strict";',
    '  import { spawnSync } from "node:child_process";',
    '  import path from "node:path";',
    "  const ROOT = process.cwd();",
    '  const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");',
    `  const SCRIPT = path.join(ROOT, ${JSON.stringify(scriptPath)});`,
    '  const result = spawnSync(TSX, [SCRIPT], { cwd: ROOT, encoding: "utf8", timeout: 180000 });',
    "  // Assert the script's own exit code and printed line; include BOTH streams in every failure message.",
    '  assert.equal(result.status, <expected exit code>, `exit ${result.status}\\nstdout:\\n${result.stdout}\\nstderr:\\n${result.stderr}`);',
    '  assert.ok(result.stdout.includes("<printed line>"), `stdout:\\n${result.stdout}\\nstderr:\\n${result.stderr}`);',
    "Run the script in its normal mode (add arguments in the array if the script needs them). Do NOT change the script's normal behaviour just to make the test pass.",
  ].join("\n");
}

export function parseCheckErrors(output: string): CheckError[] {
  const found: CheckError[] = [];
  for (const rawLine of output.split("\n")) {
    /* tsc colours its output; a colour code is not part of the file's name. */
    const raw = rawLine.replace(/\u001b\[[0-9;]*m/g, "");
    const match = raw.match(/([\w./-]+\.tsx?)(?::(\d+)(?::(\d+))?|\((\d+),(\d+)\))\s*:?\s*(?:-\s*)?(?:error\s+(TS\d+):?)?\s*(.*)$/);
    if (!match) continue;
    const line = Number(match[2] ?? match[4]);
    if (!Number.isFinite(line) || line <= 0) continue;
    const columnRaw = match[3] ?? match[5];
    const message = `${match[6] ? `${match[6]}: ` : ""}${(match[7] ?? "").trim()}`.trim();
    if (!message) continue;
    found.push({
      path: match[1],
      line,
      column: columnRaw ? Number(columnRaw) : null,
      message,
    });
    if (found.length >= 6) break;
  }
  return found;
}

/** Mark the diff lines that sit on a line the check named. */
export function markDiffAtLines(diff: string, path: string, lines: number[]): string {
  let inFile = false;
  let newLine = 0;
  return diff
    .split("\n")
    .map((text) => {
      if (text.startsWith("--- ") || text.startsWith("+++ ")) return text;
      if (text.startsWith("@@")) {
        const hunk = text.match(/\+\d+/);
        newLine = hunk ? Number(hunk[0].slice(1)) : 0;
        inFile = true;
        return text;
      }
      if (text.startsWith("diff ") || text.startsWith("index ")) {
        inFile = /^diff .*/.test(text) ? text.includes(path) : inFile;
        return text;
      }
      if (text.startsWith("+") && !text.startsWith("+++")) {
        const mark = inFile && lines.includes(newLine) ? ">>> " : "    ";
        const out = `${mark}${text}`;
        newLine += 1;
        return out;
      }
      if (!text.startsWith("-")) newLine += 1;
      return text.startsWith(" ") && inFile ? `    ${text}` : text;
    })
    .join("\n");
}

/**
 * The repair briefing: the exact error, its file, line and column, the ten
 * lines around it as the file now stands, her own diff with those lines
 * marked, and the smallest thing to do about it.
 */
export function errorBriefing(
  current: Record<string, string>,
  outputs: { syntax: string; typecheck: string; test: string },
  diff: string,
): string {
  const seen = new Set<string>();
  const errors = [
    ...parseCheckErrors(outputs.syntax),
    ...parseCheckErrors(outputs.typecheck),
    ...parseCheckErrors(outputs.test),
  ]
    .filter((error) => {
      const key = `${error.path}:${error.line}:${error.column}:${error.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 4);
  if (errors.length === 0) return "";
  const parts: string[] = ["=== THE ERROR YOU CAUSED — READ THIS FIRST ==="];
  for (const error of errors) {
    parts.push(
      `FILE ${error.path}, LINE ${error.line}` +
        (error.column ? `, COLUMN ${error.column}` : "") +
        `\nTHE COMPILER SAYS: ${error.message}`,
    );
    const content =
      current[error.path] ??
      Object.entries(current).find(([path]) => path.endsWith(`/${error.path}`) || error.path.endsWith(`/${path}`))?.[1];
    if (content) {
      parts.push(
        `THE FILE AS IT NOW STANDS, 10 LINES AROUND LINE ${error.line}:`,
        windowAroundLine(content, error.line, 10),
      );
    }
    if (diff.trim()) {
      parts.push(
        `YOUR OWN LAST DIFF, with the failing line(s) marked >>>:`,
        markDiffAtLines(diff, error.path, errors.filter((entry) => entry.path === error.path).map((entry) => entry.line)),
      );
    }
  }
  parts.push(
    "",
    "WHAT TO DO: remove this exact error with the SMALLEST edit that changes fewest lines. Do not restructure, do not rewrite the function.",
    "Return ONE edit only: the smallest range that removes the error, or the added line that fixes it.",
    "=== END OF THE ERROR ===",
  );
  return parts.join("\n");
}

function firstLines(text: string, count = 6): string {
  return stripAnsi(text)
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
/*
 * H1.21H part 6: a whole 257-line function in the window makes a whole-function
 * rewrite the natural answer, and at 2,400 tokens the reply was cut off before
 * the edit was complete ("The reply was cut off at the token limit"). The
 * budget is the provider's, not the pathway's; the env var still caps it.
 */
const IMPLEMENTATION_OUTPUT_TOKENS = Math.max(
  400,
  Math.min(6_000, Number(process.env.LELU_ENGINEERING_MAX_OUTPUT_TOKENS ?? "6000")),
);
/**
 * PART 19: the ask must fit the tokens it gets. One focused edit, one short
 * JSON object, and a prompt that says exactly what a valid reply looks like so
 * a lenient model can answer inside 3000 tokens.
 */
const ASK_FIT_TOKENS = 3_000;
const ASK_FIT_CONTEXT_CHARS = 2_200;
/*
 * MEASURED in part 11: on OpenRouter a revision with a 2,500-token budget and a
 * 33k-character window answered HTTP 200 with an EMPTY choice and
 * `finish_reason: length` three times — the hidden reasoning used the whole
 * budget before any edit was written. The same model wrote a complete edit when
 * it had 6,000. The content ask is still one small edit (NARROW_ASK says at most
 * 25 lines); the token budget is the provider's, not a style choice.
 */
const REVISION_OUTPUT_TOKENS = Math.min(IMPLEMENTATION_OUTPUT_TOKENS, 6_000);
/** The smaller ask: one edit, still enough budget for the model's reasoning. */
const NARROW_OUTPUT_TOKENS = Math.min(4_000, REVISION_OUTPUT_TOKENS);

/**
 * A REPAIR'S BUDGET COMES FROM ITS OWN ASK, NOT FROM A CONSTANT.
 *
 * PART 12: every revision in part 11 came back HTTP 200 with an EMPTY choice and
 * `finish_reason: length`. A fixed 2,500-token budget on a 33k-character prompt
 * was spent by the hidden reasoning before one line was written, so no revision
 * ever returned text. The ask is one range of at most 25 lines, so its answer is
 * at most about 900 tokens; everything above that is room for the reasoning,
 * sized from the prompt that is actually sent. A floor keeps a short prompt from
 * being starved by the floor of the reasoning, and the cap keeps the request
 * inside what the provider accepts.
 */
export function revisionOutputTokens(promptChars: number, lines = 25): number {
  /* 25 lines of replacement, at ~100 characters a line and 3.5 characters a token. */
  const answer = Math.min(2_500, Math.ceil((lines * 100) / 3.5));
  return answerOutputTokens(promptChars, answer);
}

/**
 * The budget for one ask: its answer plus room for the reasoning before it.
 *
 * PART 12, MEASURED: the analysis ask had a fixed 2,400 tokens and no
 * `reasoning_effort`. On OpenRouter the reply was HTTP 200, one choice,
 * `finish_reason: length`, and a message whose content was only whitespace —
 * the reasoning spent the whole budget, so the run ended `blocked` before a
 * file was ever read. The answer is small and known; the reasoning is not, so
 * it is sized from the prompt and never left to eat the answer.
 */
export function answerOutputTokens(promptChars: number, answerTokens: number): number {
  const reasoning = Math.max(2_500, Math.ceil(promptChars / 8));
  return Math.max(4_000, Math.min(8_000, answerTokens + reasoning));
}

/**
 * Distribute a character budget across the files she chose.
 *
 * `numberedWindow` bounds each file (150 lines) but nothing bounded the sum, so
 * three inspected files plus the measured contracts overflowed a 7k-token
 * provider budget. A window that does not fit loses its middle and keeps its
 * head and tail, whose printed numbers are still the file's real ones, so a
 * line-addressed edit still grounds in reality.
 */
/**
 * ==========================================================
 * WHOLE DECLARATIONS BY NAME (H1.21H part 6)
 *
 * H1.21H measured the cost of a window: `applyGeneratedEdits` lives in a
 * 2,359-line file, she was shown lines 77-226, and the function was not in
 * them. She reasoned correctly and could change nothing.
 *
 * A line window answers "what is near this line". It cannot answer "show me
 * the function I must change" when the function is far from the anchor. So a
 * file that is long enough to be windowed also sends the whole of every
 * top-level declaration whose name the objective mentions: signature, body and
 * closing brace, numbered with the file's real line numbers.
 * ==========================================================
 */
export interface DeclaredBlock {
  name: string;
  /** 1-based first line of the declaration. */
  from: number;
  /** 1-based last line of the declaration, its closing brace included. */
  to: number;
}

const TOP_LEVEL_DECLARATION =
  /^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)|const\s+([A-Za-z_$][\w$]*)\s*[=:]|class\s+([A-Za-z_$][\w$]*)|interface\s+([A-Za-z_$][\w$]*)|type\s+([A-Za-z_$][\w$]*)\s*=)/;

/** Every top-level declaration in the file, with its real line span. */
export function declaredBlocks(content: string): DeclaredBlock[] {
  const lines = stripForDeclarationScan(content).split("\n");
  const blocks: DeclaredBlock[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = TOP_LEVEL_DECLARATION.exec(lines[index]);
    if (!match) continue;
    const name = match.slice(1).find((group) => typeof group === "string" && group.length > 0);
    if (!name) continue;
    /*
     * A one-line declaration ends on its own line. Without this, a regex or a
     * string on the line was read as an opening brace and the block swallowed
     * the rest of the file — which is how `applyGeneratedEdits` disappeared
     * from the list while sitting plainly at line 779.
     */
    if (/;\s*$/.test(lines[index]) && !/=>/.test(lines[index])) {
      blocks.push({ name, from: index + 1, to: index + 1 });
      continue;
    }
    let depth = 0;
    let seenBrace = false;
    let end = index;
    for (let scan = index; scan < lines.length; scan += 1) {
      for (const char of lines[scan]) {
        if (char === "{") {
          depth += 1;
          seenBrace = true;
        } else if (char === "}") depth = Math.max(0, depth - 1);
      }
      end = scan;
      if (seenBrace && depth === 0) break;
      if (!seenBrace && scan > index && TOP_LEVEL_DECLARATION.test(lines[scan])) {
        end = scan - 1;
        break;
      }
    }
    blocks.push({ name, from: index + 1, to: end + 1 });
  }
  return blocks;
}

/**
 * THE CODE VIEW OF A SOURCE FILE.
 *
 * H1.21H part 9: `declaredBlocks` counted braces inside comments and inside
 * strings, so a template literal holding a `{` opened a block that never
 * closed and `extractJsonObject` claimed lines 334-2605. This lexer returns a
 * string of the SAME length and the SAME line breaks in which every comment
 * and every string, template or regex is gone, while `${...}` inside a
 * template is kept as real code. One answer for brace counting, for the
 * declaration scan and for "is this word code or prose".
 */
export function scanCode(content: string): string {
  const out: string[] = new Array(content.length);
  let i = 0;
  let mode: "code" | "line" | "block" | "single" | "double" | "template" | "regex" = "code";
  /* The last real code character, so a `/` can be told apart from a division. */
  let previous = "";
  /* Depth of `${ ... }`; 0 means we are in template TEXT, not in an expression. */
  let templateDepth = 0;
  const blank = (index: number) => {
    out[index] = content[index] === "\n" ? "\n" : " ";
  };
  while (i < content.length) {
    const char = content[i];
    const next = content[i + 1];
    if (mode === "line") {
      blank(i);
      if (char === "\n") mode = "code";
      i += 1;
      continue;
    }
    if (mode === "block") {
      blank(i);
      if (char === "*" && next === "/") {
        blank(i + 1);
        i += 2;
        mode = "code";
        continue;
      }
      i += 1;
      continue;
    }
    if (mode === "single" || mode === "double") {
      blank(i);
      if (char === "\\") {
        if (i + 1 < content.length) blank(i + 1);
        i += 2;
        continue;
      }
      if ((mode === "single" && char === "'") || (mode === "double" && char === '"')) mode = "code";
      i += 1;
      continue;
    }
    if (mode === "template") {
      if (char === "\\") {
        blank(i);
        if (i + 1 < content.length) blank(i + 1);
        i += 2;
        continue;
      }
      if (char === "$" && next === "{") {
        out[i] = char;
        out[i + 1] = next;
        templateDepth = 1;
        mode = "code";
        i += 2;
        continue;
      }
      blank(i);
      if (char === "`") mode = "code";
      i += 1;
      continue;
    }
    if (mode === "regex") {
      blank(i);
      if (char === "\\") {
        if (i + 1 < content.length) blank(i + 1);
        i += 2;
        continue;
      }
      if (char === "[") {
        /* A character class may hold an unescaped `/`. */
        let j = i + 1;
        while (j < content.length && content[j] !== "]") {
          blank(j);
          if (content[j] === "\\" && j + 1 < content.length) {
            blank(j + 1);
            j += 1;
          }
          j += 1;
        }
        if (j < content.length) blank(j);
        i = j + 1;
        continue;
      }
      if (char === "/") {
        mode = "code";
        previous = "/";
      }
      i += 1;
      continue;
    }
    /* mode === "code" */
    if (char === "/" && next === "/") {
      blank(i);
      blank(i + 1);
      i += 2;
      mode = "line";
      continue;
    }
    if (char === "/" && next === "*") {
      blank(i);
      blank(i + 1);
      i += 2;
      mode = "block";
      continue;
    }
    if (char === "'") {
      blank(i);
      i += 1;
      mode = "single";
      continue;
    }
    if (char === '"') {
      blank(i);
      i += 1;
      mode = "double";
      continue;
    }
    if (char === "`") {
      blank(i);
      i += 1;
      mode = "template";
      continue;
    }
    /*
     * A regex literal is not code and may hold a brace: `/^\s*{/`. It starts
     * where a value may start, and not after an identifier, a number, `)` or
     * `]`, where `/` means division.
     */
    if (char === "/" && (previous === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(previous))) {
      blank(i);
      i += 1;
      mode = "regex";
      continue;
    }
    if (templateDepth > 0) {
      if (char === "{") templateDepth += 1;
      if (char === "}") {
        templateDepth -= 1;
        if (templateDepth === 0) {
          out[i] = char;
          mode = "template";
          i += 1;
          continue;
        }
      }
    }
    out[i] = char;
    if (!/\s/.test(char)) previous = char;
    i += 1;
  }
  return out.join("");
}

/** Comments and string contents blanked: a brace in either is not code. */
function stripForDeclarationScan(content: string): string {
  return scanCode(content);
}

/**
 * The objective, with line numbers that name OTHER files taken out.
 *
 * PART 12, MEASURED: the objective named `tests/h1-10-mutation.test.ts:152`,
 * and both the anchored window and the declaration window inside
 * `src/core/engineering/InternalEngineeringWorkflow.ts` centred on ITS line
 * 152 — a line of a different file, 3,000 lines away from the guard she had to
 * change. A number is an anchor only in the file it names.
 */
export function focusForFile(objective: string, path: string): string {
  return objective.replace(/\b([A-Za-z0-9_./@-]+\.tsx?):(\d{1,6})\b/g, (whole, file: string) => {
    const same = file === path || path.endsWith(`/${file}`) || file.endsWith(`/${path}`);
    return same ? whole : ` ${file} `;
  });
}

/**
 * The whole of every declaration the objective names, with real line numbers.
 *
 * Only names that are declared at the top level of this file count, so a word
 * the objective uses in prose cannot pull in an unrelated block.
 */
export function namedDeclarationBlocks(
  path: string,
  content: string,
  objective: string,
  budget = 30_000,
): string {
  const words = new Set(objective.match(/[A-Za-z_$][\w$]{3,}/g) ?? []);
  if (words.size === 0) return "";
  const blocks = declaredBlocks(content).filter((block) => words.has(block.name));
  if (blocks.length === 0) return "";
  const lines = content.split("\n");
  let used = 0;
  const parts: string[] = [];
  for (const block of blocks) {
    /*
     * A LONG DECLARATION IS NAMED, NOT PASTED.
     *
     * PART 12, MEASURED: `applyGeneratedEdits` runs from line 808 to 1077, and
     * every implementation ask sent all 270 lines. Her answers restated the
     * function and were cut off, and the one that was reviewed offered a
     * 258-line range. The change is about ten lines, so she gets about forty:
     * the part of the declaration the objective's words land on, numbered with
     * the file's real lines, with the declaration's full range stated above it.
     */
    if (block.to - block.from + 1 > MAX_EDIT_LINES) {
      /*
       * THE ANCHOR IS THE LINE THAT SHARES THE MOST OF THE OBJECTIVE'S OWN
       * WORDS, not the median hit: the refusal she must answer quotes its own
       * words back ("already read exactly as the replacement"), and that line
       * scores highest by construction.
       */
      /*
       * THE ANCHOR IS THE LINE THAT SHARES THE LONGEST RUN OF WORDS WITH THE
       * OBJECTIVE.
       *
       * Measured in part 12 twice: a plain count of shared words, then the same
       * count weighted by rarity, both sent her to the "outside this file"
       * refusal — "lineFrom" and "lines" are in every other line of the guard.
       * A refusal quotes its own words back ("already read exactly as the
       * replacement"), and that is six words in a row that no other line has.
       * Longest run is deterministic: no tie-break by frequency, no guess.
       */
      const blockLines = block.to - block.from + 1;
      const objectiveRun = ` ${(objective.toLowerCase().match(/[a-z]{3,}/g) ?? []).join(" ")} `;
      let best = 0;
      let bestRun = 0;
      for (let index = 0; index < blockLines; index += 1) {
        const words = (lines[block.from - 1 + index] ?? "").toLowerCase().match(/[a-z]{3,}/g) ?? [];
        for (let start = 0; start < words.length; start += 1) {
          let run = 0;
          while (
            start + run < words.length &&
            objectiveRun.includes(` ${words.slice(start, start + run + 1).join(" ")} `)
          ) {
            run += 1;
          }
          if (run > bestRun) {
            bestRun = run;
            best = index;
          }
        }
      }
      const span = Math.min(MAX_EDIT_LINES, blockLines);
      const half = Math.floor(span / 2);
      const first = Math.max(0, Math.min(blockLines - span, best - half));
      const shownFrom = block.from + first;
      const shownTo = Math.min(block.to, shownFrom + span - 1);
      const shown = lines
        .slice(shownFrom - 1, shownTo)
        .map((text, index) => `${shownFrom + index}| ${text}`)
        .join("\n");
      /*
       * THE WINDOW IS THE CODE AND NOTHING ELSE (PART 14).
       *
       * The file's total line count and the declaration's full range were in the
       * header; both are gone. What stays is the one line she must act on: the
       * real numbers of the lines below, and the instruction to name them.
       */
      const part = `\n--- ${path} lines ${shownFrom}-${shownTo}: the part of \`${block.name}\` that the objective is about. Name lines inside this range. ---\n${shown}\n--- end ---`;
      if (parts.length > 0 && used + part.length > budget) break;
      used += part.length;
      parts.push(part);
      continue;
    }
    const body = lines
      .slice(block.from - 1, block.to)
      .map((text, index) => `${block.from + index}| ${text}`)
      .join("\n");
    /* The first named declaration is always sent whole: a window that drops
       the function she must change is the defect this exists to fix. */
    if (parts.length > 0 && used + body.length > budget) break;
    used += body.length;
    parts.push(
      `\n--- ${path} lines ${block.from}-${block.to}: the WHOLE declaration \`${block.name}\` (by name, not a window) ---\n${body}\n--- end of \`${block.name}\` ---`,
    );
  }
  return parts.join("\n");
}

/**
 * True when a long range is exactly one top-level declaration — with its own
 * comment lines and blank lines around it, which belong to the declaration.
 * Two declarations, or a partial one, make it false.
 */
export function coversOnlyOneDeclaration(content: string, lineFrom: number, lineTo: number): boolean {
  const lines = content.split("\n");
  const inside = declaredBlocks(content).filter((block) => block.from >= lineFrom && block.to <= lineTo);
  if (inside.length !== 1) return false;
  const [block] = inside;
  for (let line = lineFrom; line <= lineTo; line += 1) {
    if (line >= block.from && line <= block.to) continue;
    const text = lines[line - 1] ?? "";
    if (/^\s*(\/\/|\/\*|\*|\*\/)/.test(text) || text.trim().length === 0) continue;
    return false;
  }
  return true;
}

/**
 * The failing test's own words: the import it uses, the function it calls, the
 * module that function lives in, and the assertion that fails.
 */
export function failingTestDigest(path: string, content: string, objective: string): string {
  const lines = content.split("\n");
  const imports: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (!/^\s*import\b/.test(lines[index])) continue;
    /* An import may span several lines: keep it whole, as one entry. */
    const start = index;
    while (index < lines.length && !/;\s*$/.test(lines[index])) index += 1;
    imports.push(
      lines
        .slice(start, index + 1)
        .map((line) => line.trim())
        .join(" "),
    );
    if (imports.length >= 8) break;
  }
  const match = objective.match(/([A-Za-z_$][\w$]*) from ([A-Za-z0-9_./-]+\.tsx?)/) ?? null;
  const called =
    match !== null
      ? { name: match[1], module: match[2] }
      : (() => {
          const named = objective.match(/\b([a-z][A-Za-z0-9_$]{4,})\b/);
          return named ? { name: named[1], module: "(named in the objective)" } : null;
        })();
  /* Centre on the line the objective names, else on the first assertion. */
  /*
   * Both shapes are read: "line 152" and `tests/h1-10-mutation.test.ts:152`.
   * PART 12: the objective named the second shape, this read only the first, and
   * the assertion shown was line 57 — the first assertion in the file, from a
   * different test.
   */
  const namedLine = Number(
    objective.match(/line\s+(\d{1,6})/)?.[1] ?? objective.match(/\.tsx?:(\d{1,6})/)?.[1] ?? 0,
  );
  const assertionIndex =
    namedLine > 0 && namedLine <= lines.length
      ? Math.max(0, namedLine - 1)
      : lines.findIndex((line) => /assert\.(equal|deepEqual|strictEqual|match)/.test(line));
  const assertion =
    assertionIndex >= 0
      ? lines.slice(Math.max(0, assertionIndex - 2), Math.min(lines.length, assertionIndex + 3))
          .map((text, index) => `${Math.max(1, assertionIndex - 2) + index}| ${text}`)
          .join("\n")
      : "(no assertion line found)";
  return [
    "==========================================================",
    `THE FAILING TEST: ${path}`,
    called
      ? `It calls \`${called.name}\`, which lives in ${called.module}. THAT is the file to change; files under plugins/ or other modules are not.`
      : "Read the import lines below to see which module the test calls; that module is the file to change.",
    "Its imports:",
    ...imports.map((line) => `  ${line.trim()}`),
    "The assertion that fails (real line numbers):",
    assertion,
    "==========================================================",
    "",
  ].join("\n");
}

export function budgetedWindows(
  paths: readonly string[],
  files: Readonly<Record<string, string>>,
  objective: string,
  budget: number,
  /**
   * Send the whole top-level declaration the objective names.
   *
   * H1.21H part 11 measured the cost of always sending it: shown all 270 lines
   * of `applyGeneratedEdits`, she answered with all 270 lines back, and the
   * reply was cut off at 6,000 tokens twice in a row with no complete edit. A
   * repair that names the failing test needs the code AROUND the anchor, not a
   * copy of the whole function to hand back, so the caller can switch it off.
   */
  includeWhole = true,
  /**
   * Whether the lane can afford a whole-file ask (part 16).
   *
   * A whole 288-line file plus hidden reasoning exceeded the 6,000-token answer,
   * so when the lane cannot afford the full ask this is false and the objective-{
   * relevant window is sent instead of the whole file. Even when it is true, a
   * file longer than its share of the prompt is windowed, never sent whole.
   */
  wholeFileAllowed = true,
): string[] {
  if (paths.length === 0) return [];
  const share = Math.max(2_000, Math.floor(budget / paths.length));
  /*
   * NAME THE FAILING TEST AND THE FILE IT CALLS, AT THE TOP OF THE WINDOW.
   *
   * H1.21H part 8: the objective named a test, and nothing in the window said
   * which module that test imports, so she edited ProjectEdit.ts — a different
   * file — and broke it. The digest below puts the test's own words first: the
   * import line, the function, the module, and the failing assertion.
   */
  const testPath = Object.keys(files).find(
    (candidate) => /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/.test(candidate) && objective.includes(candidate),
  );
  const digest = testPath ? failingTestDigest(testPath, files[testPath], objective) : "";
  let digestAttached = false;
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
      /* A line number only anchors the file it names (see focusForFile). */
      const focus = focusForFile(objective, path);
      const view = numberedWindow(content, focus, fitLines);
      const header = `\n=== ${path} (${view.totalLines} lines; showing ${view.from}-${view.to}) ===`;
      /* A long file also sends the whole declaration the objective names. */
      const whole =
        includeWhole && (view.totalLines > 200 || view.to - view.from + 1 < view.totalLines)
          ? namedDeclarationBlocks(path, content, focus)
          : "";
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
      const lead = digestAttached ? "" : digest;
      digestAttached = true;
      /*
       * WHEN THE DECLARATION IS SENT, IT IS THE WHOLE WINDOW.
       *
       * PART 13, MEASURED: the window was 14,029 characters and contained the
       * 60-line guard, a 30-line head of the file AND a 150-line region from
       * the middle of it that had nothing to do with the objective. A window is
       * only small if what is not the objective's subject is left out: the
       * declaration's region, the file's header line and the failing test's
       * assertion stay, and the anchored region goes.
       */
      if (whole) return `${lead}${whole}`;
      /*
       * NO LINE NAMED, SMALL FILE: SEND ALL OF IT (PART 15).
       *
       * Measured today: the goal names no file and no line, so the focus was
       * empty and a 200-line file was shown as lines 83-165 — the wrong 80
       * lines. She answered, correctly, that `normalizePath` was "not present in
       * the visible window", and the run ended with no edit while the function
       * sat at line 57 of a file already in her hand. The threshold was 220
       * lines, and that file is 288 — so the second run said the same thing with
       * the file in hand. A few hundred lines with no anchor is sent whole, and
       * then nothing is guessed about which part of it matters.
       */
      const namesALine = /\b(?:line|lines)\s+\d+/i.test(objective);
      if (includeWhole && wholeFileAllowed && !namesALine && view.totalLines <= 320 && content.length <= share) {
        return (
          `${lead}\n=== ${path} (${view.totalLines} lines, all of them: the objective names no line in this file) ===\n` +
          allLines.map((text, index) => `${index + 1}| ${text}`).join("\n")
        );
      }
      if (view.text.length <= share) return `${lead}${header}${headBlock}\n${view.text}${whole}`;
      // A pathological line length can still overflow. Keep the MIDDLE — the
      // anchor — and say how much is missing at each end.
      const overflow = view.text.length - share;
      const head = Math.floor(overflow / 2);
      return (
        `${header}\n... ${head} character(s) omitted from the start of this window ...\n` +
        `${view.text.slice(head, head + share - 200)}\n... the rest of this window was omitted to fit the provider's context ...${whole}`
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
    attribution.push({ at: now(), ...entry });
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
   * How long a lane's refusal says to wait, in seconds, or null when the
   * refusal is not about room.
   */
  const secondsToWaitOut = (error: string): number | null => {
    if (!/429|quota|rate limit|free-models-per-day|TPD/i.test(error)) return null;
    const again = error.match(/try again in\s+(?:(\d+)m)?([\d.]+)s/i);
    if (again) return Number(again[1] ?? 0) * 60 + Number(again[2]);
    const reset = error.match(/reset[^0-9]{0,20}(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/i);
    if (reset) return Math.max(1, Math.round((Date.parse(reset[1]) - now()) / 1_000));
    return 60;
  };

  /**
   * One lane's use, handed to the caller's ledger. Never stops a run.
   *
   * PART 18: a routed reply carries every rung it tried. Each attempt is
   * recorded (provider, model, tokens spent, max tokens, finish reason) so an
   * empty choice with finish_reason length becomes a real lane refusal in the
   * ledger instead of disappearing into an `unknown:default` failure.
   */
  const noteLane = (purpose: string, request: { maxTokens?: number }, reply: ReasonResult): void => {
    if (!deps.lane) return;
    type LaneAttempt = {
      provider?: string;
      label?: string;
      backend?: string;
      model?: string;
      ok?: boolean;
      durationMs?: number;
      error?: string;
      finishReason?: string;
      usage?: { promptTokens: number | null; completionTokens: number | null };
    };
    const attempts = (reply as ReasonResult & { attempts?: LaneAttempt[] }).attempts;
    const rows: LaneAttempt[] = attempts && attempts.length > 0 ? attempts : [reply as LaneAttempt];
    for (const row of rows) {
      try {
        /* Router attempts carry `label` (Groq / OpenRouter); the ledger keys on provider. */
        const provider =
          row.provider ||
          (row.label === "Groq"
            ? "Groq"
            : row.label === "OpenRouter"
              ? "OpenRouter"
              : row.backend === "groq"
                ? "Groq"
                : row.backend === "openrouter"
                  ? "OpenRouter"
                  : row.label || "unknown");
        const ok = row.ok === true;
        const rungMax =
          /^groq$/i.test(provider)
            ? rungAllowances?.groq?.maxTokens
            : /openrouter/i.test(provider)
              ? rungAllowances?.openrouter?.maxTokens
              : null;
        deps.lane({
          provider,
          day: new Date(now()).toISOString().slice(0, 10),
          at: new Date(now()).toISOString(),
          ok,
          maxTokens:
            typeof rungMax === "number"
              ? rungMax
              : typeof request.maxTokens === "number"
                ? request.maxTokens
                : null,
          tokens: row.usage?.completionTokens ?? null,
          model: row.model || null,
          detail: ok
            ? `${purpose}: answered in ${row.durationMs ?? 0}ms`
            : `${purpose}: ${row.error ?? "failed"}`,
        });
      } catch {
        /* A ledger fault is not a reason to lose her change. */
      }
    }
  };

  /* The chosen lane's output cap, set below once the ledger is read. */
  let laneCap: number | null = null;
  /* Each cloud rung's own model and token cap (part 18). */
  let rungAllowances:
    | Partial<Record<"groq" | "openrouter", { model?: string | null; maxTokens?: number | null }>>
    | undefined;

  const ask = async (
    purpose: ModelReplyRecord["purpose"],
    request: Parameters<ReasonFn>[0],
  ): Promise<ReasonResult> => {
    // The guard above already refused a run without reasoning; keeping the
    // check here lets the type narrow without an assertion.
    if (!reason) return { ok: false, text: "", provider: "none", model: "none", durationMs: 0, error: "no reasoner" };
    /* Per-rung model and token caps: a fallback rung gets its own (part 18). */
    const routed: Parameters<ReasonFn>[0] = { ...request };
    if (rungAllowances) {
      routed.rungs = rungAllowances;
    } else if (laneModel) {
      routed.model = laneModel;
    }
    /* The chosen lane's affordance caps the ask when no rung map is set (part 16). */
    if (!rungAllowances && laneCap !== null && typeof routed.maxTokens === "number") {
      routed.maxTokens = Math.min(routed.maxTokens, laneCap);
    }
    let reply = await reason(routed);
    noteLane(purpose, routed, reply);
    /*
     * ONE LANE REFUSAL IS NOT THE END OF A TURN.
     *
     * PART 13: Groq's day ran out mid-run and the run failed with "every
     * reasoning rung failed" while the other lane had room, and the refusal had
     * already said when it would open. A refusal about room is waited out ONCE
     * (at most two minutes, so the turn keeps its shape) and the SAME ask is made
     * again; the wait and both outcomes are recorded. Nothing is disabled: the
     * ledger carries the numbers and the refusal carries the reset.
     */
    if (!reply.ok) {
      const waitFor = secondsToWaitOut(reply.error ?? "");
      if (waitFor !== null) {
        const seconds = Math.max(1, Math.min(waitFor, 120));
        record({
          actor: "lelu-reasoning",
          action: "reasoning.waited",
          detail:
            `The ${purpose} ask found no lane with room (${(reply.error ?? "").slice(0, 160)}); ` +
            `waiting ${seconds}s (the lane asked for ${Math.ceil(waitFor)}s) and asking the same thing once more.`,
        });
        await new Promise((done) => setTimeout(done, seconds * 1_000));
        reply = await reason(routed);
        noteLane(purpose, routed, reply);
        record({
          actor: "lelu-reasoning",
          action: reply.ok ? "reasoning.retried" : "reasoning.failed",
          detail: reply.ok
            ? `The same ask answered after a ${seconds}s wait: ${reply.text.length} characters from ${reply.provider}.`
            : `Still no room after a ${seconds}s wait: ${(reply.error ?? "").slice(0, 180)}`,
          provider: reply.provider,
          model: reply.model,
          durationMs: reply.durationMs,
        });
      }
    }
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
    ...(deps.trigger ? { trigger: deps.trigger } : {}),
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
  if (deps.trigger) {
    const startedAtIso = new Date(deps.trigger.at).toISOString();
    record({
      actor: "lelu-tool-execution",
      action: "cycle.started",
      detail:
        deps.trigger.kind === "auto-after-commit"
          ? `Trigger: the loop started this cycle by itself after commit ${deps.trigger.previousCommit ?? "unknown"} ` +
            `of run ${deps.trigger.previousRunId ?? "unknown"}; started at ${startedAtIso}; ` +
            `the task field was empty and no button was pressed.`
          : `Trigger: ${deps.trigger.kind} at ${startedAtIso}; pressed=${deps.trigger.pressed === true}.`,
    });
  }

  /*
   * WHICH MODEL, DECIDED BEFORE ANYTHING IS SPENT (PART 15).
   *
   * Part 14's own task ran on Groq's `qwen/qwen3.8-27b` because the owner set
   * `GROQ_MODEL` by hand, while the ledger knew `openai/gpt-oss-120b` was at
   * 196,537 of 200,000. The choice belongs to the loop: it reads the day, takes
   * the model with room, and records the reason and the room in the run.
   *
   * Only the provider the choice names gets the model pin: the chain tries Groq
   * first, so pinning an OpenRouter model onto a Groq ask would refuse. When the
   * choice is not Groq the model is left to the provider's default.
   */
  const laneDay = refreshExpiredLimits(deps.laneDay?.() ?? emptyLaneDay(new Date(now()).toISOString().slice(0, 10)), now());
  const laneChoice = chooseLane(laneDay, LANE_CANDIDATES, now());
  if (!laneChoice.ok) {
    record({ actor: "lelu-reasoning", action: "lane.refused", detail: laneChoice.reason });
    return result({
      status: "blocked",
      summary:
        laneChoice.waitSeconds > 0
          ? `No reasoning lane has room. The first one frees in ${laneChoice.waitSeconds}s. ${laneChoice.reason}`
          : `No reasoning lane has room. ${laneChoice.reason}`,
      error:
        laneChoice.waitSeconds > 0
          ? `no lane with room: the first one frees in ${laneChoice.waitSeconds}s`
          : "no lane with room",
    });
  }
  const laneModel = laneChoice.provider === "Groq" ? laneChoice.model : null;
  /*
   * THE ASK AND THE WINDOW ARE SIZED TO WHAT THIS LANE CAN AFFORD (PART 16).
   *
   * Part 15 asked for a fixed 6,000 output tokens on every lane: Groq qwen
   * spent all of it on hidden reasoning (empty choice, finish_reason length)
   * and OpenRouter answered 402 "can only afford 848". The ledger and the
   * lane's own refusal numbers now size both the max_tokens and the file
   * characters, and a smaller affordance turns off the whole-file ask.
   */
  const laneAllotment: LaneBudget = laneBudget(laneDay, laneChoice.provider, laneChoice.model, {
    outputTokens: IMPLEMENTATION_OUTPUT_TOKENS,
    promptChars: Math.max(2_500, IMPLEMENTATION_CONTEXT_CHARS),
  });
  laneCap = laneAllotment.outputTokens;
  record({
    actor: "lelu-reasoning",
    action: "lane.chosen",
    detail: `${laneChoice.reason} Chosen for this run.`,
    provider: laneChoice.provider,
    model: laneChoice.model,
  });
  record({
    actor: "lelu-reasoning",
    action: "lane.budget",
    detail: `${laneChoice.provider} ${laneChoice.model}: ${laneAllotment.reason}; whole-file ask ${laneAllotment.wholeFile ? "allowed" : "not allowed"}.`,
    provider: laneChoice.provider,
    model: laneChoice.model,
  });
  /*
   * EVERY RUNG HAS ITS OWN MODEL AND TOKEN CAP (PART 18).
   *
   * Before this, one pin (the chosen lane's model) and one cap (the chosen
   * lane's affordable tokens) went to every rung. A Groq qwen empty choice fell
   * through to OpenRouter still asking for qwen/qwen3.8-27b with 6,000 tokens,
   * and OpenRouter answered 402 "can only afford 397". Each rung now gets its
   * own model and its own capped ask from the ledger.
   */
  const candidatesFor = (provider: "Groq" | "OpenRouter") =>
    LANE_CANDIDATES.filter((candidate) => candidate.provider === provider);
  const allowanceFor = (provider: "Groq" | "OpenRouter", candidates: ReadonlyArray<{ provider: string; model: string }>) => {
    if (laneChoice.provider === provider) {
      return { model: laneChoice.model, maxTokens: laneAllotment.outputTokens };
    }
    const choice = chooseLane(laneDay, candidates, now());
    const model = choice.ok ? choice.model : (candidates[0]?.model ?? null);
    if (!model) return undefined;
    const budget = laneBudget(laneDay, provider, model, {
      outputTokens: IMPLEMENTATION_OUTPUT_TOKENS,
      promptChars: Math.max(2_500, IMPLEMENTATION_CONTEXT_CHARS),
    });
    return { model, maxTokens: budget.outputTokens };
  };
  const groqAllowance = allowanceFor("Groq", candidatesFor("Groq"));
  let openRouterAllowance = allowanceFor("OpenRouter", candidatesFor("OpenRouter"));
  /*
   * OpenRouter's 402 is an account-wide credit statement ("can only afford
   * 397"), so any measured affordable amount on an OpenRouter lane also caps
   * the OpenRouter rung, whichever model that rung asks for.
   */
  const openRouterAffordable = Object.entries(laneDay.lanes)
    .filter(
      ([key, lane]) =>
        (key.startsWith("OpenRouter:") || (key.startsWith("unknown:") && lane.affordableTokens != null)) &&
        typeof lane.affordableTokens === "number",
    )
    .map(([, lane]) => lane.affordableTokens as number);
  if (openRouterAllowance && openRouterAffordable.length > 0) {
    const minAffordable = Math.min(...openRouterAffordable);
    openRouterAllowance = {
      ...openRouterAllowance,
      maxTokens: Math.max(16, Math.min(openRouterAllowance.maxTokens ?? minAffordable, minAffordable)),
    };
  }
  rungAllowances = {
    ...(groqAllowance ? { groq: groqAllowance } : {}),
    ...(openRouterAllowance ? { openrouter: openRouterAllowance } : {}),
  };
  record({
    actor: "lelu-reasoning",
    action: "lane.rungs",
    detail:
      `Every rung is clamped to its own affordable tokens: ` +
      `Groq ${groqAllowance?.model ?? "(none)"} at most ${groqAllowance?.maxTokens ?? "?"} token(s); ` +
      `OpenRouter ${openRouterAllowance?.model ?? "(none)"} at most ${openRouterAllowance?.maxTokens ?? "?"} token(s).`,
  });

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

    /*
     * THE TEST THE OBJECTIVE NAMES NAMES THE FILE TO CHANGE.
     *
     * PART 12, MEASURED: the objective named `tests/h1-10-mutation.test.ts`. The
     * ranker scores paths by the objective's own words, so it offered
     * `src/app/scene/genesis/chat/thread/ThreadStage.tsx` — the test's FIXTURE
     * path, a different real file — and she read that. Her edit named
     * `src/core/engineering/InternalEngineeringWorkflow.ts`, the module the test
     * imports, and was refused as "not inspected". The imports of the named test
     * are read here and put first, so the module under test is always offered.
     */
    const namedTest = tests.find((path) => trimmedObjective.includes(path));
    const testModules: string[] = [];
    if (namedTest) {
      const testSource = (await copy.read(namedTest)) ?? "";
      for (const match of testSource.matchAll(/from\s+["']([^"']+)["']/g)) {
        const resolved = resolveImportPath(namedTest, match[1]);
        if (resolved && sources.includes(resolved) && !testModules.includes(resolved)) testModules.push(resolved);
      }
      if (testModules.length > 0) {
        record({
          actor: "lelu-tool-execution",
          action: "test.module",
          detail: `${namedTest} imports ${testModules.join(", ")}; offered first as the file the change is about.`,
        });
      }
    }
    const excluded = new Set((deps.excludePaths ?? []).map((path) => normalizeProjectPath(path)));
    if (excluded.size > 0) {
      record({
        actor: "lelu-tool-execution",
        action: "cycle.rotation",
        detail:
          `The last cycle changed ${[...excluded].join(", ")}; those paths are not candidates this cycle, ` +
          `so she picks a different real defect or gap.`,
      });
    }
    /*
     * PART 21: filter and rank candidates BEFORE selection.
     *
     * A file that uses Bun, import.meta.env or a top-level process.exit cannot
     * be imported by the Node test runner, so it is never offered. The filter
     * follows local imports, so a file that imports an untestable module is
     * skipped too. Every skip is recorded with its reason.
     */
    const sourceContents = new Map<string, string>();
    for (const path of sources) sourceContents.set(path, (await copy.read(path)) ?? "");
    const untestable = new Map<string, string>();
    for (const path of sources) {
      const reason = nodeTestBlocker(sourceContents.get(path) ?? "", path);
      if (reason) untestable.set(path, reason);
    }
    for (let depth = 0; depth < 4; depth += 1) {
      let grew = false;
      for (const path of sources) {
        if (untestable.has(path)) continue;
        const content = sourceContents.get(path) ?? "";
        for (const match of content.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
          const imported = resolveImportPath(path, match[1]);
          if (imported && untestable.has(imported)) {
            untestable.set(path, `imports ${imported}, which ${untestable.get(imported)}`);
            grew = true;
            break;
          }
        }
      }
      if (!grew) break;
    }
    /* Related tests, read once: a source with a Node test in tests/ ranks first. */
    const sourcesByBase = new Map<string, string[]>();
    for (const path of sources) {
      const base = (path.split("/").pop() ?? path).replace(/\.(ts|tsx)$/, "").toLowerCase();
      if (base.length <= 2) continue;
      const list = sourcesByBase.get(base) ?? [];
      list.push(path);
      sourcesByBase.set(base, list);
    }
    const sourceTests = new Map<string, string[]>();
    const addRelatedTest = (sourcePath: string, testPath: string): void => {
      const list = sourceTests.get(sourcePath) ?? [];
      if (!list.includes(testPath)) list.push(testPath);
      sourceTests.set(sourcePath, list);
    };
    for (const testPath of tests) {
      if (untestable.has(testPath)) continue;
      const testContent = (await copy.read(testPath)) ?? "";
      if (nodeTestBlocker(testContent, testPath)) continue;
      for (const match of testContent.matchAll(/(?:from|import)\s*["']([^"']+)["']/g)) {
        const imported = resolveImportPath(testPath, match[1]);
        if (imported && sources.includes(imported)) addRelatedTest(imported, testPath);
      }
      const base = (testPath.split("/").pop() ?? testPath).replace(/\.test\.(ts|tsx)$/, "").toLowerCase();
      for (const [sourceBase, sourcePaths] of sourcesByBase) {
        if (base.includes(sourceBase)) for (const sourcePath of sourcePaths) addRelatedTest(sourcePath, testPath);
      }
    }
    const rankedPool = [
      ...testModules,
      ...rankCandidatePaths(trimmedObjective, sources, 24).filter((path) => !testModules.includes(path)),
    ].filter((path) => !excluded.has(path));
    const skippedCandidates: Array<{ path: string; reason: string }> = [];
    const usableCandidates: string[] = [];
    for (const path of rankedPool) {
      const reason = untestable.get(path);
      if (reason) {
        if (!skippedCandidates.some((entry) => entry.path === path)) skippedCandidates.push({ path, reason });
        continue;
      }
      if (!usableCandidates.includes(path)) usableCandidates.push(path);
    }
    if (skippedCandidates.length > 0) {
      record({
        actor: "lelu-tool-execution",
        action: "candidate.filtered",
        detail:
          `${skippedCandidates.length} candidate file(s) skipped because they cannot be tested under plain Node: ` +
          skippedCandidates
            .slice(0, 10)
            .map((entry) => `${entry.path} (${entry.reason})`)
            .join("; ") +
          ".",
      });
    }
    const candidateMeta = usableCandidates.map((path, index) => ({
      path,
      index,
      lines: (sourceContents.get(path) ?? "").split("\n").length,
      related: sourceTests.get(path) ?? [],
    }));
    const rankedCandidates = [...candidateMeta]
      .sort(
        (a, b) =>
          Number(b.related.length > 0) - Number(a.related.length > 0) ||
          Number(b.lines <= 90) - Number(a.lines <= 90) ||
          a.lines - b.lines ||
          a.index - b.index,
      )
      .slice(0, 8);
    const candidates = rankedCandidates.map((entry) => entry.path);
    const offeredTests = tests.filter((path) => !excluded.has(path));
    /*
     * A REASONING MODEL MUST BE TOLD TO REASON LESS, AND GIVEN ROOM FOR WHAT
     * IT DOES REASON. PART 12: this ask had neither, so on OpenRouter the
     * reasoning consumed the fixed 2,400-token budget and the choice held only
     * whitespace with `finish_reason: length`. The retry below adds 3,000 to the
     * budget for the SAME ask and records both answers.
     */
    /* PART 21: show why each candidate ranks where it does (test first, then shortest). */
    const candidateSizes: string[] = [];
    const candidatePeeks: string[] = [];
    for (const entry of rankedCandidates) {
      const content = sourceContents.get(entry.path) ?? "";
      const why = `${entry.related.length > 0 ? `has test ${entry.related.slice(0, 2).join(", ")}` : "no related test"}, ${entry.lines} lines${entry.lines <= 90 ? " (short)" : " (large)"}`;
      candidateSizes.push(`${entry.path}: ranked ${entry.index + 1} — ${why}`);
      const codeLines = content
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("//") && !line.startsWith("*") && !line.startsWith("/*") && !line.startsWith("import "));
      candidatePeeks.push(`${entry.path}: ${codeLines.slice(0, 6).join(" / ").slice(0, 240)}`);
    }
    const askSelection = (): ReturnType<typeof ask> => {
      const promptText = [
        "OBJECTIVE",
        trimmedObjective,
        "",
        `CANDIDATE SOURCE FILES (${candidates.length} of ${sources.length}; only these are real):`,
        candidates.join("\n"),
        "",
        "FILE SIZES (the next step shows only about 55 lines of the chosen file):",
        candidateSizes.join("\n"),
        "FIRST CODE LINES (the start of each file):",
        candidatePeeks.join("\n"),
        "Every candidate can be imported and tested under plain Node. Candidates with an existing test in tests/ come first, then the shortest files.",
        "Prefer a file with a related test and a real defect you can see; name that existing test in `tests`.",
        "Do not call a correct line a defect; if nothing in the peek looks wrong, pick another candidate.",
        "",
        `Test files (${Math.min(offeredTests.length, 6)} shown):`,
        offeredTests.slice(0, 6).join("\n") || "(none)",
        "",
        ...(excluded.size > 0
          ? [
              `FILES CHANGED IN THE LAST CYCLE (not candidates this cycle; choose a different real defect or gap):`,
              [...excluded].join("\n"),
              "",
            ]
          : []),
        ...(testModules.length > 0
          ? [
              `THE TEST THE OBJECTIVE NAMES (${namedTest}) IMPORTS THESE REAL MODULES. The file to change is one of them:`,
              testModules.join("\n"),
              "",
            ]
          : []),
        "Only paths in this listing are real. If the objective names a file, find its EXACT path here " +
          "and copy it character for character: do not add or remove a directory prefix.",
        "A path that is not listed is treated as a request to CREATE a file, and is only accepted when " +
          "its parent directory already exists in this repository.",
        "",
        "Pick ONE file from the list above. Reply with ONLY this JSON object, no prose and no code fences:",
        '{"files":["src/..."],"issue":"the defect in one sentence","plan":"the smallest fix in one sentence","tests":["tests/..."]}',
        "Keep issue and plan under 35 words each. A valid reply has one real path from the list above.",
      ].join("\n");
      return ask("selection", {
        system: SELECTION_SYSTEM,
        /* PART 19: the ask fits 3000 tokens; the retry adds room only if empty. */
        maxTokens: ASK_FIT_TOKENS,
        timeoutMs: 600_000,
        temperature: 0,
        reasoningEffort: "low" as const,
        prompt: promptText,
      });
    };
    let selection = await askSelection();
    if (!selection.ok && /empty choice|no usable|finish_reason length|length/i.test(selection.error ?? "")) {
      record({
        actor: "lelu-reasoning",
        action: "reasoning.narrowed",
        detail: `The analysis reply was empty (${(selection.error ?? "").slice(0, 180)}) with the 3000-token ask; retrying the same small ask once.`,
      });
      selection = await askSelection();
      record({
        actor: "lelu-reasoning",
        action: selection.ok ? "objective.analysed" : "reasoning.failed",
        detail: selection.ok
          ? `The same analysis ask with a bigger budget returned text (${selection.text.length} characters).`
          : `The bigger budget still returned nothing: ${(selection.error ?? "").slice(0, 180)}`,
        provider: selection.provider,
        model: selection.model,
        durationMs: selection.durationMs,
      });
    }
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
    const filesInspected = Object.keys(originals);
    record({ actor: "lelu-tool-execution", action: "source.read", detail: `Read ${filesInspected.join(", ")} from the isolated copy.` });

    const issue = typeof picked.issue === "string" ? picked.issue : "";
    const analysisPlan = typeof picked.plan === "string" ? picked.plan : "";
    /**
     * THE WINDOW SEES HER OWN STATEMENT, NOT ONLY THE GOAL (PART 16).
     *
     * A generic goal names no line and no function, so the window anchored on
     * the median word hit and gave a blind slice (lines 83-165 of SandboxFS.ts
     * when she had named `normalizePath`). Her issue and plan are her words
     * about the same defect: the window uses them to find the declaration the
     * work is about. Nothing is added by hand.
     */
    const windowObjective = [trimmedObjective, issue, analysisPlan]
      .filter((part) => part.trim().length > 0)
      .join("\n\n");
    /*
     * THE FILE THAT DECLARES THE NAME HER STATEMENT USES IS READ (PART 16).
     *
     * The selection step can pick a neighbouring file; her own issue and plan
     * then name the function and the file the defect is really in. A named
     * function is the code search the objective implies, so the sources are
     * searched for its declaration and the file that holds it is read (up to
     * the run's file limit), so the code the objective names is never left out
     * of the window.
     */
    if (filesInspected.length < maxFiles) {
      const foundNames = new Set<string>();
      const foundFiles: string[] = [];
      for (const path of sources) {
        if (filesInspected.includes(path)) continue;
        const text = await workingCopy.read(path);
        if (text === null) continue;
        const hits = declarationSources(windowObjective, { [path]: text });
        if (hits.length === 0) continue;
        for (const hit of hits) foundNames.add(hit.name);
        if (!foundFiles.includes(path)) foundFiles.push(path);
      }
      const wantedDecl = foundFiles.slice(0, Math.max(0, maxFiles - filesInspected.length));
      for (const path of wantedDecl) {
        const text = await workingCopy.read(path);
        if (text === null) continue;
        originals[path] = text;
        filesInspected.push(path);
      }
      if (wantedDecl.length > 0) {
        record({
          actor: "lelu-tool-execution",
          action: "source.searched",
          detail:
            `Her own statement names ${[...foundNames].slice(0, 6).join(", ") || "a declaration"}; ` +
            `the code search found it in ${wantedDecl.join(", ")}; read that file into the window.`,
        });
      }
    }
    const candidateTests = stringList(picked.tests).filter((path) => TEST_FILE_PATTERN.test(path));

    /**
     * THE TEST THE OBJECTIVE NAMES IS READ, AND SHOWN, BUT NOT EDITABLE.
     *
     * Measured in part 11: the objective named `tests/h1-10-mutation.test.ts`
     * line 152, the change was in the module that test imports, and the run
     * still EXCLUDED that test ("does not reference any changed module") —
     * because only the inspected source files had content, so the test's own
     * import line was never read. The same gap kept the test's real lines out
     * of her window. Here they are read for display and for the relatedness
     * check; they are NOT added to `originals`, so an edit that targets a test
     * file is still refused as "was not inspected".
     */
    const objectiveTests: Record<string, string> = {};
    for (const match of trimmedObjective.matchAll(/tests\/[A-Za-z0-9_.-]+\.test\.tsx?/g)) {
      const path = match[0];
      if (objectiveTests[path] !== undefined) continue;
      const content = await copy.read(path);
      if (content !== null) objectiveTests[path] = content;
      /*
       * A TEST THE OBJECTIVE ASKS TO CHANGE IS EDITABLE — NOT ONE IT ASKS TO
       * PASS.
       *
       * PART 12: "In tests/OpenCodeBackend.test.ts line 8, `init?: any` should
       * be typed with the platform's `RequestInit`. Change only that
       * declaration." names the test's OWN line. Refusing it as "was not
       * inspected" makes that objective impossible. An objective that says the
       * test FAILS is a different thing — it asks for a passing test, and a test
       * that can be edited to pass proves nothing — so only the first shape is
       * added to the editable files, and `weakensTest` refuses a weaker test in
       * either case.
       */
      const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const describesItAsFailing =
        new RegExp(`${escaped}.{0,80}\\b(?:fail|fails|failing|red)\\b`, "i").test(trimmedObjective) ||
        /\b(?:fail|fails|failing)\b.{0,80}tests\//i.test(trimmedObjective);
      if (content !== null && !describesItAsFailing && !(path in originals)) {
        originals[path] = content;
        record({
          actor: "lelu-tool-execution",
          action: "test.editable",
          detail: `${path} is named as the thing to change, not as a failing test, so it can be edited; a weaker version of it is still refused.`,
        });
      }
    }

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
    const askImplementation = (paths: readonly string[], budget: number): ReturnType<typeof ask> =>
      ask("implementation", {
      system: IMPLEMENTATION_SYSTEM,
      // H1.11: a 4,096-token generation on four CPU cores did not finish inside
      // the 180 s local deadline. The call was aborted, the reply was empty, and
      // the run reported "no files" — a timeout dressed as an empty edit set.
      // A bounded edit set is what this step is for; the deadline is sized for
      // the hardware and the remainder is left to the revision loop.
      maxTokens: Math.min(IMPLEMENTATION_OUTPUT_TOKENS, ASK_FIT_TOKENS),
      timeoutMs: 600_000,
      temperature: 0,
      /*
       * H1.21H part 11: MEASURED TODAY. gpt-oss-120b reasons before it answers,
       * and Groq charges that hidden reasoning to `max_tokens`. A 6,000-token
       * implementation reply came back `finish_reason: length` after rewriting
       * the function from its start and never reaching the edit object. A
       * 1,200-token repair call came back with an EMPTY choice for the same
       * reason: the reasoning ate the whole budget before any content. Asking
       * for less reasoning is the fix that asks for less, not a bigger budget.
       */
      reasoningEffort: "low" as const,
      prompt: [
        "OBJECTIVE",
        trimmedObjective,
        "",
        "YOUR ANALYSIS",
        issue || "(none recorded)",
        "",
        "YOUR PLAN",
        analysisPlan || "(none recorded)",
        "",
        "Reply with ONLY ONE JSON object, no prose and no code fences, in this exact shape:",
        '{"plan":"one sentence","edits":[{"path":"src/...","lineFrom":12,"lineTo":14,"replaceLines":"..."}],"tests":["tests/..."]}',
        "Use ONE edit; replaceLines at most 12 lines; add or extend a node:test test under tests/.",
        "A NEW test file MUST contain a top-level test(\"name\", () => { ... }) block from node:test: `import { test } from \"node:test\"; import assert from \"node:assert/strict\";`. A test file with no top-level test() block fails acceptance.",
        "A test file in tests/ imports a source file as \"../\" plus its repo path, for example \"../src/app/scene/x\" or \"../scripts/x.ts\".", 
        ...(chosen.some((p) => /^scripts\//.test(p)) ? ["", scriptTestGuide(chosen.find((p) => /^scripts\//.test(p))!)] : []),
        "Use ONLY Node APIs in code and tests. Never use Bun, bun: imports, or import.meta.env; they fail under plain Node.",
        `Change ONLY this file: ${chosen.join(", ")}.`,
        "Patch ONLY lines inside the shown window, keep every brace balanced, and do not add an extra closing brace.",
        "",
        "FILES. Each one is a numbered window of its REAL lines, written `N| text`. The numbers are the file's own",
        "(1-based); they are what a line edit must refer to, not the position inside the window.",
        /*
         * Only the source paths get a window. The test reaches the prompt
         * through the digest above (its path, imports and the assertion at the
         * named line), which is what a repair needs and a third of the bytes a
         * whole 207-line test would add.
         */
        ...budgetedWindows(paths, { ...originals, ...objectiveTests }, windowObjective, Math.min(budget, ASK_FIT_CONTEXT_CHARS), true, laneAllotment.wholeFile),
        ...(newTargets.length > 0
          ? [
              "",
              "FILES TO CREATE (they do not exist yet; use {\"path\": ..., \"create\": \"full content\"}):",
              newTargets.join("\n"),
            ]
          : []),
        "",
        candidateTests.length ? `Relevant existing tests: ${candidateTests.join(", ")}` : "No existing test was identified.",
        "",
        moduleIndexBlock.slice(0, 250),
        "",
        persistenceContract.slice(0, 250),
        "",
        "TEST CONTRACT (this repository, measured): global describe/it/expect DO NOT EXIST.",
        "Every test imports them:",
        '  import { describe, it } from "node:test";',
        '  import assert from "node:assert/strict";',
        "A test that uses a global fails the run with ReferenceError: describe is not defined.",
        "A real example from this repository:",
        testExemplar ? excerpt(testExemplar).slice(0, 180) : "(example unavailable)",
        "",
        "Rules:",
        '- Edit by LINE RANGE: {"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<what those lines become>"}.',
        "  lineFrom/lineTo are the printed line numbers; replaceLines must contain the whole range as it should become.",
        '- New file: {"path": "tests/...test.ts", "create": "full content"}. Add or extend a node:test test under tests/.',
        "- Every string value is double-quoted JSON; write line breaks as \\n, never backticks.",
        "- Reply with AT MOST ONE edit, replaceLines under 12 lines, and no prose or code fences.",
        "",
        'Reply as ONLY this JSON: {"plan": "one sentence", "edits": [{"path": "...", "lineFrom": 12, "lineTo": 14, "replaceLines": "..."}], "tests": ["tests/..."]}',
      ].join("\n"),
      });

    let implementation = await askImplementation(chosen, laneAllotment.promptChars);
    if (!implementation.ok && isContextOverflow(implementation)) {
      // A 413 is recoverable: the selected files stay, the context shrinks.
      record({
        actor: "lelu-reasoning",
        action: "reasoning.retried",
        detail:
          `The provider refused the request size (${(implementation.error ?? "").slice(0, 180)}); ` +
          `retrying with ${filesInspected.slice(0, 1).join(", ") || "no files"} and a third of the context.`,
      });
      implementation = await askImplementation(
        chosen.slice(0, 1),
        Math.max(2_500, Math.floor(laneAllotment.promptChars / 3)),
      );
    }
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
        /*
         * H1.21H part 11: a 1,200-token repair came back with an EMPTY choice
         * (`finish_reason: length`) on both providers — its hidden reasoning
         * used the whole budget. The same ask with 4,000 returns the edit.
         */
        maxTokens: Math.min(NARROW_OUTPUT_TOKENS, ASK_FIT_TOKENS),
        timeoutMs: 600_000,
        temperature: 0,
        // A repair is one small edit; hidden reasoning must not eat its budget.
        reasoningEffort: "low" as const,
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
          /*
           * MEASURED in part 11: the repair call was asked for one edit with no
           * file to choose from, and answered `applyEdits.ts` — a path that does
           * not exist — so the whole set was refused as "targets a file that was
           * not inspected" and her change was lost. The real paths are named.
           */
          /*
           * MEASURED in part 11: with that line worded as a warning, the repair
           * answered "Cannot proceed: the target file ... was not provided in
           * the inspected files" — about a file it had in front of it. The
           * paths are given as the allowed values, and the refusal is closed.
           */
          `Allowed "path" values (each one exists and was read in this run): ${filesInspected.join(", ") || "(none)"}.`,
          "Do not refuse for a missing file and do not explain: every file above exists. Return the JSON only.",
          implementation.truncated
            ? '{"plan": "one sentence", "edits": [{"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<those lines become>"}]}'
            : "",
          "Your previous reply (the end of it is where it stopped):",
          implementation.text.slice(-4_000),
        ].join("\n"),
      });
      if (repair.ok) answer = extractJsonObject(repair.text);
      /*
       * A REPLY THAT PARSED AS NOTHING CAN STILL HAVE FINISHED EDITS.
       *
       * H1.21H part 11: a 5,848-token reply ended with `finish_reason: stop` —
       * complete, not cut off — and still did not parse, so the salvage below
       * never ran and the edit she had written was thrown away. Salvage is tried
       * whatever the stop reason, and the record says why it was needed.
       */
      if (!answer && !implementation.truncated) {
        const rescued = salvageEditObjects(implementation.text) as GeneratedEdit[];
        if (rescued.length > 0) {
          answer = { plan: analysisPlan, edits: rescued };
          record({
            actor: "automated-validation",
            action: "truncation.salvaged",
            detail: `The reply finished (${implementation.usage?.completionTokens ?? "unknown"} completion tokens) but did not parse as one object; ${rescued.length} complete edit(s) it had written were kept.`,
          });
        }
      }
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
    /*
     * A REPLY THAT NAMES A FILE SHE CANNOT SEE IS A WINDOW FAULT (PART 15).
     *
     * Measured today, three runs in a row: she chose `SandboxRuntime.ts` and then
     * said, in her own words, that the defect is in `SandboxFS.ts` — "not
     * included in the files shown to me" — so the run ended with no edits, and
     * the bin held a real defect she was able to name. A named path is a real
     * request for a file: the copy has it, the window did not, and the field is
     * mine to fix. She gets the file she named and the SAME question once more.
     */
    if (edits.length === 0) {
      /*
       * She names the file the way she thinks of it — `SandboxFS.ts` — and the
       * first version of this only read full paths, so the fault stayed. A bare
       * file name is resolved to the one source path that has it; two files with
       * the same name are not guessed at.
       */
      const named: string[] = [];
      for (const token of `${plan}\n${implementation.text}`.match(/[A-Za-z0-9_@+./-]+\.(?:ts|tsx)\b/g) ?? []) {
        if (sources.includes(token)) {
          if (!named.includes(token)) named.push(token);
          continue;
        }
        const base = token.split("/").pop() ?? token;
        const same = sources.filter((path) => path.split("/").pop() === base);
        if (same.length === 1 && !named.includes(same[0])) named.push(same[0]);
      }
      const unseen = named.filter((path) => !filesInspected.includes(path));
      const wanted = unseen.slice(0, Math.max(0, maxFiles - filesInspected.length));
      const extra: Record<string, string> = {};
      for (const path of wanted) {
        const content = await copy.read(path);
        if (content !== null) extra[path] = content;
      }
      const readNow = Object.keys(extra);
      if (readNow.length > 0) {
        record({
          actor: "lelu-tool-execution",
          action: "source.followed",
          detail: `The reply proposed no edit and named ${readNow.join(", ")}, which the window did not include; read it and asked the same question once more.`,
        });
        Object.assign(originals, extra);
        for (const path of readNow) if (!filesInspected.includes(path)) filesInspected.push(path);
        const second = await askImplementation(filesInspected, laneAllotment.promptChars);
        if (second.ok) {
          implementation = second;
          const secondAnswer = extractJsonObject(second.text);
          if (secondAnswer) {
            answer = secondAnswer;
            edits = Array.isArray(secondAnswer.edits) ? (secondAnswer.edits as GeneratedEdit[]) : [];
          }
          record({
            actor: "lelu-reasoning",
            action: edits.length > 0 ? "change.followed" : "change.followed.empty",
            detail: `The second ask, with ${readNow.join(", ")} in the window, returned ${edits.length} edit(s).`,
            provider: second.provider,
            model: second.model,
            durationMs: second.durationMs,
          });
        }
      }
    }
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

    /** Every changed line the objective does not name, recorded by name and number. */
    const reportUnrequested = (
      before: Record<string, string>,
      files: Array<{ path: string; content: string }>,
    ): void => {
      for (const file of files) {
        const previous = before[file.path];
        if (previous === undefined || previous === file.content) continue;
        const extra = unrequestedChanges(trimmedObjective, file.path, previous, file.content);
        if (extra.length === 0) continue;
        record({
          actor: "automated-validation",
          action: "change.extra-line",
          detail:
            `${file.path}: ${extra.length} changed line(s) the objective does not name — ` +
            extra.map((entry) => `${entry.kind} line ${entry.line} "${entry.text}"`).join("; "),
        });
      }
    };

    /*
     * AN EXISTING TEST FILE IS READ BEFORE IT IS EDITED (PART 17).
     *
     * cbf1d0aa's test file was not in `originals`, so a `create` edit replaced
     * it and the gate had no before bytes. Every existing test file an edit
     * targets is read from the copy first, so the gate compares both versions.
     */
    /*
     * A TEST FILE COUNTS AS EXISTING ONLY WHEN THE COPY LISTS IT (PART 18).
     *
     * The part 17 pre-read trusted `copy.read(path) !== null`. A fixture copy
     * (and any backend that answers a stub for a missing tests/ path) returned
     * bytes for a test file the copy never listed, so a brand-new test file was
     * treated as an existing one: it was not marked created and the recovery
     * test "an objective that creates a file that does not exist is no longer
     * refused" failed. The list is the truth about which files exist.
     */
    const listedTestFiles = new Set(await copy.list("tests"));
    for (const edit of edits) {
      const path = normalizeProjectPath(String(edit.path ?? ""));
      if (!TEST_FILE_PATTERN.test(path) || path in originals || !listedTestFiles.has(path)) continue;
      const existing = await copy.read(path);
      if (existing !== null) {
        originals[path] = existing;
        record({
          actor: "lelu-tool-execution",
          action: "test.before-read",
          detail: `${path} already exists in the copy; its bytes before this change are kept so the acceptance gate can compare test cases and assertions.`,
        });
      }
    }
    const staged = applyGeneratedEdits(originals, edits);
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
    if (staged.ok) {
      currentFiles = staged.files;
      reportUnrequested(originals, currentFiles);
      for (const file of currentFiles) await copy.write(file.path, file.content);
      record({ actor: "lelu-tool-execution", action: "change.staged", detail: `Wrote ${currentFiles.map((file) => file.path).join(", ")} into ${copy.root}.` });
    } else {
      initialRefusal = staged.error;
      mark("implementation", "rejected");
      record({ actor: "automated-validation", action: "change.rejected", detail: staged.error });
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
    /* PART 22: read every runnable test file so direct importers are not missed. */
    const testFileTexts = new Map<string, string>();
    for (const testPath of tests) {
      const text = objectiveTests[testPath] ?? originals[testPath] ?? (await copy.read(testPath)) ?? "";
      if (nodeTestBlocker(text, testPath)) continue;
      testFileTexts.set(testPath, text);
    }
    const importsChangedModule = (testPath: string): boolean => {
      const content = testFileTexts.get(testPath) ?? "";
      for (const match of content.matchAll(new RegExp(TEST_IMPORT.source, "g"))) {
        const resolved = resolveImportPath(testPath, match[2]);
        if (resolved && changedModules.some((file) => file === resolved || file.replace(/\.(ts|tsx)$/, "") === resolved.replace(/\.(ts|tsx)$/, ""))) return true;
      }
      return false;
    };
    const relatedTest = (testPath: string): boolean => {
      if (importsChangedModule(testPath)) return true;
      const base = testPath.split("/").pop()!.replace(/\.test\.(ts|tsx)$/, "").toLowerCase();
      if (changedBasenames.some((name) => base === name.toLowerCase())) return true;
      const folder = testPath.split("/").slice(0, -1).join("/");
      return changedModules.some((file) => file.split("/").slice(0, -1).join("/") === folder);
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
      ...tests.filter((path) => copyTests.has(path) && relatedTest(path)),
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
    for (let pass = 0; ; pass += 1) {
      /* PART 21: refuse a bad test file or a Bun-only import before any check runs. */
      const knownFiles = new Set([...sources, ...tests, ...currentFiles.map((file) => file.path)]);
      const precheck = currentFiles.length > 0 ? precheckChangedFiles(currentFiles, originals, knownFiles) : null;
      if (precheck) {
        record({ actor: "automated-validation", action: "change.rejected-before-checks", detail: precheck });
        const filesChanged = currentFiles.map((file) => file.path);
        const diff = await copy.diff(filesChanged);
        return result({
          status: "failed",
          summary: `Refused before checks: ${precheck}`,
          error: "rejected before checks",
          failure: { kind: "invalid-edits", detail: precheck },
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
      const codeFiles = currentFiles.map((file) => file.path).filter((path) => /\.(ts|tsx)$/.test(path));
      const syntax = await copy.run("syntax-files", codeFiles);
      syntax.output = stripAnsi(syntax.output);
      const syntaxFailed = !syntax.ok;
      steps.push({ name: "syntax", ok: syntax.ok, detail: syntax.ok ? `exit 0 in ${syntax.durationMs}ms` : firstLines(syntax.output), command: syntax.command, exitCode: syntax.exitCode, durationMs: syntax.durationMs });
      record({ actor: "automated-validation", action: "check.syntax", detail: syntax.ok ? "passed" : firstLines(syntax.output), durationMs: syntax.durationMs });

      const testRun = syntaxFailed
        ? { ok: false, command: "(skipped: syntax failed)", exitCode: null, output: "Skipped: fix the syntax error before tests run.", durationMs: 0 }
        : relevantTests.length > 0
          ? await copy.run("test-files", relevantTests)
          : { ok: false, command: "(none)", exitCode: null, output: "No relevant test file was identified or created — zero tests ran.", durationMs: 0 };
      testRun.output = stripAnsi(testRun.output);
      /*
       * EXIT ZERO IS NOT THE CLAIM.
       *
       * H1.21G failed task C twice the same way: the source edit was right, the
       * test was inserted one level inside an existing test, the test command
       * exited 0, and the run was accepted while the assertion never ran at top
       * level. So the acceptance is decided on the bytes the run produced, not
       * on the command's exit code.
       */
      const acceptance = testRun.ok
        ? verifyChangedTestAssertions({
            originals,
            files: currentFiles.map((file) => ({ path: file.path, text: file.content })),
            testFiles: relevantTests,
          })
        : { ok: false as const, refusal: { code: "no-test-file" as const, detail: "No test command passed, so no assertion was proven to run." } };
      const testDetail = relevantTests.length > 0 ? (testRun.ok ? `passed in ${testRun.durationMs}ms` : firstLines(testRun.output)) : testRun.output;
      const refusalReason = acceptance.ok ? "" : ` · acceptance refused [${acceptance.refusal.code}]: ${acceptance.refusal.detail}`;
      if (!syntaxFailed) {
        steps.push({
          name: "test",
          ok: testRun.ok && acceptance.ok,
          detail: `${testDetail}${refusalReason}`,
          command: testRun.command,
          exitCode: acceptance.ok ? testRun.exitCode : 1,
          durationMs: testRun.durationMs,
        });
        record({ actor: "automated-validation", action: "check.test", detail: testRun.ok ? `passed: ${relevantTests.join(", ")}` : firstLines(testRun.output), durationMs: testRun.durationMs });
        record({
          actor: "automated-validation",
          action: "check.test-acceptance",
          detail: acceptance.ok ? acceptance.detail : `${acceptance.refusal.code}: ${acceptance.refusal.detail}`,
        });
      }
      /*
       * A CONTRADICTION WITH AN OLD ASSERTION IS A HUMAN DECISION (PART 17).
       *
       * The gate refused because an existing test case or assertion was removed
       * or changed. Revisions would only ask her to restore an assertion her
       * new behaviour contradicts, so the run stops here, failed, with the test
       * check exiting not 0 and every removed assertion named.
       */
      if (!syntaxFailed && !acceptance.ok && acceptance.refusal.code === "removed-assertion") {
        const filesChanged = currentFiles.map((file) => file.path);
        const diff = await copy.diff(filesChanged);
        record({
          actor: "automated-validation",
          action: "change.refused",
          detail: `The acceptance gate refused the change: ${acceptance.refusal.detail}`,
        });
        return result({
          status: "failed",
          summary: `Refused: ${acceptance.refusal.detail}`,
          error: "removed-assertion",
          failure: { kind: "removed-assertion", detail: acceptance.refusal.detail },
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

      const typecheck = syntaxFailed
        ? { ok: false, command: "(skipped: syntax failed)", exitCode: null, output: "Skipped: fix the syntax error first.", durationMs: 0 }
        : await copy.run("typecheck", []);
      typecheck.output = stripAnsi(typecheck.output);
      if (!syntaxFailed) {
        steps.push({ name: "typecheck", ok: typecheck.ok, detail: typecheck.ok ? `exit 0 in ${typecheck.durationMs}ms` : firstLines(typecheck.output), command: typecheck.command, exitCode: typecheck.exitCode, durationMs: typecheck.durationMs });
        record({ actor: "automated-validation", action: "check.typecheck", detail: typecheck.ok ? "passed" : firstLines(typecheck.output), durationMs: typecheck.durationMs });
      }
      const typecheckErrors = parseCheckErrors(typecheck.output);
      const onlyOwnSyntaxOrTypecheck = syntaxFailed || (
        !typecheck.ok && testRun.ok && acceptance.ok && typecheckErrors.length > 0 &&
        typecheckErrors.every((error) => currentFiles.some((file) => file.path === error.path || error.path.endsWith(`/${file.path}`) || file.path.endsWith(`/${error.path}`)))
      );
      const createdTestPaths = currentFiles.filter((file) => file.created && TEST_FILE_PATTERN.test(file.path)).map((file) => file.path);
      const onlyCreatedTestFailing = !syntaxFailed && !testRun.ok && typecheck.ok && createdTestPaths.length > 0 &&
        relevantTests.every((testPath) => createdTestPaths.includes(testPath));
      const revisionLimit = maxRevisions === 0 ? 0 : onlyOwnSyntaxOrTypecheck ? Math.max(maxRevisions, 4) : onlyCreatedTestFailing ? Math.max(maxRevisions, 3) : maxRevisions;

      // Nothing staged cannot be green: an empty change would otherwise pass the
      // checks of an untouched copy and be handed over as validated work.
      const green = currentFiles.length > 0 && syntax.ok && testRun.ok && acceptance.ok && typecheck.ok;
      if (!acceptance.ok && !syntaxFailed) lastEditRefusal = acceptance.refusal.detail;
      if (green) break;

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
        const scriptFile = [...currentFiles.map((file) => file.path), ...chosen].find((p) => /^scripts\//.test(p));
        const testReply = await ask("revision", {
          system: IMPLEMENTATION_SYSTEM,
          maxTokens: Math.min(REVISION_OUTPUT_TOKENS, ASK_FIT_TOKENS),
          timeoutMs: 600_000,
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
            "TEST CONTRACT (this repository, measured): global describe/it/expect DO NOT EXIST.",
            '  import { describe, it } from "node:test";',
            '  import assert from "node:assert/strict";',
            testExemplar ? `A real example:\n${excerpt(testExemplar).slice(0, 900)}` : "",
            scriptFile ? `\n${scriptTestGuide(scriptFile)}` : "",
            "",
            `Write ONE test file at ${target} that exercises exactly this change. Import a source file as "../" plus its repo path, for example "../src/app/scene/x".`,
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

      if (revisions >= revisionLimit) {
        const failing = steps.filter((step) => step.ok === false).map((step) => step.name).join(", ");
        const filesChanged = currentFiles.map((file) => file.path);
        const diff = await copy.diff(filesChanged);
        return result({
          status: "failed",
          summary: `The change did not pass its checks after ${revisions} revision(s): ${failing}.`,
          error: `checks failed: ${failing}`,
          failure: { kind: "checks-failed", detail: failing },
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
      /* Her own diff, with the lines the checks named marked, goes in first. */
      const diffBeforeRepair = await copy.diff(currentFiles.map((file) => file.path));
      const briefing = syntaxFailed
        ? ""
        : errorBriefing(
            Object.fromEntries([...Object.entries(originals), ...currentFiles.map((file) => [file.path, file.content] as const)]),
            { syntax: syntax.output, typecheck: typecheck.output, test: testRun.output },
            diffBeforeRepair.map((entry) => entry.patch).join("\n"),
          );
      if (briefing) {
        record({
          actor: "lelu-reasoning",
          action: "error.shown",
          detail: `The revision is given the compiler's own message, its file, line and column, ten lines around it and her marked diff (${parseCheckErrors(syntax.output).length + parseCheckErrors(typecheck.output).length + parseCheckErrors(testRun.output).length} error(s)).`,
        });
      }
      const failureText = syntaxFailed
        ? `SYNTAX ERROR ONLY. THE FILE DOES NOT PARSE. TESTS DID NOT RUN.\nSYNTAX (exit ${syntax.exitCode}): ${syntax.output.slice(-3500)}`
        : [
            `SYNTAX (exit ${syntax.exitCode}): ok`,
            `TEST OUTPUT (exit ${testRun.exitCode ?? "n/a"}): ${testRun.ok ? "ok" : testRun.output.slice(-6000)}`,
            `TYPECHECK OUTPUT (exit ${typecheck.exitCode ?? "n/a"}): ${typecheck.ok ? "ok" : typecheck.output.slice(-3500)}`,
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
      const current: Record<string, string> = { ...originals, ...objectiveTests };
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
      /*
       * A STARVED REPLY IS A BUDGET PROBLEM: ASK FOR LESS.
       *
       * H1.21H part 10: a 12,000-token answer is what starves, and doubling the
       * budget once is not a plan. The narrow retry asks for one range and
       * nothing else: a short, complete answer beats a long, cut-off one.
       */
      const NARROW_ASK = [
        "YOUR LAST REPLY WAS CUT OFF BEFORE IT FINISHED. Answer smaller this time.",
        "Return exactly ONE edit, and nothing else in the JSON:",
        '- Option A: {"path": "<file>", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<only the replacement for those lines>"}',
        '- Option B: {"path": "<file>", "insertAfterLine": <line>, "text": "<only the lines to add>"}',
        /*
         * H1.21H part 11: measured twice on OpenRouter. Shown the whole 270-line
         * function, she answered with the whole function, and the reply was cut
         * off at 6,000 tokens and again at 3,000 with no complete edit. The
         * limit is stated here as a number she can obey, not as a preference.
         */
        "replaceLines MUST name at most 12 lines. Never restate a whole function.",
        /*
         * PART 14: her first edit quoted lines 80-84 as they already read and was
         * refused, and the rest of her set never ran.
         */
        'When a range already reads exactly as your replacement, state "expectFirst": it confirms those lines instead of failing the set.',
        "If the change is bigger than 25 lines, return the ONE range that removes the error and name it exactly.",
        "Do not restate the whole function. Do not add commentary inside replaceLines. The replacement must be complete for the range you name.",
      ].join("\n");
      const askRevision = (budget: number, narrow = true, extraTokens = 0): ReturnType<typeof ask> => {
        const promptText = [
          "OBJECTIVE",
          trimmedObjective,
          "",
          "YOUR PLAN",
          plan,
          "",
          "Reply with ONLY ONE JSON object, no prose and no code fences, in this exact shape:",
          '{"plan":"one sentence","edits":[{"path":"src/...","lineFrom":12,"lineTo":14,"replaceLines":"..."}],"tests":["tests/..."]}',
          "Use ONE edit; replaceLines at most 12 lines; keep the reply small enough to finish.",
          "",
          briefing || "THE CHANGE FAILED ITS CHECKS. Real output:",
          "",
          "THE RAW CHECK OUTPUT (full, not a summary):",
          failureText.slice(0, 9_000),
          "",
          ...(syntaxFailed
            ? [
                "SYNTAX ERROR FIRST. Fix ONLY this parser error; tests did not run.",
                "THE PLAIN CHANGED FILE(S):",
                ...currentFiles.map((file) => `=== ${file.path} ===\n${current[file.path] ?? file.content}`),
              ]
            : [
                "CURRENT CONTENT OF THE FILES YOU WROTE (real line numbers, `N| text`):",
                /*
                 * MEASURED in part 11: this revision prompt came out at 36,441
                 * characters — BIGGER than the implementation that produced the
                 * failure — because every file also carried its whole named
                 * declaration. The repair is the smaller ask, so it does not repeat
                 * that block; the anchored windows below already show the lines the
                 * check named, which is what a repair needs.
                 */
                ...budgetedWindows(Object.keys(current), current, windowObjective, budget, false),
                // The anchored windows are the most valuable part of a repair, so they
                // are added only to the full-budget request; the reduced retry keeps
                // room for them by citing the failure text alone.
                ...(budget >= Math.min(laneAllotment.promptChars, ASK_FIT_CONTEXT_CHARS)
                  ? Object.keys(current).flatMap((path) =>
                      (failureAnchors.get(path) ?? []).slice(0, 3).map((line) => {
                        const around = windowAroundLine(current[path], line, 50);
                        return `\n=== ${path} AROUND THE LINE THE CHECK NAMED (line ${line}) ===\n${around}`;
                      }),
                    )
                  : []),
              ]),
          // When nothing was staged, she still needs the files she read.
          ...(currentFiles.length === 0
            ? [
                "NO FILE WAS WRITTEN YET. THE FILES YOU WERE READING:",
                ...filesInspected.map((path) => `\n=== ${path} ===\n${excerpt(originals[path], objective)}`),
              ]
            : []),
          "",
          persistenceContract,
          ...(currentFiles.some((file) => /^scripts\//.test(file.path)) || chosen.some((p) => /^scripts\//.test(p))
            ? ["", scriptTestGuide(currentFiles.find((file) => /^scripts\//.test(file.path))?.path ?? chosen.find((p) => /^scripts\//.test(p)) ?? "scripts/...")]
            : []),
          "",
          "THE SHAPE OF THE ANSWER: ONE edit, the smallest that removes the error. If the error is on one line, return only that line's replacement.",
          "Correct it with the SAME edit contract as before:",
          '- Edit by LINE RANGE: {"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<what those lines become>"}.',
          "  The numbers above are the file's current lines. Copy the whole range into replaceLines.",
          "- Or search/replace: `search` is an exact, unique snippet of the current content shown; `replace` is its new text.",
          '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
          '- To ADD lines without changing any existing line: {"path": "...", "insertAfterLine": <line>, "text": "<the new lines>"}.',
          "",
          narrow ? NARROW_ASK : "",
          "Return only the replacement text for the range you name. A short, complete answer beats a long, cut-off one.",
          'Reply as JSON: {"plan": "what you corrected and why (2-5 sentences)", "edits": [{"path": "...", "lineFrom": 30, "lineTo": 32, "replaceLines": "..."}], "tests": ["tests/..."]}',
        ].join("\n");
        /*
         * The budget is fixed AFTER the prompt exists, because it is computed
         * from the prompt's own size: 25 lines of answer plus room for the
         * reasoning that has to happen before the answer.
         */
        return ask("revision", {
          system: IMPLEMENTATION_SYSTEM,
          maxTokens: Math.min(ASK_FIT_TOKENS, revisionOutputTokens(promptText.length) + extraTokens),
          timeoutMs: 600_000,
          temperature: 0,
          // A repair is one range; hidden reasoning must not eat the budget.
          reasoningEffort: "low" as const,
          prompt: promptText,
        });
      };

      let revision = await askRevision(Math.min(laneAllotment.promptChars, ASK_FIT_CONTEXT_CHARS));
      if (!revision.ok && isContextOverflow(revision)) {
        record({
          actor: "lelu-reasoning",
          action: "reasoning.retried",
          detail: `The revision request was refused for size (${(revision.error ?? "").slice(0, 180)}); retrying with a third of the context.`,
        });
        revision = await askRevision(Math.max(2_500, Math.floor(laneAllotment.promptChars / 3)));
      }
      /*
       * A starved or empty reply is a budget problem: ask again with a smaller
       * ask (ONE edit, a smaller budget), not a bigger one. Measured on
       * OpenRouter: a 12k reply came back `finish_reason: length` with no
       * content, twice.
       */
      if (!revision.ok && /empty choice|no usable|finish_reason length|length/i.test(revision.error ?? "")) {
        /*
         * ONE RETRY, THE SAME SMALL ASK, A BIGGER BUDGET — AND BOTH LOGGED.
         *
         * PART 12: the old retry shrank the context and kept the budget, which
         * is the same starvation with fewer bytes. An empty choice with
         * `finish_reason: length` means the budget ran out before any content:
         * the ask is already one small edit, so the next try gives the reasoning
         * 3,000 more tokens and asks for exactly the same thing.
         */
        const starved = revision.error ?? "";
        record({
          actor: "lelu-reasoning",
          action: "reasoning.narrowed",
          detail: `The revision reply was empty (${starved.slice(0, 180)}) with the budget sized from its prompt; retrying the same one-edit ask with 3,000 more tokens.`,
        });
        revision = await askRevision(Math.max(2_500, Math.floor(laneAllotment.promptChars / 3)), true, 3_000);
        record({
          actor: "lelu-reasoning",
          action: revision.ok ? "change.revised" : "reasoning.failed",
          detail: revision.ok
            ? `The same one-edit ask with a bigger budget returned text (${revision.text.length} characters).`
            : `The bigger budget still returned nothing: ${(revision.error ?? "").slice(0, 180)}`,
          provider: revision.provider,
          model: revision.model,
          durationMs: revision.durationMs,
        });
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
      /* Starved and nothing salvageable: ask again, smaller, not bigger. */
      if (revisionEdits.length === 0 && revision.truncated) {
        record({
          actor: "lelu-reasoning",
          action: "reasoning.narrowed",
          detail: `The revision was cut off at ${revision.usage?.completionTokens ?? "unknown"} completion tokens with no complete edit; retrying with one edit and a smaller budget.`,
        });
        revision = await askRevision(Math.max(2_500, Math.floor(laneAllotment.promptChars / 3)), true);
        if (!revision.ok) {
          return result({
            status: "failed",
            summary: `The revision could not be generated, even when asked for one edit: ${revision.error ?? "provider failure"}`,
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
        record({ actor: "lelu-reasoning", action: "change.revised", detail: `Revision ${revisions} produced by the narrow ask.`, provider: revision.provider, model: revision.model, durationMs: revision.durationMs });
        revisionAnswer = extractJsonObject(revision.text);
        revisionEdits = revisionAnswer && Array.isArray(revisionAnswer.edits) ? (revisionAnswer.edits as GeneratedEdit[]) : [];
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
        if (revisions > revisionLimit) {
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
      /*
       * A REVISION THAT TARGETS AN EXISTING TEST FILE IS READ FIRST (PART 17).
       *
       * The first edit set pre-reads existing test files so the gate can
       * compare before and after. A revision can name an existing test file
       * for the first time (as in the run where she tried to rewrite the old
       * normalizePath assertions); without this read the edit was refused as
       * "not inspected" and the gate never saw the rewrite. Reading it here
       * lets the gate refuse the removed assertions by name and stop for a
       * human decision.
       */
      for (const edit of revisionEdits) {
        const path = normalizeProjectPath(String(edit.path ?? ""));
        if (!TEST_FILE_PATTERN.test(path) || path in current || !listedTestFiles.has(path)) continue;
        const existing = await copy.read(path);
        if (existing !== null) {
          current[path] = existing;
          if (!(path in originals)) originals[path] = existing;
          record({
            actor: "lelu-tool-execution",
            action: "test.before-read",
            detail: `${path} already exists in the copy; its bytes before this revision are kept so the acceptance gate can compare test cases and assertions.`,
          });
        }
      }
      const reapplied = applyGeneratedEdits(current, revisionEdits);
      if (!reapplied.ok) {
        mark("revision", "rejected");
        // A revision with one unusable edit used to end the run and throw away
        // every good edit in it. The refusal is now the input to the next
        // repair, so a bad path costs one pass instead of the whole objective.
        lastEditRefusal = reapplied.error;
        record({ actor: "automated-validation", action: "revision.refused", detail: reapplied.error });
        if (revisions >= revisionLimit + 1) {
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
      reportUnrequested(current, reapplied.files);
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
    /*
     * A RUN WITH NO REAL DIFF IS NOT APPROVABLE (PART 26, THIRD WINDOW).
     *
     * `currentFiles` lists what was staged, not what actually changed: a
     * revision that replaces lines with the same bytes (a confirmation) leaves
     * the copy equal to the project. The page then showed awaiting approval
     * with `(no diff)`, and the applier — which reads `diff` — refused with
     * "has no changed files to apply". The state and the apply check must
     * agree: an empty diff is a failed run with nothing to approve.
     */
    if (diff.length === 0) {
      const staged = filesChanged.join(", ") || "no files";
      record({
        actor: "automated-validation",
        action: "diff.empty",
        detail: `The copy matches the project byte for byte (staged: ${staged}); there is no real diff to approve or apply.`,
      });
      return result({
        status: "failed",
        summary: `No real diff: ${staged} match the project unchanged, so there is nothing to approve or apply.`,
        error: "no real diff",
        failure: { kind: "no-edits", detail: `no real diff for ${staged}` },
        provider,
        model,
        issue,
        plan,
        filesInspected,
        filesChanged: [],
        revisions,
        diff,
        patch,
        baseHashes: {},
        workspace: { id: copy.id, root: copy.root },
      });
    }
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
