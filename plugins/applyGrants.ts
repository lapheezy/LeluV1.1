/**
 * ==========================================================
 * LÉLU — APPLY GRANTS (server side)
 *
 * One grant store for every path that may write the real
 * project. A grant is:
 *
 *   • a single-use nonce from the CSPRNG,
 *   • bound to the verified user who requested it,
 *   • short-lived (ten minutes),
 *   • and, when the caller supplies one, bound to the exact
 *     change-set digest the approval covered.
 *
 * The digest binding is what H1.6 adds. Without it, "the owner
 * approved a change" and "these bytes are written" were two
 * facts joined by timing; with it, an approval cannot be
 * re-aimed at a change set that was edited after review.
 *
 * This module holds no identity logic of its own: every issuer
 * and consumer above it verifies the caller first, and passes
 * the user id it established.
 * ==========================================================
 */

import { randomBytes } from "node:crypto";

interface HeldGrant {
  nonce: string;
  issuedAt: number;
  userId: string;
  /** Present when the grant covers one immutable change set. */
  changeSetDigest?: string;
}

const GRANT_TTL_MS = 10 * 60 * 1000;
const grants = new Map<string, HeldGrant>();

export interface GrantIssueOptions {
  /** The digest of the change set the operator was shown. */
  changeSetDigest?: string;
}

/** Issue a grant for one workspace, to one user. Returns the nonce. */
export function issueApplyGrant(workspaceId: string, userId: string, options: GrantIssueOptions = {}): string {
  const nonce = `grant_${randomBytes(24).toString("base64url")}`;
  grants.set(workspaceId, {
    nonce,
    issuedAt: Date.now(),
    userId,
    ...(options.changeSetDigest ? { changeSetDigest: options.changeSetDigest } : {}),
  });
  return nonce;
}

export type GrantConsumption = { ok: true } | { ok: false; reason: string };

/**
 * Spend a grant. It is deleted whether or not it is valid — a failed
 * redemption must not leave a usable nonce behind.
 */
export function consumeApplyGrant(
  workspaceId: string,
  nonce: string,
  userId: string,
  changeSetDigest?: string,
): GrantConsumption {
  const held = grants.get(workspaceId);
  if (!held) return { ok: false, reason: "No apply grant is held for this workspace. Nothing was written." };
  grants.delete(workspaceId);
  if (Date.now() - held.issuedAt > GRANT_TTL_MS) {
    return { ok: false, reason: "The apply grant has expired. Nothing was written." };
  }
  if (held.userId !== userId) {
    return { ok: false, reason: "The apply grant was issued to a different identity. Nothing was written." };
  }
  if (held.nonce !== nonce) {
    return { ok: false, reason: "The apply grant does not match this workspace's grant. Nothing was written." };
  }
  if (held.changeSetDigest) {
    if (!changeSetDigest) {
      return {
        ok: false,
        reason:
          "This grant was issued for one specific change set, and the apply did not name it. Nothing was written.",
      };
    }
    if (held.changeSetDigest !== changeSetDigest) {
      return {
        ok: false,
        reason:
          "The grant was issued for a different change set than the one presented. " +
          "The approved content is not the content being applied. Nothing was written.",
      };
    }
  }
  return { ok: true };
}

/** Drop any grant for a workspace (removal, rejection, sign-out). */
export function revokeApplyGrant(workspaceId: string): void {
  grants.delete(workspaceId);
}

/** For status surfaces: whether a grant exists, never its nonce. */
export function hasApplyGrant(workspaceId: string): boolean {
  return grants.has(workspaceId);
}

/** Test seam: forget every grant. */
export function resetApplyGrantsForTests(): void {
  grants.clear();
}
