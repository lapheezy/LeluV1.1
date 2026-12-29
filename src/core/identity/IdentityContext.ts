/**
 * ==========================================================
 * LÉLU — IDENTITY CONTEXT
 *
 * The one question every gate asks — "who is this, and may
 * they do that?" — answered without naming an infrastructure
 * provider.
 *
 * Before this module the answer lived inside a single vendor
 * call: `EngineeringAuthorization.identity()` read
 * SupabasePersistence and returned null whenever Supabase was
 * unconfigured, unreachable or signed out. That made a
 * persistence provider the pre-condition for LÉLU's own
 * governance: no cloud, no owner, no authority. Worse, it
 * made "who is the operator" a question only one vendor could
 * answer.
 *
 * Now principals arrive through PROVIDERS. A provider proves a
 * principal and supplies its role claim; this context decides
 * what the principal may do. Supabase is one provider among
 * several, and adding or removing it changes nothing about
 * the identity model.
 *
 * Fail closed, always: no verified principal means no
 * identity, and no identity means no authorization. A missing
 * provider can never widen authority — there is no branch
 * here that returns MORE capability because nothing resolved.
 * ==========================================================
 */

import {
  APPLY_CAPABILITY,
  capabilitiesForRoles,
  rolesHaveCapability,
  type LeluCapability,
  type LeluRole,
} from "./LeluRoles.ts";

/** Where a principal came from. Recorded for audit, never trusted for roles. */
export type IdentityProviderId = "supabase" | "lelu-session" | "ambient" | string;

export interface LeluIdentityRecord {
  /** Stable principal id. For an owner session this is derived, not user input. */
  subject: string;
  email: string | null;
  roles: LeluRole[];
  /** Which provider proved this principal. */
  provider: IdentityProviderId;
  /**
   * True only when the provider actually verified the principal (a signed
   * session, a server-validated token). A provider may return unverified
   * records; they are visible but carry no capability.
   */
  verified: boolean;
  /** Unix ms, or null when the provider does not expose an expiry. */
  expiresAt: number | null;
  /** The raw server-written role claim, when the provider had one. */
  roleClaim: string | null;
  /** Human-readable, for status surfaces. Never contains a token. */
  label: string;
}

/** A source of principals. `resolve` must be synchronous and side-effect free. */
export interface IdentityProvider {
  readonly id: IdentityProviderId;
  resolve(): LeluIdentityRecord | null;
}

function isExpired(record: LeluIdentityRecord, now: number): boolean {
  return typeof record.expiresAt === "number" && record.expiresAt <= now;
}

export default class IdentityContext {
  private static instance: IdentityContext | null = null;

  private providers: IdentityProvider[] = [];
  /**
   * A principal installed for a scope that has already verified one — a
   * server request, or a test. It outranks providers because it is the most
   * specific evidence available, and it is cleared explicitly so it can
   * never leak into the next request.
   */
  private ambient: LeluIdentityRecord | null = null;

  private constructor() {}

  public static getInstance(): IdentityContext {
    if (!IdentityContext.instance) IdentityContext.instance = new IdentityContext();
    return IdentityContext.instance;
  }

  /** Register (or replace) a provider. Order matters: first match wins. */
  public register(provider: IdentityProvider): void {
    this.providers = this.providers.filter((entry) => entry.id !== provider.id);
    this.providers.push(provider);
  }

  public unregister(id: IdentityProviderId): void {
    this.providers = this.providers.filter((entry) => entry.id !== id);
  }

  /** Provider ids in resolution order. */
  public providerIds(): IdentityProviderId[] {
    return this.providers.map((provider) => provider.id);
  }

  /**
   * Install a principal proved elsewhere. Server routes call this with the
   * identity they just verified; tests use it instead of a live session.
   */
  public setAmbient(record: LeluIdentityRecord | null): void {
    this.ambient = record;
  }

  /**
   * The current principal, or null.
   *
   * Expired records are dropped rather than returned, so a lapsed session
   * cannot authorize anything by lingering in a provider.
   */
  public current(now = Date.now()): LeluIdentityRecord | null {
    if (this.ambient) {
      if (isExpired(this.ambient, now)) {
        this.ambient = null;
      } else {
        return this.ambient;
      }
    }
    for (const provider of this.providers) {
      let record: LeluIdentityRecord | null = null;
      try {
        record = provider.resolve();
      } catch {
        // A broken provider is an absent provider: it must never take the
        // identity layer down with it.
        record = null;
      }
      if (record && !isExpired(record, now)) return record;
    }
    return null;
  }

  /** What the current principal may do. Empty when there is nobody. */
  public capabilities(): LeluCapability[] {
    const current = this.current();
    if (!current || !current.verified) return [];
    return capabilitiesForRoles(current.roles);
  }

  public can(capability: LeluCapability): boolean {
    return this.capabilities().includes(capability);
  }

  /**
   * May the current principal be ELIGIBLE to authorize a real-project write?
   *
   * Eligibility is not authorization: the caller still needs the autonomy
   * level and an explicit, unexpired human grant. A service credential is
   * never eligible, no matter which provider produced it.
   */
  public canApplyToRealProject(): boolean {
    const current = this.current();
    if (!current || !current.verified) return false;
    if (current.roles.includes("service")) return false;
    return rolesHaveCapability(current.roles, APPLY_CAPABILITY);
  }

  public hasRole(role: LeluRole): boolean {
    const current = this.current();
    return Boolean(current?.verified && current.roles.includes(role));
  }

  /** Test seam: forget every provider and any ambient principal. */
  public reset(): void {
    this.providers = [];
    this.ambient = null;
  }
}
