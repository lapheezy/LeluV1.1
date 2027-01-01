/**
 * LÉLU — the whole of it, as evidence: her agents, the projects, the government
 * she answers to, her own health and what was changed in her.
 *
 * Pure types and readings. The stores own the facts (sources.ts reads them);
 * this turns them into one short account of now, and into the list of things
 * whose change can move her (Heart.ts).
 */

import type { PresenceEvidence } from "./InteractionContext";

export interface AgentTaskEvidence {
  id: string;
  agentId: string;
  /** The agent's name. */
  agent: string;
  /** The executive whose galaxy owns the work. */
  executive: string;
  label: string;
  state: "running" | "completed" | "failed" | "stopped";
  at: number;
  projectId?: string;
  /** The chat it was started for, when it was. */
  conversationId?: string;
  requestedByUser: boolean;
}

export interface ProjectEvidence {
  id: string;
  name: string;
  state: "active" | "paused" | "waiting" | "blocked" | "completed" | "failed";
  at: number;
  /** The first recorded blocker, or what it waits for. */
  detail?: string;
  /** Only this chat may be told about it. */
  onlyIn?: string;
}

export interface GovernmentEvidence {
  /** Autonomy she has been given, and its name. */
  level: number;
  levelName: string;
  /** Her own proposals and what the owner decided about each. */
  proposals: Array<{ id: string; title: string; state: "pending" | "approved" | "running" | "ready" | "completed" | "failed" | "refused"; at: number }>;
}

export interface WholeEvidence {
  agents: AgentTaskEvidence[];
  projects: ProjectEvidence[];
  government: GovernmentEvidence | null;
  /** Measured health; null until it has been measured. */
  health: { state: "healthy" | "degraded" | "critical"; issue?: string } | null;
  /** The newest change made to her. */
  change: { id: string; title: string; at: number } | null;
}

export const EMPTY_WHOLE: WholeEvidence = { agents: [], projects: [], government: null, health: null, change: null };

/** What she holds in mind of all of it, now. */
export interface Whole {
  working: AgentTaskEvidence[];
  stuck: ProjectEvidence[];
  /** Decisions only the person can give. */
  decisions: number;
  proposals: number;
  level: number | null;
  health: "healthy" | "degraded" | "critical" | null;
  /** One line, or null when there is nothing to hold. */
  line: string | null;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function wholeOf(e: PresenceEvidence): Whole {
  const w = e.whole ?? EMPTY_WHOLE;
  const working = w.agents.filter((a) => a.state === "running");
  const stuck = w.projects.filter((p) => p.state === "blocked" || p.state === "waiting" || p.state === "failed");
  const decisions = e.work.filter((x) => x.state === "needs-approval").length + e.questions.filter((q) => q.blocksExecution).length;
  const proposals = w.government?.proposals.filter((p) => p.state === "pending" || p.state === "ready").length ?? 0;
  const parts = [
    working.length ? `${count(working.length, "agent")} at work` : "",
    stuck.length ? `${count(stuck.length, "project")} stuck` : "",
    decisions ? `${count(decisions, "decision")} for you` : "",
    proposals ? `${count(proposals, "proposal")} to look at` : "",
    w.health?.state === "critical" ? "something in me is failing" : "",
  ].filter(Boolean);
  return { working, stuck, decisions, proposals, level: w.government?.level ?? null, health: w.health?.state ?? null, line: parts.length ? parts.join(" · ") : null };
}

/* ------------------------------- the pulse ------------------------------ */

export type PulseState = "started" | "ok" | "bad" | "stuck" | "asking" | "granted" | "refused" | "changed" | "unwell" | "well";

/** One real thing whose change can move her. */
export interface Pulse {
  id: string;
  state: PulseState;
  /** What she builds an expectation about: this agent, this project… */
  topics: string[];
  /** The person asked for it. */
  asked: boolean;
  /** Read from its record when needed, never stored with a feeling. */
  label: string;
  who?: string;
  onlyIn?: string;
  /** When it happened; unset for a condition that simply holds. */
  at?: number;
}

const WORK: Partial<Record<PresenceEvidence["work"][number]["state"], PulseState>> = {
  running: "started", completed: "ok", failed: "bad", stopped: "bad", "needs-approval": "asking",
};
const AGENT: Record<AgentTaskEvidence["state"], PulseState> = { running: "started", completed: "ok", failed: "bad", stopped: "bad" };
const PROJECT: Partial<Record<ProjectEvidence["state"], PulseState>> = { blocked: "stuck", failed: "bad", completed: "ok", waiting: "asking", active: "started" };
const PROPOSAL: Partial<Record<GovernmentEvidence["proposals"][number]["state"], PulseState>> = { approved: "granted", refused: "refused", completed: "ok", failed: "bad" };

export function pulsesOf(e: PresenceEvidence): Pulse[] {
  const w = e.whole ?? EMPTY_WHOLE;
  const out: Pulse[] = [];
  for (const x of e.work) {
    // An agent's task is read below with who did it; a briefing retells an objective.
    const state = WORK[x.state];
    if (!state || x.kind === "agent" || x.read) continue;
    out.push({ id: x.objectiveId ?? x.id, state, topics: [x.projectId ? `project:${x.projectId}` : `work:${x.kind === "task" ? "task" : "objective"}`], asked: x.requestedByUser, at: x.at, label: x.goal.replace(/^(Finished|Stopped|Concluded without acting):\s*/i, ""), ...(x.by ? { who: x.by } : {}), ...(x.conversationId ? { onlyIn: x.conversationId } : {}) });
  }
  for (const a of w.agents) {
    out.push({ id: a.id, state: AGENT[a.state], topics: [`agent:${a.agentId}`, ...(a.projectId ? [`project:${a.projectId}`] : [])], asked: a.requestedByUser, at: a.at, label: a.label, who: a.agent, ...(a.conversationId ? { onlyIn: a.conversationId } : {}) });
  }
  for (const p of w.projects) {
    const state = PROJECT[p.state];
    if (state) out.push({ id: `project:${p.id}`, state, topics: [`project:${p.id}`], asked: true, at: p.at, label: p.name, ...(p.onlyIn ? { onlyIn: p.onlyIn } : {}) });
  }
  for (const p of w.government?.proposals ?? []) {
    const state = PROPOSAL[p.state];
    if (state) out.push({ id: p.id, state, topics: ["government"], asked: false, at: p.at, label: p.title });
  }
  if (w.health && w.health.state !== "degraded") out.push({ id: "health", state: w.health.state === "critical" ? "unwell" : "well", topics: ["self"], asked: false, label: w.health.issue ?? "" });
  if (w.change) out.push({ id: `change:${w.change.id}`, state: "changed", topics: ["self"], asked: false, at: w.change.at, label: w.change.title });
  return out;
}
