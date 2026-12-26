/**
 * LÉLU SOCIETY — WHO IS IN IT
 *
 * Derived from the registries that already exist: the Executive Board
 * for LÉLU and her executives, and the AgentStore for every agent. There
 * is no list to keep in step; an agent created anywhere in the app is in
 * the society as soon as the store has it.
 */

import AgentStore from "../agents/AgentStore";
import { ownershipOf, templateIdOf } from "../agents/ExecutiveOwnership";
import { capabilityScopeForTools, type LeluAgent } from "../agents/AgentTypes";
import { EXECUTIVES } from "../executive/ExecutiveBoard";
import type { SocietyIdentity } from "./contract";
import type { DirectoryPort } from "./ports";

/** The registry has one identity per template; a second agent from the same template is itself. */
export function identityKeys(agents: readonly LeluAgent[]): Map<string, string> {
  const keys = new Map<string, string>();
  const taken = new Set<string>();
  for (const agent of [...agents].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))) {
    const template = templateIdOf(agent);
    const key = template && !taken.has(template) ? template : agent.id;
    taken.add(key);
    keys.set(agent.id, key);
  }
  return keys;
}

export function identityOf(agent: LeluAgent, key: string): SocietyIdentity {
  const { executive } = ownershipOf(agent);
  return {
    key,
    agentId: agent.id,
    templateId: templateIdOf(agent),
    name: agent.name,
    purpose: agent.description || agent.role,
    role: agent.role,
    rank: "agent",
    office: executive,
    reportsTo: executive,
    personality: agent.personality,
    cognition: { instructions: agent.instructions.slice(0, 600), knowledge: agent.knowledge.slice(0, 8), provider: agent.provider },
    memoryNamespace: `society/${key}`,
    capabilities: [...new Set([...agent.capabilities, ...(agent.capabilityScope ?? capabilityScopeForTools(agent.tools))])],
    tools: [...agent.tools],
    goals: agent.goals ?? [],
    enabled: agent.enabled && agent.status === "active",
    createdAt: agent.createdAt,
  };
}

const BOARD_VOICE: Record<string, string> = {
  lelu: "Warm, curious and decisive; speaks for the whole.",
  maat: "Exact and even-handed; trusts what was checked.",
  architect: "Patient and structural; asks what a change connects to.",
  engineering: "Practical; proves it works before saying so.",
  forge: "Encouraging; grows people into their craft.",
  caretaker: "Attentive; notices strain before it breaks something.",
};

export function boardIdentities(): SocietyIdentity[] {
  const executives = EXECUTIVES.map((e): SocietyIdentity => ({
    key: e.id,
    agentId: null,
    templateId: null,
    name: e.name,
    purpose: e.domain,
    role: e.role,
    rank: e.id === "lelu" ? "core" : "executive",
    office: e.id,
    reportsTo: e.id === "lelu" ? null : "shaman",
    personality: BOARD_VOICE[e.id] ?? "",
    cognition: { instructions: e.responsibilities.join(" "), knowledge: [...e.systems], provider: null },
    memoryNamespace: `society/${e.id}`,
    capabilities: [...e.responsibilities],
    tools: [...e.systems],
    goals: [],
    enabled: true,
    createdAt: 0,
  }));
  const shaman: SocietyIdentity = {
    key: "shaman",
    agentId: null,
    templateId: null,
    name: "SHAMAN",
    purpose: "Decides who does a piece of work, and records why.",
    role: "Router between LÉLU CORE and the Executive Board",
    rank: "shaman",
    office: "lelu",
    reportsTo: "lelu",
    personality: "Quiet and quick; sees who fits.",
    cognition: { instructions: "Route by permission, craft, record and load. Refuse openly when nobody fits.", knowledge: [], provider: null },
    memoryNamespace: "society/shaman",
    capabilities: ["routing", "delegation"],
    tools: ["AgentStore", "ExecutiveOwnership"],
    goals: [],
    enabled: true,
    createdAt: 0,
  };
  return [executives[0], shaman, ...executives.slice(1)];
}

/** The live registry. */
export function storeDirectory(store: AgentStore = AgentStore.getInstance()): DirectoryPort {
  store.ensureExecutiveAgents();
  return {
    list() {
      const agents = store.list();
      const keys = identityKeys(agents);
      return [...boardIdentities(), ...agents.map((a) => identityOf(a, keys.get(a.id)!))];
    },
    subscribe: (listener) => store.subscribe(() => listener()),
  };
}
