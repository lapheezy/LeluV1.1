/**
 * ==========================================================
 * LÉLU — VERIFIED STATE (H1.28)
 *
 * H1.27 measured the expensive failure: a run that had already
 * passed its checks could be followed by a speculative revision,
 * and nothing in the runtime said "this content is proven, that
 * content is not". The proof lived in a log line, not in a state
 * that could stop the next write.
 *
 * This module is that state.
 *
 *   • A PROMOTED CANDIDATE IS IMMUTABLE. It is stored under the
 *     digest of its own bytes and the vault refuses to replace
 *     anything already stored under that key. Nothing here edits
 *     a candidate: a revision produces NEW files and a NEW
 *     candidate, and the old object is still the old bytes.
 *   • A LAST-KNOWN-GOOD POINTER names the candidate that passed.
 *     Promotion moves the pointer, never the content, and only
 *     after every required check passed against THESE bytes in a
 *     run that is not the run that produced them.
 *   • REVISIONS ARE DISPOSABLE. `beginRevision()` copies the
 *     last-known-good files into a working copy; an edit returns
 *     a new working copy and cannot reach the stored candidate.
 *     `discard()` is the default; nothing is promoted by falling
 *     through, only by an explicit promotion that passes.
 *   • THE BUDGET IS FINITE. A working copy records its failed
 *     attempts, and once the budget is spent it can no longer be
 *     promoted — the cycle stops with the verified state intact.
 *
 * Pure on purpose: the vault and the digest are ports. The Node
 * adapter (`plugins/verifiedStateVault.ts`) writes immutable
 * files with sha256; the tests use an in-memory vault and can
 * inject a tampered one.
 * ==========================================================
 */

/** A file as bytes, not as a path that might point somewhere else later. */
export interface CandidateFile {
  path: string;
  text: string;
}

/**
 * Where a change was anchored, and the digest of the file at the
 * moment the harness resolved it. This is the provenance link from
 * discovery evidence to the promoted bytes.
 */
export interface AnchorRecord {
  id: string;
  /** The evidence line the anchor was resolved from. */
  evidenceId: string;
  path: string;
  line: number;
  endLine: number;
  fileDigest: string;
}

export interface CandidateInput {
  label: string;
  files: readonly CandidateFile[];
  /** The run that WROTE this content. It may never be its verifier. */
  producedByRunId: string;
  anchors?: readonly AnchorRecord[];
  evidence?: readonly string[];
}

export interface Candidate extends CandidateInput {
  id: string;
  digest: string;
  parentId: string | null;
  at: number;
  verifiedByRunId: string;
}

export interface CheckResultRecord {
  name: string;
  ok: boolean;
  detail?: string;
}

/**
 * What a check run says about ONE exact content.
 *
 * `candidateDigest` is not decoration: if the digest of the bytes checked
 * differs from the bytes being promoted, the promotion is refused. A green
 * check about a different tree is the failure this field exists to stop.
 */
export interface VerificationRecord {
  candidateDigest: string;
  runId: string;
  requiredChecks: string[];
  checks: CheckResultRecord[];
  startedAt: number;
  finishedAt: number;
}

/** Storage, kept behind a port so the rules can be tested without a disk. */
export interface Vault {
  /** Write a payload under a key. MUST throw rather than replace different content. */
  put(key: string, payload: string): void;
  get(key: string): string | null;
  /** The last-known-good pointer, as an opaque string written by this module. */
  pointer(): string | null;
  setPointer(value: string): void;
}

export interface WorkingCopy {
  id: string;
  label: string;
  baseId: string | null;
  baseDigest: string | null;
  files: readonly CandidateFile[];
  anchors: readonly AnchorRecord[];
  evidence: readonly string[];
  /** Why each failed attempt failed, oldest first. */
  failures: readonly string[];
  maxAttempts: number;
}

export type PromotionResult = { ok: true; candidate: Candidate } | { ok: false; refusal: string };

export type RevisionResult = { ok: true; copy: WorkingCopy } | { ok: false; refusal: string };

export interface VerifiedStatePorts {
  vault: Vault;
  /** Content digest. The Node adapter passes sha256; tests may pass a stub. */
  digest: (text: string) => string;
  /** The complete check set this project requires before anything is promoted. */
  requiredChecks: string[];
  now?: () => number;
}

const CODE_ROOTS = /^(src|tests|plugins|scripts)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function freezeFiles(files: CandidateFile[]): readonly CandidateFile[] {
  return Object.freeze(files.map((file) => Object.freeze({ path: file.path, text: file.text })));
}

/** Deterministic over path order, so the same set of files is one id. */
export function canonicalFileText(files: readonly CandidateFile[]): string {
  return [...files]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((file) => `${file.path}\u0000${file.text.length}\u0000${file.text}`)
    .join("\u0001");
}

export function unsafePath(path: string): string | null {
  const relative = path.replace(/^\.?\//, "");
  if (relative.length === 0) return "an empty path";
  if (relative.startsWith("/") || relative.includes("..")) return `a path that escapes the project: ${path}`;
  if (!CODE_ROOTS.test(relative)) return `a path outside src/, tests/, plugins/ or scripts/: ${path}`;
  return null;
}

export class VerifiedState {
  private readonly vault: Vault;
  private readonly digest: (text: string) => string;
  private readonly requiredChecks: readonly string[];
  private readonly now: () => number;

  constructor(ports: VerifiedStatePorts) {
    this.vault = ports.vault;
    this.digest = ports.digest;
    this.requiredChecks = Object.freeze([...ports.requiredChecks]);
    this.now = ports.now ?? (() => Date.now());
  }

  /** The digest the store uses for a set of files. Exposed so a checker can label its run. */
  public digestOf(files: readonly CandidateFile[]): string {
    return this.digest(canonicalFileText(files));
  }

  private objectKey(id: string): string {
    return `candidates/${id}.json`;
  }

  /**
   * The content that passed, or null.
   *
   * A candidate whose stored bytes no longer hash to its own id is not
   * returned as good state: a store that has been changed underneath the
   * pointer is exactly the case this must not paper over. The integrity
   * complaint is returned beside the candidate so a caller can record it.
   */
  public lastKnownGood(): { candidate: Candidate | null; integrity: string | null } {
    const pointer = this.vault.pointer();
    if (!pointer) return { candidate: null, integrity: null };
    let id = "";
    try {
      const parsed = JSON.parse(pointer) as { candidateId?: unknown };
      if (typeof parsed.candidateId !== "string" || parsed.candidateId.length === 0) {
        return { candidate: null, integrity: "the last-known-good pointer names no candidate" };
      }
      id = parsed.candidateId;
    } catch {
      return { candidate: null, integrity: "the last-known-good pointer is not readable JSON" };
    }
    const payload = this.vault.get(this.objectKey(id));
    if (payload === null) return { candidate: null, integrity: `the pointer names ${id} but that object is not in the store` };
    let candidate: Candidate;
    try {
      const parsed = JSON.parse(payload) as unknown;
      if (!isRecord(parsed) || !Array.isArray(parsed.files)) {
        return { candidate: null, integrity: `candidate ${id} is not a readable candidate record` };
      }
      candidate = parsed as unknown as Candidate;
    } catch {
      return { candidate: null, integrity: `candidate ${id} is not readable JSON` };
    }
    const files = freezeFiles(candidate.files.map((file) => ({ path: String(file.path), text: String(file.text) })));
    const actual = this.digestOf(files);
    if (actual !== candidate.digest || candidate.digest !== id) {
      return { candidate: null, integrity: `candidate ${id} no longer hashes to its own id (found ${actual}); the store was changed` };
    }
    return { candidate: Object.freeze({ ...candidate, files: files as CandidateFile[] }), integrity: null };
  }

  /**
   * PROMOTE — only content that has been checked, by someone else.
   *
   * Every refusal leaves the stored state exactly as it was, because nothing
   * is written before the last check passes.
   */
  public promote(input: CandidateInput, verification: VerificationRecord): PromotionResult {
    if (input.files.length === 0) return { ok: false, refusal: "There is no content to promote." };
    const seen = new Set<string>();
    for (const file of input.files) {
      const problem = unsafePath(file.path);
      if (problem) return { ok: false, refusal: `Refusing to promote ${problem}.` };
      const relative = file.path.replace(/^\.?\//, "");
      if (seen.has(relative)) return { ok: false, refusal: `The candidate names ${relative} twice.` };
      seen.add(relative);
    }

    const digest = this.digestOf(input.files);
    if (verification.candidateDigest !== digest) {
      return {
        ok: false,
        refusal:
          `The checks were run against ${verification.candidateDigest.slice(0, 12)}, not against these bytes ` +
          `(${digest.slice(0, 12)}). A green check about a different tree proves nothing about this one.`,
      };
    }
    if (verification.runId === input.producedByRunId) {
      return {
        ok: false,
        refusal: `Run "${input.producedByRunId}" wrote this content, so it cannot also be the run that verifies it.`,
      };
    }
    if (verification.finishedAt < verification.startedAt) {
      return { ok: false, refusal: "The verification finished before it started, so its result cannot be trusted." };
    }
    const complete = [...this.requiredChecks].sort().join("|");
    const claimed = [...verification.requiredChecks].sort().join("|");
    if (complete !== claimed) {
      return {
        ok: false,
        refusal:
          `The verification ran the set [${verification.requiredChecks.join(", ")}], but this project requires ` +
          `[${this.requiredChecks.join(", ")}]. A partial check set is not a promotion.`,
      };
    }
    const missing = this.requiredChecks.filter((name) => !verification.checks.some((check) => check.name === name));
    if (missing.length > 0) {
      return { ok: false, refusal: `No result was recorded for the required check(s): ${missing.join(", ")}.` };
    }
    const failed = verification.checks.filter((check) => this.requiredChecks.includes(check.name) && !check.ok);
    if (failed.length > 0) {
      return {
        ok: false,
        refusal: `Required check(s) did not pass: ${failed.map((check) => `${check.name}${check.detail ? ` (${check.detail})` : ""}`).join(", ")}.`,
      };
    }

    const previous = this.lastKnownGood();
    if (previous.integrity) return { ok: false, refusal: `The protected state is unreadable: ${previous.integrity}` };
    const candidate: Candidate = Object.freeze({
      label: input.label,
      anchors: Object.freeze((input.anchors ?? []).map((anchor) => Object.freeze({ ...anchor }))),
      evidence: Object.freeze([...(input.evidence ?? [])]),
      files: freezeFiles([...input.files]),
      producedByRunId: input.producedByRunId,
      verifiedByRunId: verification.runId,
      id: digest,
      digest,
      parentId: previous.candidate?.id ?? null,
      at: this.now(),
    });

    try {
      // `put` refuses to replace different content under the same key. Because
      // the key is the digest, that only fires on a digest collision or a
      // tampered store — and in both cases NOT writing is the correct answer.
      this.vault.put(this.objectKey(candidate.id), JSON.stringify(candidate));
    } catch (error) {
      return { ok: false, refusal: `The vault refused to store the candidate: ${error instanceof Error ? error.message : String(error)}` };
    }
    try {
      this.vault.setPointer(JSON.stringify({ candidateId: candidate.id, digest, at: candidate.at, label: candidate.label }));
    } catch (error) {
      return { ok: false, refusal: `The candidate was stored but the last-known-good pointer could not be moved: ${error instanceof Error ? error.message : String(error)}` };
    }
    return { ok: true, candidate };
  }

  /**
   * BEGIN A REVISION — a disposable copy of proven (or initial) content.
   *
   * With a last-known-good candidate, the copy starts from THOSE bytes. The
   * stored candidate is never handed out by reference: the arrays are frozen
   * and every edit returns a new copy.
   */
  public beginRevision(options: {
    label: string;
    /** Used only when there is no last-known-good candidate yet. */
    files?: CandidateFile[];
    anchors?: AnchorRecord[];
    evidence?: string[];
    maxAttempts?: number;
  }): RevisionResult {
    const lkg = this.lastKnownGood();
    if (lkg.integrity) return { ok: false, refusal: `The protected state is unreadable: ${lkg.integrity}` };
    const source = lkg.candidate?.files ?? options.files ?? [];
    if (source.length === 0) return { ok: false, refusal: "There is no content to base a revision on." };
    for (const file of source) {
      const problem = unsafePath(file.path);
      if (problem) return { ok: false, refusal: `Refusing to start a revision from ${problem}.` };
    }
    return {
      ok: true,
      copy: {
        id: `${options.label}-${this.digest(canonicalFileText(source)).slice(0, 8)}`,
        label: options.label,
        baseId: lkg.candidate?.id ?? null,
        baseDigest: lkg.candidate?.digest ?? null,
        files: freezeFiles(source.map((file) => ({ path: file.path, text: file.text }))),
        anchors: Object.freeze([...(options.anchors ?? lkg.candidate?.anchors ?? []).map((anchor) => Object.freeze({ ...anchor }))]),
        evidence: Object.freeze([...(options.evidence ?? lkg.candidate?.evidence ?? [])]),
        failures: Object.freeze([]),
        maxAttempts: Math.max(1, Math.min(options.maxAttempts ?? 2, 5)),
      },
    };
  }

  /**
   * REVISE — new bytes for the working copy, never for the stored candidate.
   *
   * A no-op revision is refused here rather than promoted later: "nothing
   * changed" is not a verified change, and letting it through would move the
   * pointer without a reason.
   */
  public revise(copy: WorkingCopy, files: CandidateFile[], note = "revision"): RevisionResult {
    if (this.isExhausted(copy)) {
      return { ok: false, refusal: `The repair budget for "${copy.label}" is exhausted (${copy.failures.length}/${copy.maxAttempts}); no further revision may be promoted.` };
    }
    if (files.length === 0) return { ok: false, refusal: "The revision produced no files." };
    const seen = new Set<string>();
    for (const file of files) {
      const problem = unsafePath(file.path);
      if (problem) return { ok: false, refusal: `Refusing to revise ${problem}.` };
      const relative = file.path.replace(/^\.?\//, "");
      if (seen.has(relative)) return { ok: false, refusal: `The revision names ${relative} twice.` };
      seen.add(relative);
    }
    if (this.digestOf(files) === this.digestOf(copy.files)) {
      return { ok: false, refusal: `The ${note} left every byte unchanged, so there is nothing to verify.` };
    }
    return {
      ok: true,
      copy: {
        ...copy,
        files: freezeFiles(files.map((file) => ({ path: file.path, text: file.text }))),
      },
    };
  }

  /** Record a failed attempt. The attempt counter is the budget. */
  public recordFailure(copy: WorkingCopy, reason: string): WorkingCopy {
    return { ...copy, failures: Object.freeze([...copy.failures, reason.slice(0, 600)]) };
  }

  public isExhausted(copy: WorkingCopy): boolean {
    return copy.failures.length >= copy.maxAttempts;
  }

  /**
   * PROMOTE A WORKING COPY — the only path from a disposable revision to the
   * protected state, and it cannot skip the checks or the budget.
   */
  public promoteRevision(copy: WorkingCopy, verification: VerificationRecord): PromotionResult {
    if (this.isExhausted(copy)) {
      return {
        ok: false,
        refusal: `The repair budget for "${copy.label}" is exhausted (${copy.failures.length}/${copy.maxAttempts}); the verified state is unchanged.`,
      };
    }
    if (copy.failures.length > 0) {
      return {
        ok: false,
        refusal:
          `"${copy.label}" already failed ${copy.failures.length} attempt(s); a revision that needed repairs is not the ` +
          `candidate this copy represents. Start a new revision from the last-known-good content.`,
      };
    }
    return this.promote(
      {
        label: copy.label,
        files: copy.files.map((file) => ({ path: file.path, text: file.text })),
        producedByRunId: copy.id,
        anchors: [...copy.anchors],
        evidence: [...copy.evidence],
      },
      verification,
    );
  }

  /** Provenance, oldest last-known-good first, following the parent chain. */
  public history(limit = 20): Array<{ id: string; label: string; parentId: string | null; at: number; verifiedByRunId: string }> {
    const out: Array<{ id: string; label: string; parentId: string | null; at: number; verifiedByRunId: string }> = [];
    let current = this.lastKnownGood().candidate;
    while (current && out.length < limit) {
      out.push({ id: current.id, label: current.label, parentId: current.parentId, at: current.at, verifiedByRunId: current.verifiedByRunId });
      if (!current.parentId) break;
      const payload = this.vault.get(this.objectKey(current.parentId));
      if (payload === null) break;
      try {
        current = JSON.parse(payload) as Candidate;
      } catch {
        break;
      }
    }
    return out;
  }
}

export default VerifiedState;
