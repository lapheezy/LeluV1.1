/**
 * LÉLU SOCIETY — COMPOSITION FOR THE SERVER PROCESS
 *
 * Joins the runtime to the systems it works with: the real registries,
 * the reasoning router (local, Groq, OpenRouter; that router has no
 * Anthropic rung) and the personality engine. Loaded by
 * plugins/societyHost.ts, which supplies storage and host tools.
 */

import AgentStore from "../agents/AgentStore";
import { capabilityScopeForTools, defaultPermissions, type AgentTool, type LeluAgent, AGENT_TOOL_LABELS } from "../agents/AgentTypes";
import { templateIdOf } from "../agents/ExecutiveOwnership";
import { createReasoningRouter } from "../engineering/ReasoningRouter";
import AgentDevelopmentEngine from "../identity/personality/AgentDevelopmentEngine";
import { storeDirectory } from "./directory";
import type { SocietyLimits } from "./contract";
import type { ChallengePort } from "./gauntlet/contract";
import type { EngineeringPort, HostMetrics, SocietyStorage, ThinkPort } from "./ports";
import { SocietyRuntime } from "./SocietyRuntime";
import * as views from "./view";

export interface BootOptions {
  storage: SocietyStorage;
  instance: string;
  engineering?: EngineeringPort;
  gauntlet?: ChallengePort;
  metrics?: () => HostMetrics;
  limits?: Partial<SocietyLimits>;
  pace?: number;
  simEveryMs?: number;
  tickMs?: number;
}

function routerThink(): ThinkPort {
  const router = createReasoningRouter();
  return async ({ system, prompt, signal }) => {
    if (signal.aborted) return null;
    const answer = await router.reason({ system, prompt, maxTokens: 400, reasoningEffort: "low", expect: "json" });
    return answer.ok && answer.text ? { text: answer.text, by: `${answer.provider}: ${answer.model}` } : null;
  };
}

/** What a browser may tell the server about an agent it holds. Anything else in the record is dropped. */
export function cleanAgent(raw: unknown): LeluAgent | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const list = (v: unknown, max: number, each: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max).map((x) => x.slice(0, each)) : []);
  if (typeof a.id !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(a.id) || !text(a.name, 80).trim()) return null;
  const tools = list(a.tools, 12, 20).filter((t): t is AgentTool => t in AGENT_TOOL_LABELS);
  const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(v, Date.now()) : Date.now());
  return {
    id: a.id,
    ...(typeof a.templateId === "string" ? { templateId: a.templateId.slice(0, 40) } : {}),
    ...(typeof a.executive === "string" ? { executive: a.executive.slice(0, 20) } : {}),
    name: text(a.name, 80).trim(),
    role: text(a.role, 120),
    description: text(a.description, 600),
    instructions: text(a.instructions, 2000),
    personality: text(a.personality, 400),
    capabilities: list(a.capabilities, 16, 80),
    goals: list(a.goals, 8, 200),
    tools,
    capabilityScope: capabilityScopeForTools(tools),
    memoryAccess: "none",
    knowledge: list(a.knowledge, 8, 200),
    provider: null,
    fallbackProvider: null,
    projectId: null,
    status: a.status === "archived" ? "archived" : a.status === "paused" ? "paused" : "active",
    enabled: a.enabled !== false,
    createdAt: time(a.createdAt),
    updatedAt: time(a.updatedAt),
    tasks: [],
    executions: [],
    permissions: defaultPermissions(),
  };
}

export interface Society {
  runtime: SocietyRuntime;
  views: typeof views;
  /** Agents the browser holds. New ones join; ones the server already knows by template are linked. */
  syncAgents(raw: unknown[]): { joined: string[]; linked: number; refused: number };
  stop(): void;
}

export function startSociety(options: BootOptions): Society {
  const store = AgentStore.getInstance();
  const personality = AgentDevelopmentEngine.getInstance();
  const runtime = new SocietyRuntime({
    instance: options.instance,
    limits: options.limits,
    pace: options.pace,
    simEveryMs: options.simEveryMs,
    ports: {
      storage: options.storage,
      directory: storeDirectory(store),
      think: routerThink(),
      metrics: options.metrics,
      engineering: options.engineering,
      gauntlet: options.gauntlet,
      integrations: {
        outcome(identity, title, ok) {
          const agent = identity.agentId ? store.get(identity.agentId) : undefined;
          if (agent) personality.observeTaskOutcome(agent, title, ok);
        },
      },
    },
  });
  runtime.start();
  const timer = setInterval(() => void runtime.tick(), options.tickMs ?? 2000);
  timer.unref?.();
  return {
    runtime,
    views,
    syncAgents(raw) {
      const joined: string[] = [];
      let linked = 0;
      let refused = 0;
      const incoming: LeluAgent[] = [];
      for (const item of raw.slice(0, 200)) {
        const agent = cleanAgent(item);
        if (!agent) {
          refused += 1;
          continue;
        }
        const existing = store.get(agent.id);
        const template = templateIdOf(agent);
        if (!existing && template && store.list().some((a) => templateIdOf(a) === template)) {
          runtime.alias(agent.id, template);
          linked += 1;
          continue;
        }
        if (existing) {
          // Keep the server's own history; take the newer description.
          if (agent.updatedAt > existing.updatedAt) incoming.push({ ...existing, ...agent, tasks: existing.tasks, executions: existing.executions });
          continue;
        }
        incoming.push(agent);
        joined.push(agent.name);
      }
      if (store.list().length + joined.length > 300) return { joined: [], linked, refused: refused + joined.length };
      if (incoming.length) store.mergeRemote(incoming);
      return { joined, linked, refused };
    },
    stop() {
      clearInterval(timer);
      runtime.stop();
    },
  };
}
