/**
 * ==========================================================
 * LÉLU — OPERATOR APPROVAL GATE (H1.5)
 *
 * A consequential act is not something LÉLU decides she may
 * do. It is something a PERSON decides she may do, once, for
 * one exact operation.
 *
 * This gate is deliberately the smallest possible thing that
 * can carry that decision:
 *
 *   • An approval is issued only when `EngineeringAuthorization`
 *     reports a verified human principal. That is the same
 *     identity boundary the rest of LÉLU already uses, so no
 *     new identity model, no service credential and no
 *     fabricated user can produce one.
 *   • It is BOUND: an approval names the operation and a digest
 *     of its arguments. A different operation, or the same
 *     operation with different arguments, is refused.
 *   • It is SINGLE-USE and SHORT-LIVED (five minutes by
 *     default, fifteen at most). Presenting it spends it,
 *     whether or not the operation then succeeds.
 *   • It is NOT PERSISTED, for the same reason H1.3's real
 *     project grants are not: an approval that survived a
 *     reload would be authority nobody had just given.
 *
 * The internal principal cannot reach `issue()`. There is no
 * method that takes a lease, a subject or an agent id: the proof
 * is a verified human identity resolved by the product's own
 * authorization layer.
 * ==========================================================
 */

import EngineeringAuthorization from "../engineering/EngineeringAuthorization.ts";

/** How long an operator approval stays live. */
export const DEFAULT_APPROVAL_TTL_MS = 5 * 60 * 1000;
/** A caller may ask for less, never for more. */
export const MAX_APPROVAL_TTL_MS = 15 * 60 * 1000;

export interface OperatorApprovalRequest {
  /** The execution operation being approved (e.g. "apply.real-project"). */
  operationId: string;
  /** Hex digest of the exact arguments, so approval cannot be re-aimed. */
  argsDigest: string;
  /** Why the operator approved this. Recorded in the audit trail. */
  reason: string;
  ttlMs?: number;
}

export interface OperatorApproval {
  readonly approvalId: string;
  readonly operationId: string;
  readonly argsDigest: string;
  readonly reason: string;
  /** The verified human principal that approved it. */
  readonly grantedBy: string;
  readonly grantedAt: number;
  readonly expiresAt: number;
}

export type ApprovalDecision =
  | { ok: true; approval: OperatorApproval }
  | { ok: false; reason: string };

function newApprovalId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const suffix = cryptoApi?.randomUUID
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `approval-${suffix}`;
}

export default class OperatorApprovalGate {
  private static instance: OperatorApprovalGate | null = null;

  private approvals = new Map<string, OperatorApproval>();

  private constructor() {}

  public static getInstance(): OperatorApprovalGate {
    if (!OperatorApprovalGate.instance) {
      OperatorApprovalGate.instance = new OperatorApprovalGate();
    }
    return OperatorApprovalGate.instance;
  }

  public static resetForTests(): void {
    OperatorApprovalGate.instance = null;
  }

  /**
   * Record an operator's explicit approval for exactly one operation.
   *
   * Fails closed: no verified human principal means no approval, and the reason
   * names what is missing instead of pretending the approval happened.
   */
  public issue(request: OperatorApprovalRequest, now = Date.now()): ApprovalDecision {
    if (typeof request.operationId !== "string" || request.operationId.trim() === "") {
      return { ok: false, reason: "An approval must name the operation it covers." };
    }
    if (typeof request.argsDigest !== "string" || !/^[a-f0-9]{64}$/.test(request.argsDigest)) {
      return {
        ok: false,
        reason: "An approval must be bound to a SHA-256 digest of the operation's arguments.",
      };
    }
    const ttl = request.ttlMs ?? DEFAULT_APPROVAL_TTL_MS;
    if (!Number.isFinite(ttl) || ttl <= 0) {
      return { ok: false, reason: "An approval lifetime must be a positive number of milliseconds." };
    }
    if (ttl > MAX_APPROVAL_TTL_MS) {
      return {
        ok: false,
        reason: `An approval lifetime may not exceed ${MAX_APPROVAL_TTL_MS} ms. One act, one window.`,
      };
    }

    const authorization = EngineeringAuthorization.getInstance();
    const preflight = authorization.preflight();
    if (!preflight.ready) {
      return {
        ok: false,
        reason:
          "An operator approval can only be granted by a verified human principal. " +
          preflight.reason,
      };
    }
    const identity = authorization.identity();
    if (!identity) {
      return {
        ok: false,
        reason:
          "An operator approval can only be granted by a verified human principal, and no " +
          "verified principal is present. Internal autonomy cannot issue one for itself.",
      };
    }

    this.prune(now);
    const approval: OperatorApproval = Object.freeze({
      approvalId: newApprovalId(),
      operationId: request.operationId,
      argsDigest: request.argsDigest,
      reason: request.reason,
      grantedBy: identity,
      grantedAt: now,
      expiresAt: now + ttl,
    });
    this.approvals.set(approval.approvalId, approval);
    return { ok: true, approval };
  }

  /**
   * Spend an approval. It must exist, be unexpired, and be bound to this exact
   * operation and these exact arguments. It is deleted whether or not the
   * operation goes on to succeed.
   */
  public consume(
    approvalId: string,
    operationId: string,
    argsDigest: string,
    now = Date.now(),
  ): ApprovalDecision {
    const approval = this.approvals.get(approvalId);
    if (!approval) {
      return {
        ok: false,
        reason:
          `No operator approval "${approvalId}" is held. It was never issued, was already spent, ` +
          "or the runtime restarted (approvals are not persisted).",
      };
    }
    this.approvals.delete(approvalId);
    if (now >= approval.expiresAt) {
      return { ok: false, reason: "The operator approval has expired." };
    }
    if (approval.operationId !== operationId) {
      return {
        ok: false,
        reason:
          `The operator approval covers "${approval.operationId}", not "${operationId}". ` +
          "An approval cannot be re-aimed at another operation.",
      };
    }
    if (approval.argsDigest !== argsDigest) {
      return {
        ok: false,
        reason:
          "The operator approval was granted for different arguments, so it does not cover this " +
          "act. An approval is bound to the exact operation it was given for.",
      };
    }
    return { ok: true, approval };
  }

  /** Approvals that are still live, for a status surface. Never a secret. */
  public pending(now = Date.now()): OperatorApproval[] {
    this.prune(now);
    return [...this.approvals.values()];
  }

  public revokeAll(): void {
    this.approvals.clear();
  }

  private prune(now: number): void {
    for (const [id, approval] of this.approvals) {
      if (now >= approval.expiresAt) this.approvals.delete(id);
    }
  }
}
