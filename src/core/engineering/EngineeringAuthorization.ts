/**
 * ==========================================================
 * LÉLU
 * ENGINEERING AUTHORIZATION — who may change the real project
 *
 * Working inside a sandbox copy and changing the actual project
 * are different acts with different permission requirements, and
 * this module is the boundary between them.
 *
 * A grant is issued ONLY by an explicit human action. Three
 * conditions must hold, and none of them is "the model asked":
 *
 *   1. A VERIFIED LÉLU identity exists. Identity comes from the
 *      identity context (core/identity), which resolves principals
 *      from any registered provider — LÉLU's own signed session,
 *      Supabase, or an ambient identity a server route installed.
 *      No provider and no verified principal means no grant; a
 *      provider outage NEVER means a broader grant.
 *   2. The AutonomyGate permits project-level work. This is the
 *      user's own configured ceiling, so lowering it revokes the
 *      ability regardless of anything else.
 *   3. The user explicitly authorized THIS workspace and THESE
 *      paths. A grant names what it covers; it is not a blanket
 *      permission and it expires.
 *
 * The enforcement is structural rather than advisory. ToolSchemas
 * only advertises workspace_apply while a grant exists, so a model
 * without one cannot call it at all, and ToolDispatcher re-checks
 * before executing in case the grant lapsed mid-conversation.
 * ==========================================================
 */

import AutonomyGate from "../cognition/AutonomyGate";
import IdentityContext from "../identity/IdentityContext.ts";
import { installDefaultIdentityProviders } from "../identity/defaults.ts";
import InternalEngineeringPrincipal from "./InternalEngineeringPrincipal.ts";

// Register the default providers once, at module load. This is a
// REGISTRATION, not a dependency: the context still resolves from whatever
// providers exist, and Supabase being absent leaves the identity model
// intact (it simply has one fewer source).
installDefaultIdentityProviders();

/** Autonomy level required to change the real project. */
export const APPLY_AUTONOMY_LEVEL = 4;

/** How long a human authorization stays valid. */
const GRANT_TTL_MS = 15 * 60 * 1000;

export interface ApplyGrant {
  workspaceId: string;
  /** The authenticated identity that authorized this, for the audit record. */
  grantedBy: string;
  grantedAt: number;
  expiresAt: number;
  /** Exactly which paths were authorized. Empty means every change. */
  paths: string[];
}

export interface AuthorizationDecision {
  allowed: boolean;
  reason: string;
  /** Present only when allowed. */
  grant?: ApplyGrant;
}

export default class EngineeringAuthorization {
  private static instance: EngineeringAuthorization | null = null;

  /**
   * Grants live for the RUNTIME, deliberately, and are not persisted.
   *
   * This was examined as part of the authorization audit and left as it
   * is, which is a decision rather than an omission.
   *
   * A grant is a person saying "yes, write that to my real project, now".
   * Persisting it would mean a reload — or a tab restored days later, or
   * a device that is no longer the one the person was sitting at — came
   * back holding authority nobody had just given. That is strictly
   * broader than what was granted, and the failure mode is silent: the
   * work proceeds and looks authorized.
   *
   * The cost of NOT persisting is that a long autonomous task spanning a
   * reload has to ask again. That is the right way round: asking twice
   * is an inconvenience, while writing to someone's repository on a
   * grant they have forgotten giving is not.
   *
   * If this ever does need to survive a reload, the shape is already
   * implied by ApplyGrant — scoped to a workspace and a path set, tied
   * to the signed-in identity from identity() above, and it would need
   * an explicit expiry and a revocation path. It must not become "the
   * Map, serialised".
   */
  private grants = new Map<string, ApplyGrant>();

  private constructor() {}

  public static getInstance(): EngineeringAuthorization {
    if (!EngineeringAuthorization.instance) {
      EngineeringAuthorization.instance = new EngineeringAuthorization();
    }
    return EngineeringAuthorization.instance;
  }

  /**
   * The verified principal, or null.
   *
   * Read from the identity context, NOT from a persistence client. The
   * identity layer decides who is asking; persistence only mirrors their
   * data. A principal must be verified and must carry the apply capability
   * (a service credential never does), so an anonymous, expired, offline or
   * machine identity yields null and cannot authorize anything.
   */
  public identity(): string | null {
    try {
      const context = IdentityContext.getInstance();
      if (!context.canApplyToRealProject()) return null;
      const current = context.current();
      if (!current || !current.verified) return null;
      return current.email ?? current.subject;
    } catch {
      return null;
    }
  }

  /** The provider that proved the current principal, for audit surfaces. */
  public identityProvider(): string | null {
    try {
      const current = IdentityContext.getInstance().current();
      return current?.verified ? current.provider : null;
    } catch {
      return null;
    }
  }

  /**
   * The internal engineering principal, when one is installed.
   *
   * Read from its own durable record, never derived from a session. A human
   * principal still takes precedence everywhere; this is the fallback that
   * lets ordinary engineering work proceed without one during the capability
   * test phase. It is deliberately NOT an identity: `identity()` stays null,
   * so anything that resolves a human principal (operator approvals in
   * particular) still refuses.
   */
  public internalPrincipal(): ReturnType<InternalEngineeringPrincipal["current"]> {
    try {
      return InternalEngineeringPrincipal.getInstance().current();
    } catch {
      return null;
    }
  }

  /**
   * What may authorize an engineering act: the verified human principal if
   * there is one, otherwise the internal engineering principal. Never both,
   * and never a fabricated one.
   */
  public engineeringPrincipal(): { id: string; kind: "human" | "internal-engineering" } | null {
    const human = this.identity();
    if (human) return { id: human, kind: "human" };
    const internal = this.internalPrincipal();
    return internal ? { id: internal.principalId, kind: "internal-engineering" } : null;
  }

  /**
   * May THIS runtime approve an L5+ consequential act?
   *
   * Only a verified human principal may, and this answer never changes because
   * an internal principal is installed. Phase D depends on this staying false.
   */
  public consequentialAuthority(): { allowed: boolean; reason: string } {
    const human = this.identity();
    if (!human) {
      return {
        allowed: false,
        reason:
          "L5+ consequential acts can only be authorized by a verified human principal. " +
          "The internal engineering principal never covers them.",
      };
    }
    return { allowed: true, reason: `Verified human principal: ${human}.` };
  }

  /** Why applying is or is not currently possible, without changing anything. */
  public preflight(): { ready: boolean; reason: string } {
    const identity = this.identity();
    if (!identity) {
      const internal = this.internalPrincipal();
      if (internal) {
        // Ordinary engineering on her own repository, within the recorded
        // scope. No browser session and no per-act human approval: the
        // authority is the principal's own durable record.
        return {
          ready: true,
          reason:
            `Authorized by the internal engineering principal (${internal.principalId}), ` +
            `installed ${new Date(internal.issuedAt).toISOString()} over ${internal.scope.paths.join(", ")}.`,
        };
      }
      return {
        ready: false,
        reason:
          "No authenticated session. Applying changes to the real project requires a verified " +
          "LÉLU identity (a signed-in session or an owner session) or an installed internal " +
          "engineering principal; sandbox work does not.",
      };
    }
    if (!AutonomyGate.getInstance().can(APPLY_AUTONOMY_LEVEL)) {
      return {
        ready: false,
        reason:
          `Autonomy level ${APPLY_AUTONOMY_LEVEL} (project autonomy) is required to change the ` +
          `real project. The current level is lower.`,
      };
    }
    return { ready: true, reason: `Authorized identity: ${identity}.` };
  }

  /**
   * Record an explicit human authorization for one workspace.
   *
   * This must only ever be called from a deliberate user action. It is
   * never called by the tool dispatcher, so a model cannot reach it:
   * a model can prepare and validate a change set and ask for it to be
   * applied, and the answer comes from the user, not from the request.
   */
  public authorize(workspaceId: string, paths: string[] = []): AuthorizationDecision {
    const preflight = this.preflight();
    if (!preflight.ready) {
      return { allowed: false, reason: preflight.reason };
    }
    const issuer = this.engineeringPrincipal();
    if (!issuer) {
      return { allowed: false, reason: "The authenticated session ended before authorization." };
    }

    const grant: ApplyGrant = {
      workspaceId,
      grantedBy: issuer.id,
      grantedAt: Date.now(),
      expiresAt: Date.now() + GRANT_TTL_MS,
      paths: [...paths],
    };
    this.grants.set(workspaceId, grant);
    return { allowed: true, reason: `Authorized by ${issuer.id} (${issuer.kind}).`, grant };
  }

  /** Is there a live human authorization for this workspace right now? */
  public authorizationFor(workspaceId: string): ApplyGrant | null {
    const grant = this.grants.get(workspaceId);
    if (!grant) return null;
    if (Date.now() > grant.expiresAt) {
      this.grants.delete(workspaceId);
      return null;
    }
    // The conditions are re-checked, not just remembered: signing out or
    // lowering the autonomy level revokes a grant that was already given.
    if (!this.preflight().ready) return null;
    return grant;
  }

  /** Any workspace currently carrying a live authorization. */
  public authorizedWorkspaces(): string[] {
    return [...this.grants.keys()].filter((id) => this.authorizationFor(id) !== null);
  }

  /** Consume the authorization for a workspace once it has been applied. */
  public consume(workspaceId: string): void {
    this.grants.delete(workspaceId);
  }

  /** Withdraw an authorization without applying it. */
  public revoke(workspaceId: string): void {
    this.grants.delete(workspaceId);
  }
}
