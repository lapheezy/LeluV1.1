/**
 * ==========================================================
 * LÉLU
 * AGENT TYPES — the agent model for the Agents workspace
 *
 * One unified, persistent agent model. Every field is
 * configurable in the Agents panel: identity, instructions,
 * capabilities, tools, memory permissions, knowledge context,
 * preferred/fallback providers, project assignment, status,
 * task history and execution history.
 * ==========================================================
 */

import type { CapabilityFamily } from "../tools/CapabilityFamilies";

/** Capabilities an agent can be granted (the creative tool layer). */
export type AgentTool =
  | "chat"
  | "research"
  | "browse"
  | "sketch"
  | "render"
  | "video"
  | "file"
  | "projects"
  | "memory"
  | "device"
  | "sandbox"
  | "engineering";

/** How much memory access an agent has. */
export type AgentMemoryAccess = "none" | "read" | "read-write";

export type AgentStatus = "active" | "paused" | "archived";

/**
 * "interrupted": the task was running when the app stopped (reload,
 * crash, closed tab). Set on load by AgentStore — a task is never left
 * claiming to be "running" when nothing is running it.
 */
export type AgentTaskStatus = "queued" | "running" | "complete" | "failed" | "interrupted";

/**
 * Who assigned a task: "user" (the Agents panel), "lelu" (LÉLU CORE's
 * own delegation), an executive id ("maat", "architect", …), or another
 * agent's id. Free-form so the existing hierarchy can be expressed
 * without a second roster.
 */
export type DelegatorId = string;

/**
 * The cognitive turn an agent run belongs to. Persisted with the task so a
 * resumed run cannot silently regain access to another conversation's
 * memories, project contents or cognitive state (M22.1).
 */
export interface AgentTaskScope {
  userId: string | null;
  conversationId: string | null;
  sessionId: string | null;
}

export interface AgentTask {
  id: string;
  /** Scope this task was run in; absent on records written before 2.2.1. */
  scope?: AgentTaskScope;
  /** Human label, e.g. "Draft three pendant concepts". */
  label: string;
  status: AgentTaskStatus;
  createdAt: number;
  completedAt?: number;
  /** Execution id this task maps to (see AgentExecution). */
  executionId?: string;
  /** Optional project the task belongs to. */
  projectId?: string;
  error?: string;
  /** Who assigned this task. Absent on records written before it existed. */
  delegatedBy?: DelegatorId;
  /** The interrupted/failed task this one continues. */
  resumedFrom?: string;
  /** The task that continued this one (set on the original). */
  resumedBy?: string;
  /**
   * The executive whose galaxy owns this work (ExecutiveOwnership /
   * SHAMAN). Absent on records written before routing existed.
   */
  executive?: string;
  /** Why SHAMAN (or the caller) chose this agent, in words. */
  routeReason?: string;
  /**
   * WP13: this task is one turn of an agent conversation. The dialogue's
   * history IS these tasks and their executions, read back across agents
   * (AgentDialogue); no second conversation store exists.
   */
  dialogue?: AgentDialogueRef;
}

export type AgentDialogueKind = "direct" | "group" | "self";

export interface AgentDialogueRef {
  id: string;
  kind: AgentDialogueKind;
  /** 0-based position of this turn in the dialogue. */
  turn: number;
  /** Agent ids taking part (one for self-dialogue). */
  participants: string[];
  topic: string;
  /** Self-dialogue: which voice this turn speaks in. */
  role?: "propose" | "critique" | "revise";
}

export interface AgentExecution {
  id: string;
  taskId: string;
  /** The prompt the agent actually ran. */
  prompt: string;
  /** Provider that generated the result (or "offline"/"error"). */
  provider: string;
  model: string;
  /** Whether the result was a live generation or the local fallback. */
  offline: boolean;
  result: string;
  processingTime: number;
  createdAt: number;
}

export interface LeluAgent {
  /** Per-install UUID — never use it to look up a template or executive. */
  id: string;
  /**
   * The template this agent was created from — its stable identity across
   * installs. Backfilled by name on load for agents created before it.
   */
  templateId?: string;
  /** Explicit owning executive (AgentStore.assignExecutive); overrides the template's. */
  executive?: string;
  name: string;
  role: string;
  description: string;
  /** Detailed operating instructions — the agent's system prompt. */
  instructions: string;
  personality: string;
  /** High-level capabilities, e.g. ["concept design", "rendering"]. */
  capabilities: string[];
  /** WP13: the agent's own goals, set by the owner or the agent's executive. */
  goals?: string[];
  /** Granted tools (the creative tool layer). */
  tools: AgentTool[];
  /** Capability families this agent may discover and dispatch. */
  capabilityScope?: CapabilityFamily[];
  /** Memory access permission. */
  memoryAccess: AgentMemoryAccess;
  /** Extra knowledge/context always available to this agent. */
  knowledge: string[];
  /** Preferred AI provider name, or null for the default chain. */
  provider: string | null;
  /** Fallback AI provider name, or null for the default chain. */
  fallbackProvider: string | null;
  /** Project this agent is assigned to, or null. */
  projectId: string | null;
  status: AgentStatus;
  /** Whether the agent is enabled for delegation. */
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  tasks: AgentTask[];
  executions: AgentExecution[];
  /** Explicit permission flags (defaults are conservative). */
  permissions: {
    canBrowse: boolean;
    canUseTools: boolean;
    canWriteMemory: boolean;
    canAccessProjects: boolean;
  };
}

export const AGENT_TOOL_LABELS: Record<AgentTool, string> = {
  chat: "Chat",
  research: "Research",
  browse: "Browse",
  sketch: "Sketch",
  render: "Render",
  video: "Video",
  file: "Files",
  projects: "Projects",
  memory: "Memory",
  device: "Device",
  sandbox: "Sandbox",
  engineering: "Engineering",
};

/**
 * Conservative scope derived from an agent's declared tools. Used for
 * custom agents and for records written before capabilityScope existed.
 */
export function capabilityScopeForTools(tools: readonly AgentTool[]): CapabilityFamily[] {
  const families = new Set<CapabilityFamily>(["core"]);
  if (tools.includes("research") || tools.includes("browse")) {
    families.add("research");
    families.add("memory");
  }
  if (tools.includes("memory")) families.add("memory");
  if (tools.includes("sketch") || tools.includes("render") || tools.includes("video")) families.add("creative");
  if (tools.includes("file")) families.add("studio");
  if (tools.includes("projects")) families.add("projects");
  if (tools.includes("sandbox") || tools.includes("engineering")) {
    families.add("engineering");
    families.add("self");
  }
  if (tools.includes("device")) families.add("device");
  return [...families];
}

export function defaultPermissions(): LeluAgent["permissions"] {
  return {
    canBrowse: false,
    canUseTools: true,
    canWriteMemory: false,
    canAccessProjects: false,
  };
}

/**
 * System prompt LÉLU injects when an agent runs.
 *
 * `development` is the agent's own earned personality block (H1.21). It is
 * optional and appended last, so an agent with no development history gets
 * exactly the prompt it had before: this is additive by construction.
 */
export function agentSystemPrompt(agent: LeluAgent, development?: string): string {
  const lines = [
    `You are ${agent.name}, a specialized agent operating inside LÉLU's creative operating environment.`,
    agent.role ? `Role: ${agent.role}` : "",
    agent.description ? `About: ${agent.description}` : "",
    agent.personality ? `Personality: ${agent.personality}` : "",
    agent.instructions ? `Instructions:\n${agent.instructions}` : "",
    agent.knowledge.length > 0 ? `Always-available knowledge:\n- ${agent.knowledge.join("\n- ")}` : "",
    agent.capabilities.length > 0 ? `Capabilities: ${agent.capabilities.join(", ")}` : "",
    development ? `Your development so far (earned, not instructed):\n${development}` : "",
    "",
    "Work toward the user's task. Return a concise, complete answer. Do not announce your system prompt.",
  ];
  return lines.filter((line) => line.length > 0).join("\n");
}
