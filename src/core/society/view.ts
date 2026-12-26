/**
 * LÉLU SOCIETY — WHAT THE INTERFACE IS GIVEN
 *
 * One read of the saved state, shaped for the map, the Cosmos and the
 * Observatory. Nothing is calculated here that the runtime did not do;
 * it selects and trims. The types are shared with the browser client.
 */

import type { ChallengeRecord } from "./gauntlet/contract";
import {
  LIFECYCLE,
  OPEN_STATUS,
  WORKING,
  type AgentRecord,
  type ApprovalRequest,
  type MemoryRecord,
  type Permission,
  type Relationship,
  type SocietyBudget,
  type SocietyDecision,
  type SocietyEvent,
  type SocietyLimits,
  type SocietyMessage,
  type SocietyState,
  type WorkItem,
} from "./contract";
import { grantsFor, OWNER_ONLY } from "./governance";
import { measureRegion, type CosmosRegion, type CosmosWorld } from "./livingCosmos";
import type { SocietyRuntime } from "./SocietyRuntime";

export interface AgentView {
  key: string;
  agentId: string | null;
  templateId: string | null;
  name: string;
  role: string;
  rank: AgentRecord["identity"]["rank"];
  office: string;
  reportsTo: string | null;
  activity: AgentRecord["activity"];
  working: boolean;
  /** The runtime can reach it: true even while it rests. */
  available: boolean;
  detail: string;
  stage: AgentRecord["stage"];
  stageIndex: number;
  since: number;
  heartbeatAt: number;
  lastWorkAt: number | null;
  wakeAt: number;
  wakeReason: string;
  current: { id: string; title: string } | null;
  open: number;
  completed: number;
  failed: number;
  verifiedOk: number;
  verifiedBad: number;
  recovered: number;
  affect: AgentRecord["affect"];
  suspended: AgentRecord["suspended"];
  enrolledAt: number;
}

export interface RelationView {
  id: string;
  a: string;
  b: string;
  kinds: string[];
  main: string;
  total: number;
  trust: number | null;
  lastAt: number;
}

export interface WorkView {
  id: string;
  title: string;
  status: WorkItem["status"];
  assignedTo: string | null;
  createdBy: string;
  chainId: string;
  parentId: string | null;
  tool: string;
  /** The region it is about, when it is about one. */
  regionId: string | null;
  priority: number;
  purpose: string;
  outcome: string | null;
  error: string | null;
  because: string;
  steps: { done: number; total: number };
  attempts: number;
  cognition: string;
  createdAt: number;
  finishedAt: number | null;
}

export type RegionView = Omit<CosmosRegion, "snapshots" | "history" | "plan"> & {
  health: { development: number; integrity: number; biodiversity: number; defects: number };
  lastChange: string | null;
};

export interface ChallengeView extends Pick<ChallengeRecord, "id" | "status" | "attempt" | "turns" | "totalTurns" | "calls" | "tokens" | "activeMs" | "updatedAt" | "branch" | "commits" | "files" | "models" | "contributions" | "checks"> {
  title: string;
  level: number;
  kind: string;
  objective: string;
  setBy: string;
  needs: string[];
  attempts: number;
  maxTurns: number;
  review: ChallengeRecord["reviews"][number] | null;
  diagnosis: string | null;
}

const challengeView = (r: ChallengeRecord): ChallengeView => ({
  id: r.id, status: r.status, attempt: r.attempt, turns: r.turns, totalTurns: r.totalTurns, calls: r.calls, tokens: r.tokens, activeMs: r.activeMs, updatedAt: r.updatedAt,
  branch: r.branch, commits: r.commits, files: r.files, models: r.models, contributions: r.contributions.slice(-16),
  checks: r.checks.map((c) => ({ ...c, detail: c.detail.split("\n")[0].slice(0, 160) })),
  title: r.spec.title, level: r.spec.level, kind: r.spec.kind, objective: r.spec.objective.slice(0, 600), setBy: r.spec.setBy, needs: r.spec.needs,
  attempts: r.spec.budget.attempts, maxTurns: r.spec.budget.turns, review: r.reviews.at(-1) ?? null, diagnosis: r.diagnoses.at(-1)?.text.slice(0, 600) ?? null,
});

export const challengeDetail = (runtime: SocietyRuntime, id: string): ChallengeRecord | null => runtime.snapshot().state?.gauntlet?.[id] ?? null;

export interface SocietyView {
  available: true;
  mode: string;
  instance: string;
  leader: string | null;
  degraded: string | null;
  now: number;
  startedAt: number;
  createdAt: number;
  boots: number;
  seq: number;
  pace: number;
  simEveryMs: number;
  emergency: SocietyState["emergency"];
  paused: SocietyState["paused"];
  focus: SocietyState["focus"];
  budget: SocietyBudget;
  limits: SocietyLimits;
  totals: SocietyState["totals"];
  audit: SocietyState["audit"];
  agents: AgentView[];
  aliases: Record<string, string>;
  relationships: RelationView[];
  work: WorkView[];
  gauntlet: ChallengeView[];
  approvals: ApprovalRequest[];
  decisions: SocietyDecision[];
  chronicle: SocietyState["chronicle"];
  forecasts: SocietyState["forecasts"];
  recoveries: SocietyState["recoveries"];
  cosmos: { tick: number; totals: CosmosWorld["totals"]; regions: RegionView[] };
}

const workView = (w: WorkItem): WorkView => ({
  id: w.id,
  title: w.title,
  status: w.status,
  assignedTo: w.assignedTo,
  createdBy: w.createdBy,
  chainId: w.chainId,
  parentId: w.parentId,
  tool: w.tool,
  regionId: typeof w.input.regionId === "string" ? w.input.regionId : null,
  priority: w.priority,
  purpose: w.purpose,
  outcome: w.outcome,
  error: w.error,
  because: w.origin.detail,
  steps: { done: w.steps.filter((s) => s.status === "done").length, total: w.steps.length || w.estimate.steps },
  attempts: w.attempts,
  cognition: w.cognition,
  createdAt: w.createdAt,
  finishedAt: w.finishedAt,
});

const relationView = (r: Relationship): RelationView => {
  const kinds = Object.entries(r.counts).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  return { id: r.id, a: r.a, b: r.b, kinds: kinds.map(([k]) => k), main: kinds[0]?.[0] ?? "collaboration", total: r.total, trust: r.trust, lastAt: r.lastAt };
};

/** Heartbeats older than this mean the runtime cannot vouch for the agent. */
const FRESH_MS = 90_000;

export function societyView(runtime: SocietyRuntime, now = Date.now()): SocietyView | null {
  const snap = runtime.snapshot();
  const { state, world } = snap;
  if (!state || !world) return null;
  const work = Object.values(state.work).sort((a, b) => b.updatedAt - a.updatedAt);
  return {
    available: true,
    mode: snap.mode,
    instance: snap.instance,
    leader: snap.holder,
    degraded: snap.degraded,
    now,
    startedAt: snap.startedAt,
    createdAt: state.createdAt,
    boots: state.boots,
    seq: state.head.seq,
    pace: snap.pace,
    simEveryMs: snap.simEveryMs,
    emergency: state.emergency,
    paused: state.paused,
    focus: state.focus,
    budget: state.budget,
    limits: snap.limits,
    totals: state.totals,
    audit: state.audit,
    agents: Object.values(state.agents).map((r): AgentView => {
      const current = r.currentWorkId ? state.work[r.currentWorkId] : undefined;
      const halted = !!state.emergency || !!state.paused;
      return {
        key: r.identity.key,
        agentId: r.identity.agentId,
        templateId: r.identity.templateId,
        name: r.identity.name,
        role: r.identity.role,
        rank: r.identity.rank,
        office: r.identity.office,
        reportsTo: r.identity.reportsTo,
        activity: halted ? "Suspended" : r.activity,
        working: !halted && WORKING.includes(r.activity),
        available: r.identity.enabled && !r.suspended && !halted && now - r.heartbeatAt < FRESH_MS,
        detail: halted ? "The whole society is stopped" : r.detail,
        stage: r.stage,
        stageIndex: LIFECYCLE.indexOf(r.stage),
        since: r.since,
        heartbeatAt: r.heartbeatAt,
        lastWorkAt: r.lastWorkAt,
        wakeAt: r.wakeAt,
        wakeReason: r.wakeReason,
        current: current ? { id: current.id, title: current.title } : null,
        open: work.filter((w) => w.assignedTo === r.identity.key && OPEN_STATUS.includes(w.status)).length,
        completed: r.completed,
        failed: r.failed,
        verifiedOk: r.verifiedOk,
        verifiedBad: r.verifiedBad,
        recovered: r.recovered,
        affect: r.affect,
        suspended: r.suspended,
        enrolledAt: r.enrolledAt,
      };
    }),
    aliases: state.aliases,
    relationships: Object.values(state.relationships).map(relationView),
    work: work.slice(0, 80).map(workView),
    gauntlet: Object.values(state.gauntlet ?? {}).sort((a, b) => a.spec.level - b.spec.level || a.id.localeCompare(b.id)).map(challengeView),
    approvals: state.approvals.slice(-20),
    decisions: state.decisions.slice(-30),
    chronicle: state.chronicle.slice(-20),
    forecasts: state.forecasts.slice(-12),
    recoveries: state.recoveries.slice(-10),
    cosmos: {
      tick: world.tick,
      totals: world.totals,
      regions: world.regions.map(({ snapshots: _snapshots, history, plan: _plan, ...region }): RegionView => {
        const h = measureRegion(world.regions.find((r) => r.id === region.id)!);
        return { ...region, health: { development: h.development, integrity: h.integrity, biodiversity: h.biodiversity, defects: h.defects.length }, lastChange: history.at(-1)?.text ?? null };
      }),
    },
  };
}

export interface AgentProfileView {
  record: AgentRecord;
  permissions: Permission[];
  ownerOnly: readonly Permission[];
  duties: Array<{ id: string; title: string; dueAt: number | null }>;
  memoryCounts: Record<string, number>;
  memories: MemoryRecord[];
  /** How it changed: skills reached, lessons confirmed. Newest first. */
  development: MemoryRecord[];
  work: WorkView[];
  messages: SocietyMessage[];
  relationships: RelationView[];
}

export function agentProfile(runtime: SocietyRuntime, key: string): AgentProfileView | null {
  const snap = runtime.snapshot();
  const { state } = snap;
  const record = state?.agents[key] ?? (state?.aliases[key] ? state.agents[state.aliases[key]] : undefined) ?? Object.values(state?.agents ?? {}).find((a) => a.identity.agentId === key);
  if (!state || !record) return null;
  const id = record.identity.key;
  return {
    record,
    permissions: [...grantsFor(record.identity)],
    ownerOnly: OWNER_ONLY,
    duties: snap.duties(id),
    memoryCounts: snap.memory.count(id),
    memories: snap.memory.recall(id, { limit: 40 }).filter((m) => m.kind !== "identity").sort((a, b) => b.at - a.at).slice(0, 24),
    development: snap.memory.recall(id, { kind: "development", limit: 12 }).sort((a, b) => b.at - a.at),
    work: Object.values(state.work).filter((w) => w.assignedTo === id || w.createdBy === id).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 24).map(workView),
    messages: state.messages.filter((m) => m.from === id || m.to === id).slice(-24).reverse(),
    relationships: Object.values(state.relationships).filter((r) => r.a === id || r.b === id).sort((a, b) => b.total - a.total).map(relationView),
  };
}

export const relationshipDetail = (runtime: SocietyRuntime, id: string): Relationship | null => runtime.snapshot().state?.relationships[id] ?? null;

export function workDetail(runtime: SocietyRuntime, id: string): { item: WorkItem; chain: WorkView[] } | null {
  const state = runtime.snapshot().state;
  const item = state?.work[id];
  if (!state || !item) return null;
  return { item, chain: Object.values(state.work).filter((w) => w.chainId === item.chainId).sort((a, b) => a.createdAt - b.createdAt).map(workView) };
}

export function regionDetail(runtime: SocietyRuntime, id: string): (CosmosRegion & { health: ReturnType<typeof measureRegion>; tick: number }) | null {
  const world = runtime.snapshot().world;
  const region = world?.regions.find((r) => r.id === id);
  return world && region ? { ...region, health: measureRegion(region), tick: world.tick } : null;
}

export interface SocietyEventsPage {
  events: SocietyEvent[];
  head: number;
}
