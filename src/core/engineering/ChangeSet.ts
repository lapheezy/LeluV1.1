/**
 * ==========================================================
 * LÉLU — CHANGE SET (H1.6)
 *
 * The missing object between "a verified run" and "an
 * authorized write": an immutable, identifiable set of file
 * changes bound to the run and workspace that produced it.
 *
 * WHY A DIGEST
 *
 * Approval must cover EXACTLY what will be written. Storing a
 * diff and re-reading it later is not enough — the file could
 * have changed in between. So every change set carries a
 * SHA-256 over its own canonical form (run, workspace, each
 * path's status and before/after hashes, and the patch hash).
 * A grant records that digest; the apply recomputes it from the
 * workspace as it is at that moment and refuses on any
 * difference. "Same files, different content" is a different
 * change set, by construction.
 *
 * Pure: hashing is injected, so this is testable without a
 * filesystem and importable without Node.
 * ==========================================================
 */

export type ChangeStatus = "added" | "modified" | "deleted";

export interface ChangeSetFile {
  path: string;
  status: ChangeStatus;
  /** SHA-256 of the real project's file before the change, or null when it did not exist. */
  beforeSha256: string | null;
  /** SHA-256 of the workspace's file after the change, or null when it is deleted. */
  afterSha256: string | null;
  addedLines: number;
  removedLines: number;
}

export interface ChangeSet {
  version: 1;
  /** Deterministic id: the first 20 hex characters of the digest. */
  id: string;
  runId: string;
  workspaceId: string;
  createdAt: number;
  files: ChangeSetFile[];
  addedLines: number;
  removedLines: number;
  /** SHA-256 of the unified patch the owner is asked to review. */
  patchSha256: string;
  /** SHA-256 over the canonical change set, including run and workspace. */
  digest: string;
}

export type ChangeSetRefusal =
  | { ok: false; code: "empty-change-set"; reason: string }
  | { ok: false; code: "altered"; reason: string; path?: string }
  | { ok: false; code: "foreign-workspace"; reason: string }
  | { ok: false; code: "stale"; reason: string; path?: string };

export type ChangeSetVerification = { ok: true } | ChangeSetRefusal;

/** Canonical text the digest covers. Order-independent, whitespace-stable. */
export function canonicalChangeSet(input: {
  runId: string;
  workspaceId: string;
  files: ChangeSetFile[];
  patchSha256: string;
}): string {
  return JSON.stringify({
    version: 1,
    runId: input.runId,
    workspaceId: input.workspaceId,
    patchSha256: input.patchSha256,
    files: [...input.files]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((file) => ({
        path: file.path,
        status: file.status,
        before: file.beforeSha256,
        after: file.afterSha256,
      })),
  });
}

export function changeSetDigest(
  input: { runId: string; workspaceId: string; files: ChangeSetFile[]; patchSha256: string },
  sha256: (content: string) => string,
): string {
  return sha256(canonicalChangeSet(input));
}

/** Build the immutable object an owner approves and an apply consumes. */
export function buildChangeSet(input: {
  runId: string;
  workspaceId: string;
  files: ChangeSetFile[];
  patch: string;
  now: number;
  sha256: (content: string) => string;
}): ChangeSet {
  const files = [...input.files].sort((a, b) => a.path.localeCompare(b.path));
  const patchSha256 = input.sha256(input.patch);
  const digest = changeSetDigest(
    { runId: input.runId, workspaceId: input.workspaceId, files, patchSha256 },
    input.sha256,
  );
  return {
    version: 1,
    id: `cs-${digest.slice(0, 20)}`,
    runId: input.runId,
    workspaceId: input.workspaceId,
    createdAt: input.now,
    files,
    addedLines: files.reduce((sum, file) => sum + file.addedLines, 0),
    removedLines: files.reduce((sum, file) => sum + file.removedLines, 0),
    patchSha256,
    digest,
  };
}

/**
 * Verify a change set against the workspace as it is NOW.
 *
 * `observed` is recomputed by the caller from the real files on both sides.
 * Every difference is a refusal with its own reason, because "altered",
 * "foreign workspace" and "the real file moved under us" need different
 * operator actions.
 */
export function verifyChangeSet(
  changeSet: ChangeSet,
  observed: { workspaceId: string; files: ChangeSetFile[]; patchSha256: string; realChangedSince?: string[] },
  sha256: (content: string) => string,
): ChangeSetVerification {
  if (changeSet.files.length === 0) {
    return { ok: false, code: "empty-change-set", reason: "The change set contains no files, so there is nothing to apply." };
  }
  if (observed.workspaceId !== changeSet.workspaceId) {
    return {
      ok: false,
      code: "foreign-workspace",
      reason:
        `Change set ${changeSet.id} was built from workspace "${changeSet.workspaceId}", ` +
        `not "${observed.workspaceId}". A change set is applied only from the workspace that produced it.`,
    };
  }
  const stale = observed.realChangedSince ?? [];
  if (stale.length > 0) {
    return {
      ok: false,
      code: "stale",
      reason:
        `${stale.join(", ")} changed in the real project after this workspace was copied. ` +
        "The change set was reviewed against an older file; make a fresh copy and redo the change.",
      path: stale[0],
    };
  }
  if (observed.patchSha256 !== changeSet.patchSha256) {
    return {
      ok: false,
      code: "altered",
      reason: `The patch for change set ${changeSet.id} no longer matches the one that was approved.`,
    };
  }
  const expected = new Map(changeSet.files.map((file) => [file.path, file]));
  if (observed.files.length !== changeSet.files.length) {
    return {
      ok: false,
      code: "altered",
      reason:
        `Change set ${changeSet.id} covers ${changeSet.files.length} file(s); the workspace now changes ` +
        `${observed.files.length}. A change set is immutable once built.`,
    };
  }
  for (const file of observed.files) {
    const approved = expected.get(file.path);
    if (!approved) {
      return {
        ok: false,
        code: "altered",
        reason: `${file.path} is not part of change set ${changeSet.id}. Nothing was applied.`,
        path: file.path,
      };
    }
    if (
      approved.status !== file.status ||
      approved.beforeSha256 !== file.beforeSha256 ||
      approved.afterSha256 !== file.afterSha256
    ) {
      return {
        ok: false,
        code: "altered",
        reason:
          `${file.path} changed after approval: approved ${approved.status} ` +
          `${approved.afterSha256?.slice(0, 12) ?? "none"}…, found ${file.status} ` +
          `${file.afterSha256?.slice(0, 12) ?? "none"}…. Nothing was applied.`,
        path: file.path,
      };
    }
  }
  // The digest is the last word: it covers run, workspace and every hash.
  const recomputed = changeSetDigest(
    { runId: changeSet.runId, workspaceId: observed.workspaceId, files: observed.files, patchSha256: observed.patchSha256 },
    sha256,
  );
  if (recomputed !== changeSet.digest) {
    return {
      ok: false,
      code: "altered",
      reason: `The recomputed digest of change set ${changeSet.id} differs from the approved one. Nothing was applied.`,
    };
  }
  return { ok: true };
}
