/**
 * ==========================================================
 * LÉLU — PROJECT.EDIT (H1.6)
 *
 * The deterministic source editor the engineering loop needs.
 * Before this module, an edit was "whatever the model replied";
 * now an edit is a typed operation whose match, hash, diff and
 * result are computed from the file itself.
 *
 * WHAT IT GUARANTEES
 *
 *   • The path is repository-relative and §validated: no
 *     absolute path, no `..`, no backslash, no NUL, no `.git/`
 *     and no `.lelu-runtime/`. Traversal is refused by name,
 *     not sanitised into something else.
 *   • A modification must match EXACTLY ONCE. Zero matches and
 *     two matches are refusals with the count, never a guess.
 *     (An explicit `tolerantIndent` mode matches on trimmed
 *     lines and re-indents the replacement, which is how the
 *     existing tool survived model indentation; it still has
 *     to be unique.)
 *   • A stale target is refused: when the caller says what it
 *     expects the file to hash to, a different file is not
 *     edited.
 *   • Every operation is applied to an in-memory plan first.
 *     Nothing is written until every operation in the set is
 *     valid, so a bad second edit cannot leave the first one
 *     behind.
 *   • Writes are performed by an injected filesystem port that
 *     is required to be atomic (temp + rename). After writing,
 *     the content is READ BACK and hashed; a mismatch rolls the
 *     whole set back from the captured originals.
 *   • The result carries before/after SHA-256, line counts, a
 *     unified patch, the file outcomes and an audit entry per
 *     operation — the same record the change set is built from.
 *
 * WHAT IT CANNOT DO
 *
 * It has no notion of "the real project". It writes wherever
 * the port's root says, and every port in LÉLU's runtime is a
 * workspace or an isolated copy. Applying a change set to the
 * real project is a different, owner-authorized act.
 * ==========================================================
 */

/** One typed edit. `create` writes a new file; the rest modify one. */
export type ProjectEditOperation =
  | {
      op: "create";
      path: string;
      content: string;
      /** Default "refuse": an existing file is never silently replaced by a create. */
      ifExists?: "refuse" | "replace";
    }
  | {
      op: "replace";
      path: string;
      search: string;
      replace: string;
      /** Match on trimmed lines when the exact text is absent (still must be unique). */
      tolerantIndent?: boolean;
      /** Refuse when the file's current SHA-256 is not this. */
      expectedSha256?: string;
    }
  | {
      op: "patch";
      path: string;
      /** Ordered replacements, each of which must match exactly once. */
      hunks: Array<{ search: string; replace: string; tolerantIndent?: boolean }>;
      expectedSha256?: string;
    }
  | {
      op: "insert";
      path: string;
      at: "start" | "end" | { afterLine: number };
      content: string;
      expectedSha256?: string;
    }
  | {
      op: "remove";
      path: string;
      search: string;
      tolerantIndent?: boolean;
      expectedSha256?: string;
    };

export type ProjectEditCode =
  | "invalid-path"
  | "outside-scope"
  | "empty-edit-set"
  | "missing-file"
  | "file-exists"
  | "missing-search"
  | "ambiguous-search"
  | "stale-target"
  | "no-op"
  | "write-failed"
  | "verification-failed";

export interface ProjectEditFileOutcome {
  path: string;
  operation: ProjectEditOperation["op"];
  status: "created" | "modified" | "deleted" | "unchanged";
  beforeSha256: string | null;
  afterSha256: string | null;
  beforeLines: number;
  afterLines: number;
  addedLines: number;
  removedLines: number;
  patch: string;
  /** 1-based line where the change landed, when it is one contiguous region. */
  line: number | null;
}

export interface ProjectEditAuditEntry {
  at: number;
  actor: "lelu-tool-execution";
  action: string;
  detail: string;
  path?: string;
  beforeSha256?: string | null;
  afterSha256?: string | null;
}

export interface ProjectEditSuccess {
  ok: true;
  editId: string;
  /** Digest of the resulting file set: identical inputs produce identical digests. */
  digest: string;
  files: ProjectEditFileOutcome[];
  addedLines: number;
  removedLines: number;
  patch: string;
  audit: ProjectEditAuditEntry[];
  /** True when the port is rooted outside the real project (always, for workspace ports). */
  realProjectTouched: false;
}

export interface ProjectEditRefusal {
  ok: false;
  code: ProjectEditCode;
  error: string;
  /** Which operation (0-based) was refused, when one was. */
  index?: number;
  path?: string;
  /** Match count for the search-related codes. */
  matches?: number;
  audit: ProjectEditAuditEntry[];
  realProjectTouched: false;
}

export type ProjectEditResult = ProjectEditSuccess | ProjectEditRefusal;

/** The filesystem the editor is allowed to use. Implementations must write atomically. */
export interface ProjectEditFs {
  /** Root the port is confined to; reported, never trusted from the caller. */
  readonly root: string;
  read(path: string): Promise<string | null>;
  /** Must write atomically: temp file in the same directory, then rename. */
  write(path: string, content: string): Promise<void>;
  remove(path: string): Promise<void>;
  /** SHA-256 of the UTF-8 content, hex. */
  sha256(content: string): string;
}

export interface ProjectEditDeps {
  fs: ProjectEditFs;
  now?: () => number;
  /** Where audit entries go. Receives every entry the result also returns. */
  audit?: (entry: ProjectEditAuditEntry) => void;
  /** Scope the caller asked for, e.g. ["src", "tests"]. Default: any validated path. */
  allowedPrefixes?: string[];
}

const FORBIDDEN_SEGMENTS = new Set([".git", ".lelu-runtime", "node_modules", ".lelu-sandbox"]);
const ALLOWED_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "json",
  "jsonc",
  "css",
  "md",
  "txt",
  "yml",
  "yaml",
  "html",
  "svg",
  "sh",
]);

/**
 * Validate a repository-relative path and return it, or refuse with the reason.
 * Pure and total: no filesystem, no normalisation that hides an escape.
 */
export function validateRepositoryPath(
  raw: string,
  allowedPrefixes: string[] = [],
): { ok: true; path: string } | { ok: false; code: ProjectEditCode; error: string } {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, code: "invalid-path", error: "A path is required." };
  }
  const path = raw.trim();
  if (path.length > 400) {
    return { ok: false, code: "invalid-path", error: `The path is too long (${path.length} characters).` };
  }
  if (path.includes("\0")) {
    return { ok: false, code: "invalid-path", error: "A path may not contain a NUL byte." };
  }
  if (path.includes("\\")) {
    return { ok: false, code: "invalid-path", error: `"${path}" uses backslashes; paths are repository-relative with "/".` };
  }
  if (path.startsWith("/") || /^[A-Za-z]:/.test(path)) {
    return { ok: false, code: "outside-scope", error: `"${path}" is absolute. Only repository-relative paths are edited.` };
  }
  if (path.startsWith("./")) {
    return { ok: false, code: "invalid-path", error: `"${path}" must not start with "./".` };
  }
  const segments = path.split("/");
  if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
    return {
      ok: false,
      code: "outside-scope",
      error: `"${path}" contains an empty, "." or ".." segment, which would leave the workspace.`,
    };
  }
  const forbidden = segments.find((segment) => FORBIDDEN_SEGMENTS.has(segment));
  if (forbidden) {
    return { ok: false, code: "outside-scope", error: `"${path}" is inside "${forbidden}", which project.edit never touches.` };
  }
  if (!/^[A-Za-z0-9_.@+-]+(\/[A-Za-z0-9_.@+-]+)*$/.test(path)) {
    return { ok: false, code: "invalid-path", error: `"${path}" contains characters a source path cannot contain.` };
  }
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  if (!path.includes(".") || !ALLOWED_EXTENSIONS.has(extension)) {
    return {
      ok: false,
      code: "invalid-path",
      error: `"${path}" is not a text source file (allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}).`,
    };
  }
  if (allowedPrefixes.length > 0 && !allowedPrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix.replace(/\/+$/, "")}/`))) {
    return {
      ok: false,
      code: "outside-scope",
      error: `"${path}" is outside the allowed scope (${allowedPrefixes.join(", ")}).`,
    };
  }
  return { ok: true, path };
}

/** Lines of a text, without inventing a trailing empty line. */
export function lineCount(text: string): number {
  if (text === "") return 0;
  const lines = text.split("\n");
  return lines[lines.length - 1] === "" ? lines.length - 1 : lines.length;
}

function lineOffsets(lines: string[]): number[] {
  const offsets: number[] = [0];
  for (const line of lines) offsets.push(offsets[offsets.length - 1] + line.length + 1);
  return offsets;
}

interface Located {
  start: number;
  end: number;
  replacement: string;
  line: number;
  tolerant: boolean;
}

/**
 * Locate one search string in a file: exact unique match first, then — only when
 * asked — a unique match of the same trimmed lines, re-indented to the file.
 */
export function locateEdit(
  content: string,
  search: string,
  replace: string,
  tolerantIndent = false,
): { ok: true; located: Located } | { ok: false; matches: number } {
  if (search.length === 0) return { ok: false, matches: 0 };
  const exact = content.split(search).length - 1;
  if (exact === 1) {
    const start = content.indexOf(search);
    return {
      ok: true,
      located: { start, end: start + search.length, replacement: replace, line: content.slice(0, start).split("\n").length, tolerant: false },
    };
  }
  if (exact > 1) return { ok: false, matches: exact };
  if (!tolerantIndent) return { ok: false, matches: 0 };

  const wanted = search.split("\n").map((line) => line.trim());
  while (wanted.length && wanted[0] === "") wanted.shift();
  while (wanted.length && wanted[wanted.length - 1] === "") wanted.pop();
  if (wanted.length === 0) return { ok: false, matches: 0 };

  const lines = content.split("\n");
  const hits: number[] = [];
  for (let index = 0; index + wanted.length <= lines.length; index += 1) {
    if (wanted.every((text, offset) => lines[index + offset].trim() === text)) hits.push(index);
  }
  if (hits.length !== 1) return { ok: false, matches: hits.length };

  const first = hits[0];
  const offsets = lineOffsets(lines);
  const start = offsets[first];
  const end = offsets[first + wanted.length] - 1;
  const fileIndent = /^\s*/.exec(lines[first])?.[0] ?? "";
  const searchFirst = search.split("\n").find((line) => line.trim()) ?? "";
  const searchIndent = /^\s*/.exec(searchFirst)?.[0] ?? "";
  const replacement = replace
    .split("\n")
    .map((line) => {
      if (line.trim() === "") return line;
      if (fileIndent.length >= searchIndent.length) {
        return fileIndent.slice(0, fileIndent.length - searchIndent.length) + line;
      }
      return line.trimStart();
    })
    .join("\n");
  return { ok: true, located: { start, end, replacement, line: first + 1, tolerant: true } };
}

/** A compact unified patch: common prefix and suffix kept as context. */
export function unifiedPatch(path: string, before: string, after: string): string {
  if (before === after) return "";
  const beforeLines = before === "" ? [] : before.replace(/\n$/, "").split("\n");
  const afterLines = after === "" ? [] : after.replace(/\n$/, "").split("\n");
  let prefix = 0;
  while (prefix < beforeLines.length && prefix < afterLines.length && beforeLines[prefix] === afterLines[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < beforeLines.length - prefix &&
    suffix < afterLines.length - prefix &&
    beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const removed = beforeLines.slice(prefix, beforeLines.length - suffix);
  const added = afterLines.slice(prefix, afterLines.length - suffix);
  const context = 3;
  const from = Math.max(0, prefix - context);
  const beforeEnd = Math.min(beforeLines.length, beforeLines.length - suffix + context);
  const hunk = [
    `@@ -${from + 1},${Math.max(0, beforeEnd - from)} +${from + 1},${Math.max(0, beforeEnd - from - removed.length + added.length)} @@`,
    ...beforeLines.slice(from, prefix).map((line) => ` ${line}`),
    ...removed.map((line) => `-${line}`),
    ...added.map((line) => `+${line}`),
    ...beforeLines.slice(beforeLines.length - suffix, beforeEnd).map((line) => ` ${line}`),
  ];
  return [
    `--- a/${path}`,
    `+++ b/${path}`,
    ...hunk,
  ].join("\n");
}

/** Canonical text the change-set digest is computed over. */
export function canonicalEditDigestInput(files: ProjectEditFileOutcome[]): string {
  return JSON.stringify(
    [...files]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((file) => ({
        path: file.path,
        status: file.status,
        before: file.beforeSha256,
        after: file.afterSha256,
      })),
  );
}

export interface PlannedFile {
  path: string;
  operation: ProjectEditOperation["op"];
  before: string | null;
  after: string | null;
  line: number | null;
}

type PlanResult =
  | { ok: true; files: PlannedFile[] }
  | { ok: false; code: ProjectEditCode; error: string; index?: number; path?: string; matches?: number };

/**
 * Turn a set of operations into the exact before/after content of every file,
 * in memory. No I/O. Every operation sees the result of the ones before it, so
 * a patch can edit what an earlier operation wrote.
 */
export function planProjectEdits(
  operations: ProjectEditOperation[],
  snapshot: Record<string, string | null>,
  sha256: (content: string) => string,
): PlanResult {
  const working: Record<string, string | null> = { ...snapshot };
  /** Every path an operation reached, with the operation and line it last used. */
  const touched = new Map<string, { operation: ProjectEditOperation["op"]; line: number | null }>();
  let line: number | null = null;

  for (const [index, operation] of operations.entries()) {
    const checked = validateRepositoryPath(String(operation.path ?? ""));
    if (!checked.ok) {
      return { ok: false, code: checked.code, error: `Edit ${index + 1}: ${checked.error}`, index, path: operation.path };
    }
    const path = checked.path;
    const before = working[path] ?? null;
    touched.set(path, { operation: operation.op, line: null });

    if (operation.op === "create") {
      if (before !== null && operation.ifExists !== "replace") {
        return {
          ok: false,
          code: "file-exists",
          error: `Edit ${index + 1}: ${path} already exists. Creating it would replace the file; use a replace or patch operation.`,
          index,
          path,
        };
      }
      if (typeof operation.content !== "string") {
        return { ok: false, code: "no-op", error: `Edit ${index + 1}: create needs content.`, index, path };
      }
      working[path] = operation.content;
      line = null;
      touched.set(path, { operation: operation.op, line: null });
      continue;
    }

    if (before === null) {
      return {
        ok: false,
        code: "missing-file",
        error: `Edit ${index + 1}: ${path} does not exist in this workspace. Creating it needs a create operation.`,
        index,
        path,
      };
    }
    if (operation.expectedSha256 && operation.expectedSha256 !== sha256(before)) {
      return {
        ok: false,
        code: "stale-target",
        error:
          `Edit ${index + 1}: ${path} is not the file this edit was written against ` +
          `(expected ${operation.expectedSha256.slice(0, 12)}…, found ${sha256(before).slice(0, 12)}…). Nothing was changed.`,
        index,
        path,
      };
    }

    if (operation.op === "insert") {
      const at = operation.at;
      let next: string;
      if (at === "start") {
        next = operation.content + before;
        line = 1;
      } else if (at === "end") {
        const separator = before === "" || before.endsWith("\n") ? "" : "\n";
        next = before + separator + operation.content;
        line = lineCount(before) + 1;
      } else {
        const target = Math.floor(Number(at?.afterLine));
        const lines = before.split("\n");
        if (!Number.isFinite(target) || target < 0 || target > lines.length) {
          return {
            ok: false,
            code: "missing-search",
            error: `Edit ${index + 1}: afterLine ${String(at?.afterLine)} is outside ${path} (0–${lines.length}).`,
            index,
            path,
          };
        }
        lines.splice(target, 0, operation.content.replace(/\n$/, ""));
        next = lines.join("\n");
        line = target + 1;
      }
      if (next === before) {
        return { ok: false, code: "no-op", error: `Edit ${index + 1}: inserting that content into ${path} changes nothing.`, index, path };
      }
      working[path] = next;
      touched.set(path, { operation: operation.op, line });
      continue;
    }

    if (operation.op === "replace") {
      if (typeof operation.search !== "string" || typeof operation.replace !== "string" || operation.search === "") {
        return {
          ok: false,
          code: "missing-search",
          error: `Edit ${index + 1}: replace on ${path} needs non-empty "search" and a "replace" string.`,
          index,
          path,
        };
      }
      const found = locateEdit(before, operation.search, operation.replace, operation.tolerantIndent === true);
      if (!found.ok) {
        return {
          ok: false,
          code: found.matches === 0 ? "missing-search" : "ambiguous-search",
          error:
            found.matches === 0
              ? `Edit ${index + 1}: the search text does not occur in ${path}. Copy it exactly from the file.`
              : `Edit ${index + 1}: the search text occurs ${found.matches} times in ${path}; include more lines so it is unique.`,
          index,
          path,
          matches: found.matches,
        };
      }
      const next = before.slice(0, found.located.start) + found.located.replacement + before.slice(found.located.end);
      if (next === before) {
        return { ok: false, code: "no-op", error: `Edit ${index + 1}: that replacement leaves ${path} unchanged.`, index, path };
      }
      working[path] = next;
      line = found.located.line;
      touched.set(path, { operation: operation.op, line });
      continue;
    }

    if (operation.op === "patch") {
      const hunks = Array.isArray(operation.hunks) ? operation.hunks : [];
      if (hunks.length === 0) {
        return { ok: false, code: "empty-edit-set", error: `Edit ${index + 1}: patch on ${path} has no hunks.`, index, path };
      }
      let next = before;
      let firstLine: number | null = null;
      for (const [hunkIndex, hunk] of hunks.entries()) {
        if (typeof hunk?.search !== "string" || typeof hunk?.replace !== "string" || hunk.search === "") {
          return {
            ok: false,
            code: "missing-search",
            error: `Edit ${index + 1}, hunk ${hunkIndex + 1}: a patch hunk needs non-empty "search" and a "replace" string.`,
            index,
            path,
          };
        }
        const found = locateEdit(next, hunk.search, hunk.replace, hunk.tolerantIndent === true);
        if (!found.ok) {
          return {
            ok: false,
            code: found.matches === 0 ? "missing-search" : "ambiguous-search",
            error:
              found.matches === 0
                ? `Edit ${index + 1}, hunk ${hunkIndex + 1}: the search text does not occur in ${path} at that point.`
                : `Edit ${index + 1}, hunk ${hunkIndex + 1}: the search text occurs ${found.matches} times in ${path}; make it unique.`,
            index,
            path,
            matches: found.matches,
          };
        }
        next = next.slice(0, found.located.start) + found.located.replacement + next.slice(found.located.end);
        if (firstLine === null) firstLine = found.located.line;
      }
      if (next === before) {
        return { ok: false, code: "no-op", error: `Edit ${index + 1}: the patch leaves ${path} unchanged.`, index, path };
      }
      working[path] = next;
      line = firstLine;
      touched.set(path, { operation: operation.op, line });
      continue;
    }

    if (operation.op === "remove") {
      if (typeof operation.search !== "string" || operation.search === "") {
        return { ok: false, code: "missing-search", error: `Edit ${index + 1}: remove on ${path} needs a search string.`, index, path };
      }
      const found = locateEdit(before, operation.search, "", operation.tolerantIndent === true);
      if (!found.ok) {
        return {
          ok: false,
          code: found.matches === 0 ? "missing-search" : "ambiguous-search",
          error:
            found.matches === 0
              ? `Edit ${index + 1}: the text to remove does not occur in ${path}.`
              : `Edit ${index + 1}: the text to remove occurs ${found.matches} times in ${path}; include more lines.`,
          index,
          path,
          matches: found.matches,
        };
      }
      working[path] = before.slice(0, found.located.start) + before.slice(found.located.end);
      line = found.located.line;
      touched.set(path, { operation: operation.op, line });
      continue;
    }

    return {
      ok: false,
      code: "no-op",
      error: `Edit ${index + 1}: "${String((operation as { op?: string }).op)}" is not a project.edit operation.`,
      index,
      path,
    };
  }

  const files: PlannedFile[] = [];
  for (const [path, record] of touched) {
    const before = snapshot[path] ?? null;
    const after = working[path] ?? null;
    if (before === after) continue;
    files.push({ path, operation: record.operation, before, after, line: record.line });
  }
  if (files.length === 0) {
    return { ok: false, code: "no-op", error: "The edit set changes nothing in the workspace." };
  }
  return { ok: true, files };
}

export function describeFileOutcome(planned: PlannedFile, sha256: (content: string) => string): ProjectEditFileOutcome {
  const before = planned.before ?? "";
  const after = planned.after ?? "";
  const status: ProjectEditFileOutcome["status"] =
    planned.before === null ? (planned.after === null ? "unchanged" : "created")
      : planned.after === null ? "deleted"
        : "modified";
  const beforeLines = planned.before === null ? 0 : lineCount(before);
  const afterLines = planned.after === null ? 0 : lineCount(after);
  const patch = unifiedPatch(planned.path, before, after);
  const addedMatches = patch.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++")).length;
  const removedMatches = patch.split("\n").filter((line) => line.startsWith("-") && !line.startsWith("---")).length;
  return {
    path: planned.path,
    operation: planned.operation,
    status,
    beforeSha256: planned.before === null ? null : sha256(before),
    afterSha256: planned.after === null ? null : sha256(after),
    beforeLines,
    afterLines,
    addedLines: planned.after === null ? 0 : Math.max(addedMatches, Math.max(0, afterLines - beforeLines)),
    removedLines: planned.after === null ? beforeLines : Math.max(removedMatches, Math.max(0, beforeLines - afterLines)),
    patch,
    line: planned.line,
  };
}

/**
 * Apply an edit set through a confined filesystem port.
 *
 * All-or-nothing: every operation is planned before a byte is written; after
 * writing, each file is read back and compared to its planned hash; any failure
 * restores what was captured before the first write.
 */
export async function applyProjectEdit(
  operations: ProjectEditOperation[],
  deps: ProjectEditDeps,
): Promise<ProjectEditResult> {
  const now = deps.now ?? Date.now;
  const audit: ProjectEditAuditEntry[] = [];
  const record = (entry: Omit<ProjectEditAuditEntry, "at" | "actor">): void => {
    const full: ProjectEditAuditEntry = { at: now(), actor: "lelu-tool-execution", ...entry };
    audit.push(full);
    try {
      deps.audit?.(full);
    } catch {
      /* an audit sink must never break an edit; the entries are returned anyway */
    }
  };
  const refuse = (code: ProjectEditCode, error: string, extra: Partial<ProjectEditRefusal> = {}): ProjectEditRefusal => {
    record({ action: "project.edit.refused", detail: error, ...(extra.path ? { path: extra.path } : {}) });
    return { ok: false, code, error, audit, realProjectTouched: false, ...extra };
  };

  if (!Array.isArray(operations) || operations.length === 0) {
    return refuse("empty-edit-set", "No edits were supplied, so nothing was changed.");
  }
  if (operations.length > 50) {
    return refuse("empty-edit-set", "An edit set is limited to 50 operations.");
  }

  const paths: string[] = [];
  for (const operation of operations) {
    const checked = validateRepositoryPath(String(operation?.path ?? ""), deps.allowedPrefixes);
    if (!checked.ok) return refuse(checked.code, checked.error, { path: String(operation?.path ?? "") });
    paths.push(checked.path);
  }

  const unique = [...new Set(paths)];
  const snapshot: Record<string, string | null> = {};
  for (const path of unique) {
    try {
      snapshot[path] = await deps.fs.read(path);
    } catch (error) {
      return refuse("missing-file", `Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`, { path });
    }
  }

  const plan = planProjectEdits(operations, snapshot, deps.fs.sha256);
  if (!plan.ok) return refuse(plan.code, plan.error, { ...(plan.index !== undefined ? { index: plan.index } : {}), ...(plan.path ? { path: plan.path } : {}), ...(plan.matches !== undefined ? { matches: plan.matches } : {}) });

  // Record the plan before touching the disk: a crash mid-write leaves evidence
  // of what was intended, and the rollback map is built from the same snapshot.
  const captured = new Map<string, string | null>();
  for (const file of plan.files) captured.set(file.path, snapshot[file.path] ?? null);
  for (const file of plan.files) {
    record({
      action: "project.edit.staged",
      detail: `${file.operation} ${file.path} (${file.before === null ? "new file" : `${lineCount(file.before)} lines`} → ${file.after === null ? "removed" : `${lineCount(file.after)} lines`})`,
      path: file.path,
      beforeSha256: file.before === null ? null : deps.fs.sha256(file.before),
      afterSha256: file.after === null ? null : deps.fs.sha256(file.after),
    });
  }

  const written: string[] = [];
  try {
    for (const file of plan.files) {
      if (file.after === null) {
        await deps.fs.remove(file.path);
      } else {
        await deps.fs.write(file.path, file.after);
      }
      written.push(file.path);
    }
  } catch (error) {
    const restored: string[] = [];
    for (const path of written.reverse()) {
      const original = captured.get(path) ?? null;
      try {
        if (original === null) await deps.fs.remove(path);
        else await deps.fs.write(path, original);
        restored.push(path);
      } catch {
        /* reported below as a rollback failure */
      }
    }
    return refuse(
      "write-failed",
      `The write failed (${error instanceof Error ? error.message : String(error)}). ` +
        `Rolled back ${restored.length} of ${written.length} file(s): ${restored.join(", ") || "none"}.`,
    );
  }

  // Read back, hash, compare. A port that lies about a write is caught here.
  for (const file of plan.files) {
    let actual: string | null = null;
    try {
      actual = await deps.fs.read(file.path);
    } catch {
      actual = null;
    }
    const planned = file.after;
    const matches = planned === null ? actual === null : actual !== null && actual === planned;
    if (!matches) {
      const restored: string[] = [];
      for (const path of [...written].reverse()) {
        const original = captured.get(path) ?? null;
        try {
          if (original === null) await deps.fs.remove(path);
          else await deps.fs.write(path, original);
          restored.push(path);
        } catch {
          /* reported as a rollback failure */
        }
      }
      return refuse(
        "verification-failed",
        `After writing, ${file.path} did not match the planned content. ` +
          `Rolled back ${restored.length} of ${written.length} file(s).`,
        { path: file.path },
      );
    }
  }

  const outcomes = plan.files.map((file) => describeFileOutcome(file, deps.fs.sha256));
  for (const outcome of outcomes) {
    record({
      action: "project.edit.applied",
      detail: `${outcome.status} ${outcome.path} (+${outcome.addedLines}/-${outcome.removedLines})`,
      path: outcome.path,
      beforeSha256: outcome.beforeSha256,
      afterSha256: outcome.afterSha256,
    });
  }

  const digest = deps.fs.sha256(canonicalEditDigestInput(outcomes));
  return {
    ok: true,
    editId: `edit-${digest.slice(0, 16)}`,
    digest,
    files: outcomes,
    addedLines: outcomes.reduce((sum, file) => sum + file.addedLines, 0),
    removedLines: outcomes.reduce((sum, file) => sum + file.removedLines, 0),
    patch: outcomes.map((file) => file.patch).join("\n"),
    audit,
    realProjectTouched: false,
  };
}
