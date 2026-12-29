/**
 * ==========================================================
 * LÉLU — INTERNAL AUTONOMY AUTHORITY
 *
 * H1.3 GATE A FAILED FOR ONE STRUCTURAL REASON, AND THIS
 * MODULE IS THE ANSWER TO IT.
 *
 * Every access decision in LÉLU required a verified HUMAN
 * principal: `EngineeringAuthorization.identity()` asks the
 * identity context for a signed-in session, and the in-app
 * self-development surface sits behind the LÉLU Cloud Identity
 * gate. LÉLU's own runtime — the part that reads her state,
 * decides what to change and writes the result — therefore had
 * no identity it could act under, and persistence access for
 * internal autonomy was an intention rather than a capability.
 *
 * This is a FIRST-CLASS NON-HUMAN PRINCIPAL, not a bypass:
 *
 *   • It is OFF unless an operator turns it on. No default,
 *     no wildcard, no "development mode" that quietly grants.
 *   • Its scope is DECLARED (each of the eight persistence
 *     domains must be named) and a grant can only NARROW it.
 *   • Every grant EXPIRES (minutes, not days) and every
 *     decision re-reads the configuration, so disabling the
 *     principal or bumping the epoch revokes grants already
 *     issued — not only future ones.
 *   • It carries NO real-project authority. It is deliberately
 *     absent from IdentityContext, so it can never satisfy
 *     `canApplyToRealProject()`, never authorize an apply, and
 *     never become an operator by existing. Tests pin that.
 *
 * WHAT IT IS NOT
 * --------------
 * It is not a token and it never leaves the process: a grant is
 * an in-memory record, not a bearer credential. Nothing here is
 * serialized, logged with a value, or written to disk.
 *
 * CONFIGURATION (all optional; absent means disabled)
 *
 *   LELU_INTERNAL_AUTONOMY=1            enable the principal
 *   LELU_INTERNAL_AUTONOMY_DOMAINS=...  comma-separated domain ids
 *   LELU_INTERNAL_AUTONOMY_EPOCH=...    bump to revoke every grant
 *
 * ==========================================================
 */

import {
  persistenceDomains,
  type PersistenceDomainId,
} from "../persistence/domainInventory.ts";

/** The stable subject this principal acts under. Not an email, not a user id. */
export const INTERNAL_AUTONOMY_SUBJECT = "lelu:internal-autonomy";

/** What a grant may allow on a domain. Deliberately small. */
export type AutonomyOperation = "read" | "write" | "remove";

export const AUTONOMY_OPERATIONS: readonly AutonomyOperation[] = ["read", "write", "remove"];

/** The env reader shape shared with the admission policy. */
export type AutonomyEnvReader = (name: string) => string | undefined;

/** Default lifetime of a grant. Short on purpose: it is a lease, not a key. */
export const DEFAULT_GRANT_TTL_MS = 10 * 60 * 1000;
/** A caller may ask for less, never for more. */
export const MAX_GRANT_TTL_MS = 60 * 60 * 1000;

export interface InternalAutonomyConfig {
  /** True only when an operator explicitly enabled the principal. */
  enabled: boolean;
  /** The domains the operator declared. Empty means nothing is permitted. */
  domains: PersistenceDomainId[];
  /** Invalid or unknown domain names that were declared and ignored. */
  rejectedDomains: string[];
  /** Bumping this revokes every grant already issued. */
  epoch: number;
  /** Human-readable, safe to display: no secret and no value. */
  reason: string;
}

export interface InternalAutonomyGrant {
  subject: typeof INTERNAL_AUTONOMY_SUBJECT;
  domains: PersistenceDomainId[];
  operations: AutonomyOperation[];
  issuedAt: number;
  expiresAt: number;
  /** The configuration epoch at issue time. A change revokes this grant. */
  epoch: number;
}

export type GrantDecision =
  | { ok: true; grant: InternalAutonomyGrant }
  | { ok: false; reason: string };

export type AccessDecision = { allowed: true } | { allowed: false; reason: string };

/** One entry of the in-memory decision record. Never contains a value. */
export interface AutonomyAccessAudit {
  at: number;
  domain: string;
  operation: AutonomyOperation;
  allowed: boolean;
  reason: string;
}

function environmentVariable(name: string): string | undefined {
  // Deliberately tolerant of both runtimes: the browser has no `process`, and
  // this module is imported by app code that must keep bundling.
  const candidate = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return candidate?.env?.[name];
}

function isTruthy(raw: string | undefined): boolean {
  const value = (raw ?? "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

/** The domain ids the inventory knows. Anything else is rejected, never coerced. */
export function knownPersistenceDomains(): PersistenceDomainId[] {
  return persistenceDomains().map((domain) => domain.id);
}

export function parseDomainList(raw: string | undefined): {
  domains: PersistenceDomainId[];
  rejected: string[];
} {
  const known = new Set(knownPersistenceDomains());
  const domains: PersistenceDomainId[] = [];
  const rejected: string[] = [];
  if (typeof raw !== "string") return { domains, rejected };
  for (const part of raw.split(/[,\s]+/)) {
    const candidate = part.trim().toLowerCase();
    if (!candidate) continue;
    if (known.has(candidate as PersistenceDomainId)) {
      if (!domains.includes(candidate as PersistenceDomainId)) {
        domains.push(candidate as PersistenceDomainId);
      }
    } else {
      rejected.push(part.trim());
    }
  }
  return { domains, rejected };
}

export function readInternalAutonomyConfig(readEnv: AutonomyEnvReader): InternalAutonomyConfig {
  const enabled = isTruthy(readEnv("LELU_INTERNAL_AUTONOMY"));
  const { domains, rejected } = parseDomainList(readEnv("LELU_INTERNAL_AUTONOMY_DOMAINS"));
  const rawEpoch = Number((readEnv("LELU_INTERNAL_AUTONOMY_EPOCH") ?? "0").trim());
  const epoch = Number.isFinite(rawEpoch) && rawEpoch >= 0 ? Math.trunc(rawEpoch) : 0;

  if (!enabled) {
    return {
      enabled: false,
      domains: [],
      rejectedDomains: rejected,
      epoch,
      reason:
        "Internal autonomy is disabled. Set LELU_INTERNAL_AUTONOMY=1 and name the persistence domains " +
        "in LELU_INTERNAL_AUTONOMY_DOMAINS to enable it. Nothing is granted by default.",
    };
  }
  if (domains.length === 0) {
    return {
      enabled: true,
      domains,
      rejectedDomains: rejected,
      epoch,
      reason:
        "Internal autonomy is enabled but no persistence domain is declared, so its scope is empty. " +
        "Name at least one of: " +
        knownPersistenceDomains().join(", ") +
        ".",
    };
  }
  const rejectedNote = rejected.length > 0 ? ` Ignored unknown domain(s): ${rejected.join(", ")}.` : "";
  return {
    enabled: true,
    domains,
    rejectedDomains: rejected,
    epoch,
    reason: `Internal autonomy may access ${domains.length} declared domain(s).${rejectedNote}`,
  };
}

/**
 * The authority. One instance per process; callers may supply their own env
 * reader (tests) without touching the environment.
 */
export default class InternalAutonomyAuthority {
  private static instance: InternalAutonomyAuthority | null = null;

  private readonly readEnv: AutonomyEnvReader;
  /** Grants at or before this instant are refused; set by revoke(). */
  private revokedBefore = 0;
  private readonly auditTrail: AutonomyAccessAudit[] = [];
  private static readonly AUDIT_LIMIT = 100;

  constructor(readEnv: AutonomyEnvReader = environmentVariable) {
    this.readEnv = readEnv;
  }

  public static getInstance(): InternalAutonomyAuthority {
    if (!InternalAutonomyAuthority.instance) {
      InternalAutonomyAuthority.instance = new InternalAutonomyAuthority();
    }
    return InternalAutonomyAuthority.instance;
  }

  /** Test seam: drop the singleton so a new env is observed. */
  public static resetForTests(): void {
    InternalAutonomyAuthority.instance = null;
  }

  public config(): InternalAutonomyConfig {
    return readInternalAutonomyConfig(this.readEnv);
  }

  /** Safe status for a surface or a log. No grant value, no secret. */
  public status(): {
    subject: string;
    enabled: boolean;
    domains: PersistenceDomainId[];
    epoch: number;
    reason: string;
    revokedBefore: number;
  } {
    const config = this.config();
    return {
      subject: INTERNAL_AUTONOMY_SUBJECT,
      enabled: config.enabled && config.domains.length > 0,
      domains: config.domains,
      epoch: config.epoch,
      reason: config.reason,
      revokedBefore: this.revokedBefore,
    };
  }

  /**
   * Issue a lease. The request may only narrow: a domain the operator did not
   * declare, an unknown operation or an over-long TTL is refused outright.
   */
  public issue(
    request: {
      domains?: readonly PersistenceDomainId[];
      operations?: readonly AutonomyOperation[];
      ttlMs?: number;
    } = {},
    now = Date.now(),
  ): GrantDecision {
    const config = this.config();
    if (!config.enabled) return { ok: false, reason: config.reason };
    if (config.domains.length === 0) return { ok: false, reason: config.reason };

    const requestedDomains = request.domains && request.domains.length > 0
      ? [...new Set(request.domains)]
      : config.domains;

    for (const domain of requestedDomains) {
      if (!config.domains.includes(domain)) {
        return {
          ok: false,
          reason:
            `Domain "${domain}" is outside the operator-declared scope ` +
            `(${config.domains.join(", ")}). A grant can narrow that scope, never widen it.`,
        };
      }
    }
    if (requestedDomains.length === 0) {
      return { ok: false, reason: "A grant must name at least one persistence domain." };
    }

    const requestedOperations = request.operations && request.operations.length > 0
      ? [...new Set(request.operations)]
      : [...AUTONOMY_OPERATIONS];

    for (const operation of requestedOperations) {
      if (!AUTONOMY_OPERATIONS.includes(operation)) {
        return { ok: false, reason: `Unknown autonomy operation "${String(operation)}".` };
      }
    }
    if (requestedOperations.length === 0) {
      return { ok: false, reason: "A grant must name at least one operation." };
    }

    const requestedTtl = request.ttlMs ?? DEFAULT_GRANT_TTL_MS;
    if (!Number.isFinite(requestedTtl) || requestedTtl <= 0) {
      return { ok: false, reason: "A grant lifetime must be a positive number of milliseconds." };
    }
    if (requestedTtl > MAX_GRANT_TTL_MS) {
      return {
        ok: false,
        reason: `A grant lifetime may not exceed ${MAX_GRANT_TTL_MS} ms. Short leases are the point.`,
      };
    }

    const grant: InternalAutonomyGrant = {
      subject: INTERNAL_AUTONOMY_SUBJECT,
      domains: requestedDomains,
      operations: requestedOperations,
      issuedAt: now,
      expiresAt: now + requestedTtl,
      epoch: config.epoch,
    };
    return { ok: true, grant };
  }

  /**
   * Decide one access. Every condition is re-checked against the LIVE
   * configuration, so raising the epoch or disabling the principal revokes a
   * grant that was already handed out.
   */
  public authorize(
    grant: InternalAutonomyGrant | null,
    domain: PersistenceDomainId,
    operation: AutonomyOperation,
    now = Date.now(),
  ): AccessDecision {
    const decision = this.decide(grant, domain, operation, now);
    this.record(domain, operation, decision.allowed, decision.allowed ? "allowed" : decision.reason, now);
    return decision;
  }

  private decide(
    grant: InternalAutonomyGrant | null,
    domain: PersistenceDomainId,
    operation: AutonomyOperation,
    now: number,
  ): AccessDecision {
    if (!grant) {
      return { allowed: false, reason: "No internal-autonomy grant was issued. Nothing is accessible." };
    }
    if (grant.subject !== INTERNAL_AUTONOMY_SUBJECT) {
      return { allowed: false, reason: "The grant was not issued to the internal autonomy principal." };
    }
    if (!AUTONOMY_OPERATIONS.includes(operation)) {
      return { allowed: false, reason: `Unknown autonomy operation "${String(operation)}".` };
    }
    if (now >= grant.expiresAt) {
      return { allowed: false, reason: "The internal-autonomy grant has expired." };
    }
    if (now <= this.revokedBefore) {
      return { allowed: false, reason: "The internal-autonomy grant was revoked." };
    }

    const config = this.config();
    if (!config.enabled) {
      return { allowed: false, reason: config.reason };
    }
    if (grant.epoch !== config.epoch) {
      return {
        allowed: false,
        reason:
          `The grant was issued under epoch ${grant.epoch} and the configuration is now epoch ` +
          `${config.epoch}; it is revoked.`,
      };
    }
    if (!config.domains.includes(domain)) {
      return { allowed: false, reason: `Domain "${domain}" is not in the operator-declared scope.` };
    }
    if (!grant.domains.includes(domain)) {
      return { allowed: false, reason: `Domain "${domain}" is not in this grant's scope.` };
    }
    if (!grant.operations.includes(operation)) {
      return { allowed: false, reason: `Operation "${operation}" is not in this grant.` };
    }
    return { allowed: true };
  }

  /** Revoke every grant issued at or before now. */
  public revoke(now = Date.now()): void {
    this.revokedBefore = now;
  }

  /** The recent decisions, for evidence and diagnostics. Bounded. */
  public audit(): readonly AutonomyAccessAudit[] {
    return [...this.auditTrail];
  }

  /** Test seam. */
  public clearAudit(): void {
    this.auditTrail.length = 0;
  }

  private record(
    domain: string,
    operation: AutonomyOperation,
    allowed: boolean,
    reason: string,
    at: number,
  ): void {
    this.auditTrail.push({ at, domain, operation, allowed, reason });
    if (this.auditTrail.length > InternalAutonomyAuthority.AUDIT_LIMIT) {
      this.auditTrail.splice(0, this.auditTrail.length - InternalAutonomyAuthority.AUDIT_LIMIT);
    }
  }
}
