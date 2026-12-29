/**
 * ==========================================================
 * LÉLU — EXECUTION AUTHORITY (H1.5)
 *
 * H1.4 gave internal autonomy a principal and a durable store.
 * It deliberately did not give it a way to ACT: the only
 * execution paths in the product were either human-session
 * surfaces (EngineeringAuthorization) or the cognition loop,
 * whose tool set is gated by a browser-configured autonomy
 * level. So LÉLU could write her own state and still could not
 * run a scoped operation under her own authority.
 *
 * This module is the capability half of the fix, and it is
 * built to be boring in exactly the places that matter:
 *
 *   • A LEASE, not a permission flag. It names the exact
 *     capabilities, is bound to this runtime process, expires
 *     in minutes, and every decision re-reads the operator's
 *     live configuration.
 *   • PHASES ARE SEPARATE. Observing, reasoning, planning,
 *     executing and applying are distinct capabilities. A lease
 *     that may observe cannot plan, and one that may plan
 *     cannot apply.
 *   • DELEGATION ONLY NARROWS. `derive()` intersects with the
 *     parent lease; asking for a capability, phase, domain or
 *     lifetime the parent does not hold is refused by name.
 *     The object is frozen so a caller cannot edit it in place.
 *   • OPERATOR-ONLY CAPABILITIES EXIST AND CANNOT BE ISSUED.
 *     `apply.consequential` is in the catalog so refusals can
 *     name it, but it is rejected from configuration and can
 *     never appear in an internally issued lease. It requires
 *     an explicit operator approval (see OperatorApprovalGate),
 *     which the internal principal cannot produce.
 *   • PROCESS BINDING. A lease carries the id of the runtime
 *     instance that issued it. After a restart the same lease
 *     object is refused: authority does not silently survive a
 *     restart, which is the opposite of what a persisted token
 *     would do. Durable AUDIT survives; authority does not.
 *
 * CONFIGURATION (all operator-set; absent means disabled)
 *
 *   LELU_INTERNAL_AUTONOMY=1                enable the principal
 *   LELU_INTERNAL_AUTONOMY_DOMAINS=...      persistence domains (H1.4)
 *   LELU_INTERNAL_AUTONOMY_CAPABILITIES=... execution capabilities
 *   LELU_INTERNAL_AUTONOMY_EPOCH=...        bump to revoke everything
 * ==========================================================
 */

import InternalAutonomyAuthority, {
  DEFAULT_GRANT_TTL_MS,
  INTERNAL_AUTONOMY_SUBJECT,
  MAX_GRANT_TTL_MS,
  knownPersistenceDomains,
  readInternalAutonomyConfig,
  type AutonomyEnvReader,
  type AutonomyOperation,
  type InternalAutonomyGrant,
} from "./InternalAutonomyAuthority.ts";
import type { PersistenceDomainId } from "../persistence/domainInventory.ts";

/** The five distinct acts. Ordering is the pipeline, not a permission ladder. */
export type ExecutionPhase = "observe" | "reason" | "plan" | "execute" | "apply";

export const EXECUTION_PHASES: readonly ExecutionPhase[] = [
  "observe",
  "reason",
  "plan",
  "execute",
  "apply",
];

export type ExecutionCapability =
  | "observe.state"
  | "reason.evaluate"
  | "plan.compose"
  | "execute.persistence"
  | "execute.agent-config"
  | "execute.agent-objective"
  | "execute.development-record"
  | "execute.tool-readonly"
  | "execute.tool-local"
  | "execute.tool-external"
  | "execute.project-write"
  | "apply.consequential";

export interface ExecutionCapabilityDefinition {
  id: ExecutionCapability;
  phase: ExecutionPhase;
  /** True for capabilities an internal lease may never hold. */
  operatorOnly: boolean;
  description: string;
}

/**
 * The whole capability space. Deliberately small: a capability is a kind of
 * act, not a tool name, so adding a tool does not widen anyone's authority.
 */
export const EXECUTION_CAPABILITIES: readonly ExecutionCapabilityDefinition[] = Object.freeze([
  {
    id: "observe.state",
    phase: "observe",
    operatorOnly: false,
    description: "Read state through the scoped persistence domains.",
  },
  {
    id: "reason.evaluate",
    phase: "reason",
    operatorOnly: false,
    description: "Evaluate observations deterministically. No side effects.",
  },
  {
    id: "plan.compose",
    phase: "plan",
    operatorOnly: false,
    description: "Compose an execution plan. Composing does not execute it.",
  },
  {
    id: "execute.persistence",
    phase: "execute",
    operatorOnly: false,
    description: "Write or remove state inside the lease's persistence domains.",
  },
  {
    id: "execute.agent-config",
    phase: "execute",
    operatorOnly: false,
    description:
      "Change an existing agent's configuration through AgentStore: an agent may edit itself, and Agent Forge's agents may edit the workforce they own.",
  },
  {
    id: "execute.agent-objective",
    phase: "execute",
    operatorOnly: false,
    description:
      "Change the operational state of an objective the acting agent owns, through AgentObjectives.",
  },
  {
    id: "execute.development-record",
    phase: "execute",
    operatorOnly: false,
    description:
      "Append a real entry to the development journal through DevelopmentJournal.",
  },
  {
    id: "execute.tool-readonly",
    phase: "execute",
    operatorOnly: false,
    description: "Run a registered tool whose risk level is 0 or 1.",
  },
  {
    id: "execute.tool-local",
    phase: "execute",
    operatorOnly: false,
    description: "Run a registered tool whose risk level is 2.",
  },
  {
    id: "execute.tool-external",
    phase: "execute",
    operatorOnly: false,
    description: "Run a registered tool whose risk level is 3.",
  },
  {
    id: "execute.project-write",
    phase: "apply",
    operatorOnly: false,
    description:
      "Write a validated change into LÉLU's own repository, scoped to src/ and tests/, on the internal engineering principal's authority. Never covers L5+ consequential acts.",
  },
  {
    id: "apply.consequential",
    phase: "apply",
    operatorOnly: true,
    description:
      "Change the real project or production state. Requires an operator approval and is never issued to internal autonomy.",
  },
]);

/** Capabilities an internally issued lease may hold. */
export const INTERNAL_EXECUTION_CAPABILITIES: readonly ExecutionCapability[] = Object.freeze(
  EXECUTION_CAPABILITIES.filter((capability) => !capability.operatorOnly).map(
    (capability) => capability.id,
  ),
);

export function isExecutionCapability(value: unknown): value is ExecutionCapability {
  return (
    typeof value === "string" &&
    EXECUTION_CAPABILITIES.some((capability) => capability.id === value)
  );
}

export function capabilityDefinition(
  id: ExecutionCapability,
): ExecutionCapabilityDefinition {
  const definition = EXECUTION_CAPABILITIES.find((capability) => capability.id === id);
  if (!definition) throw new Error(`Unknown execution capability "${String(id)}".`);
  return definition;
}

/** The phase a capability belongs to. */
export function phaseOf(capability: ExecutionCapability): ExecutionPhase {
  return capabilityDefinition(capability).phase;
}

/**
 * The capability a Tool Registry risk level requires.
 *
 * The registry is the one authority on what a tool can do; this mapping is the
 * only translation. Risk 4 can never be reached by internal authority.
 */
export function toolCapabilityForRisk(risk: number): ExecutionCapability {
  if (risk <= 1) return "execute.tool-readonly";
  if (risk === 2) return "execute.tool-local";
  if (risk === 3) return "execute.tool-external";
  return "apply.consequential";
}

function phasesFor(capabilities: readonly ExecutionCapability[]): ExecutionPhase[] {
  const phases: ExecutionPhase[] = [];
  for (const capability of capabilities) {
    const phase = phaseOf(capability);
    if (!phases.includes(phase)) phases.push(phase);
  }
  return phases.sort(
    (left, right) => EXECUTION_PHASES.indexOf(left) - EXECUTION_PHASES.indexOf(right),
  );
}

function environmentVariable(name: string): string | undefined {
  const candidate = (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return candidate?.env?.[name];
}

function isTruthy(raw: string | undefined): boolean {
  const value = (raw ?? "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes" || value === "on";
}

function newInstanceId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const suffix = cryptoApi?.randomUUID
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `runtime-${suffix}`;
}

/** A grant that says what this lease may do, and for how long. */
export interface ExecutionLease {
  readonly leaseId: string;
  readonly subject: typeof INTERNAL_AUTONOMY_SUBJECT;
  /** null for the process lease; an agent id for a delegated lease. */
  readonly agentId: string | null;
  /** The lease this one was narrowed from, or null for a root lease. */
  readonly parentLeaseId: string | null;
  readonly capabilities: readonly ExecutionCapability[];
  readonly phases: readonly ExecutionPhase[];
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly epoch: number;
  /** The runtime instance that issued it. A restart invalidates it by design. */
  readonly instanceId: string;
  /** The H1.4 persistence grant this lease carries, already narrowed. */
  readonly persistenceGrant: InternalAutonomyGrant;
}

export type LeaseDecision =
  | { ok: true; lease: ExecutionLease }
  | { ok: false; reason: string };

export type ExecutionDecision = { allowed: true } | { allowed: false; reason: string };

export interface ExecutionAutonomyConfig {
  enabled: boolean;
  capabilities: ExecutionCapability[];
  domains: PersistenceDomainId[];
  epoch: number;
  /** Names the operator wrote that mean nothing here. Reported, never coerced. */
  rejectedCapabilities: string[];
  /** Operator-only capabilities the operator tried to grant. Always refused. */
  refusedOperatorOnly: string[];
  reason: string;
}

export function parseCapabilityList(raw: string | undefined): {
  capabilities: ExecutionCapability[];
  rejected: string[];
  refusedOperatorOnly: string[];
} {
  const capabilities: ExecutionCapability[] = [];
  const rejected: string[] = [];
  const refusedOperatorOnly: string[] = [];
  if (typeof raw !== "string") return { capabilities, rejected, refusedOperatorOnly };
  for (const part of raw.split(/[,\s]+/)) {
    const candidate = part.trim();
    if (!candidate) continue;
    const id = candidate.toLowerCase();
    if (!isExecutionCapability(id)) {
      rejected.push(candidate);
      continue;
    }
    if (capabilityDefinition(id).operatorOnly) {
      refusedOperatorOnly.push(candidate);
      continue;
    }
    if (!capabilities.includes(id)) capabilities.push(id);
  }
  return { capabilities, rejected, refusedOperatorOnly };
}

export function readExecutionAutonomyConfig(
  readEnv: AutonomyEnvReader,
): ExecutionAutonomyConfig {
  // The persistence half is H1.4's, read from the same variables and the same
  // parser. This module never invents a second notion of "enabled".
  const persistence = readInternalAutonomyConfig(readEnv);
  const parsed = parseCapabilityList(readEnv("LELU_INTERNAL_AUTONOMY_CAPABILITIES"));
  const notes: string[] = [];
  if (parsed.rejected.length > 0) {
    notes.push(`Ignored unknown capability name(s): ${parsed.rejected.join(", ")}.`);
  }
  if (parsed.refusedOperatorOnly.length > 0) {
    notes.push(
      `Refused operator-only capability name(s): ${parsed.refusedOperatorOnly.join(", ")}. ` +
        "These require an explicit operator approval and are never issued to internal autonomy.",
    );
  }

  if (!isTruthy(readEnv("LELU_INTERNAL_AUTONOMY"))) {
    return {
      enabled: false,
      capabilities: [],
      domains: [],
      epoch: persistence.epoch,
      rejectedCapabilities: parsed.rejected,
      refusedOperatorOnly: parsed.refusedOperatorOnly,
      reason:
        "Internal autonomy is disabled. Set LELU_INTERNAL_AUTONOMY=1, name the persistence domains " +
        "in LELU_INTERNAL_AUTONOMY_DOMAINS and the execution capabilities in " +
        "LELU_INTERNAL_AUTONOMY_CAPABILITIES. Nothing is granted by default.",
    };
  }
  if (persistence.domains.length === 0) {
    return {
      enabled: true,
      capabilities: parsed.capabilities,
      domains: [],
      epoch: persistence.epoch,
      rejectedCapabilities: parsed.rejected,
      refusedOperatorOnly: parsed.refusedOperatorOnly,
      reason:
        "Internal autonomy is enabled but no persistence domain is declared, so its scope is empty. " +
        `Name at least one of: ${knownPersistenceDomains().join(", ")}.`,
    };
  }
  if (parsed.capabilities.length === 0) {
    return {
      enabled: true,
      capabilities: [],
      domains: persistence.domains,
      epoch: persistence.epoch,
      rejectedCapabilities: parsed.rejected,
      refusedOperatorOnly: parsed.refusedOperatorOnly,
      reason:
        "Internal autonomy is enabled and its persistence domains are declared, but no execution " +
        "capability is. Set LELU_INTERNAL_AUTONOMY_CAPABILITIES to one or more of: " +
        `${INTERNAL_EXECUTION_CAPABILITIES.join(", ")}.`,
    };
  }

  notes.unshift(
    `Internal autonomy may ${parsed.capabilities.length} execution capability(ies) across ` +
      `${persistence.domains.length} persistence domain(s).`,
  );
  return {
    enabled: true,
    capabilities: parsed.capabilities,
    domains: persistence.domains,
    epoch: persistence.epoch,
    rejectedCapabilities: parsed.rejected,
    refusedOperatorOnly: parsed.refusedOperatorOnly,
    reason: notes.join(" "),
  };
}

export interface ExecutionLeaseAudit {
  at: number;
  leaseId: string | null;
  agentId: string | null;
  capability: string | null;
  phase: string | null;
  allowed: boolean;
  reason: string;
}

export interface DeriveRequest {
  agentId: string;
  capabilities?: readonly ExecutionCapability[];
  domains?: readonly PersistenceDomainId[];
  operations?: readonly AutonomyOperation[];
  ttlMs?: number;
}

/**
 * The process's execution authority. One instance per process. Holds every
 * lease it issued so revocation can reach a lease already in hand, and so a
 * parent's revocation cascades to the children derived from it.
 */
export default class ExecutionAuthority {
  private static instance: ExecutionAuthority | null = null;

  private readonly readEnv: AutonomyEnvReader;
  private readonly persistence: InternalAutonomyAuthority;
  private readonly issued = new Map<string, ExecutionLease>();
  private readonly revokedLeases = new Set<string>();
  private readonly revokedAgents = new Set<string>();
  private revokedBefore = 0;
  private readonly auditTrail: ExecutionLeaseAudit[] = [];
  private static readonly AUDIT_LIMIT = 200;
  private readonly instanceId = newInstanceId();

  constructor(
    readEnv: AutonomyEnvReader = environmentVariable,
    persistence = new InternalAutonomyAuthority(readEnv),
  ) {
    this.readEnv = readEnv;
    this.persistence = persistence;
  }

  public static getInstance(): ExecutionAuthority {
    if (!ExecutionAuthority.instance) {
      ExecutionAuthority.instance = new ExecutionAuthority();
    }
    return ExecutionAuthority.instance;
  }

  public static resetForTests(): void {
    ExecutionAuthority.instance = null;
  }

  public config(): ExecutionAutonomyConfig {
    return readExecutionAutonomyConfig(this.readEnv);
  }

  /** The H1.4 authority this one carries persistence scope through. */
  public persistenceAuthority(): InternalAutonomyAuthority {
    return this.persistence;
  }

  /** Safe status for a boot log or a surface. Never a credential. */
  public status(now = Date.now()): {
    subject: string;
    instanceId: string;
    enabled: boolean;
    capabilities: ExecutionCapability[];
    domains: PersistenceDomainId[];
    epoch: number;
    issuedLeases: number;
    revokedLeases: number;
    revokedAgents: number;
    revokedBefore: number;
    reason: string;
  } {
    const config = this.config();
    return {
      subject: INTERNAL_AUTONOMY_SUBJECT,
      instanceId: this.instanceId,
      enabled: config.enabled && config.capabilities.length > 0 && config.domains.length > 0,
      capabilities: config.capabilities,
      domains: config.domains,
      epoch: config.epoch,
      issuedLeases: [...this.issued.values()].filter(
        (lease) => lease.expiresAt > now && !this.isRevoked(lease),
      ).length,
      revokedLeases: this.revokedLeases.size,
      revokedAgents: this.revokedAgents.size,
      revokedBefore: this.revokedBefore,
      reason: config.reason,
    };
  }

  /**
   * Issue the process lease. Only the operator's declared scope can be used,
   * a request may only narrow it, and the H1.4 persistence grant is required
   * so a lease always has a domain boundary.
   */
  public issueRoot(
    request: {
      capabilities?: readonly ExecutionCapability[];
      domains?: readonly PersistenceDomainId[];
      operations?: readonly AutonomyOperation[];
      ttlMs?: number;
    } = {},
    now = Date.now(),
  ): LeaseDecision {
    const config = this.config();
    if (!config.enabled) return { ok: false, reason: config.reason };
    if (config.capabilities.length === 0) return { ok: false, reason: config.reason };

    const requested = request.capabilities?.length
      ? [...new Set(request.capabilities)]
      : [...config.capabilities];
    for (const capability of requested) {
      if (!isExecutionCapability(capability)) {
        return { ok: false, reason: `Unknown execution capability "${String(capability)}".` };
      }
      if (capabilityDefinition(capability).operatorOnly) {
        return {
          ok: false,
          reason:
            `"${capability}" is operator-only. It requires an explicit operator approval and ` +
            "cannot be issued to internal autonomy. A lease can never widen into it.",
        };
      }
      if (!config.capabilities.includes(capability)) {
        return {
          ok: false,
          reason:
            `Capability "${capability}" is outside the operator-declared scope ` +
            `(${config.capabilities.join(", ")}). A lease can narrow that scope, never widen it.`,
        };
      }
    }
    if (requested.length === 0) {
      return { ok: false, reason: "A lease must name at least one execution capability." };
    }

    const ttl = request.ttlMs ?? DEFAULT_GRANT_TTL_MS;
    if (!Number.isFinite(ttl) || ttl <= 0) {
      return { ok: false, reason: "A lease lifetime must be a positive number of milliseconds." };
    }
    if (ttl > MAX_GRANT_TTL_MS) {
      return { ok: false, reason: `A lease lifetime may not exceed ${MAX_GRANT_TTL_MS} ms.` };
    }

    // The persistence half comes from H1.4's authority, so domain ownership,
    // operation limits and epoch revocation are unchanged.
    const persistence = this.persistence.issue(
      { domains: request.domains, operations: request.operations, ttlMs: ttl },
      now,
    );
    if (!persistence.ok) return { ok: false, reason: persistence.reason };

    return this.recordIssued(
      {
        leaseId: `lease-${this.instanceId}-${this.issued.size + 1}`,
        subject: INTERNAL_AUTONOMY_SUBJECT,
        agentId: null,
        parentLeaseId: null,
        capabilities: requested,
        phases: phasesFor(requested),
        issuedAt: now,
        expiresAt: now + ttl,
        epoch: config.epoch,
        instanceId: this.instanceId,
        persistenceGrant: persistence.grant,
      },
      "issued",
    );
  }

  /**
   * Narrow a lease for one agent.
   *
   * Every requested capability, phase, domain, operation and millisecond must
   * already belong to the parent. There is no widening path, and the returned
   * object is frozen: an agent cannot mutate its own permissions.
   */
  public derive(parent: ExecutionLease, request: DeriveRequest, now = Date.now()): LeaseDecision {
    const verified = this.verify(parent, now);
    if (!verified.ok) return verified;
    if (typeof request.agentId !== "string" || request.agentId.trim() === "") {
      return { ok: false, reason: "A derived lease must name the agent it is issued to." };
    }
    if (parent.agentId !== null) {
      return {
        ok: false,
        reason:
          "Only the process lease can delegate. An agent lease cannot issue another lease, " +
          "so agents cannot extend the chain of authority on their own.",
      };
    }

    const requested = request.capabilities?.length
      ? [...new Set(request.capabilities)]
      : [...parent.capabilities];
    for (const capability of requested) {
      if (!parent.capabilities.includes(capability)) {
        return {
          ok: false,
          reason:
            `Agent "${request.agentId}" asked for "${capability}", which the parent lease does ` +
            `not hold (${parent.capabilities.join(", ")}). Delegation narrows; it never widens.`,
        };
      }
    }
    if (requested.length === 0) {
      return { ok: false, reason: "A derived lease must hold at least one capability." };
    }

    const remaining = parent.expiresAt - now;
    if (remaining <= 0) {
      return { ok: false, reason: "The parent lease has expired; derive a new lease from the process." };
    }
    const ttl = request.ttlMs ?? remaining;
    if (!Number.isFinite(ttl) || ttl <= 0) {
      return { ok: false, reason: "A derived lease lifetime must be a positive number of milliseconds." };
    }
    if (ttl > remaining) {
      return {
        ok: false,
        reason:
          `A derived lease may not outlive its parent (${remaining} ms remain, ${ttl} ms asked). ` +
          "Delegation cannot extend authority in time either.",
      };
    }

    const parentDomains = parent.persistenceGrant.domains;
    const domains = request.domains?.length ? [...new Set(request.domains)] : [...parentDomains];
    for (const domain of domains) {
      if (!parentDomains.includes(domain)) {
        return {
          ok: false,
          reason:
            `Agent "${request.agentId}" asked for persistence domain "${domain}", which is not in ` +
            `the parent lease (${parentDomains.join(", ")}).`,
        };
      }
    }
    const parentOperations = parent.persistenceGrant.operations;
    const operations = request.operations?.length
      ? [...new Set(request.operations)]
      : [...parentOperations];
    for (const operation of operations) {
      if (!parentOperations.includes(operation)) {
        return {
          ok: false,
          reason:
            `Agent "${request.agentId}" asked for persistence operation "${operation}", which is ` +
            `not in the parent lease (${parentOperations.join(", ")}).`,
        };
      }
    }

    const persistence = this.persistence.issue({ domains, operations, ttlMs: ttl }, now);
    if (!persistence.ok) return { ok: false, reason: persistence.reason };

    return this.recordIssued(
      {
        leaseId: `lease-${parent.leaseId}-${request.agentId}-${this.issued.size + 1}`,
        subject: INTERNAL_AUTONOMY_SUBJECT,
        agentId: request.agentId,
        parentLeaseId: parent.leaseId,
        capabilities: requested,
        phases: phasesFor(requested),
        issuedAt: now,
        expiresAt: now + ttl,
        epoch: parent.epoch,
        instanceId: this.instanceId,
        persistenceGrant: persistence.grant,
      },
      `derived for ${request.agentId}`,
    );
  }

  /**
   * Decide one act. Every condition is re-read: expiry, revocation (including
   * an ancestor's revocation or a revoked agent), the process instance, the
   * epoch, and whether the operator still declares the capability.
   */
  public authorize(
    lease: ExecutionLease | null,
    capability: ExecutionCapability,
    options: { phase?: ExecutionPhase; now?: number } = {},
  ): ExecutionDecision {
    const now = options.now ?? Date.now();
    const decision = this.decide(lease, capability, options.phase, now);
    this.record(
      lease,
      capability,
      options.phase ?? (isExecutionCapability(capability) ? phaseOf(capability) : null),
      decision.allowed,
      decision.allowed ? "allowed" : decision.reason,
      now,
    );
    return decision;
  }

  private decide(
    lease: ExecutionLease | null,
    capability: ExecutionCapability,
    phase: ExecutionPhase | undefined,
    now: number,
  ): ExecutionDecision {
    if (!lease) {
      return {
        allowed: false,
        reason: "No execution lease was issued. Internal autonomy has no authority to act.",
      };
    }
    if (!isExecutionCapability(capability)) {
      return { allowed: false, reason: `Unknown execution capability "${String(capability)}".` };
    }
    const verified = this.verify(lease, now);
    if (!verified.ok) return { allowed: false, reason: verified.reason };

    const definition = capabilityDefinition(capability);
    if (definition.operatorOnly) {
      return {
        allowed: false,
        reason:
          `"${capability}" is operator-only. Internal authority cannot exercise it; it requires ` +
          "an explicit operator approval for that exact operation.",
      };
    }
    const requestedPhase = phase ?? definition.phase;
    if (requestedPhase !== definition.phase) {
      return {
        allowed: false,
        reason:
          `"${capability}" belongs to the ${definition.phase} phase and may not run in the ` +
          `${requestedPhase} phase. Observation, reasoning, planning, execution and application ` +
          "are separate acts.",
      };
    }
    if (!lease.capabilities.includes(capability)) {
      return {
        allowed: false,
        reason: `Capability "${capability}" is not in this lease (${lease.capabilities.join(", ")}).`,
      };
    }
    const config = this.config();
    if (!config.capabilities.includes(capability)) {
      return {
        allowed: false,
        reason:
          `The operator no longer declares "${capability}", so every lease that held it is ` +
          "withdrawn. Configuration is re-read on every decision, not only at issue time.",
      };
    }
    return { allowed: true };
  }

  /** The structural checks shared by issue/derive/authorize. No audit. */
  private verify(
    lease: ExecutionLease | null,
    now: number,
  ): { ok: true } | { ok: false; reason: string } {
    if (!lease) {
      return { ok: false, reason: "No execution lease was issued. Internal autonomy has no authority to act." };
    }
    if (lease.subject !== INTERNAL_AUTONOMY_SUBJECT) {
      return { ok: false, reason: "The lease was not issued to the internal autonomy principal." };
    }
    if (lease.instanceId !== this.instanceId) {
      return {
        ok: false,
        reason:
          "The lease was issued by a different runtime instance. Authority does not survive a " +
          "restart: a new process must be granted a new lease.",
      };
    }
    if (now >= lease.expiresAt) {
      return { ok: false, reason: "The execution lease has expired." };
    }
    if (this.isRevoked(lease)) {
      return { ok: false, reason: "The execution lease was revoked." };
    }
    const config = this.config();
    if (!config.enabled) return { ok: false, reason: config.reason };
    if (lease.epoch !== config.epoch) {
      return {
        ok: false,
        reason:
          `The lease was issued under epoch ${lease.epoch} and the configuration is now epoch ` +
          `${config.epoch}; it is revoked.`,
      };
    }
    return { ok: true };
  }

  private isRevoked(lease: ExecutionLease): boolean {
    if (lease.agentId && this.revokedAgents.has(lease.agentId)) return true;
    if (this.revokedLeases.has(lease.leaseId)) return true;
    if (lease.issuedAt <= this.revokedBefore) return true;
    let cursor: ExecutionLease | undefined = lease;
    let depth = 0;
    while (cursor?.parentLeaseId && depth < 16) {
      if (this.revokedLeases.has(cursor.parentLeaseId)) return true;
      cursor = this.issued.get(cursor.parentLeaseId);
      depth += 1;
    }
    return false;
  }

  /** Revoke one lease. Leases derived from it are refused too. */
  public revoke(leaseId: string, now = Date.now()): boolean {
    if (!this.issued.has(leaseId)) return false;
    this.revokedLeases.add(leaseId);
    this.record(null, null, null, false, `lease ${leaseId} revoked`, now);
    return true;
  }

  /** Revoke every lease issued to one agent, without touching the others. */
  public revokeAgent(agentId: string, now = Date.now()): void {
    this.revokedAgents.add(agentId);
    this.record(null, null, null, false, `agent ${agentId} revoked`, now);
  }

  /** Revoke everything issued at or before now. */
  public revokeAll(now = Date.now()): void {
    this.revokedBefore = now;
    this.record(null, null, null, false, "all execution leases revoked", now);
  }

  public audit(): readonly ExecutionLeaseAudit[] {
    return [...this.auditTrail];
  }

  public clearAudit(): void {
    this.auditTrail.length = 0;
  }

  /** The lease, as the caller sees it, from the registry (never a copy). */
  public lease(leaseId: string): ExecutionLease | null {
    return this.issued.get(leaseId) ?? null;
  }

  private recordIssued(lease: ExecutionLease, note: string): LeaseDecision {
    const frozen = Object.freeze({
      ...lease,
      capabilities: Object.freeze([...lease.capabilities]),
      phases: Object.freeze([...lease.phases]),
      persistenceGrant: Object.freeze({
        ...lease.persistenceGrant,
        domains: Object.freeze([...lease.persistenceGrant.domains]),
        operations: Object.freeze([...lease.persistenceGrant.operations]),
      }),
    }) as ExecutionLease;
    this.issued.set(frozen.leaseId, frozen);
    this.record(frozen, null, null, true, note, frozen.issuedAt);
    return { ok: true, lease: frozen };
  }

  private record(
    lease: ExecutionLease | null,
    capability: string | null,
    phase: string | null,
    allowed: boolean,
    reason: string,
    at: number,
  ): void {
    this.auditTrail.push({
      at,
      leaseId: lease?.leaseId ?? null,
      agentId: lease?.agentId ?? null,
      capability,
      phase,
      allowed,
      reason,
    });
    if (this.auditTrail.length > ExecutionAuthority.AUDIT_LIMIT) {
      this.auditTrail.splice(0, this.auditTrail.length - ExecutionAuthority.AUDIT_LIMIT);
    }
  }
}
