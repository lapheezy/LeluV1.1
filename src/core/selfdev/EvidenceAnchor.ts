/**
 * ==========================================================
 * LÉLU — HARNESS-OWNED EVIDENCE ANCHORS (H1.28)
 *
 * H1.26/H1.27 measured the failure this module removes: a 3B
 * model was asked to copy a file path and a line number out of
 * evidence, and it could not. It cited a journal lesson id where
 * an evidence line was required, twice, and every retry phrased
 * the same requirement differently.
 *
 * The requirement was in the wrong place. Choosing WHAT is wrong
 * is reasoning; turning a claim into a checked source location is
 * arithmetic over real bytes. So the harness does the second:
 *
 *   • `resolveAnchor()` takes an evidence line from discovery and
 *     proves it against the file as read from disk — the path
 *     exists in what the harness read, the line is inside the
 *     file, and the quoted text is really on that line.
 *   • An anchor that quotes text which is not on the line but is
 *     elsewhere in the file is STALE: the code moved. An anchor
 *     whose quote is nowhere is FABRICATED. A quote that appears
 *     more than once without a line is AMBIGUOUS. A line past the
 *     end is OUT OF RANGE. Each is a named refusal, not a message.
 *   • The model is then given a bounded replacement task: a small
 *     window around the anchor, the instruction, and the
 *     acceptance criterion. It is not asked for a path, a line or
 *     a diff, so it cannot invent one.
 *   • `parseReplacement()` refuses a reply that re-typed a
 *     numbered listing, a diff, or something outside the bound.
 *   • `applyReplacement()` re-checks the anchor against the bytes
 *     it is about to splice and refuses if the file moved.
 *
 * Provenance is carried, not reconstructed: every anchor keeps the
 * evidence id it came from and the digest of the file at
 * resolution, and the promoted candidate stores those anchors.
 *
 * Pure: no filesystem. The caller reads the bytes.
 * ==========================================================
 */

import type { AnchorRecord, CandidateFile } from "./VerifiedState.ts";

export interface SourceText {
  path: string;
  text: string;
}

export interface AnchorRequest {
  /** Stable id in the prompt, e.g. "A1". */
  id?: string;
  /** The discovery evidence line this anchor is derived from. */
  evidenceId: string;
  path: string;
  /** 1-based line. Required unless `quoted` is given with `nearLine`. */
  line?: number;
  /** Last line of the span. Defaults to `line` (a single line). */
  endLine?: number;
  /** Text that must really be on that line (whitespace-normalised). */
  quoted?: string;
  /** Disambiguates a repeated quote: the occurrence nearest this line wins. */
  nearLine?: number;
}

export type AnchorRefusalCode = "unknown-file" | "wrong-file" | "out-of-range" | "fabricated" | "stale" | "ambiguous" | "malformed";

export interface AnchorRefusal {
  code: AnchorRefusalCode;
  detail: string;
  path?: string;
  line?: number;
}

export interface VerifiedAnchor extends AnchorRecord {
  /** The exact source line, as bytes. */
  text: string;
  /** sha256 (or the injected digest) of the whole file at resolution. */
  fileDigest: string;
  quoted: string;
}

export type AnchorResolution = { ok: true; anchor: VerifiedAnchor } | { ok: false; refusal: AnchorRefusal };

/** How many lines of real source the model is shown on each side. */
export const DEFAULT_CONTEXT_LINES = 12;
/** A replacement longer than this is not a bounded replacement. */
export const DEFAULT_MAX_REPLACEMENT_CHARS = 4_000;

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Real lines, with the trailing-newline artefact removed.
 *
 * `"a\nb\n".split("\n")` is three entries, the last empty, and that phantom
 * line is exactly the defect LÉLU found with a probe in H1.28. An anchor on
 * "line 4" of a three-line file must be out of range, so the count here is the
 * number of lines that exist.
 */
export function sourceLines(text: string): string[] {
  if (text.length === 0) return [];
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** 1-based occurrences of a quote, whitespace-normalised, in a file. */
export function findQuote(lines: string[], quoted: string): number[] {
  const needle = normalize(quoted);
  if (needle.length < 4) return [];
  const hits: number[] = [];
  for (const [index, line] of lines.entries()) {
    if (normalize(line).includes(needle)) hits.push(index + 1);
  }
  return hits;
}

/**
 * Resolve one claim to an anchor, or refuse it by name.
 *
 * The order matters: a file the harness did not read cannot be anchored into
 * (unknown-file), a line outside the file cannot be anchored (out-of-range),
 * and a quote must be where it is claimed to be (stale / fabricated).
 */
export function resolveAnchor(request: AnchorRequest, source: SourceText, digest: (text: string) => string): AnchorResolution {
  if (request.path.replace(/^\.?\//, "") !== source.path) {
    return {
      ok: false,
      refusal: {
        code: "wrong-file",
        detail: `The anchor names "${request.path}" but the harness read "${source.path}"; the text cannot be checked against a file it did not read.`,
        path: request.path,
      },
    };
  }
  const lines = sourceLines(source.text);
  let line = request.line;
  if (line === undefined) {
    if (!request.quoted) {
      return { ok: false, refusal: { code: "malformed", detail: "The anchor has neither a line nor a quote, so it names nothing.", path: source.path } };
    }
    const hits = findQuote(lines, request.quoted);
    if (hits.length === 0) {
      return {
        ok: false,
        refusal: {
          code: "fabricated",
          detail: `The quoted text "${request.quoted.slice(0, 80)}" does not appear anywhere in ${source.path}.`,
          path: source.path,
        },
      };
    }
    if (hits.length > 1) {
      const near = request.nearLine;
      const ambiguous = (): AnchorResolution => ({
        ok: false,
        refusal: {
          code: "ambiguous",
          detail: `The quoted text appears on ${hits.length} lines of ${source.path} (${hits.slice(0, 6).join(", ")}); an anchor needs a line.`,
          path: source.path,
        },
      });
      if (near === undefined) return ambiguous();
      const distances = hits.map((hit) => Math.abs(hit - near));
      const nearest = Math.min(...distances);
      const closest = hits.filter((_hit, index) => distances[index] === nearest);
      if (closest.length > 1) return ambiguous();
      line = closest[0];
    } else {
      line = hits[0];
    }
  }
  if (!Number.isInteger(line) || line < 1 || line > lines.length) {
    return {
      ok: false,
      refusal: {
        code: "out-of-range",
        detail: `${source.path} has ${lines.length} line(s); line ${String(line)} is not in the file.`,
        path: source.path,
        line,
      },
    };
  }
  const endLine = request.endLine ?? (line as number);
  if (!Number.isInteger(endLine) || endLine < (line as number) || endLine > lines.length) {
    return {
      ok: false,
      refusal: {
        code: "out-of-range",
        detail: `The anchor span ends at line ${String(endLine)}, which is not a line at or after ${String(line)} inside a ${lines.length}-line file.`,
        path: source.path,
        line,
      },
    };
  }
  const text = lines.slice((line as number) - 1, endLine).join("\n");
  if (text.trim().length === 0) {
    return {
      ok: false,
      refusal: { code: "malformed", detail: `${source.path}:${line} is a blank line, so it names no code.`, path: source.path, line },
    };
  }
  if (request.quoted && request.quoted.trim().length > 0) {
    const onLine = normalize(text).includes(normalize(request.quoted));
    if (!onLine) {
      const elsewhere = findQuote(lines, request.quoted).filter((hit) => hit < (line as number) || hit > endLine);
      return {
        ok: false,
        refusal: elsewhere.length > 0
          ? {
              code: "stale",
              detail: `The quoted text is not on ${source.path}:${line}; it is now on line(s) ${elsewhere.slice(0, 5).join(", ")}. The source moved since the evidence was recorded.`,
              path: source.path,
              line,
            }
          : {
              code: "fabricated",
              detail: `The quoted text "${request.quoted.slice(0, 80)}" is not on ${source.path}:${line} and appears nowhere in the file.`,
              path: source.path,
              line,
            },
      };
    }
  }
  return {
    ok: true,
    anchor: {
      id: request.id ?? `A-${source.path}:${line}`,
      evidenceId: request.evidenceId,
      path: source.path,
      line: line as number,
      endLine,
      text,
      fileDigest: digest(source.text),
      quoted: request.quoted ?? text,
    },
  };
}

/**
 * Resolve an evidence line shaped `<path>:<line>` (what `git grep -n` emits).
 * A line without that shape is refused as malformed rather than guessed at.
 */
export function resolveEvidenceAnchor(
  evidenceId: string,
  evidenceLine: string,
  sources: readonly SourceText[],
  digest: (text: string) => string,
  options: { id?: string; quote?: string } = {},
): AnchorResolution {
  const match = evidenceLine.match(/([A-Za-z0-9_@+./-]+\.(?:ts|tsx)):(\d{1,6})\b/);
  if (!match) {
    return { ok: false, refusal: { code: "malformed", detail: `Evidence "${evidenceId}" holds no <path>:<line> location.` } };
  }
  const path = match[1].replace(/^\.?\//, "");
  const source = sources.find((entry) => entry.path === path);
  if (!source) {
    return {
      ok: false,
      refusal: { code: "unknown-file", detail: `Evidence "${evidenceId}" names ${path}, which the harness did not read.`, path },
    };
  }
  return resolveAnchor(
    { id: options.id, evidenceId, path, line: Number(match[2]), ...(options.quote ? { quoted: options.quote } : {}) },
    source,
    digest,
  );
}

/**
 * Does the anchor still describe the bytes we are about to edit?
 *
 * The digest catches any edit to the file; the line comparison catches a file
 * that is the same length but shifted. Both are checked because either one
 * alone would let a stale anchor through.
 */
export function anchorHolds(
  anchor: AnchorRecord & { text?: string },
  source: SourceText,
  digest: (text: string) => string,
): { ok: true } | { ok: false; refusal: AnchorRefusal } {
  if (anchor.path !== source.path) {
    return { ok: false, refusal: { code: "wrong-file", detail: `The anchor is for ${anchor.path}, not ${source.path}.`, path: anchor.path } };
  }
  const current = digest(source.text);
  if (current !== anchor.fileDigest) {
    return {
      ok: false,
      refusal: {
        code: "stale",
        detail: `${anchor.path} changed after the anchor was resolved (digest ${anchor.fileDigest.slice(0, 12)} → ${current.slice(0, 12)}); re-resolve the evidence before editing.`,
        path: anchor.path,
      },
    };
  }
  const lines = sourceLines(source.text);
  if (anchor.line < 1 || anchor.endLine > lines.length || anchor.endLine < anchor.line) {
    return {
      ok: false,
      refusal: { code: "out-of-range", detail: `${anchor.path} no longer has the span ${anchor.line}..${anchor.endLine}.`, path: anchor.path, line: anchor.line },
    };
  }
  if (typeof anchor.text === "string" && lines.slice(anchor.line - 1, anchor.endLine).join("\n") !== anchor.text) {
    return {
      ok: false,
      refusal: { code: "stale", detail: `The text at ${anchor.path}:${anchor.line}-${anchor.endLine} is no longer the anchored span.`, path: anchor.path, line: anchor.line },
    };
  }
  return { ok: true };
}

export interface ReplacementTask {
  anchor: VerifiedAnchor;
  source: SourceText;
  /** What the replacement must achieve, in the words of the selected evidence. */
  instruction: string;
  /** The check that will decide whether it worked. */
  acceptance: string;
  contextLines?: number;
  maxChars?: number;
}

/**
 * THE BOUNDED REPLACEMENT TASK.
 *
 * Everything the model is given here is verified: the path is the one the
 * harness read, the numbered window is real source, and the span is the
 * anchor. Nothing in the prompt asks for a path, a line number or a diff.
 */
export function buildReplacementPrompt(task: ReplacementTask): string {
  const context = Math.max(3, Math.min(task.contextLines ?? DEFAULT_CONTEXT_LINES, 30));
  const maxChars = task.maxChars ?? DEFAULT_MAX_REPLACEMENT_CHARS;
  const lines = sourceLines(task.source.text);
  const from = Math.max(1, task.anchor.line - context);
  const to = Math.min(lines.length, task.anchor.endLine + context);
  const window: string[] = [];
  for (let line = from; line <= to; line += 1) {
    const marker = line >= task.anchor.line && line <= task.anchor.endLine ? ">>>" : "   ";
    window.push(`${marker} ${String(line).padStart(4)} | ${lines[line - 1] ?? ""}`);
  }
  return [
    "FILE",
    task.anchor.path,
    "",
    "WHAT IS WRONG",
    task.instruction,
    "",
    `THE EXACT LINES TO REPLACE (${task.anchor.line}..${task.anchor.endLine} of ${lines.length}, marked >>>)`,
    window.join("\n"),
    "",
    "IT IS ACCEPTED WHEN",
    task.acceptance,
    "",
    "TASK",
    `Write the code that replaces lines ${task.anchor.line}-${task.anchor.endLine} of ${task.anchor.path}.`,
    "Return ONLY the replacement code. Do not return the surrounding window.",
    "Do not write line numbers, a diff, a patch header or markdown fences.",
    "Every name you use must already exist in the file or be imported by it; an import that does not exist is a failed change.",
    "Your replacement must differ from the lines it replaces; returning them unchanged is refused.",
    `Keep the replacement under ${maxChars} characters.`,
    "",
    "YOUR REPLACEMENT:",
  ].join("\n");
}

export interface Replacement {
  text: string;
}

export type ReplacementParse = { ok: true; replacement: Replacement } | { ok: false; refusal: AnchorRefusal };

function unwrapFence(text: string): string {
  const fenced = text.match(/^```[A-Za-z0-9_-]*\n([\s\S]*?)\n```\s*$/);
  return fenced ? fenced[1] : text;
}

/**
 * Strip the blank lines a reply may start or end with, WITHOUT touching the
 * indentation of its first code line. `trim()` removed the two spaces that
 * make a replacement line line-up-correct, which silently changed what the
 * model wrote and defeated the "nothing changed" refusal.
 */
function trimEdges(text: string): string {
  return text.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/\s+$/, "");
}

/**
 * A model reply that is a numbered listing, a diff or an unbounded essay is
 * refused as MALFORMED, before anything is written. This is the failure
 * H1.27 recorded: the line-range form asked the model to retype the line, and
 * it retyped the listing's numbers into the code.
 */
export function parseReplacement(raw: string, task: ReplacementTask): ReplacementParse {
  const maxChars = task.maxChars ?? DEFAULT_MAX_REPLACEMENT_CHARS;
  let text = unwrapFence(trimEdges(String(raw ?? "")));
  if (text.length === 0) {
    return { ok: false, refusal: { code: "malformed", detail: "The reply was empty; there is no replacement to apply." } };
  }
  // A JSON envelope is accepted and unwrapped, because a model that was told
  // "JSON only" in an earlier stage may answer in kind. The content still has
  // to pass every rule below.
  if (text.startsWith("{")) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const inner = ["text", "replacement", "code", "content"].map((key) => parsed[key]).find((value): value is string => typeof value === "string");
      if (inner === undefined) {
        return { ok: false, refusal: { code: "malformed", detail: "The JSON reply has no text, replacement, code or content field." } };
      }
      text = unwrapFence(trimEdges(inner));
    } catch {
      return { ok: false, refusal: { code: "malformed", detail: "The reply starts with { but is not valid JSON." } };
    }
  }
  if (text.length === 0) {
    return { ok: false, refusal: { code: "malformed", detail: "The replacement was empty after unwrapping." } };
  }
  if (text.length > maxChars) {
    return {
      ok: false,
      refusal: { code: "malformed", detail: `The replacement is ${text.length} characters, over the ${maxChars} this task allows; it is not a bounded replacement.` },
    };
  }
  const lines = text.split("\n");
  const numbered = lines.filter((line) => /^\s*\d{1,6}\s*[|:]\s?\S/.test(line)).length;
  if (numbered > 0 && numbered >= Math.ceil(lines.filter((line) => line.trim().length > 0).length / 2)) {
    return {
      ok: false,
      refusal: {
        code: "malformed",
        detail: `The reply re-typed a numbered listing (${numbered} of ${lines.length} lines start with a line number); that is the window, not code.`,
      },
    };
  }
  if (/^\s*(?:@@|\*\*\* Begin Patch|---\s|\+\+\+\s)/m.test(text)) {
    return { ok: false, refusal: { code: "malformed", detail: "The reply is a diff or patch header; a replacement is code, not a patch." } };
  }
  if (/\[\s*(?:truncated|\.\.\.)/i.test(text)) {
    return { ok: false, refusal: { code: "malformed", detail: "The reply contains a truncation marker, so it is not the whole replacement." } };
  }
  if (!text.endsWith("\n")) text = `${text}\n`;
  return { ok: true, replacement: { text } };
}

/**
 * Splice a verified replacement into a disposable file set.
 *
 * The anchor is re-checked against the bytes in hand. A refusal returns the
 * files untouched — there is no partial write, because the caller gets a new
 * array only on success.
 */
export function applyReplacement(
  files: readonly CandidateFile[],
  anchor: VerifiedAnchor,
  replacement: Replacement,
  digest: (text: string) => string,
): { ok: true; files: CandidateFile[] } | { ok: false; refusal: AnchorRefusal } {
  const source = files.find((file) => file.path === anchor.path);
  if (!source) {
    return { ok: false, refusal: { code: "unknown-file", detail: `${anchor.path} is not in the revision's file set.`, path: anchor.path } };
  }
  /*
   * A REVERSED SPAN IS REFUSED BEFORE ANY SLICE IS TAKEN.
   *
   * `anchorHolds` also rejects it, but only after the digest and the line
   * comparison, and a caller that built the anchor itself (a script, an adapter)
   * can reach this function with a span whose end comes before its start. The
   * splice below slices `before` to `line - 1` and `after` from `endLine`, so a
   * reversed span would duplicate the lines between them. It is named here. The
   * input file set is returned untouched. H1.21G: an edit set must never be
   * silently discarded or partially applied.
   */
  if (
    !Number.isInteger(anchor.line) ||
    !Number.isInteger(anchor.endLine) ||
    anchor.line < 1 ||
    anchor.endLine < anchor.line
  ) {
    return {
      ok: false,
      refusal: {
        code: "out-of-range",
        detail:
          `The anchored span ${anchor.line}..${anchor.endLine} on ${anchor.path} is reversed or not whole lines. ` +
          "A replacement range must run forward from line 1; nothing was written.",
        path: anchor.path,
        line: anchor.line,
      },
    };
  }
  const held = anchorHolds({ ...anchor, text: anchor.text }, source, digest);
  if (!held.ok) return { ok: false, refusal: held.refusal };

  const lines = sourceLines(source.text);
  const before = lines.slice(0, anchor.line - 1);
  const after = lines.slice(anchor.endLine);
  const inserted = replacement.text.replace(/\n$/, "").split("\n");
  const next = [...before, ...inserted, ...after];
  const text = next.length > 0 ? `${next.join("\n")}\n` : "";
  if (text === source.text) {
    return { ok: false, refusal: { code: "malformed", detail: "The replacement reproduces the anchored lines unchanged, so it changes nothing." } };
  }
  return {
    ok: true,
    files: files.map((file) => (file.path === anchor.path ? { path: file.path, text } : { path: file.path, text: file.text })),
  };
}

/** The anchor, in the shape the verified-state store records as provenance. */
export function toAnchorRecord(anchor: VerifiedAnchor): AnchorRecord {
  return {
    id: anchor.id,
    evidenceId: anchor.evidenceId,
    path: anchor.path,
    line: anchor.line,
    endLine: anchor.endLine,
    fileDigest: anchor.fileDigest,
  };
}
