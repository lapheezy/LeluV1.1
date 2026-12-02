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
  | "invalid-edits"
  | "checks-failed"
  | "workspace";

/** One model call, kept whole. Never summarised away. */
export interface ModelReplyRecord {
  at: number;
  purpose: "selection" | "implementation" | "revision" | "json-repair";
  ok: boolean;
  provider?: string;
  model?: string;
  finishReason?: string;
  truncated?: boolean;
  usage?: { promptTokens: number | null; completionTokens: number | null };
  text: string;
  error?: string;
  durationMs?: number;
}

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
function excerpt(content: string): string {
  if (content.length <= MAX_FILE_CHARS) return content;
  return `${content.slice(0, MAX_FILE_CHARS)}\n… [truncated for the prompt; the full file is preserved and edits apply to it]`;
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
  search?: string;
  replace?: string;
  create?: string;
}

/** Apply an edit set to the inspected contents. Pure; reports the first unusable edit. */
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
    if (typeof edit.search !== "string" || typeof edit.replace !== "string" || edit.search.length === 0) {
      return { ok: false, error: `Edit ${index + 1} on ${path} needs non-empty "search" and a "replace" string.` };
    }
    const occurrences = working[path].split(edit.search).length - 1;
    if (occurrences !== 1) {
      return {
        ok: false,
        error: `Edit ${index + 1} on ${path}: the search text matches ${occurrences} times (it must match exactly once).`,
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

  /** Keep the reply whole: text, provider metadata and any error. */
  const capture = (purpose: ModelReplyRecord["purpose"], reply: ReasonResult): void => {
    replies.push({
      at: now(),
      purpose,
      ok: reply.ok,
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

    const candidates = rankCandidatePaths(trimmedObjective, sources);
    const selection = await reason({
      system: SELECTION_SYSTEM,
      maxTokens: 1_200,
      temperature: 0,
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
        "A path under src/ or tests/ that is NOT in this listing is allowed when the objective asks " +
          "you to create it: name it in \"files\" and it becomes a new file, not an error.",
        "",
        'Reply as JSON: {"files": ["src/..."], "issue": "what in these files relates to the objective (2-4 sentences)", "plan": "the smallest change that addresses it (2-4 sentences)", "tests": ["tests/....test.ts"]}',
      ].join("\n"),
    });
    capture("selection", selection);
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
    const chosen = requestedPaths
      .filter((path) => sources.includes(path))
      .slice(0, maxFiles);
    // A TARGET THAT DOES NOT EXIST YET IS A CREATION, NOT AN ERROR.
    //
    // This used to refuse every objective whose deliverable was a new module:
    // the selection step required an existing file, so "create project.edit"
    // died before any work. A path under src/ or tests/ that is not in the
    // listing is a legitimate create target, as long as it is safe and not a
    // redirection onto a different existing file.
    const newTargets = requestedPaths
      .filter((path) => !sources.includes(path))
      .filter((path) => NEW_FILE_PATTERN.test(path) && !path.split("/").includes(".."))
      .filter((path) => !tests.includes(path))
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

    /* ---- implement ---- */
    const implementation = await reason({
      system: IMPLEMENTATION_SYSTEM,
      // A whole module plus its test does not fit in a small completion
      // budget; truncation used to look like "unparseable". The reply's
      // finishReason is now recorded either way.
      maxTokens: 4_096,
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
        "FILES (exact current content):",
        ...filesInspected.map((path) => `\n=== ${path} ===\n${excerpt(originals[path])}`),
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
        "TEST CONTRACT (this repository, measured): global describe/it/expect DO NOT EXIST.",
        "Every test imports them:",
        '  import { describe, it } from "node:test";',
        '  import assert from "node:assert/strict";',
        "A test that uses a global fails the run with ReferenceError: describe is not defined.",
        "A real example from this repository:",
        testExemplar ? excerpt(testExemplar).slice(0, 900) : "(example unavailable)",
        "",
        "Rules:",
        "- Edit existing files ONLY with search/replace: `search` is an exact, unique snippet; `replace` is its new text.",
        '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
        "- You MUST add or extend a node:test test under tests/ that exercises the change.",
        "- Keep the change small; it must pass a strict TypeScript build.",
        "",
        'Reply as JSON: {"plan": "what you change and why, 2-5 sentences", "edits": [{"path": "...", "search": "...", "replace": "..."} or {"path": "...", "create": "..."}], "tests": ["tests/..."]}',
      ].join("\n"),
    });
    capture("implementation", implementation);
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
      const repair = await reason({
        system: IMPLEMENTATION_SYSTEM,
        maxTokens: 3_000,
        temperature: 0,
        prompt: [
          "Your previous reply could not be parsed as ONE JSON object.",
          implementation.truncated ? "It was cut off by the token limit." : "",
          "Return ONLY the JSON object, with no prose and no code fences. Keep it compact.",
          "Your previous reply:",
          implementation.text.slice(-4_000),
        ].join("\n"),
      });
      capture("json-repair", repair);
      if (repair.ok) answer = extractJsonObject(repair.text);
      if (!answer) {
        const kind: RunFailureKind = implementation.truncated ? "truncated" : "malformed-output";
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
    const edits = Array.isArray(answer.edits) ? (answer.edits as GeneratedEdit[]) : [];
    if (edits.length === 0) {
      return result({ status: "failed", summary: `The model (${provider}/${model}) proposed no edits.`, error: "no edits", provider, model, issue, plan, filesInspected, workspace: { id: copy.id, root: copy.root } });
    }

    const staged = applyGeneratedEdits(originals, edits);
    if (!staged.ok) {
      record({ actor: "automated-validation", action: "change.rejected", detail: staged.error });
      return result({ status: "failed", summary: `The generated edits are unusable: ${staged.error}`, error: staged.error, provider, model, issue, plan, filesInspected, workspace: { id: copy.id, root: copy.root } });
    }
    let currentFiles = staged.files;
    for (const file of currentFiles) await copy.write(file.path, file.content);
    record({ actor: "lelu-tool-execution", action: "change.staged", detail: `Wrote ${currentFiles.map((file) => file.path).join(", ")} into ${copy.root}.` });

    let relevantTests = [...new Set([
      ...candidateTests,
      ...stringList(answer.tests).filter((path) => TEST_FILE_PATTERN.test(path)),
      ...currentFiles.filter((file) => file.created && TEST_FILE_PATTERN.test(file.path)).map((file) => file.path),
    ])];

    /* ---- check, then revise at most `maxRevisions` times ---- */
    let revisions = 0;
    /** Why her last edit set was refused, fed into the next repair. */
    let lastEditRefusal = "";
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

      const green = syntax.ok && testRun.ok && typecheck.ok;
      if (green) break;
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
      ].join("\n");
      const current: Record<string, string> = {};
      for (const file of currentFiles) current[file.path] = file.content;
      const revision = await reason({
        system: IMPLEMENTATION_SYSTEM,
        maxTokens: 4_096,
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
          "CURRENT CONTENT OF THE FILES YOU WROTE:",
          ...Object.keys(current).map((path) => `\n=== ${path} ===\n${excerpt(current[path])}`),
          "",
          "Correct it with the SAME edit contract as before:",
          "- Edit existing files ONLY with search/replace: `search` is an exact, unique snippet of the current content shown; `replace` is its new text.",
          '- New files: {"path": "src/...ts" or "tests/...test.ts", "create": "full content"}.',
          "",
          'Reply as JSON: {"plan": "what you corrected and why (2-5 sentences)", "edits": [{"path": "...", "search": "...", "replace": "..."}], "tests": ["tests/..."]}',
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
      const revisionAnswer = extractJsonObject(revision.text);
      const revisionEdits = revisionAnswer && Array.isArray(revisionAnswer.edits)
        ? (revisionAnswer.edits as GeneratedEdit[])
        : [];
      if (revisionEdits.length === 0) {
        return result({
          status: "failed",
          summary: "The revision proposed no usable edits.",
          error: "unusable revision",
          provider,
          model,
          issue,
          plan,
          filesInspected,
          revisions,
          workspace: { id: copy.id, root: copy.root },
        });
      }
      const reapplied = applyGeneratedEdits(current, revisionEdits);
      if (!reapplied.ok) {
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
      for (const file of reapplied.files) await copy.write(file.path, file.content);
      currentFiles = [
        ...currentFiles.map((file) => {
          const revised = reapplied.files.find((entry) => entry.path === file.path);
          return revised ? { ...file, content: revised.content } : file;
        }),
        ...reapplied.files
          .filter((file) => !currentFiles.some((stagedFile) => stagedFile.path === file.path))
          .map((file) => ({ path: file.path, content: file.content, created: true })),
      ];
      relevantTests = [...new Set([...relevantTests, ...stringList(revisionAnswer?.tests).filter((path) => TEST_FILE_PATTERN.test(path))])];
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
