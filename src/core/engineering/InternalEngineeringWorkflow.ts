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
  run(operation: "syntax-files" | "test-files" | "typecheck", files: string[]): Promise<CheckResult>;
  diff(paths: string[]): Promise<DiffEntry[]>;
}

export interface CopyFactory {
  create(id: string): Promise<IsolatedCopy>;
}

export interface WorkflowDeps {
  copyFactory: CopyFactory;
  /**
   * Files HER OWN cognition already named as affected, offered to the file
   * selection before keyword ranking.
   *
   * H1.21 measured the gap this closes: her plan named
   * `src/app/scene/genesis/chat/thread/ThreadStage.tsx`, but the shortlist was
   * built from objective keywords alone, so that path never reached the model.
   * Two independent runs then "fixed" a storage objective by editing a session
   * module instead, leaving every selected defect in place. The plan was not
   * wrong; it was never passed on.
   */
  focusFiles?: string[];
  reason?: ReasonFn;
  now?: () => number;
  /** Bounded, and counted in the evidence. */
  maxRevisionPasses?: number;
  /**
   * Tests that MUST run, named by whoever set the objective.
   *
   * H1.22 measured why this is a dependency and not a suggestion: she reached
   * `awaiting-approval` with syntax, typecheck and "test" all green because the
   * only test in her set was one she wrote herself, exercising `AccountIntent`
   * directly — while the surface she was asked to change was broken (the cloud
   * button nested inside another button, and its condition inverted). A change
   * is not verified by the test it brought with it.
   */
  requiredTests?: string[];
  /**
   * How hard a reasoning model may think before it answers.
   *
   * `openai/gpt-oss-120b` spends its internal reasoning inside `max_tokens`,
   * measured against the provider: at 1,200 tokens the reply was HTTP 200 with
   * empty `content` and every token in `message.reasoning`. Every call this
   * workflow makes wants a short JSON answer, not an essay, so the default is
   * "low" — and the caller can still ask for more.
   */
  reasoningEffort?: "low" | "medium" | "high";
  maxFiles?: number;
  /**
   * SHA-256 of a file's text, injected by the caller.
   *
   * This module stays free of Node APIs, so the digest function is a
   * dependency rather than an import. The same function is used by the applier
   * when it checks for stale targets, which is why it must be the real one.
   */
  hash?: (text: string) => string;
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
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const NEW_FILE_PATTERN = /^(src|tests)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/;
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
  return `${prefix}${to.slice(shared).join("/")}`;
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
export function rankCandidatePaths(
  objective: string,
  paths: string[],
  limit = MAX_CANDIDATE_LISTING,
  focus: string[] = [],
): string[] {
  const tokens = [...new Set(objective.toLowerCase().split(/[^a-z0-9]+/))].filter((token) => token.length > 2);
  // Her plan's files lead the shortlist and are never crowded out by it.
  const known = new Set(paths);
  const pinned = [...new Set(focus.map(normalizeProjectPath))].filter((path) => known.has(path));
  const scored = paths.map((path) => {
    const lower = path.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (lower.includes(token)) score += lower.endsWith(`${token}.ts`) || lower.endsWith(`${token}.tsx`) ? 3 : 1;
    }
    return { path, score };
  });
  const matched = scored
    .filter((entry) => entry.score > 0 && !pinned.includes(entry.path))
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const ordered = [...pinned, ...matched.map((entry) => entry.path)];
  if (ordered.length >= limit) return ordered.slice(0, limit);
  // The shortlist is topped up with the entry points of the tree so a
  // model is never limited to a keyword coincidence.
  const chosen = new Set(ordered);
  const filler = paths.filter((path) => !chosen.has(path) && /^src\/(core|app)\/[^/]+\.tsx?$/.test(path)).slice(0, limit - chosen.size);
  return [...ordered, ...filler];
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
   * Optional staleness guard: the exact first line of the range, as printed in
   * the prompt. When present it must match, so an edit built against a file
   * that has since changed is refused rather than applied at the wrong place.
   */
  expectFirst?: string;
}

/** A single edit range may not swallow a whole file: it would not be reviewable. */
const MAX_EDIT_LINES = 60;

/* ==================================================================
 * EDIT SAFETY — what a patch may not silently destroy
 * ==================================================================
 *
 * H1.21 measured the same failure twice, byte for byte (runs 5 and 7). Asked
 * to route storage reads in `ThreadStage.tsx` through the owning layer, she
 * produced a line edit whose range covered lines she had never been shown —
 * the module's exported `ThreadMessage` interface — and replaced it with two
 * constants. The syntax check reported an unterminated `<>` and the typecheck
 * reported an unused import; neither said "you deleted the interface every
 * consumer imports". Two revisions later the identical patch came back.
 *
 * Three facts about a candidate patch decide that, and none of them needs the
 * model to be right:
 *
 *   1. a line edit may only cover lines this run actually displayed;
 *   2. an exported declaration present before an edit and absent after it is
 *      a deletion, whoever wrote it;
 *   3. a hook called at module scope is not a component.
 *
 * Each is a refusal whose text is itself the repair prompt.
 */

export interface SourceDeclaration {
  name: string;
  kind: "interface" | "type" | "function" | "class" | "const" | "let" | "var" | "enum";
  exported: boolean;
  /** 1-based, inclusive, in the file's own numbering. */
  from: number;
  to: number;
  /** The declaration's first line, trimmed — what a reader recognises. */
  header: string;
}

const DECLARATION_START =
  /^(export\s+)?(default\s+)?(declare\s+)?(async\s+)?(abstract\s+)?(interface|type|function|class|const|let|var|enum)\s+([A-Za-z_$][\w$]*)/;

/** Balance of {}, () and [] across the lines of one declaration. */
function opensBlock(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === "{" || char === "(" || char === "[") depth += 1;
    else if (char === "}" || char === ")" || char === "]") depth -= 1;
  }
  return depth > 0;
}

/**
 * Every TOP-LEVEL declaration in a module, with its real line span.
 *
 * Top level means column 0: an indented `const` is inside a function and is
 * not part of the module's contract. The span is capped at the next
 * declaration's first line, so a stray brace in a string can never make one
 * declaration claim the rest of the file.
 */
export function topLevelDeclarations(content: string): SourceDeclaration[] {
  const lines = content.split("\n");
  const starts: Array<{ index: number; declaration: Omit<SourceDeclaration, "to"> }> = [];
  lines.forEach((line, index) => {
    const match = DECLARATION_START.exec(line);
    if (!match) return;
    starts.push({
      index,
      declaration: {
        name: match[7],
        kind: match[6] as SourceDeclaration["kind"],
        exported: Boolean(match[1]),
        from: index + 1,
        header: line.trim(),
      },
    });
  });
  return starts.map((entry, position) => {
    let end = entry.index;
    if (opensBlock(lines[entry.index])) {
      let depth = 0;
      for (let cursor = entry.index; cursor < lines.length; cursor += 1) {
        for (const char of lines[cursor]) {
          if (char === "{" || char === "(" || char === "[") depth += 1;
          else if (char === "}" || char === ")" || char === "]") depth -= 1;
        }
        end = cursor;
        if (depth <= 0) break;
      }
      // A column-0 closing brace is the declaration's own end; text after it
      // on a later line belongs to whatever comes next.
      while (end > entry.index && lines[end].trim() === "") end -= 1;
    }
    const nextStart = starts[position + 1] ? starts[position + 1].index - 1 : lines.length - 1;
    return { ...entry.declaration, to: Math.min(end, Math.max(entry.index, nextStart)) + 1 };
  });
}

/**
 * Exported declarations the edit removed.
 *
 * A name that is still declared but no longer exported counts: the consumer's
 * import breaks exactly the same way.
 */
export function removedExports(before: string, after: string): SourceDeclaration[] {
  const kept = new Set(topLevelDeclarations(after).filter((entry) => entry.exported).map((entry) => entry.name));
  return topLevelDeclarations(before).filter((entry) => entry.exported && !kept.has(entry.name));
}

const HOOK_CALL = /\b(use[A-Z][\w$]*)\s*[<(]/g;

/**
 * Hook names called with no enclosing block: module scope, where a hook is a
 * runtime error ("Invalid hook call"). Returned by name, because a count is
 * what the comparison needs.
 */
export function moduleScopeHookCalls(content: string): string[] {
  const found: string[] = [];
  let depth = 0;
  for (const line of content.split("\n")) {
    if (depth === 0) {
      for (const match of line.matchAll(HOOK_CALL)) {
        // A declaration line (`function useSize<…>()`) defines a hook, it does
        // not call one.
        if (/\b(function|interface|type|class)\s+$/.test(line.slice(0, match.index))) continue;
        found.push(match[1]);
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
 * The one safety question an edited body has to answer.
 *
 * Exported here because the checks belong to the editor, not to the prompt:
 * a patch is refused before it is written into the copy, so nothing that
 * destroys a module's contract ever reaches a typecheck.
 */
export function editSafetyIssue(
  before: string,
  after: string,
  preserveExports: boolean,
): string | null {
  if (preserveExports) {
    const lost = removedExports(before, after);
    if (lost.length > 0) {
      const named = lost.map((entry) => `\`${entry.name}\` (lines ${entry.from}-${entry.to})`).join(", ");
      return (
        `this edit would delete the exported declaration${lost.length > 1 ? "s" : ""} ${named}, which other modules import. ` +
        `Delete${lost.length > 1 ? "" : "s"} like this break every consumer. Keep ${lost.length > 1 ? "them" : "it"} declared and exported, ` +
        "and change only the lines you actually need."
      );
    }
  }
  /*
   * A PLACEHOLDER IS NOT A REPAIR.
   *
   * H1.22: rather than change the cloud badge, she replaced a working
   * notifications handler with `onClick={() => { /* TODO: open notifications *\/ }}`.
   * That compiles, passes its checks, and deletes a feature. A replacement
   * that carries a TODO/FIXME/"not implemented" anywhere is refused, because
   * the change would ship the note instead of the behaviour.
   */
  const placeholder = /\b(TODO|FIXME|not implemented|unimplemented)\b/i.exec(after);
  if (placeholder && !/\b(TODO|FIXME|not implemented|unimplemented)\b/i.test(before)) {
    return (
      `the replacement introduces "${placeholder[0]}", which is a note about work not done rather than the work. ` +
      "A change that leaves a placeholder has removed behaviour it did not replace: write the behaviour, or leave that line alone."
    );
  }

  /*
   * A SIDE-EFFECT IMPORT EXISTS FOR ITS EFFECT.
   *
   * `import "./retroTerminal.css"` binds no name, so nothing in a typecheck
   * complains when it goes — but the surface it styles does. H1.22 removed it
   * while editing a button 570 lines below. No repair to a symbol needs to
   * delete another module's side effect, so it is refused.
   */
  const sideEffects = (text: string): string[] =>
    [...text.matchAll(/^\s*import\s+["']([^"']+)["']\s*;?\s*$/gm)].map((match) => match[1]);
  const removedSideEffects = sideEffects(before).filter((specifier) => !sideEffects(after).includes(specifier));
  if (removedSideEffects.length > 0) {
    return (
      `this edit removes the side-effect import${removedSideEffects.length > 1 ? "s" : ""} ${removedSideEffects
        .map((entry) => `\`import "${entry}"\``)
        .join(", ")}. Those bind no name, so nothing in a typecheck fails — they exist for what they load. ` +
      "Keep them; change only the lines your objective is about."
    );
  }

  const beforeCalls = moduleScopeHookCalls(before);
  const afterCalls = moduleScopeHookCalls(after);
  const introduced = [...new Set(afterCalls)].filter(
    (name) => afterCalls.filter((entry) => entry === name).length > beforeCalls.filter((entry) => entry === name).length,
  );
  if (introduced.length > 0) {
    return (
      `the replacement calls ${introduced.join(", ")} at module scope, outside any component. ` +
      "A React hook must be called inside the component's own body; at the module's top level it throws " +
      '"Invalid hook call" the first time it runs. Put the call inside the component.'
    );
  }
  return null;
}

/** Optional guards, passed by the workflow that built the prompt. */
export interface EditSafetyOptions {
  /** Per path, the 1-based inclusive line ranges this run actually displayed. */
  shownRanges?: Record<string, Array<[number, number]>>;
  /** Refuse an edit that removes a top-level export. */
  preserveExports?: boolean;
}

/**
 * Is this range a REWRITE rather than an edit?
 *
 * Measured, not judged: the fraction of the original range's lines that survive
 * verbatim in the replacement. H1.22's last attempt changed the cloud badge
 * correctly and, in the same range, deleted a stylesheet import and replaced a
 * notifications handler — 2 of 5 original lines survived. A repair changes what
 * must change; a rewrite is how neighbouring behaviour disappears.
 *
 * Only applied to a range of three lines or more, so a one- or two-line edit is
 * never second-guessed, and exposed so the threshold can be tested.
 */
export function isRewrite(originalRange: string[], replacementLines: string[]): boolean {
  if (originalRange.length < 3) return false;
  const kept = new Set(replacementLines.map((line) => line.trim()).filter((line) => line.length > 0));
  const meaningful = originalRange.map((line) => line.trim()).filter((line) => line.length > 0);
  if (meaningful.length === 0) return false;
  const survived = meaningful.filter((line) => kept.has(line)).length;
  return survived / meaningful.length < 0.5;
}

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
  const limit = Math.max(20, Math.min(maxLines, totalLines));
  const keywords = [...new Set((focus.toLowerCase().match(/[a-z]{5,}/g) ?? []))].filter(
    (word) => !EXCERPT_STOPWORDS.has(word),
  );
  const hits: number[] = [];
  lines.forEach((line, index) => {
    const lower = line.toLowerCase();
    if (keywords.some((word) => lower.includes(word))) hits.push(index);
  });
  const anchor = hits.length > 0 ? hits[Math.floor(hits.length / 2)] : 0;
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
 * SEVERAL contiguous, line-numbered windows — one per cluster of hits.
 *
 * H1.22 measured why one window is not enough for a large module. Asked to
 * make `RetroTerminal.tsx`'s cloud badge ask for an account, the objective's
 * words hit a dozen unrelated lines, the single window was placed at the
 * MEDIAN hit, and the button at line 613 was never printed. Every one of her
 * four attempts then wrote an anchor from memory: three were refused for
 * matching zero times, one for starting mid-line, and she could not correct
 * an anchor for a line she had not been shown.
 *
 * Hits are grouped into clusters (a cluster is hits within 30 lines of each
 * other), the biggest clusters are shown, and each window is a real numbered
 * view of that part of the file. Nothing about it is guessed: an edit range
 * outside these windows is still refused.
 */
export function numberedWindows(
  content: string,
  focus = "",
  maxLines = 90,
  limit = 2,
): Array<{ text: string; from: number; to: number; totalLines: number }> {
  const lines = content.split("\n");
  const totalLines = lines.length;
  const span = Math.max(30, Math.min(maxLines, totalLines));
  const keywords = [...new Set((focus.toLowerCase().match(/[a-z]{5,}/g) ?? []))].filter(
    (word) => !EXCERPT_STOPWORDS.has(word),
  );
  const hits: number[] = [];
  lines.forEach((line, index) => {
    const lower = line.toLowerCase();
    if (keywords.some((word) => lower.includes(word))) hits.push(index);
  });
  if (hits.length === 0) hits.push(0);

  const clusters: number[][] = [];
  for (const hit of hits) {
    const last = clusters[clusters.length - 1];
    if (last && hit - last[last.length - 1] <= 30) last.push(hit);
    else clusters.push([hit]);
  }

  const windows: Array<{ text: string; from: number; to: number; totalLines: number }> = [];
  const showAt = (anchor: number): void => {
    const half = Math.floor(span / 2);
    let from = Math.max(0, anchor - half);
    const to = Math.min(totalLines - 1, from + span - 1);
    from = Math.max(0, to - span + 1);
    if (windows.some((window) => from + 1 <= window.to && to + 1 >= window.from)) return;
    windows.push({
      text: lines
        .slice(from, to + 1)
        .map((line, index) => `${from + index + 1}| ${line}`)
        .join("\n"),
      from: from + 1,
      to: to + 1,
      totalLines,
    });
  };
  const ranked = [...clusters].sort((a, b) => b.length - a.length).slice(0, limit);
  for (const cluster of ranked) showAt(cluster[Math.floor(cluster.length / 2)]);
  // H1.25 measured why the objective's OWN line numbers are shown too. The
  // objective said "lines 2323-2346 ... the panel is chosen on line 2340", but
  // word clusters landed on 507-596 and 2085-2174, so 2340 was never printed and
  // the applier refused her correct one-line edit for covering an unshown line.
  // A number in the objective is not a guess to be ranked: it is a line to show.
  for (const match of focus.matchAll(/\blines?\s+(\d+)(?:\s*[-–]\s*(\d+))?/gi)) {
    const first = Number(match[1]);
    const last = match[2] ? Number(match[2]) : first;
    if (!Number.isFinite(first) || first < 1 || first > totalLines) continue;
    const middle = Number.isFinite(last) ? Math.round((first + last) / 2) : first;
    showAt(Math.min(totalLines, Math.max(1, middle)) - 1);
  }
  return windows.sort((a, b) => a.from - b.from);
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

export function applyGeneratedEdits(
  originals: Record<string, string>,
  edits: GeneratedEdit[],
  options: EditSafetyOptions = {},
): { ok: true; files: Array<{ path: string; content: string; created: boolean }> } | { ok: false; error: string } {
  const working: Record<string, string> = { ...originals };
  const created = new Set<string>();
  const touched = new Set<string>();
  for (const [index, edit] of edits.entries()) {
    const path = normalizeProjectPath(String(edit.path ?? ""));
    if (!path) return { ok: false, error: `Edit ${index + 1} has no path.` };
    if (typeof edit.create === "string") {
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
      if (lineFrom < 1 || lineTo < lineFrom || lineTo > lines.length) {
        const near = numberedWindow(working[path], "", 24);
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the range ${lineFrom}-${lineTo} is outside this file, which has ${lines.length} lines.` +
            `\nThe file's real lines (N| text):\n${near.text}\nChoose lineFrom/lineTo from these numbers.`,
        };
      }
      if (lineTo - lineFrom + 1 > MAX_EDIT_LINES) {
        return {
          ok: false,
          error: `Edit ${index + 1} on ${path}: the range covers ${lineTo - lineFrom + 1} lines, more than one reviewable edit (${MAX_EDIT_LINES}). Split it into smaller ranges.`,
        };
      }
      /*
       * A RANGE SHE WAS NEVER SHOWN.
       *
       * H1.21 runs 5 and 7 deleted `export interface ThreadMessage` with a
       * line edit: the prompt showed lines 300-449 of a 645-line file, and the
       * range covered 50-60. She was not malicious or careless with a thing
       * she could see — she was asked to name numbers for lines that were
       * never in front of her. A range outside the displayed window is refused
       * now, and the refusal says exactly which lines were on screen.
       */
      const shown = options.shownRanges?.[path];
      if (shown && shown.length > 0) {
        const covered = shown.some(([from, to]) => lineFrom >= from && lineTo <= to);
        if (!covered) {
          const ranges = shown.map(([from, to]) => `${from}-${to}`).join(", ");
          return {
            ok: false,
            error:
              `Edit ${index + 1} on ${path}: lines ${lineFrom}-${lineTo} were never shown to you in this run. ` +
              `The lines you were shown are ${ranges} of ${lines.length}. A range over lines you have not read is ` +
              "how a module's own declarations get deleted by accident. Edit only the lines you were shown.",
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
      const originalRange = lines.slice(lineFrom - 1, lineTo);
      const beforeLines = working[path];
      lines.splice(lineFrom - 1, lineTo - lineFrom + 1, ...replacementLines);
      const afterLines = lines.join("\n");
      const rangeIssue = editSafetyIssue(beforeLines, afterLines, options.preserveExports === true);
      if (rangeIssue) {
        return { ok: false, error: `Edit ${index + 1} on ${path}: ${rangeIssue}` };
      }
        /*
       * AN INTERACTIVE ELEMENT MAY NOT CONTAIN ANOTHER.
       *
       * H1.22 run 7 reached `awaiting-approval` by putting the cloud button
       * inside the Appearance button: `<button studio …><button cloud …></button></button>`.
       * JSX parses it and the typecheck accepts it — HTML does not: nested
       * controls are invalid, the inner one is unreachable by keyboard, and the
       * outer one submits or toggles on the inner one's click. The provider's
       * own test exercised a store, not the surface, so nothing caught it.
       */
      const nestedControl = (text: string): boolean =>
        /<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?<button\b/.test(text);
      if (!nestedControl(beforeLines) && nestedControl(afterLines)) {
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: the replacement nests a <button> inside another <button>. HTML forbids ` +
            "nested interactive controls: the inner one cannot be focused, and a click on it also hits the outer one. " +
            "Close the element you edited before opening the next, and put the new button beside it, not inside it.",
        };
      }
      if (options.preserveExports === true && isRewrite(originalRange, replacementLines)) {
        const discards = originalRange
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !replacementLines.some((entry) => entry.trim() === line))
          .slice(0, 4);
        return {
          ok: false,
          error:
            `Edit ${index + 1} on ${path}: lines ${lineFrom}-${lineTo} are being REWRITTEN, not edited — less than half of the ` +
            `original lines survive. A repair changes the lines it must and leaves the rest. Lines your replacement discards:\n  ${discards.join(
              "\n  ",
            )}\nNarrow the range to the lines that actually change, and copy every other line of the range through unchanged.`,
        };
      }
      working[path] = afterLines;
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
    const beforeSearch = working[path];
    const afterSearch = working[path].replace(edit.search, () => edit.replace as string);
    const searchIssue = editSafetyIssue(beforeSearch, afterSearch, options.preserveExports === true);
    if (searchIssue) {
      return { ok: false, error: `Edit ${index + 1} on ${path}: ${searchIssue}` };
    }
    working[path] = afterSearch;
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
  const ask = async (
    purpose: ModelReplyRecord["purpose"],
    request: Parameters<ReasonFn>[0],
  ): Promise<ReasonResult> => {
    // The guard above already refused a run without reasoning; keeping the
    // check here lets the type narrow without an assertion.
    if (!reason) return { ok: false, text: "", provider: "none", model: "none", durationMs: 0, error: "no reasoner" };
    let reply = await reason({
      ...request,
      reasoningEffort: request.reasoningEffort ?? deps.reasoningEffort ?? "low",
    });
    /*
     * A PER-MINUTE LIMIT IS TRANSIENT, AND SAID SO.
     *
     * H1.22 hit Groq's 8,000-token/minute tier between the selection call and
     * the implementation call: `429 ... Used 5838, Requested 6382 ... try again
     * in 31.65s`. Every one of the three credentials belongs to the same
     * organisation, so all three refuse for the same minute — and reporting
     * that as "reasoning could not produce a change" is a lie about her
     * capability. It waits the time the provider named, once, and records the
     * wait so the run shows what happened.
     */
    if (!reply.ok && /\b429\b|rate limit|tokens per minute/i.test(reply.error ?? "")) {
      const named = Number(/try again in\s*([\d.]+)\s*s/i.exec(reply.error ?? "")?.[1] ?? "0");
      const waitMs = Math.min(65_000, Math.max(4_000, Math.ceil((Number.isFinite(named) ? named : 0) * 1_000) + 2_000));
      record({
        actor: "external-harness",
        action: "provider.rateLimited",
        detail: `The provider's per-minute limit refused this call${named > 0 ? ` and named ${named}s` : ""}; waiting ${Math.round(
          waitMs / 1000,
        )}s and retrying once. This is the account's budget, not her reasoning.`,
      });
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      reply = await reason({
        ...request,
        reasoningEffort: request.reasoningEffort ?? deps.reasoningEffort ?? "low",
      });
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
    const sources = (await copy.list("src")).filter((path) => /\.(ts|tsx)$/.test(path) && !path.endsWith(".d.ts"));
    const tests = (await copy.list("tests")).filter((path) => TEST_FILE_PATTERN.test(path));
    record({
      actor: "lelu-tool-execution",
      action: "repository.inspected",
      detail: `${sources.length} source files and ${tests.length} test files listed in ${copy.root}.`,
    });
    if (sources.length === 0) {
      return result({ status: "failed", summary: "The isolated copy contained no source files.", error: "empty copy", workspace: { id: copy.id, root: copy.root } });
    }

    const focus = (deps.focusFiles ?? []).map(normalizeProjectPath);
    const candidates = rankCandidatePaths(trimmedObjective, sources, undefined, focus);
    const selection = await ask("selection", {
      system: SELECTION_SYSTEM,
      maxTokens: 1_200,
      temperature: 0,
      prompt: [
        "OBJECTIVE",
        trimmedObjective,
        "",
        `CANDIDATE SOURCE FILES (${candidates.length} of ${sources.length}; only these are real):`,
        candidates.join("\n"),
        ...(focus.length > 0
          ? ["", `HER OWN ENGINEERING PLAN named these files as affected: ${focus.join(", ")}. They are listed first for that reason, not as an instruction to change them.`]
          : []),
        "",
        `Test files (${Math.min(tests.length, 60)} shown):`,
        tests.slice(0, 60).join("\n") || "(none)",
        "",
        "A path under src/ or tests/ that is NOT in this listing is allowed when the objective asks " +
          "you to create it: name it in \"files\" and it becomes a new file, not an error.",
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

    const picked = extractJsonObject(selection.text);
    if (!picked) {
      return result({ status: "failed", summary: "The model did not return a usable analysis.", error: "unparseable analysis", provider: selection.provider, model: selection.model, workspace: { id: copy.id, root: copy.root } });
    }
    const requestedPaths = stringList(picked.files);
    // An EXISTING TEST is inspectable too: a later change can invalidate the
    // test that used to prove the old behaviour, and a loop that can only add
    // tests can never maintain one.
    const chosen = requestedPaths
      .filter((path) => sources.includes(path) || tests.includes(path))
      .slice(0, maxFiles);
    // A TARGET THAT DOES NOT EXIST YET IS A CREATION, NOT AN ERROR.
    //
    // This used to refuse every objective whose deliverable was a new module:
    // the selection step required an existing file, so "create project.edit"
    // died before any work. A path under src/ or tests/ that is not in the
    // listing is a legitimate create target, as long as it is safe and not a
    // redirection onto a different existing file.
    const newTargets = requestedPaths
      .filter((path) => !sources.includes(path) && !tests.includes(path))
      .filter((path) => NEW_FILE_PATTERN.test(path) && !path.split("/").includes(".."))
      .slice(0, maxFiles);
    if (chosen.length === 0 && newTargets.length === 0) {
      return result({
        status: "failed",
        summary:
          "The model chose no file: neither an existing source file nor a valid new path under " +
          "src/ or tests/.",
        error: "no files chosen",
        failure: { kind: "objective", detail: "selection returned no usable target" },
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

    /**
     * WHAT SHE WAS SHOWN, AND WHAT THE MODULE PROMISES.
     *
     * The prompt used to be one 150-line window chosen by words from the
     * objective. In a 645-line component that is a sixth of the file, and it
     * contained neither the imports at the top nor the exported interface every
     * consumer imports — so a line edit had to name numbers for lines nobody
     * had printed. Two runs did exactly that and deleted the interface.
     *
     * Two additions, both measured from the file itself rather than supplied by
     * the model: a numbered HEAD (the imports and the first declarations, so the
     * top of a big module is in front of her) and a CONTRACT listing every
     * top-level declaration with its real lines. Every range printed is
     * recorded, and `applyGeneratedEdits` refuses a range outside them.
     */
    const HEAD_LINES = 48;
    const shownRanges: Record<string, Array<[number, number]>> = {};
    const markShown = (path: string, from: number, to: number): void => {
      const list = shownRanges[path] ?? (shownRanges[path] = []);
      const clipped: [number, number] = [Math.max(1, from), Math.max(1, to)];
      const overlapping = list.find(([start, end]) => clipped[0] <= end + 1 && clipped[1] >= start - 1);
      if (!overlapping) {
        list.push(clipped);
        return;
      }
      overlapping[0] = Math.min(overlapping[0], clipped[0]);
      overlapping[1] = Math.max(overlapping[1], clipped[1]);
    };
    const numberedLines = (path: string, from: number, to: number): string =>
      originals[path]
        .split("\n")
        .slice(from - 1, to)
        .map((line, index) => `${from + index}| ${line}`)
        .join("\n");
    const fileHead = (path: string, total: number): { text: string; to: number } => {
      const to = Math.min(total, HEAD_LINES);
      return { text: numberedLines(path, 1, to), to };
    };
    /**
     * The module's contract: every top-level declaration, with its real lines —
     * and, for a class, the signatures of its members.
     *
     * H1.22: told to raise the account prompt "through AccountIntent", she found
     * the right call site, fixed her own wrong import, and then invented
     * `AccountIntent.raise({ reason })` twice. The typecheck said
     * `Property 'raise' does not exist on type 'typeof AccountIntent'` — true,
     * and useless without the real member list. A class's contract is its
     * methods, not its name.
     */
    const moduleContract = (text: string): string => {
      const lines = text.split("\n");
      const declarations = topLevelDeclarations(text);
      if (declarations.length === 0) return "  (no top-level declarations)";
      return declarations
        .map((entry) => {
          const header = `  ${entry.from}-${entry.to}  ${entry.exported ? "export " : ""}${entry.kind} ${entry.name}`;
          if (entry.kind !== "class") return header;
          const members = lines
            .slice(entry.from, entry.to)
            .map((line, index) => ({ line, number: entry.from + index + 1 }))
            .filter(({ line }) => /^\s{2}(public\s+|private\s+|protected\s+)?(static\s+)?(async\s+)?[A-Za-z_$][\w$]*\s*[(<]/.test(line))
            .filter(({ line }) => !/^\s*\/\//.test(line))
            .map(({ line, number }) => `       ${number}  ${line.trim()}`);
          return members.length > 0 ? [header, "     members:", ...members].join("\n") : header;
        })
        .join("\n");
    };
    /**
     * The modules the OBJECTIVE names, resolved against the real tree and shown
     * with their own contract.
     *
     * Both forms are read: a quoted relative specifier (`"../authIntent"`) is
     * resolved from the directory of the file being edited, and an explicit
     * `src/...` path is taken as written. Nothing is guessed and nothing is
     * invented: a name that does not resolve to a real file is simply absent,
     * and the run says which ones it could not resolve.
     */
    const namedModulePaths = (): { resolved: string[]; unresolved: string[] } => {
      const specifiers = new Set<string>();
      for (const match of trimmedObjective.matchAll(/["'`](\.{1,2}\/[\w./-]+)["'`]/g)) specifiers.add(match[1]);
      for (const match of trimmedObjective.matchAll(/\b(src\/[\w./-]+\.tsx?)\b/g)) specifiers.add(match[1]);
      const resolved: string[] = [];
      const unresolved: string[] = [];
      for (const specifier of specifiers) {
        if (specifier.startsWith("src/")) {
          const direct = sources.find((path) => path === specifier || path === `${specifier}.ts` || path === `${specifier}.tsx`);
          if (direct) resolved.push(direct);
          else unresolved.push(specifier);
          continue;
        }
        const bases = filesInspected.length > 0 ? filesInspected : ["src/"];
        const joinRelative = (fromFile: string, relative: string): string => {
          const segments = [...fromFile.split("/").slice(0, -1), ...relative.split("/")];
          const out: string[] = [];
          for (const segment of segments) {
            if (segment === "" || segment === ".") continue;
            if (segment === "..") out.pop();
            else out.push(segment);
          }
          return out.join("/");
        };
        let hit: string | undefined;
        for (const base of bases) {
          const joined = joinRelative(base, specifier);
          hit = sources.find((candidate) => candidate === joined || candidate === `${joined}.ts` || candidate === `${joined}.tsx` || candidate === `${joined}/index.ts`);
          if (hit) break;
        }
        if (hit) resolved.push(hit);
        else unresolved.push(specifier);
      }
      return { resolved: [...new Set(resolved)].filter((entry) => !filesInspected.includes(entry)).slice(0, 2), unresolved };
    };
    const namedModules = namedModulePaths();
    const namedModuleText: Record<string, string> = {};
    for (const modulePath of namedModules.resolved) {
      const content = await copy.read(modulePath);
      if (content !== null) namedModuleText[modulePath] = content;
    }
    record({
      actor: "lelu-tool-execution",
      action: "contracts.read",
      detail:
        Object.keys(namedModuleText).length > 0
          ? `Read the contract of ${Object.keys(namedModuleText).join(", ")} because the objective names it.`
          : `No module named by the objective resolved to a source file${namedModules.unresolved.length > 0 ? ` (unresolved: ${namedModules.unresolved.join(", ")})` : ""}.`,
    });
    /** The named modules' contracts and heads, as one prompt block. */
    const namedModuleBlock = (): string[] => {
      const paths = Object.keys(namedModuleText);
      if (paths.length === 0) return [];
      return [
        "",
        "MODULES THE OBJECTIVE NAMES — read from the working copy, real lines. Their API is what you may call:",
        ...paths.flatMap((modulePath) => {
          const text = namedModuleText[modulePath];
          const total = text.split("\n").length;
          const headTo = Math.min(total, 40);
          markShown(modulePath, 1, headTo);
          return [
            `\n=== ${modulePath} (${total} lines) ===`,
            "CONTRACT:",
            moduleContract(text),
            `\nHEAD (real lines 1-${headTo}):`,
            text
              .split("\n")
              .slice(0, headTo)
              .map((line, index) => `${index + 1}| ${line}`)
              .join("\n"),
          ];
        }),
      ];
    };

    const textDigest = (text: string): string => {
      let hash = 2_166_136_261;
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16_777_619);
      }
      return (hash >>> 0).toString(36);
    };
    /** A change's identity, so "the same patch again" can be told from a repair. */
    const fingerprintOf = (files: Array<{ path: string; content: string }>): string =>
      files
        .slice()
        .sort((a, b) => a.path.localeCompare(b.path))
        .map((file) => `${file.path}:${textDigest(file.content)}`)
        .join("|");
    /** States this run has already measured as failing their checks. */
    const failedStates = new Set<string>();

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
        out[path] = original === undefined || !deps.hash ? null : deps.hash(original);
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

    /* ---- implement ---- */
    const implementation = await ask("implementation", {
      system: IMPLEMENTATION_SYSTEM,
      // H1.11: a 4,096-token generation on four CPU cores did not finish inside
      // the 180 s local deadline. The call was aborted, the reply was empty, and
      // the run reported "no files" — a timeout dressed as an empty edit set.
      // A bounded edit set is what this step is for; the deadline is sized for
      // the hardware and the remainder is left to the revision loop.
      // H1.25: a cloud REASONING model spends this budget on hidden reasoning
      // before it writes a token — measured twice at exactly 2,400 completion
      // tokens with no answer text. The cap is a ceiling, not a target, so it is
      // raised for every rung rather than special-cased by provider.
      maxTokens: 8_000,
      timeoutMs: 600_000,
      temperature: 0,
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
        "FILES. Each one is a numbered window of its REAL lines, written `N| text`. The numbers are the file's own",
        "(1-based); they are what a line edit must refer to, not the position inside the window.",
        "Above each window is that file's CONTRACT: every top-level declaration it has, with its real line range.",
        "`export` means another module imports that name — deleting it breaks them, and the edit is refused.",
        "A line edit may ONLY cover lines printed here (the HEAD, or the WINDOW). A range over unprinted lines is refused.",
        ...filesInspected.map((path) => {
          const views = numberedWindows(originals[path], objective);
          const totalLines = views[0]?.totalLines ?? originals[path].split("\n").length;
          const head = views.some((view) => view.from === 1) ? null : fileHead(path, totalLines);
          for (const view of views) markShown(path, view.from, view.to);
          if (head) markShown(path, 1, head.to);
          // H1.25: an APPENDING edit needs the END of the file. Measured twice on
          // tests/chat-surface.test.ts: she chose its last line and the applier
          // refused it as never shown, because word clusters only reached the
          // middle. The tail is printed and recorded like any other window.
          const tailFrom = Math.max(1, totalLines - 24);
          const tail = views.some((view) => view.to >= totalLines - 1) ? null : numberedLines(path, tailFrom, totalLines);
          if (tail) markShown(path, tailFrom, totalLines);
          return [
            `\n=== ${path} (${totalLines} lines) ===`,
            "CONTRACT:",
            moduleContract(originals[path]),
            ...(head ? [`\nHEAD (real lines 1-${head.to}):\n${head.text}`] : []),
            ...views.map((view) => `\nWINDOW (real lines ${view.from}-${view.to}):\n${view.text}`),
            ...(tail ? [`\nTAIL (real lines ${tailFrom}-${totalLines}):\n${tail}`] : []),
          ].join("\n");
        }),
        ...(newTargets.length > 0
          ? [
              "",
              "FILES TO CREATE (they do not exist yet; use {\"path\": ..., \"create\": \"full content\"}):",
              newTargets.join("\n"),
            ]
          : []),
        ...namedModuleBlock(),
        "",
        candidateTests.length ? `Relevant existing tests: ${candidateTests.join(", ")}` : "No existing test was identified.",
        "",
        persistenceContract,
        "",
        "TEST CONTRACT (this repository, measured): global describe/it/expect DO NOT EXIST.",
        "Every test imports them:",
        '  import { describe, it } from "node:test";',
        '  import assert from "node:assert/strict";',
        "A test that uses a global fails the run with ReferenceError: describe is not defined.",
        "A real example from this repository:",
        testExemplar ? excerpt(testExemplar).slice(0, 900) : "(example unavailable)",
        "",
        "Rules:",
        '- Edit an existing file by LINE RANGE: {"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<what those lines become>"}.',
        "  lineFrom/lineTo are the numbers printed beside the lines. Copy the WHOLE lines of the range into replaceLines and change only what must change;",
        "  replaceLines must contain everything the range should become (use \"\" to delete the range). One range per edit; use several edits for several regions.",
        "  Do NOT re-add an import that the file already has elsewhere; the edit is refused if you do.",
        "- search/replace also works as a fallback: `search` must be an exact, unique snippet covering whole lines.",
        '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
        "- You MUST add or extend a node:test test under tests/ that exercises the change.",
        "- A test path you name under tests/ that does not exist yet must ALSO appear as a {\"create\": ...} edit in the same reply.",
        "- Keep the change small; it must pass a strict TypeScript build.",
        "- Reply with AT MOST ONE edit, and keep replaceLines under 20 lines. A larger change is made in several steps, not one reply.",
        "",
        'Reply as JSON: {"plan": "what you change and why, 2-5 sentences", "edits": [{"path": "...", "lineFrom": 12, "lineTo": 14, "replaceLines": "..."} or {"path": "...", "create": "..."}], "tests": ["tests/..."]}',
      ].join("\n"),
    });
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
        maxTokens: 1_200,
        timeoutMs: 600_000,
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

    const staged = applyGeneratedEdits(originals, edits, { shownRanges, preserveExports: true });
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
      ...(deps.requiredTests ?? []).filter((path) => copyTests.has(path)),
      ...namedTests.filter(testIsRunnable),
      ...candidateTests.filter((path) => copyTests.has(path) && relatedTest(path)),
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
    /**
     * A refusal she has already been given, verbatim.
     *
     * H1.22: four attempts, three refusals, and two of them were the same
     * refusal about the same invented anchor. Repeating it a third time in the
     * same words is not a repair, so the repeat is named.
     */
    let previousRefusal = "";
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
      const green = currentFiles.length > 0 && syntax.ok && testRun.ok && typecheck.ok;
      if (green) break;
      // This exact state has now been measured as failing. Remembering it is
      // what lets the next pass tell a repair from a repeat.
      failedStates.add(fingerprintOf(currentFiles));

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
          maxTokens: 1_500,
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
      const revision = await ask("revision", {
        system: IMPLEMENTATION_SYSTEM,
        // H1.25: a cloud reasoning model can spend a small cap entirely on its
        // hidden reasoning and answer with nothing. 1,500 was measured doing it.
        maxTokens: 4_000,
        timeoutMs: 600_000,
        temperature: 0,
        prompt: [
          "OBJECTIVE",
          trimmedObjective,
          "",
          "YOUR PLAN",
          plan,
          "",
          "THE CHANGE FAILED ITS CHECKS. Real output:",
          failureText.slice(0, 3_000),
          "",
          "CURRENT CONTENT OF THE FILES YOU WROTE (real line numbers, `N| text`):",
          ...Object.keys(current).map((path) => {
            // A repair needs the failure and the region it names, not the whole module:
            // the provider budget is per-minute and the failure text is the other half.
            const views = numberedWindows(current[path], objective, 70, 1);
            const totalLines = views[0]?.totalLines ?? current[path].split("\n").length;
            for (const view of views) markShown(path, view.from, view.to);
            return [
              `\n=== ${path} (${totalLines} lines; showing ${views.map((view) => `${view.from}-${view.to}`).join(", ")}) ===`,
              "CONTRACT:",
              moduleContract(current[path]),
              ...views.map((view) => view.text),
            ].join("\n");
          }),
          ...Object.keys(current).flatMap((path) =>
            (failureAnchors.get(path) ?? []).slice(0, 3).map((line) => {
              const around = windowAroundLine(current[path], line, 50);
              const total = current[path].split("\n").length;
              const from = Math.max(0, Math.min(total - 1, line - 1) - 25);
              markShown(path, from + 1, Math.min(total, from + 50));
              return `\n=== ${path} AROUND THE LINE THE CHECK NAMED (line ${line}) ===\n${around}`;
            }),
          ),
          ...namedModuleBlock(),
          // When nothing was staged, she still needs the files she read.
          ...(currentFiles.length === 0
            ? [
                "NO FILE WAS WRITTEN YET. THE FILES YOU WERE READING:",
                ...filesInspected.map((path) => `\n=== ${path} ===\n${excerpt(originals[path], objective)}`),
              ]
            : []),
          "",
          "Correct it with the SAME edit contract as before:",
          '- Edit by LINE RANGE: {"path": "...", "lineFrom": <first>, "lineTo": <last>, "replaceLines": "<what those lines become>"}.',
          "  The numbers above are the file's current lines. Copy the whole range into replaceLines.",
          "- Or search/replace: `search` is an exact, unique snippet of the current content shown; `replace` is its new text.",
          '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
          "",
          'Reply as JSON: {"plan": "what you corrected and why (2-5 sentences)", "edits": [{"path": "...", "lineFrom": 30, "lineTo": 32, "replaceLines": "..."}], "tests": ["tests/..."]}',
        ].join("\n"),
      });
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
      const reapplied = applyGeneratedEdits(current, revisionEdits, { shownRanges, preserveExports: true });
      if (!reapplied.ok) {
        mark("revision", "rejected");
        // A revision with one unusable edit used to end the run and throw away
        // every good edit in it. The refusal is now the input to the next
        // repair, so a bad path costs one pass instead of the whole objective.
        lastEditRefusal = reapplied.error;
        if (previousRefusal && reapplied.error === previousRefusal) {
          lastEditRefusal +=
            "\n\nThis is the SAME refusal as your previous attempt: the edit you sent changed nothing about it. " +
            "Do not resend it. Copy the real lines quoted above character for character, or choose a line range from the " +
            "WINDOW you were shown, and change only what the objective needs.";
          mark("revision", "rejected");
          record({
            actor: "automated-validation",
            action: "revision.refusal.repeated",
            detail: "The revision was refused for exactly the same reason as the previous one.",
          });
        }
        previousRefusal = reapplied.error;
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
      /*
       * AN IDENTICAL PATCH IS NOT A REPAIR.
       *
       * H1.21 runs 5 and 7 produced the same patch byte for byte, in two
       * separate processes, and each answered the same failing typecheck with
       * the same five lines. Asking again with the same input cannot help, so
       * the repeat is named as a repeat and counts against the budget instead
       * of being quietly measured a third time.
       */
      if (failedStates.has(fingerprintOf(currentFiles))) {
        mark("revision", "rejected");
        lastEditRefusal =
          "This revision is byte-for-byte the identical change that already failed its checks above. Nothing about it differs, " +
          "so every error returns exactly the same. Read the failure output and change the specific thing it names — a different " +
          "line, a different value, or a different file — instead of resending the same lines.";
        record({
          actor: "automated-validation",
          action: "revision.duplicate",
          detail: "The revision reproduced a change this run had already measured as failing; it was not measured again.",
        });
        if (revisions >= maxRevisions + 1) {
          return result({
            status: "failed",
            summary: `The revision repeated a change that had already failed: ${lastEditRefusal}`,
            error: "duplicate revision",
            failure: { kind: "invalid-edits", detail: lastEditRefusal },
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
