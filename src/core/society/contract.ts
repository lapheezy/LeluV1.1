/**
 * ==========================================================
 * LÉLU — THE AGENT SOCIETY CONTRACT
 *
 * One lifecycle and one set of records that EVERY agent runs under:
 * LÉLU CORE, SHAMAN, the executives, and every agent in the
 * AgentStore, including ones forged a second ago. There is no second
 * roster here: identities are derived from ExecutiveBoard and
 * AgentStore (see directory.ts), and this file only says what the
 * runtime keeps ABOUT them.
 *
 * Types and constants only. No node, no DOM, no store: the server
 * runtime, the browser client and the tests all import it.
 * ==========================================================
 */

/* ------------------------------ lifecycle ------------------------------ */

/** The twelve stages, in order. A cycle that finds nothing to do goes from FORM_OBJECTIVES to CONTINUE. */
import type { ChallengeRecord } from "./gauntlet/contract";

export const LIFECYCLE = [
  "INITIALIZE",
  "AWAKEN",
  "OBSERVE",
  "INTERPRET",
  "FORM_OBJECTIVES",
  "PLAN",
  "EXECUTE",
  "VERIFY",
  "REFLECT",
  "REMEMBER",
  "COMMUNICATE",
  "CONTINUE",
] as const;
export type LifecycleStage = (typeof LIFECYCLE)[number];

/** What an agent is doing, separately from whether the runtime is available to it. */
export type Activity =
  | "Active"
  | "Thinking"
  | "Observing"
  | "Planning"
  | "Executing"
  | "Verifying"
  | "Communicating"
  | "Waiting"
  | "Idle"
  | "Recovering"
  | "Blocked"
  | "Failed"
  | "Suspended";

/** Activities that are work. Idle and Waiting are availability, not work. */
export const WORKING: readonly Activity[] = ["Active", "Thinking", "Observing", "Planning", "Executing", "Verifying", "Communicating", "Recovering"];

export const STAGE_ACTIVITY: Record<LifecycleStage, Activity> = {
  INITIALIZE: "Recovering",
  AWAKEN: "Active",
  OBSERVE: "Observing",
  INTERPRET: "Thinking",
  FORM_OBJECTIVES: "Thinking",
  PLAN: "Planning",
  EXECUTE: "Executing",
  VERIFY: "Verifying",
  REFLECT: "Thinking",
  REMEMBER: "Thinking",
  COMMUNICATE: "Communicating",
  CONTINUE: "Idle",
};

/* ------------------------------ identity ------------------------------- */

export type AgentRank = "core" | "shaman" | "executive" | "agent";

export type Permission =
  | "society.observe"
  | "cosmos.observe"
  | "ledger.read"
  | "repo.read"
  | "memory.write.own"
  | "message.send"
  | "knowledge.share"
  | "work.route"
  | "work.assign"
  | "work.review"
  | "cosmos.create"
  | "cosmos.modify"
  | "cosmos.repair"
  | "governance.audit"
  | "agent.quarantine"
  | "backup.write"
  | "engineering.isolated"
  // Owner-only. No agent is ever granted one of these (see governance.ts).
  | "engineering.apply"
  | "deploy.production"
  | "spend.money"
  | "secrets.read"
  | "delete.permanent"
  | "publish.external"
  | "governance.modify"
  | "supervisor.control";

/** Who an agent is. Derived from the real registries on every sync, never edited by the runtime. */
export interface SocietyIdentity {
  /** Stable across installs and restarts: executive id, template id, or agent UUID. */
  key: string;
  /** The AgentStore record behind it, when there is one. */
  agentId: string | null;
  templateId: string | null;
  name: string;
  purpose: string;
  role: string;
  rank: AgentRank;
  /** The executive office it belongs to. */
  office: string;
  /** Who it answers to in the hierarchy (null for LÉLU CORE). */
  reportsTo: string | null;
  personality: string;
  cognition: { instructions: string; knowledge: string[]; provider: string | null };
  memoryNamespace: string;
  capabilities: string[];
  tools: string[];
  goals: string[];
  /** False when the owner paused, disabled or archived it. */
  enabled: boolean;
  createdAt: number;
}

/* -------------------------------- work --------------------------------- */

export type WorkStatus =
  | "queued" // ready, or waiting for dependencies / a retry time
  | "active" // leased by its agent
  | "delegated" // its own part is done; waiting for the work it handed out
  | "done"
  | "failed"
  | "blocked"
  | "cancelled";

export const OPEN_STATUS: readonly WorkStatus[] = ["queued", "active", "delegated"];

export interface WorkOrigin {
  kind: "observation" | "delegation" | "event" | "review" | "owner" | "recovery";
  /** What was actually seen, or who asked. */
  detail: string;
  /** Ledger sequence or work id it came from. */
  ref?: string;
}

export interface WorkStep {
  id: string;
  title: string;
  tool: string;
  input: Record<string, unknown>;
  status: "pending" | "running" | "done" | "failed";
  summary?: string;
  startedAt?: number;
  finishedAt?: number;
  /** How many times it was really started. More than one means it was recovered or retried. */
  runs: number;
}

export interface Evidence {
  kind: "measurement" | "snapshot" | "check" | "patch" | "record";
  label: string;
  value: string;
  /** A place the evidence can be opened: region:<id>, patch:<id>, work:<id>, event:<seq>. */
  ref?: string;
}

export interface Lease {
  owner: string;
  instance: string;
  token: number;
  expiresAt: number;
}

/** A self-directed objective and the task that carries it out: one record, one owner. */
export interface WorkItem {
  id: string;
  /** Identical open work is refused by this key. */
  dedupeKey: string;
  origin: WorkOrigin;
  title: string;
  purpose: string;
  expectedOutcome: string;
  createdBy: string;
  /** Null until SHAMAN routes it. */
  assignedTo: string | null;
  /** What the assignee must be allowed to do. */
  requires: Permission;
  /** Who should do it, when several agents could (template ids or office). */
  prefers: string[];
  dependsOn: string[];
  parentId: string | null;
  /** Everything that grew from one observation shares a chain. */
  chainId: string;
  depth: number;
  basePriority: number;
  priority: number;
  estimate: { steps: number; modelCalls: number; writes: number };
  completion: string[];
  verification: string[];
  tool: string;
  input: Record<string, unknown>;
  status: WorkStatus;
  steps: WorkStep[];
  lease: Lease | null;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: number;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
  /** The tool's durable output, what dependents read. */
  /** Lessons already sent for this work: a retry must not teach them again. */
  taught?: string[];
  output: Record<string, unknown> | null;
  outcome: string | null;
  error: string | null;
  evidence: Evidence[];
  /** "rules", or the provider and model that contributed. */
  cognition: string;
  routeReason: string | null;
}

export interface WorkDraft {
  dedupeKey: string;
  title: string;
  purpose: string;
  expectedOutcome: string;
  requires: Permission;
  prefers?: string[];
  assignTo?: string;
  basePriority: number;
  completion: string[];
  verification: string[];
  tool: string;
  input: Record<string, unknown>;
  estimate?: Partial<WorkItem["estimate"]>;
  origin: WorkOrigin;
  /** Refs of sibling drafts (their dedupeKey) that must finish first. */
  after?: string[];
  maxAttempts?: number;
  /** Do not form the same objective again this soon after it finished. */
  cooldownMs?: number;
}

/* -------------------------- messages & relations ------------------------ */

export type MessageKind = "request" | "result" | "review" | "knowledge" | "escalation" | "notice";

export interface SocietyMessage {
  id: string;
  from: string;
  to: string;
  kind: MessageKind;
  subject: string;
  body: string;
  workId: string | null;
  at: number;
  readAt: number | null;
}

export type RelationKind =
  | "collaboration"
  | "delegation"
  | "supervision"
  | "governance oversight"
  | "shared research"
  | "engineering partnership"
  | "information exchange"
  | "mentorship"
  | "departmental coordination";

export interface Interaction {
  at: number;
  kind: RelationKind;
  from: string;
  to: string;
  text: string;
  workId: string | null;
  outcome: "positive" | "neutral" | "negative";
  seq: number;
}

export interface Relationship {
  id: string;
  a: string;
  b: string;
  firstAt: number;
  lastAt: number;
  counts: Partial<Record<RelationKind, number>>;
  total: number;
  /** Share of outcome-bearing interactions that went well, 0..1; null before any. */
  trust: number | null;
  positive: number;
  negative: number;
  interactions: Interaction[];
  /** How the relationship itself changed, with the evidence that changed it. */
  changes: Array<{ at: number; text: string }>;
}

/* ------------------------------- memory -------------------------------- */

export const MEMORY_KINDS = [
  "identity",
  "operational",
  "task",
  "knowledge",
  "development",
  "collaboration",
  "environmental",
  "decision",
  "lesson",
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export interface MemoryRecord {
  id: string;
  kind: MemoryKind;
  text: string;
  /** What it is about, for recall: tool:<id>, region:<id>, agent:<key>. */
  topic: string;
  at: number;
  /** Times the same thing was found true again. */
  strength: number;
  /** Where it came from: a work id or an event sequence. */
  source: string;
  /** Set when another agent taught it. */
  learnedFrom?: string;
  data?: Record<string, number | string | boolean>;
}

/* -------------------------- per-agent runtime --------------------------- */

/**
 * Computational affect: a read-out of outcomes, load and waiting. It is
 * not a feeling and is never presented as one; `drivers` are the numbers
 * that produced it.
 */
export interface Affect {
  label: "steady" | "focused" | "satisfied" | "curious" | "concerned" | "strained" | "blocked" | "resting";
  valence: number;
  arousal: number;
  drivers: string[];
}

export interface AgentRecord {
  identity: SocietyIdentity;
  enrolledAt: number;
  activity: Activity;
  /** One plain sentence: what it is doing or why it is not. */
  detail: string;
  since: number;
  stage: LifecycleStage;
  cycle: number;
  /** Proof the runtime can reach this agent. */
  heartbeatAt: number;
  /** The last time it finished real work: not the same thing. */
  lastWorkAt: number | null;
  wakeAt: number;
  wakeReason: string;
  /** When each standing duty is next due. Saved, so a restart keeps the schedule. */
  duties: Record<string, number>;
  /** Consecutive cycles that found nothing, for idle backoff. */
  quietCycles: number;
  currentWorkId: string | null;
  suspended: { by: string; reason: string; at: number } | null;
  objectivesFormed: number;
  completed: number;
  failed: number;
  verifiedOk: number;
  verifiedBad: number;
  recovered: number;
  failureStreak: number;
  recent: Array<{ at: number; ok: boolean }>;
  /** What it has learned to do well, per tool. */
  skill: Record<string, { ok: number; bad: number }>;
  timeline: Array<{ at: number; text: string; ref?: string }>;
  affect: Affect;
}

/* -------------------------------- events -------------------------------- */

export interface SocietyEvent {
  seq: number;
  at: number;
  /** e.g. work.completed, cosmos.structure-built, agent.enrolled */
  type: string;
  actor: string;
  /** Who or what it happened to. */
  subject: string | null;
  text: string;
  workId: string | null;
  data?: Record<string, unknown>;
  prev: string;
  hash: string;
}

export type EventInput = Omit<SocietyEvent, "seq" | "hash" | "prev" | "at"> & { at?: number };

/* ------------------------------- the whole ------------------------------ */

export interface SocietyLimits {
  /** Agents allowed inside a cycle at the same moment. */
  concurrentAgents: number;
  /** Steps allowed to run at the same moment. */
  concurrentSteps: number;
  openWork: number;
  openPerAgent: number;
  chainItems: number;
  chainDepth: number;
  cosmosWritesPerDay: number;
  engineeringRunsPerDay: number;
  modelCallsPerDay: number;
  /** Free-model calls the engineering gauntlet may spend, apart from the ones above. */
  challengeCallsPerDay: number;
  leaseMs: number;
}

export const DEFAULT_LIMITS: SocietyLimits = {
  concurrentAgents: 4,
  concurrentSteps: 3,
  openWork: 80,
  openPerAgent: 6,
  chainItems: 14,
  chainDepth: 3,
  cosmosWritesPerDay: 400,
  engineeringRunsPerDay: 2,
  modelCallsPerDay: 24,
  challengeCallsPerDay: 60,
  leaseMs: 120_000,
};

export interface SocietyBudget {
  day: string;
  cosmosWrites: number;
  engineeringRuns: number;
  modelCalls: number;
  challengeCalls?: number;
}

export interface SocietyDecision {
  id: string;
  at: number;
  by: string;
  decision: string;
  because: string;
  ref: string | null;
}

export interface ApprovalRequest {
  id: string;
  workId: string;
  title: string;
  detail: string;
  requestedBy: string;
  permission: Permission;
  at: number;
  decidedAt: number | null;
  decision: "approved" | "rejected" | null;
  decidedBy: string | null;
  ref: string | null;
}

export interface SocietyState {
  version: 1;
  createdAt: number;
  /** Total number of starts, clean or not. */
  boots: number;
  cleanStop: boolean;
  savedAt: number;
  nextId: number;
  agents: Record<string, AgentRecord>;
  /** Browser-side agent ids that are the same identity as a server one. */
  aliases: Record<string, string>;
  work: Record<string, WorkItem>;
  /** When each dedupe key last finished, for cooldowns. */
  finishedKeys: Record<string, number>;
  messages: SocietyMessage[];
  relationships: Record<string, Relationship>;
  decisions: SocietyDecision[];
  approvals: ApprovalRequest[];
  /** What LÉLU CORE decided the society should favour now. */
  focus: { area: FocusArea; because: string; at: number; by: string };
  budget: SocietyBudget;
  emergency: { by: string; reason: string; at: number } | null;
  paused: { by: string; reason: string; at: number } | null;
  /** Events decided in this commit but maybe not yet in the ledger (transactional outbox). */
  outbox: SocietyEvent[];
  head: { seq: number; hash: string };
  audit: { throughSeq: number; hash: string; ok: boolean; at: number; findings: number };
  /** The engineering challenges and everything known about them (absent before the first one). */
  gauntlet?: Record<string, ChallengeRecord>;
  chronicle: Array<{ at: number; fromSeq: number; toSeq: number; text: string; by: string }>;
  forecasts: Array<{ at: number; by: string; metric: string; expected: number; dueAt: number; actual: number | null; error: number | null }>;
  recoveries: Array<{ at: number; downMs: number; clean: boolean; resumedWork: string[]; replayedEvents: number }>;
  totals: { completed: number; failed: number; recovered: number; duplicatesPrevented: number };
}

export type FocusArea = "expansion" | "repair" | "ecology" | "engineering" | "consolidation";

export const RELATION_ID = (x: string, y: string): string => (x < y ? `${x}~${y}` : `${y}~${x}`);
