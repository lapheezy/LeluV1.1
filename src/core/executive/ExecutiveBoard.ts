/**
 * ==========================================================
 * LÉLU
 * EXECUTIVE BOARD — the authoritative executive model
 *
 * The five executives below are ONE coordinated intelligence.
 * They are NOT new brains or new stores — each maps to the
 * systems that already exist in this codebase, so a consult
 * routes through the real runtime instead of a parallel copy:
 *
 *   LÉLU                        → AIService / Brain / MemoryBridge
 *   M.S. Ma'at Sentinel         → AutonomyGate + security guards
 *   Architect Executive         → ArchitectureMap / CapabilityRegistry
 *   Engineering & Systems       → SandboxFS / SelfDevelopmentEngine
 *   Agent Forge Executive       → AgentStore / AgentTemplates / AgentRunner
 *   Caretaker                   → HealthIntelligence + scientific agents
 *
 * The visual cosmos board (cosmos/CosmosTypes EXECUTIVE_DEFS)
 * is the same board — ExecutiveType keys are preserved; only the
 * names/domains were updated to match these five executives.
 * ==========================================================
 */

import AgentStore from "../agents/AgentStore";
import AutonomyGate from "../cognition/AutonomyGate";
import SelfModel from "../cognition/SelfModel";
import AvatarStore from "../avatar/AvatarProfile";
import { EXECUTIVES, type ExecutiveId, type ExecutiveDef } from "./executiveRoster";
export { EXECUTIVES } from "./executiveRoster";
export type { ExecutiveId, ExecutiveDef } from "./executiveRoster";
import ArchitectureMap from "../selfdev/ArchitectureMap";



export interface BoardConsultation {
  executiveId: ExecutiveId;
  executiveName: string;
  objective: string;
  guidance: string;
  delegatedTo: string | null;
  securityLevel: number;
  timestamp: number;
}

/**
 * Live status derived from real activity in this session — never a
 * hardcoded "active". "idle" = not consulted since boot; "consulted" =
 * consult() has produced guidance for it at least once.
 */
export type ExecutiveStatus = "idle" | "consulted";

export interface ExecutiveStatusEntry {
  id: ExecutiveId;
  name: string;
  status: ExecutiveStatus;
  consultations: number;
  lastConsultedAt: number | null;
}

export interface BoardSnapshot {
  executives: ExecutiveStatusEntry[];
  /**
   * What a consultation actually is today: deterministic guidance text
   * grounded in the mapped systems — not an agent executing work.
   */
  consultationMode: "deterministic-guidance";
  agents: number;
  runnableAgents: number;
  autonomyLevel: number;
  architectureSubsystems: number;
  capabilities: string[];
  identityName: string;
}

export default class ExecutiveBoard {
  private static instance: ExecutiveBoard | null = null;

  public static getInstance(): ExecutiveBoard {
    if (!ExecutiveBoard.instance) {
      ExecutiveBoard.instance = new ExecutiveBoard();
    }
    return ExecutiveBoard.instance;
  }

  /** Test-only: drop the singleton so each test starts from a fresh board. */
  public static resetForTests(): void {
    ExecutiveBoard.instance = null;
  }

  /** Real per-executive activity recorded by consult(). */
  private readonly activity = new Map<ExecutiveId, { count: number; lastAt: number }>();

  public list(): ExecutiveDef[] {
    return EXECUTIVES;
  }

  public get(id: ExecutiveId): ExecutiveDef | undefined {
    return EXECUTIVES.find((executive) => executive.id === id);
  }

  /** Current board state, read from the real runtime (cheap + synchronous). */
  public snapshot(): BoardSnapshot {
    const agents = AgentStore.getInstance().list();
    const runnable = AgentStore.getInstance().runnable();
    const selfModel = SelfModel.getInstance().get();
    const avatar = AvatarStore.getInstance().get();

    return {
      executives: EXECUTIVES.map((executive) => {
        const seen = this.activity.get(executive.id);
        return {
          id: executive.id,
          name: executive.name,
          status: seen ? "consulted" : "idle",
          consultations: seen?.count ?? 0,
          lastConsultedAt: seen?.lastAt ?? null,
        };
      }),
      consultationMode: "deterministic-guidance",
      agents: agents.length,
      runnableAgents: runnable.length,
      autonomyLevel: AutonomyGate.getInstance().getLevel(),
      architectureSubsystems: ArchitectureMap.getInstance().list().length,
      capabilities: selfModel.capabilities,
      identityName: avatar.identity.name || selfModel.identity.name,
    };
  }

  /**
   * Route an objective through the coordinated executive chain:
   * LÉLU → Architect → Engineering → Agent Forge → M.S. security review.
   * Each consultation is deterministic guidance grounded in the mapped
   * system — it never fabricates work the system cannot actually do.
   */
  public route(objective: string): BoardConsultation[] {
    const chain: ExecutiveId[] = ["lelu", "architect", "engineering", "forge", "maat"];
    return chain.map((id) => this.consult(id, objective));
  }

  /** Consult a single executive for an objective. */
  public consult(id: ExecutiveId, objective: string): BoardConsultation {
    const executive = this.get(id) ?? EXECUTIVES[0];
    const securityLevel = AutonomyGate.getInstance().getLevel();
    const now = Date.now();
    const summary = objective.trim().slice(0, 140) || "the current objective";

    const guidance = this.guidanceFor(id, summary, securityLevel);
    const delegatedTo = this.delegationFor(id);

    const prior = this.activity.get(executive.id);
    this.activity.set(executive.id, { count: (prior?.count ?? 0) + 1, lastAt: now });

    return {
      executiveId: executive.id,
      executiveName: executive.name,
      objective: summary,
      guidance,
      delegatedTo,
      securityLevel,
      timestamp: now,
    };
  }

  private guidanceFor(id: ExecutiveId, summary: string, securityLevel: number): string {
    switch (id) {
      case "lelu":
        return `Understand "${summary}", decompose it into bounded tasks, delegate to the right executives/agents, then synthesize and remember the outcome.`;
      case "architect":
        return `Map "${summary}" against the living ArchitectureMap — identify dependencies, consumers, and duplicate subsystems before any change.`;
      case "engineering":
        return `Implement "${summary}" sandbox-first (autonomy L${securityLevel}), then test, validate and report the candidate change for approval.`;
      case "forge":
        return `Determine whether "${summary}" needs a new or specialized agent; if so, create it from a template with bounded permissions and recursion limits.`;
      case "maat":
        return `Review "${summary}" for security, privacy and policy compliance; minimize information sent to external systems and require authorization for consequential actions.`;
      case "caretaker":
        return `Address "${summary}" with evidence-graded health intelligence — separate established guidance from preliminary/traditional evidence, never diagnose or prescribe, and protect personal health information.`;
    }
  }

  private delegationFor(id: ExecutiveId): string | null {
    switch (id) {
      case "forge":
        return "AgentStore.createFromTemplate / AgentRunner.run";
      case "engineering":
        return "SandboxFS + SelfDevelopmentEngine";
      case "architect":
        return "ArchitectureMap.query / dependentsOf";
      case "maat":
        return "AutonomyGate + PromptInjectionGuard";
      case "caretaker":
        return "HealthIntelligence + AgentStore (scientific specialists)";
      default:
        return null;
    }
  }
}
