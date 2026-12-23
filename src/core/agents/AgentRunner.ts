/**
 * ==========================================================
 * LÉLU
 * AGENT RUNNER — executes configured agents
 *
 * The orchestration entry point for the Agents workspace and
 * for LÉLU's delegation. Resolves the agent, records the task
 * lifecycle + execution history in the AgentStore, and runs
 * the actual work through AIService.delegate — the ONE runtime,
 * provider chain, and memory path. No second AI system.
 * ==========================================================
 */

import AIService from "../AIService";
import AgentEventBus from "../agent/AgentEvents";
import AgentStore from "./AgentStore";
import ProjectStore from "../projects/ProjectStore";
import type { AIResponse, ToolLifecycleEvent } from "../../providers/AIProvider";
import type { DelegatorId, AgentTaskScope, AgentDialogueRef, LeluAgent } from "./AgentTypes";
import AgentDevelopmentEngine from "../identity/personality/AgentDevelopmentEngine";
import ConversationRegistry from "../observability/ConversationRegistry";
import ResourcePolicy, { ResourceRefusal } from "../observability/ResourcePolicy";
import { executiveOf } from "./ExecutiveOwnership";

import { AgentDepthGuard, BUDGET_LIMITS } from "../memory/CognitiveBudget";
import MemoryOrchestrator from "../memory/MemoryProvider";
import { announce } from "../proactive/InitiationTriggers";

/**
 * How much of an agent's answer becomes a durable memory.
 *
 * §11 is explicit that an agent must not dump its whole working context into
 * LÉLU's permanent memory — that is the agent-shaped version of the OG memory
 * explosion. The execution record in AgentStore keeps the full result for
 * anyone who wants to read it; what crosses into long-term memory is the
 * insight, and only that.
 */
const AGENT_INSIGHT_CHARS = 600;

export interface AgentRunResult {
  ok: boolean;
  response?: AIResponse;
  error?: string;
  taskId: string;
  executionId?: string;
}

export interface AgentRunOptions {
  /** Who assigned the task: "user", "lelu", an executive id, or an agent id. */
  delegatedBy?: DelegatorId;
  /** Internal: the interrupted/failed task this run continues (see resume()). */
  resumedFrom?: string;
  /** Internal: the agent that owns `resumedFrom`, when another agent continues it. */
  resumedFromAgent?: string;
  /** The executive that owns the work. Default: the agent's own executive. */
  executive?: string;
  /** Why this agent was chosen (SHAMAN's routeReason). */
  routeReason?: string;
  /**
   * The turn this run belongs to (M22.1). Without it an agent reads memory
   * with no conversation identity, which is exactly the condition that made
   * the legacy shared window reachable.
   */
  scope?: AgentTaskScope;
  /** WP13: this run is one turn of an agent conversation. */
  dialogue?: AgentDialogueRef;
  /** P7: let the agent choose and call tools itself through the provider lane. */
  allowTools?: boolean;
  /** P7: preferred provider order for a supervised run (e.g. Groq -> OpenRouter). */
  preferredProviders?: string[];
  /** P7: stable task id for approval requests and lifecycle events. */
  taskIdOverride?: string;
  /** P7: observer for every tool lifecycle event (offered/requested/approval/finished). */
  onToolEvent?: (event: ToolLifecycleEvent) => void;
}

export default class AgentRunner {
  private static instance: AgentRunner | null = null;

  /** Read per use, never cached: the store is the persisted truth. */
  private get store(): AgentStore {
    return AgentStore.getInstance();
  }
  private readonly ai = AIService.getInstance();
  private readonly projects = ProjectStore.getInstance();

  private constructor() {}

  public static getInstance(): AgentRunner {
    if (!AgentRunner.instance) {
      AgentRunner.instance = new AgentRunner();
    }
    return AgentRunner.instance;
  }

  /**
   * Run an agent task. `projectId` (or the agent's assigned project)
   * is injected into the request as project context so the agent
   * works with real project information when it is relevant.
   */
  public async run(
    agentId: string,
    task: string,
    projectId?: string,
    /**
     * The cognitive turn this run belongs to, when it was started from
     * one. Passing it attributes the agent's work to that turn in the
     * cognitive trace; omitting it (a standalone run from the Agents
     * panel) gives the run its own id so it is never folded into an
     * unrelated turn's evidence chain.
     */
    parentTaskId?: string,
    options: AgentRunOptions = {},
  ): Promise<AgentRunResult> {
    const events = AgentEventBus.getInstance();
    const agent = this.store.get(agentId);
    if (!agent) {
      return { ok: false, error: "Agent not found.", taskId: String(Date.now()) };
    }
    if (!agent.enabled || agent.status === "archived") {
      return { ok: false, error: `Agent "${agent.name}" is not enabled.`, taskId: String(Date.now()) };
    }

    // BOUNDED AGENT EXECUTION (§9, §11). An agent that delegates can reach
    // back into this method, and nothing previously stopped that descending
    // without end. Depth is counted per chain, so an agent fanning out to
    // many siblings is unaffected — only recursion is refused.
    const chainId = `${agent.id}:${resolvedChain(projectId, agentId)}`;
    if (!AgentDepthGuard.enter(chainId, BUDGET_LIMITS.agentDepth)) {
      return {
        ok: false,
        error:
          `"${agent.name}" stopped before spawning more work: agent depth ${BUDGET_LIMITS.agentDepth} reached. ` +
          "The chain is too deep to continue safely.",
        taskId: String(Date.now()),
      };
    }

    // The owner's resource policy (WP19.5): concurrent agent tasks, per-agent limits, pause.
    try {
      const running = this.store.list().flatMap((a) => a.tasks.filter((t) => t.status === "running").map(() => a.id));
      ResourcePolicy.getInstance().checkAgentTask(agent.id, { total: running.length, forAgent: running.filter((id) => id === agent.id).length });
    } catch (error) {
      AgentDepthGuard.exit(chainId);
      if (error instanceof ResourceRefusal) return { ok: false, error: `Not started — ${error.message}`, taskId: String(Date.now()) };
      throw error;
    }

    const resolvedProject = projectId ?? agent.projectId ?? undefined;
    // Project CONTENTS are authorized against the run's scope: another user's
    // project, or a conversation-local project from a different chat, yields
    // nothing rather than being pasted into the agent's request.
    const access = options.scope
      ? {
          userId: options.scope.userId,
          conversationId: options.scope.conversationId,
          sessionId: options.scope.sessionId,
        }
      : undefined;
    const projectContext = resolvedProject ? this.projects.contextFor(resolvedProject, access) : undefined;

    const taskRecord = this.store.recordTask(agentId, {
      label: task,
      status: "running",
      projectId: resolvedProject,
      ...(options.delegatedBy ? { delegatedBy: options.delegatedBy } : {}),
      ...(options.resumedFrom ? { resumedFrom: options.resumedFrom } : {}),
      // Every task records its owning executive, so ownership survives a
      // restart with the task and the Cosmos can draw it in its galaxy.
      executive: options.executive ?? executiveOf(agent),
      ...(options.routeReason ? { routeReason: options.routeReason } : {}),
      ...(options.scope ? { scope: options.scope } : {}),
      ...(options.dialogue ? { dialogue: options.dialogue } : {}),
    });
    // WP19: every agent run is registered. A dialogue turn belongs to its
    // dialogue's record; any other run gets its own, under the conversation
    // (or delegating agent) it came from.
    const registry = ConversationRegistry.getInstance();
    const registryId = options.dialogue ? options.dialogue.id : `agent-task:${taskRecord.id}`;
    if (options.dialogue) registry.message(registryId, "in");
    else
      registry.open({
        id: registryId,
        type: "agent-task",
        initiator: options.delegatedBy === "user" ? "user" : options.delegatedBy && this.store.get(options.delegatedBy) ? "agent" : "lelu",
        purpose: options.routeReason ?? "delegated task",
        title: `${agent.name}: ${task.slice(0, 80)}`,
        parentId: options.scope?.conversationId ?? null,
        participants: [`agent:${agent.id}`],
      });
    registry.linkTask(registryId, taskRecord.id);
    if (options.resumedFrom) {
      // Link the original to its continuation; its own status and error are
      // history and stay exactly as they were.
      this.store.updateTask(options.resumedFromAgent ?? agentId, options.resumedFrom, { resumedBy: taskRecord.id });
    }

    // Every agent run announces itself on the ONE bus from here, so the
    // runtime, the cognitive trace and the UI activity feed all see the
    // same thing. Previously this method emitted nothing at all: a run
    // started from the Agents panel was invisible to the rest of LÉLU —
    // it wrote to AgentStore and no other subsystem ever knew.
    const eventTaskId = parentTaskId ?? taskRecord.id;
    const startedAt = Date.now();
    events.emit({
      type: "agent_started",
      taskId: eventTaskId,
      agent: agent.name,
      objective: task,
    });

    try {
      const sentAt = Date.now();
      // H1.21: the agent speaks from its OWN profile — its role envelope and
      // regulation rule, plus any traits it has actually earned. The block is
      // appended to its existing prompt; authorship is unchanged.
      const development = this.developmentFor(agent);
      // P7: a tool-enabled supervised run must be answered by the model, never
      // claimed by a deterministic keyword/direct stage. `conversationOnly`
      // routes straight to the provider chain (same flag dialogue turns use);
      // it does not disable tools.
      const response = await this.ai.delegate(agent, task, projectContext, options.scope, registryId, Boolean(options.dialogue) || options.allowTools === true, {
        ...(options.allowTools !== undefined ? { allowTools: options.allowTools } : {}),
        ...(options.preferredProviders?.length ? { preferredProviders: options.preferredProviders } : {}),
        ...(options.taskIdOverride ? { taskIdOverride: options.taskIdOverride } : {}),
        ...(options.onToolEvent ? { onToolEvent: options.onToolEvent } : {}),
      }, development);
      // Refused by the owner's resource policy (throttle, pause, caps, emergency
      // stop): the providers were never asked. That is a refusal with a
      // reason, not an "offline" answer — recorded as a failed task.
      const refusal = ResourcePolicy.getInstance().refusalSince(sentAt, [registryId, `agent:${agent.id}`]);
      if (refusal && ["offline", "error", "budget"].includes(response.provider)) throw new Error(`Refused by your resource limits (${refusal.rule}): ${refusal.message}`);
      const execution = this.store.recordExecution(agentId, {
        taskId: taskRecord.id,
        prompt: task,
        provider: response.provider,
        model: response.model,
        offline: response.provider === "offline",
        result: response.text,
        processingTime: response.processingTime,
      });
      this.store.updateTask(agentId, taskRecord.id, {
        status: "complete",
        completedAt: Date.now(),
        executionId: execution.id,
      });
      // Experience → evidence for THIS agent. A provider that answered
      // "offline" produced no work by this agent, and an empty answer is not
      // a completed task: neither is evidence about its role. Contained: a
      // task that ran successfully is not undone because development
      // recording failed.
      const realAnswer = response.provider !== "offline" && response.text.trim().length > 0;
      this.recordDevelopment(agent, task, realAnswer ? true : "degraded");
      registry.message(registryId, "out");
      registry.settle(registryId, { ok: response.provider !== "offline", error: response.provider === "offline" ? "no provider answered (offline)" : undefined, end: !options.dialogue });
      // The agent's result RETURNS to the runtime here, rather than
      // stopping at the caller — the orchestrator decides what happens
      // next from the same event stream everything else uses.
      events.emit({
        type: "agent_completed",
        taskId: eventTaskId,
        agent: agent.name,
        objective: task,
        provider: response.provider,
        durationMs: Date.now() - startedAt,
        resultPreview: response.text.slice(0, 160),
      });
      // AGENT WORKING MEMORY → RESULT → MEMORY CANDIDATE → CONSOLIDATION (§11).
      // The full result stays in the execution record above. Only a bounded
      // insight is offered to memory, where MemoryEngine's existing
      // deduplication decides whether it is new, reinforces something known,
      // or supersedes it. Offering is best-effort: an agent that did useful
      // work has not failed because memory was busy.
      void this.consolidate(agent.name, task, response.text, options.scope);

      // LÉLU speaks first only because an agent actually finished (§12). The
      // taskId is the evidence; announce() will not deliver without a real
      // summary, and checks the user's proactive setting before it does.
      // A dialogue turn is not a finished task for the person: no announcement
      // per turn (it covered the monitor and flooded notifications).
      if (!options.dialogue) announce({
        kind: "agent-finished",
        agentName: agent.name,
        task,
        taskId: taskRecord.id,
        summary: (response.text ?? "").trim(),
      });

      return { ok: true, response, taskId: taskRecord.id, executionId: execution.id };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.store.updateTask(agentId, taskRecord.id, {
        status: "failed",
        completedAt: Date.now(),
        error: message,
      });
      // A failure is evidence about this agent's role, not a punishment.
      this.recordDevelopment(agent, task, false);
      registry.settle(registryId, { ok: false, error: message, end: !options.dialogue });
      // A failure is an event too — never a silent death.
      events.emit({
        type: "agent_failed",
        taskId: eventTaskId,
        agent: agent.name,
        objective: task,
        error: message,
      });
      return { ok: false, error: message, taskId: taskRecord.id };
    } finally {
      AgentDepthGuard.exit(chainId);
    }
  }

  /**
   * Continue an interrupted or failed task through the same run() path.
   *
   * The same objective, project and owner are re-run as a NEW task linked
   * to the original (resumedFrom / resumedBy), so the history of what
   * happened — the interruption, the error — is kept rather than rewritten.
   * Completed, running and already-resumed tasks are refused, so one piece
   * of work can never be continued twice.
   */
  public async resume(
    agentId: string,
    taskId: string,
    /** SHAMAN: hand the work to another agent (its own is unavailable), and why. */
    handoff: { toAgentId?: string; routeReason?: string } = {},
  ): Promise<AgentRunResult> {
    const agent = this.store.get(agentId);
    const original = agent?.tasks.find((task) => task.id === taskId);
    if (!agent || !original) {
      return { ok: false, error: "No such task to resume.", taskId };
    }
    if (original.resumedBy) {
      return { ok: false, error: `Task was already resumed as ${original.resumedBy}.`, taskId };
    }
    if (original.status !== "interrupted" && original.status !== "failed") {
      return { ok: false, error: `Only interrupted or failed tasks can be resumed; this one is ${original.status}.`, taskId };
    }
    const target = handoff.toAgentId ?? agentId;
    return this.run(target, original.label, original.projectId, undefined, {
      delegatedBy: original.delegatedBy,
      resumedFrom: original.id,
      ...(target !== agentId ? { resumedFromAgent: agentId } : {}),
      ...(original.executive ? { executive: original.executive } : {}),
      ...(handoff.routeReason ? { routeReason: handoff.routeReason } : {}),
      // The scope travels with the task, so a resumed run is not given a
      // fresh identity that could see different memories than the original.
      ...(original.scope ? { scope: original.scope } : {}),
    });
  }

  /** The agent's own development block. Absence of a profile is not an error. */
  private developmentFor(agent: LeluAgent): string | undefined {
    try {
      const block = AgentDevelopmentEngine.getInstance().promptBlock(agent);
      return block.length > 0 ? block : undefined;
    } catch {
      return undefined;
    }
  }

  /** Record a run as evidence against the agent's own role traits. */
  private recordDevelopment(agent: LeluAgent, task: string, ok: boolean | "degraded"): void {
    try {
      AgentDevelopmentEngine.getInstance().observeTaskOutcome(agent, task, ok);
    } catch {
      // contained: observation is never a condition of doing the work
    }
  }

  /**
   * Offer what an agent learned to long-term memory.
   *
   * Deliberately lossy: the first AGENT_INSIGHT_CHARS of the result, cut at a
   * sentence boundary. An agent's full output belongs in its execution record,
   * not in the memory LÉLU carries into every future conversation.
   */
  private async consolidate(
    agentName: string,
    task: string,
    result: string,
    scope?: AgentTaskScope,
  ): Promise<void> {
    const text = result?.trim() ?? "";
    if (text.length < 40) return; // nothing an agent said that briefly is durable

    let insight = text.slice(0, AGENT_INSIGHT_CHARS);
    if (text.length > AGENT_INSIGHT_CHARS) {
      const cut = insight.lastIndexOf(". ");
      if (cut > 120) insight = insight.slice(0, cut + 1);
    }

    try {
      await MemoryOrchestrator.getInstance().persist({
        prompt: `What did ${agentName} find out about: ${task}?`,
        response: insight,
        category: "agent-insight",
        attribution: `agent ${agentName}`,
        metadata: {
          agentName,
          task,
          truncated: text.length > insight.length,
          // An agent's conclusion is a DERIVED claim about its own work, not
          // something the user stated. Provenance says so, and retrieval will
          // only ever surface it labelled as an inference (MemorySovereignty).
          originSeed: {
            sourceType: "agent-reported" as const,
            scope: "derived" as const,
            confidence: 0.6,
            ...(scope
              ? {
                  userId: scope.userId,
                  conversationId: scope.conversationId,
                  sessionId: scope.sessionId,
                }
              : {}),
          },
        },
      });
    } catch (error) {
      console.warn("[AgentRunner] could not consolidate agent insight:", error);
    }
  }
}

/**
 * Identify the chain an agent run belongs to.
 *
 * Runs sharing a project are one chain, because that is how an agent
 * delegating to another agent presents. A run with no project is its own
 * chain, so unrelated ad-hoc runs never exhaust each other's depth.
 */
function resolvedChain(projectId: string | undefined, agentId: string): string {
  return projectId ?? `solo:${agentId}`;
}
