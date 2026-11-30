/**
 * ==========================================================
 * LÉLU — GOVERNED AUTONOMOUS EXECUTION (H1.5, server side)
 *
 * THE PATH THIS ADDS
 * ------------------
 *   internal principal → execution lease → capability check at
 *   the moment of the act → the real operation (persistence,
 *   Tool Registry, engineering gate) → durable audit.
 *
 * WHAT IT REFUSES TO DO
 * ---------------------
 *   • It does not fabricate a human session. Nothing here writes
 *     to IdentityContext; the internal principal is not a user.
 *   • It does not execute anything above its lease. The
 *     capability is resolved from the OPERATION, never from the
 *     caller's claim, and re-checked against live configuration
 *     for every step.
 *   • It does not run a plan twice or continue past a refusal.
 *     The first step that is not authorized stops the plan, the
 *     remaining steps are recorded as not run, and the status
 *     says so.
 *   • It does not apply to the real project. That operation
 *     exists so a plan can name it and be told, truthfully, that
 *     it requires an operator approval and a workspace that the
 *     internal runtime does not have.
 *
 * INTEGRATION, NOT DUPLICATION
 * ----------------------------
 *   LÉLU Core / persistence → AutonomyDomainAccess → MediatedStore
 *   Tool Registry           → risk level decides the capability
 *   Tool Dispatcher         → the actual tool execution path
 *   M.S. Ma'at Sentinel     → refusal and escalation events
 *   Executive Board         → ownership stamped on every audit entry
 *   AutonomyGate / EngineeringAuthorization → untouched human gates
 * ==========================================================
 */

import EngineeringAuthorization from "../engineering/EngineeringAuthorization.ts";
import Sentinel from "../sentinel/Sentinel.ts";
import ToolRegistry from "../tools/ToolRegistry.ts";
import { dispatchToolCall } from "../tools/ToolDispatcher.ts";
import { executiveOf } from "../agents/ExecutiveOwnership.ts";
import AutonomyDomainAccess from "../persistence/AutonomyDomainAccess.ts";
import { persistenceDomains, type PersistenceDomainId } from "../persistence/domainInventory.ts";
import ExecutionAuthority, {
  toolCapabilityForRisk,
  type ExecutionCapability,
  type ExecutionLease,
  type ExecutionPhase,
} from "../access/ExecutionAuthority.ts";
import OperatorApprovalGate from "../access/OperatorApprovalGate.ts";
import ExecutionAuditLog, { digestArguments } from "./ExecutionAuditLog.ts";

/* ------------------------------------------------------------------ *
 * OPERATIONS — the only things the internal runtime can do
 * ------------------------------------------------------------------ */

export interface OperationResolution {
  capability: ExecutionCapability;
  /** True when the act also needs a single-use operator approval. */
  operatorGated?: boolean;
}

export type OperationResolutionResult =
  | ({ ok: true } & OperationResolution)
  | { ok: false; reason: string };

export interface ExecutionContext {
  agentId: string | null;
  executive: string;
  leaseId: string;
  domainAccess: AutonomyDomainAccess;
}

export interface OperationResult {
  ok: boolean;
  detail: string;
  data?: unknown;
  /**
   * True when the operation was stopped by an authority boundary (a domain
   * grant, an ownership rule) rather than failing on its own. The plan then
   * reports a REFUSAL, not a failure: the distinction is the whole point.
   */
  refused?: boolean;
}

export interface ExecutionOperation {
  id: string;
  phase: ExecutionPhase;
  description: string;
  /**
   * The capability this operation needs, resolved from the operation itself.
   * A plan step cannot claim a capability: it names an operation and the
   * operation says what it is.
   */
  resolve(args: Record<string, unknown>): OperationResolutionResult;
  run(context: ExecutionContext, args: Record<string, unknown>): Promise<OperationResult>;
}

function readString(args: Record<string, unknown>, name: string): string {
  const value = args[name];
  return typeof value === "string" ? value : "";
}

function readDomain(args: Record<string, unknown>): PersistenceDomainId | null {
  const value = readString(args, "domain");
  return persistenceDomains().some((domain) => domain.id === value)
    ? (value as PersistenceDomainId)
    : null;
}

/**
 * The operations directory. Small on purpose: each entry wraps a system that
 * already exists, and none of them is a new store, a new registry or a new
 * agent.
 */
export const EXECUTION_OPERATIONS: readonly ExecutionOperation[] = [
  {
    id: "state.observe",
    phase: "observe",
    description: "Read one key from a persistence domain the lease owns.",
    resolve: () => ({ ok: true, capability: "observe.state" }),
    run: async (context, args) => {
      const domain = readDomain(args);
      const key = readString(args, "key");
      if (!domain) return { ok: false, detail: "state.observe needs a known persistence domain." };
      if (!key) return { ok: false, detail: "state.observe needs a persistence key." };
      const read = context.domainAccess.read<unknown>(domain, key);
      return read.ok
        ? { ok: true, detail: `Read "${key}" from ${domain} via ${read.providerId}.`, data: read.value }
        : { ok: false, detail: read.reason, refused: true };
    },
  },
  {
    id: "state.record",
    phase: "execute",
    description: "Write one key inside a persistence domain the lease owns.",
    resolve: () => ({ ok: true, capability: "execute.persistence" }),
    run: async (context, args) => {
      const domain = readDomain(args);
      const key = readString(args, "key");
      if (!domain || !key) {
        return { ok: false, detail: "state.record needs a known persistence domain and a key.", refused: true };
      }
      if (!("value" in args)) {
        return { ok: false, detail: "state.record needs a value to write." };
      }
      const written = context.domainAccess.write(domain, key, args.value);
      return written.ok
        ? { ok: true, detail: `Wrote "${key}" to ${domain} via ${written.providerId}.` }
        : { ok: false, detail: written.reason, refused: true };
    },
  },
  {
    id: "tool.invoke",
    phase: "execute",
    description: "Run a registered tool, gated by the Tool Registry's own risk level.",
    resolve: (args) => {
      const toolId = readString(args, "tool");
      if (!toolId) return { ok: false, reason: "tool.invoke needs the id of a registered tool." };
      const definition = ToolRegistry.getInstance().get(toolId);
      if (!definition) {
        return { ok: false, reason: `"${toolId}" is not in the Tool Registry, so it cannot run.` };
      }
      const capability = toolCapabilityForRisk(definition.riskLevel);
      // A risk-4 tool is never internally executable, installed or not.
      // Resolving it as operator-gated lets the executor say that precisely
      // instead of presenting it as a missing capability.
      if (capability === "apply.consequential") {
        return { ok: true, capability, operatorGated: true };
      }
      if (!definition.available) {
        return {
          ok: false,
          reason: `"${toolId}" is registered but not available in this runtime, so it cannot run.`,
        };
      }
      return { ok: true, capability };
    },
    run: async (_context, args) => {
      const toolId = readString(args, "tool");
      const toolArguments =
        args.arguments && typeof args.arguments === "object"
          ? (args.arguments as Record<string, unknown>)
          : {};
      // The dispatcher re-checks its own gates (autonomy level, approvals for
      // real-project tools). This runtime is one gate in front of it, not a
      // replacement for it.
      const result = await dispatchToolCall(
        { id: `h1-5-${Date.now().toString(36)}`, name: toolId, arguments: toolArguments } as never,
        "internal-autonomy",
      );
      return { ok: result.ok, detail: result.content, data: result.data };
    },
  },
  {
    id: "apply.real-project",
    phase: "apply",
    description:
      "Change the real project. Operator-approved, and still refused when no verified operator workspace exists.",
    resolve: () => ({ ok: true, capability: "apply.consequential", operatorGated: true }),
    run: async () => {
      const preflight = EngineeringAuthorization.getInstance().preflight();
      if (!preflight.ready) {
        return {
          ok: false,
          detail:
            `The real project was not changed. It requires an explicit operator authorization, ` +
            `and ${preflight.reason}`,
        };
      }
      return {
        ok: false,
        detail:
          "The real project was not changed. Applying requires an approved change set in a " +
          "workspace copy; this runtime holds neither, and internal autonomy never applies a " +
          "real-project change on its own authority.",
      };
    },
  },
];

/* ------------------------------------------------------------------ *
 * PLANS
 * ------------------------------------------------------------------ */

export interface PlanStepSpec {
  operation: string;
  arguments?: Record<string, unknown>;
}

export interface PlanSpec {
  agentId: string;
  agentName?: string;
  templateId?: string;
  goal: string;
  steps: PlanStepSpec[];
}

export interface ExecutionPlanStep {
  stepId: string;
  operation: string;
  arguments: Record<string, unknown>;
}

export interface ExecutionPlan {
  readonly planId: string;
  readonly agentId: string;
  readonly executive: string;
  readonly goal: string;
  readonly steps: readonly ExecutionPlanStep[];
  readonly composedAt: number;
}

export type PlanComposition =
  | { ok: true; plan: ExecutionPlan }
  | { ok: false; reason: string };

export interface ExecutionStepOutcome {
  stepId: string;
  operation: string;
  capability: string | null;
  phase: string | null;
  decision: "executed" | "refused" | "waiting-operator-approval" | "failed" | "skipped";
  ok: boolean;
  detail: string;
  durationMs: number;
}

export interface PlanExecution {
  planId: string;
  agentId: string;
  executive: string;
  goal: string;
  status: "completed" | "refused" | "waiting-operator-approval" | "failed";
  steps: ExecutionStepOutcome[];
  startedAt: number;
  finishedAt: number;
  durationMs: number;
  auditSequence: number | null;
}

export interface ExecutionRuntimeOptions {
  operations?: readonly ExecutionOperation[];
  authority?: ExecutionAuthority;
  approvals?: OperatorApprovalGate;
  audit?: ExecutionAuditLog;
  /** Tool execution seam. The default is the real dispatcher. */
  toolRunner?: (toolId: string, args: Record<string, unknown>) => Promise<OperationResult>;
  now?: () => number;
}

/* ------------------------------------------------------------------ *
 * RUNTIME
 * ------------------------------------------------------------------ */

export default class AutonomousExecutionRuntime {
  private static instance: AutonomousExecutionRuntime | null = null;

  private readonly operations: Map<string, ExecutionOperation>;
  private readonly authority: ExecutionAuthority;
  private readonly approvals: OperatorApprovalGate;
  private readonly audit: ExecutionAuditLog;
  private readonly toolRunner: (toolId: string, args: Record<string, unknown>) => Promise<OperationResult>;
  private readonly now: () => number;
  private readonly plans = new Map<string, ExecutionPlan>();
  private planCounter = 0;

  constructor(options: ExecutionRuntimeOptions = {}) {
    const operations = options.operations ?? EXECUTION_OPERATIONS;
    this.operations = new Map(operations.map((operation) => [operation.id, operation]));
    this.authority = options.authority ?? ExecutionAuthority.getInstance();
    this.approvals = options.approvals ?? OperatorApprovalGate.getInstance();
    this.audit = options.audit ?? ExecutionAuditLog.getInstance();
    this.now = options.now ?? (() => Date.now());
    this.toolRunner =
      options.toolRunner ??
      (async (toolId, args) => {
        const result = await dispatchToolCall(
          { id: `h1-5-${Date.now().toString(36)}`, name: toolId, arguments: args } as never,
          "internal-autonomy",
        );
        return { ok: result.ok, detail: result.content, data: result.data };
      });
  }

  public static getInstance(): AutonomousExecutionRuntime {
    if (!AutonomousExecutionRuntime.instance) {
      AutonomousExecutionRuntime.instance = new AutonomousExecutionRuntime();
    }
    return AutonomousExecutionRuntime.instance;
  }

  public static resetForTests(): void {
    AutonomousExecutionRuntime.instance = null;
  }

  public operationsList(): ExecutionOperation[] {
    return [...this.operations.values()];
  }

  public status(): {
    operations: string[];
    authority: ReturnType<ExecutionAuthority["status"]>;
    audit: { entries: number; chainOk: boolean; lastSequence: number };
    pendingApprovals: number;
  } {
    const audit = this.audit.verify();
    return {
      operations: this.operationsList().map((operation) => operation.id),
      authority: this.authority.status(this.now()),
      audit: { entries: audit.entries, chainOk: audit.ok, lastSequence: audit.lastSequence },
      pendingApprovals: this.approvals.pending(this.now()).length,
    };
  }

  /**
   * Compose a plan. This is the planning phase and it is gated separately:
   * composing never executes, and a lease without `plan.compose` cannot even
   * produce a plan.
   */
  public plan(lease: ExecutionLease, spec: PlanSpec): PlanComposition {
    const now = this.now();
    const denied = this.authority.authorize(lease, "plan.compose", { phase: "plan", now });
    if (!denied.allowed) {
      this.audit.append(
        {
          kind: "decision",
          phase: "plan",
          agentId: spec.agentId,
          leaseId: lease?.leaseId ?? null,
          capability: "plan.compose",
          decision: "refused",
          reason: denied.reason,
        },
        now,
      );
      return { ok: false, reason: denied.reason };
    }
    if (lease.agentId !== spec.agentId) {
      const reason =
        lease.agentId === null
          ? "The process lease cannot act as an agent. Derive a lease for the agent first; " +
            "delegation is how permissions reach an agent, not impersonation."
          : `This lease belongs to agent "${lease.agentId}", not "${spec.agentId}".`;
      this.audit.append(
        {
          kind: "decision",
          phase: "plan",
          agentId: spec.agentId,
          leaseId: lease.leaseId,
          capability: "plan.compose",
          decision: "refused",
          reason,
        },
        now,
      );
      return { ok: false, reason };
    }
    if (!Array.isArray(spec.steps) || spec.steps.length === 0) {
      return { ok: false, reason: "A plan must contain at least one step." };
    }

    const steps: ExecutionPlanStep[] = [];
    for (const [index, step] of spec.steps.entries()) {
      if (!step || typeof step.operation !== "string" || !this.operations.has(step.operation)) {
        return {
          ok: false,
          reason:
            `Step ${index + 1} names "${String(step?.operation)}", which is not an operation this ` +
            `runtime can perform. Known operations: ${[...this.operations.keys()].join(", ")}.`,
        };
      }
      steps.push({
        stepId: `step-${index + 1}`,
        operation: step.operation,
        arguments: Object.freeze({ ...(step.arguments ?? {}) }),
      });
    }

    const executive = executiveOf({
      name: spec.agentName ?? spec.agentId,
      ...(spec.templateId ? { templateId: spec.templateId } : {}),
    });
    const plan: ExecutionPlan = Object.freeze({
      planId: `plan-${lease.leaseId}-${++this.planCounter}`,
      agentId: spec.agentId,
      executive,
      goal: spec.goal,
      steps: Object.freeze(steps),
      composedAt: now,
    });
    this.plans.set(plan.planId, plan);
    this.audit.append(
      {
        kind: "plan-composed",
        phase: "plan",
        agentId: plan.agentId,
        executive: plan.executive,
        leaseId: lease.leaseId,
        capability: "plan.compose",
        decision: "allowed",
        reason: `Composed ${steps.length} step(s): ${steps.map((step) => step.operation).join(", ")}.`,
        detail: plan.goal,
      },
      now,
    );
    return { ok: true, plan };
  }

  public planFor(planId: string): ExecutionPlan | null {
    return this.plans.get(planId) ?? null;
  }

  /**
   * Run a plan, one step at a time, checking authority at the moment of each
   * act. The first unauthorized or failed step stops the plan: the remaining
   * steps are recorded as not run, never silently skipped.
   */
  public async execute(
    lease: ExecutionLease,
    plan: ExecutionPlan,
    options: { approvalId?: string } = {},
  ): Promise<PlanExecution> {
    const startedAt = this.now();
    const outcomes: ExecutionStepOutcome[] = [];
    let status: PlanExecution["status"] = "completed";
    let stopped = false;
    let stopReason = "";

    if (lease.agentId !== plan.agentId) {
      const reason =
        `This lease belongs to ${lease.agentId === null ? "the process" : `agent "${lease.agentId}"`}, ` +
        `not "${plan.agentId}". A plan runs only under the lease of the agent that composed it.`;
      this.audit.append(
        {
          kind: "decision",
          agentId: plan.agentId,
          executive: plan.executive,
          leaseId: lease.leaseId,
          decision: "refused",
          reason,
        },
        startedAt,
      );
      return {
        planId: plan.planId,
        agentId: plan.agentId,
        executive: plan.executive,
        goal: plan.goal,
        status: "refused",
        steps: [],
        startedAt,
        finishedAt: this.now(),
        durationMs: this.now() - startedAt,
        auditSequence: this.audit.lastSequence(),
      };
    }

    for (const step of plan.steps) {
      if (stopped) {
        outcomes.push({
          stepId: step.stepId,
          operation: step.operation,
          capability: null,
          phase: null,
          decision: "skipped",
          ok: false,
          detail: `The plan stopped (${stopReason}); this step was not run.`,
          durationMs: 0,
        });
        continue;
      }

      const now = this.now();
      const operation = this.operations.get(step.operation);
      if (!operation) {
        stopped = true;
        status = "refused";
        stopReason = `Unknown operation "${step.operation}".`;
        outcomes.push({
          stepId: step.stepId,
          operation: step.operation,
          capability: null,
          phase: null,
          decision: "refused",
          ok: false,
          detail: stopReason,
          durationMs: 0,
        });
        this.audit.append(
          {
            kind: "decision",
            agentId: plan.agentId,
            executive: plan.executive,
            leaseId: lease.leaseId,
            operationId: step.operation,
            decision: "refused",
            reason: stopReason,
          },
          now,
        );
        continue;
      }

      const resolved = operation.resolve(step.arguments);
      if (!resolved.ok) {
        stopped = true;
        status = "refused";
        stopReason = resolved.reason;
        outcomes.push({
          stepId: step.stepId,
          operation: operation.id,
          capability: null,
          phase: operation.phase,
          decision: "refused",
          ok: false,
          detail: resolved.reason,
          durationMs: 0,
        });
        this.audit.append(
          {
            kind: "decision",
            phase: operation.phase,
            agentId: plan.agentId,
            executive: plan.executive,
            leaseId: lease.leaseId,
            operationId: operation.id,
            decision: "refused",
            reason: resolved.reason,
          },
          now,
        );
        continue;
      }

      if (resolved.operatorGated) {
        const digest = digestArguments(step.arguments);
        if (!options.approvalId) {
          stopped = true;
          status = "waiting-operator-approval";
          stopReason =
            `"${operation.id}" is a consequential operation. It requires an explicit operator ` +
            "approval for this exact act, and none was presented; nothing was executed.";
          outcomes.push({
            stepId: step.stepId,
            operation: operation.id,
            capability: resolved.capability,
            phase: operation.phase,
            decision: "waiting-operator-approval",
            ok: false,
            detail: stopReason,
            durationMs: 0,
          });
          this.audit.append(
            {
              kind: "decision",
              phase: operation.phase,
              agentId: plan.agentId,
              executive: plan.executive,
              leaseId: lease.leaseId,
              operationId: operation.id,
              capability: resolved.capability,
              decision: "waiting-operator-approval",
              reason: stopReason,
              detail: digest,
            },
            now,
          );
          try {
            Sentinel.getInstance().warn(
              "system_event",
              stopReason,
              "internal-autonomy",
              { operation: operation.id, agentId: plan.agentId, executive: plan.executive },
            );
          } catch {
            // monitoring must never change the decision
          }
          continue;
        }
        const consumed = this.approvals.consume(options.approvalId, operation.id, digest, now);
        if (!consumed.ok) {
          stopped = true;
          status = "refused";
          stopReason = consumed.reason;
          outcomes.push({
            stepId: step.stepId,
            operation: operation.id,
            capability: resolved.capability,
            phase: operation.phase,
            decision: "refused",
            ok: false,
            detail: consumed.reason,
            durationMs: 0,
          });
          this.audit.append(
            {
              kind: "decision",
              phase: operation.phase,
              agentId: plan.agentId,
              executive: plan.executive,
              leaseId: lease.leaseId,
              operationId: operation.id,
              capability: resolved.capability,
              decision: "refused",
              reason: consumed.reason,
            },
            now,
          );
          continue;
        }
        this.audit.append(
          {
            kind: "decision",
            phase: operation.phase,
            agentId: plan.agentId,
            executive: plan.executive,
            leaseId: lease.leaseId,
            operationId: operation.id,
            capability: resolved.capability,
            decision: "operator-approved",
            reason: `Approved by ${consumed.approval.grantedBy}: ${consumed.approval.reason}`,
            detail: digest,
          },
          now,
        );
      } else {
        const decision = this.authority.authorize(lease, resolved.capability, {
          phase: operation.phase,
          now,
        });
        if (!decision.allowed) {
          stopped = true;
          status = "refused";
          stopReason = decision.reason;
          outcomes.push({
            stepId: step.stepId,
            operation: operation.id,
            capability: resolved.capability,
            phase: operation.phase,
            decision: "refused",
            ok: false,
            detail: decision.reason,
            durationMs: 0,
          });
          this.audit.append(
            {
              kind: "decision",
              phase: operation.phase,
              agentId: plan.agentId,
              executive: plan.executive,
              leaseId: lease.leaseId,
              operationId: operation.id,
              capability: resolved.capability,
              decision: "refused",
              reason: decision.reason,
            },
            now,
          );
          try {
            Sentinel.getInstance().warn("system_event", decision.reason, "internal-autonomy", {
              operation: operation.id,
              agentId: plan.agentId,
              capability: resolved.capability,
            });
          } catch {
            // monitoring must never change the decision
          }
          continue;
        }
      }

      const context: ExecutionContext = {
        agentId: lease.agentId,
        executive: plan.executive,
        leaseId: lease.leaseId,
        domainAccess: new AutonomyDomainAccess({
          authority: this.authority.persistenceAuthority(),
          grant: lease.persistenceGrant,
        }),
      };

      const stepStarted = this.now();
      let result: OperationResult;
      try {
        result =
          operation.id === "tool.invoke"
            ? await this.toolRunner(
                readString(step.arguments, "tool"),
                (step.arguments.arguments as Record<string, unknown> | undefined) ?? {},
              )
            : await operation.run(context, step.arguments);
      } catch (error) {
        result = {
          ok: false,
          detail: `"${operation.id}" threw: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
      const durationMs = this.now() - stepStarted;
      const stepDecision: ExecutionStepOutcome["decision"] = result.ok
        ? "executed"
        : result.refused
          ? "refused"
          : "failed";
      outcomes.push({
        stepId: step.stepId,
        operation: operation.id,
        capability: resolved.capability,
        phase: operation.phase,
        decision: stepDecision,
        ok: result.ok,
        detail: result.detail,
        durationMs,
      });
      this.audit.append(
        {
          kind: result.ok ? "executed" : stepDecision === "refused" ? "decision" : "failed",
          phase: operation.phase,
          agentId: plan.agentId,
          executive: plan.executive,
          leaseId: lease.leaseId,
          operationId: operation.id,
          capability: resolved.capability,
          decision: stepDecision,
          reason: result.detail.slice(0, 500),
        },
        this.now(),
      );
      if (!result.ok) {
        stopped = true;
        status = result.refused ? "refused" : "failed";
        stopReason = result.detail;
      }
    }

    if (stopped) {
      this.audit.append(
        {
          kind: "plan-stopped",
          agentId: plan.agentId,
          executive: plan.executive,
          leaseId: lease.leaseId,
          decision: status,
          reason: stopReason,
        },
        this.now(),
      );
    }

    const finishedAt = this.now();
    return {
      planId: plan.planId,
      agentId: plan.agentId,
      executive: plan.executive,
      goal: plan.goal,
      status,
      steps: outcomes,
      startedAt,
      finishedAt,
      durationMs: finishedAt - startedAt,
      auditSequence: this.audit.lastSequence(),
    };
  }

  /** One observe step, for a phase that must not need a plan to look. */
  public async observe(
    lease: ExecutionLease,
    request: { goal: string; domain: PersistenceDomainId; key: string },
  ): Promise<{ plan: ExecutionPlan | null; result: PlanExecution | null; reason: string | null }> {
    const composed = this.plan(lease, {
      agentId: lease.agentId ?? "",
      goal: request.goal,
      steps: [{ operation: "state.observe", arguments: { domain: request.domain, key: request.key } }],
    });
    if (!composed.ok) return { plan: null, result: null, reason: composed.reason };
    return { plan: composed.plan, result: await this.execute(lease, composed.plan), reason: null };
  }

  /** The deterministic reasoning phase. No side effects beyond the audit entry. */
  public reason(
    lease: ExecutionLease,
    observations: { key: string; present: boolean; size?: number }[],
  ): { ok: boolean; reason: string; summary: string; absent: string[] } {
    const now = this.now();
    const decision = this.authority.authorize(lease, "reason.evaluate", { phase: "reason", now });
    if (!decision.allowed) {
      this.audit.append(
        {
          kind: "decision",
          phase: "reason",
          agentId: lease.agentId,
          leaseId: lease.leaseId,
          capability: "reason.evaluate",
          decision: "refused",
          reason: decision.reason,
        },
        now,
      );
      return { ok: false, reason: decision.reason, summary: "", absent: [] };
    }
    const absent = observations.filter((entry) => !entry.present).map((entry) => entry.key);
    const present = observations.filter((entry) => entry.present);
    const summary =
      `${present.length}/${observations.length} observed value(s) present` +
      (absent.length > 0 ? `; absent: ${absent.join(", ")}` : "; nothing is missing") +
      ".";
    this.audit.append(
      {
        kind: "decision",
        phase: "reason",
        agentId: lease.agentId,
        leaseId: lease.leaseId,
        capability: "reason.evaluate",
        decision: "allowed",
        reason: summary,
      },
      now,
    );
    return { ok: true, reason: "Reasoning completed.", summary, absent };
  }
}

/* ------------------------------------------------------------------ *
 * BOOT WIRING
 * ------------------------------------------------------------------ */

export interface AutonomousExecutionInstallation {
  enabled: boolean;
  reason: string;
  lease: ExecutionLease | null;
  leaseReason: string;
  authority: ReturnType<ExecutionAuthority["status"]>;
  audit: { entries: number; chainOk: boolean; lastSequence: number };
}

let installation: AutonomousExecutionInstallation | null = null;

/**
 * Prepare internal execution for this process. It issues a lease if, and only
 * if, an operator declared one; it deliberately does NOT start any work. A
 * runtime that began acting at boot because it could would be exactly the
 * unrequested autonomy this mission refuses.
 */
export function installAutonomousExecution(options: {
  authority?: ExecutionAuthority;
  audit?: ExecutionAuditLog;
} = {}): AutonomousExecutionInstallation {
  if (installation) return installation;
  const authority = options.authority ?? ExecutionAuthority.getInstance();
  const audit = options.audit ?? ExecutionAuditLog.getInstance();
  const status = authority.status();
  let lease: ExecutionLease | null = null;
  let leaseReason = status.reason;

  if (status.enabled) {
    const issued = authority.issueRoot();
    if (issued.ok) {
      lease = issued.lease;
      leaseReason = `The process holds a lease for ${issued.lease.capabilities.length} capability(ies) until ${new Date(issued.lease.expiresAt).toISOString()}.`;
      audit.append({
        kind: "lease-issued",
        agentId: null,
        leaseId: issued.lease.leaseId,
        decision: "allowed",
        reason: leaseReason,
      });
    } else {
      leaseReason = issued.reason;
    }
  }

  const chain = audit.verify();
  installation = {
    enabled: status.enabled,
    reason: status.reason,
    lease,
    leaseReason,
    authority: status,
    audit: { entries: chain.entries, chainOk: chain.ok, lastSequence: chain.lastSequence },
  };
  return installation;
}

/** The process lease, when one was issued at boot. */
export function processExecutionLease(): ExecutionLease | null {
  return installation?.lease ?? null;
}

export function autonomousExecutionStatus(): AutonomousExecutionInstallation | null {
  return installation;
}

export function resetAutonomousExecutionForTests(): void {
  installation = null;
  AutonomousExecutionRuntime.resetForTests();
  ExecutionAuthority.resetForTests();
  OperatorApprovalGate.resetForTests();
  ExecutionAuditLog.resetForTests();
}
