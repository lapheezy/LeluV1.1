/**
 * LÉLU — what the presence core reads, from the stores that own it.
 *
 * Read-only adapters. Nothing here is copied into a second store; a slice is
 * read again when its owner says it changed.
 */

import StudioApprovals, { PROTECTED_ACTION_LABELS } from "../studio/StudioApprovals";
import StudioLibrary from "../studio/StudioLibrary";
import EngineeringCommandCenter from "../acquisition/EngineeringCommandCenter";
import ApprovalGate from "../agentic/ApprovalGate";
import AgentEventBus from "../agent/AgentEvents";
import AgentStore from "../agents/AgentStore";
import type { AgentTask } from "../agents/AgentTypes";
import { executiveOf, isExecutiveId } from "../agents/ExecutiveOwnership";
import AgentObjectives from "../cognition/AgentObjectives";
import AutonomyGate from "../cognition/AutonomyGate";
import SelfChangeAwareness from "../cognition/SelfChangeAwareness";
import ExecutiveBoard, { type ExecutiveId } from "../executive/ExecutiveBoard";
import ExecutiveRuntime from "../executive/ExecutiveRuntime";
import MultiChatStore from "../multichat/MultiChatStore";
import { ownerForTask } from "../multichat/TurnOwnership";
import BriefingStore from "../proactive/BriefingStore";
import ProactiveCore from "../proactive/ProactiveCore";
import ProjectStore, { type LeluProject } from "../projects/ProjectStore";
import { projectOriginOf } from "../projects/ProjectSovereignty";
import ImprovementQueue, { type ImprovementStatus } from "../selfdev/ImprovementQueue";
import TaskEngine, { type TaskStatus } from "../tasks/TaskEngine";
import type { ConversationEvidence, WorkEvidence } from "./InteractionContext";
import type PresenceCore from "./PresenceCore";
import type { AgentTaskEvidence, GovernmentEvidence, ProjectEvidence, WholeEvidence } from "./Whole";

const TAIL = 12;

function conversations(): ConversationEvidence[] {
  return MultiChatStore.getInstance().list().map((c) => ({
    id: c.id,
    title: c.title,
    messages: c.messages.slice(-TAIL).map((m) => ({
      id: m.id, role: m.role, text: m.text, timestamp: m.timestamp,
      ...(m.activity?.artifacts?.length ? { artifactIds: m.activity.artifacts.map((a) => a.artifactId) } : {}),
    })),
    userMessageCount: c.messages.reduce((n, m) => n + (m.role === "user" ? 1 : 0), 0),
    updatedAt: c.updatedAt, pinned: c.pinned, projectId: c.projectId, processing: c.processing, unread: c.unread,
  }));
}

const TASK_STATE: Partial<Record<TaskStatus, WorkEvidence["state"]>> = {
  planning: "running", running: "running", waiting: "waiting", paused: "stopped", completed: "completed", failed: "failed",
};
/** Work she set herself; everything else was asked for. */
const SELF_SET = new Set(["reflection", "cognition", "autonomy", "curiosity"]);

function tasks(): WorkEvidence[] {
  return TaskEngine.getInstance().list().flatMap((t) => {
    const state = TASK_STATE[t.status];
    if (!state) return [];
    const detail = t.status === "failed" ? t.error : t.report ?? t.result;
    const conversationId = ownerForTask(t.id);
    return [{ id: t.id, kind: "task" as const, goal: t.goal, state, requestedByUser: !SELF_SET.has(t.origin ?? ""), at: t.completedAt ?? t.updatedAt, ...(detail ? { detail: firstSentence(detail) } : {}), ...(conversationId ? { conversationId } : {}) }];
  });
}

function firstSentence(text: string): string {
  const plain = text.replace(/^\s*[-–]\s+/gm, "").replace(/[#*_`|>]+/g, " ").replace(/\s+/g, " ").trim();
  return /^.{20,}?[.!?](?=\s|$)/.exec(plain)?.[0] ?? plain;
}

function objectives(): WorkEvidence[] {
  const store = AgentObjectives.getInstance();
  const mine = new Map(store.list().map((o) => [o.id, o]));
  const out: WorkEvidence[] = [];
  for (const o of mine.values()) {
    const base = { id: o.id, kind: "objective" as const, objectiveId: o.id, goal: o.objective, requestedByUser: o.source === "user", at: o.updatedAt, ...(o.projectId ? { projectId: o.projectId } : {}) };
    if (o.state === "awaiting-approval") out.push({ ...base, goal: o.approval?.request ?? o.objective, state: "needs-approval", at: o.approval?.requestedAt ?? o.updatedAt });
    else if (o.state === "active") out.push({ ...base, state: "running" });
    else if (o.state === "waiting") out.push({ ...base, state: "waiting" });
  }
  // How an objective ended is told by its briefing, which carries what really ran.
  for (const b of BriefingStore.getInstance().list().slice(0, 40)) {
    if (b.category !== "work-completed" && b.category !== "work-stopped") continue;
    const objective = b.relatedObjectiveId ? mine.get(b.relatedObjectiveId) : undefined;
    out.push({
      id: b.id, kind: "briefing", goal: b.title, state: b.category === "work-completed" ? "completed" : "stopped",
      requestedByUser: objective?.source === "user", at: b.createdAt, detail: firstSentence(b.summary), read: Boolean(b.readAt || b.dismissedAt),
      ...(b.relatedObjectiveId ? { objectiveId: b.relatedObjectiveId } : {}), ...(b.relatedProjectId ? { projectId: b.relatedProjectId } : {}), ...(b.conversationId ? { conversationId: b.conversationId } : {}),
    });
  }
  return out;
}

/* ------------------- agents, projects, government, self ------------------ */

const seat = (id: ExecutiveId) => ExecutiveBoard.getInstance().get(id)!.name;
const AGENT_STATE: Partial<Record<AgentTask["status"], AgentTaskEvidence["state"]>> = { running: "running", complete: "completed", failed: "failed", interrupted: "stopped" };
/** Enough of each agent's history to notice what changed; the store keeps the rest. */
const PER_AGENT = 6;

function agents(): AgentTaskEvidence[] {
  return AgentStore.getInstance().list().flatMap((a) => a.tasks.slice(0, PER_AGENT).flatMap((t) => {
    const state = AGENT_STATE[t.status];
    if (!state) return [];
    const conversationId = t.scope?.conversationId ?? undefined;
    return [{ id: t.id, agentId: a.id, agent: a.name, executive: seat(isExecutiveId(t.executive) ? t.executive : executiveOf(a)), label: t.label, state, at: t.completedAt ?? t.createdAt, requestedByUser: !conversationId && t.delegatedBy === "user", ...(t.projectId ? { projectId: t.projectId } : {}), ...(conversationId ? { conversationId } : {}) }];
  }));
}

function agentWork(list: AgentTaskEvidence[]): WorkEvidence[] {
  // A run that belongs to a chat is told by that chat's own turn once it ends.
  return list.filter((a) => a.state === "running" || a.requestedByUser).map((a) => ({
    id: a.id, kind: "agent", goal: a.label, state: a.state, requestedByUser: a.requestedByUser, at: a.at, by: a.agent, panel: "agents",
    ...(a.projectId ? { projectId: a.projectId } : {}), ...(a.conversationId ? { conversationId: a.conversationId } : {}),
  }));
}

function project(p: LeluProject): ProjectEvidence | null {
  if (p.status === "archived" || !p.name) return null;
  const c = p.checkpoint;
  const s = c?.status;
  const state: ProjectEvidence["state"] = p.status !== "active" ? p.status : s === "waiting_approval" || s === "waiting_user" ? "waiting" : s ?? "active";
  const origin = projectOriginOf(p);
  const local = origin.scope === "conversation-local" || origin.scope === "session-local";
  const detail = state === "blocked" || state === "failed" ? c?.blockers[0] ?? c?.summary : state === "waiting" ? c?.nextAction ?? c?.summary : undefined;
  return { id: p.id, name: p.name, state, at: c?.updatedAt ?? p.updatedAt, ...(detail ? { detail } : {}), ...(local ? { onlyIn: origin.originatingConversationId ?? "none" } : {}) };
}

const PROPOSAL: Partial<Record<ImprovementStatus, GovernmentEvidence["proposals"][number]["state"]>> = {
  Detected: "pending", Analyzing: "pending", Proposed: "pending", Approved: "approved", "In Development": "running", Testing: "running", Evaluation: "running", Applying: "running",
  Ready: "ready", Integrated: "completed", Failed: "failed", "Rolled Back": "failed", Rejected: "refused",
};

function government(): GovernmentEvidence {
  const gate = AutonomyGate.getInstance();
  const level = gate.getLevel();
  return {
    level, levelName: gate.levelInfo(level).label,
    proposals: ImprovementQueue.getInstance().list().flatMap((p) => { const state = PROPOSAL[p.status]; return state ? [{ id: p.id, title: p.title, state, at: p.updated }] : []; }),
  };
}

/** What a seat of the board is holding until the person decides. */
function heldByTheBoard(): WorkEvidence[] {
  const out: WorkEvidence[] = [];
  for (const a of StudioApprovals.getInstance().list()) {
    if (a.status !== "pending") continue;
    const on = StudioLibrary.getInstance().get(a.projectId)?.name ?? a.projectId;
    out.push({ id: a.id, kind: "approval", goal: `${PROTECTED_ACTION_LABELS[a.action]}: ${on}`, state: "needs-approval", requestedByUser: true, at: a.requestedAt, by: seat("engineering"), panel: "software-studio" });
  }
  const prepared = EngineeringCommandCenter.getInstance().getPending();
  if (prepared) out.push({ id: prepared.id, kind: "approval", goal: prepared.objective, state: "needs-approval", requestedByUser: true, at: prepared.preparedAt, by: seat("engineering"), panel: "command" });
  return out;
}

function self(): Pick<WholeEvidence, "health" | "change"> {
  const { systemHealth, activeErrors } = ExecutiveRuntime.getInstance().get();
  const { changes, journal } = SelfChangeAwareness.getInstance().data();
  const c = changes[0];
  const told = c ? journal.find((j) => j.commits.some((h) => h && (c.hash.startsWith(h) || h.startsWith(c.hash)))) : undefined;
  return {
    health: systemHealth === "booting" ? null : { state: systemHealth, ...(activeErrors[0] ? { issue: activeErrors[0].message } : {}) },
    change: c ? { id: c.hash, title: told?.title ?? c.subject, at: Date.parse(c.date) || 0 } : null,
  };
}

/** The command center keeps no list of listeners, so it is looked at. */
function watchHeld(changed: () => void): () => void {
  const read = () => heldByTheBoard().map((w) => w.id).join("|");
  let last = read();
  const timer = setInterval(() => { const now = read(); if (now !== last) { last = now; changed(); } }, 3000);
  return () => clearInterval(timer);
}

export function connectPresenceSources(core: PresenceCore): () => void {
  const chats = MultiChatStore.getInstance();
  const proactive = ProactiveCore.getInstance();
  const stops = [
    core.connect("conversations", { read: () => ({ conversations: conversations(), activeConversationId: chats.getActiveId() }), subscribe: (changed) => chats.subscribe(changed) }),
    core.connect("tasks", { read: () => ({ work: tasks() }), subscribe: (changed) => TaskEngine.getInstance().subscribe(changed) }),
    core.connect("objectives", {
      read: () => ({ work: objectives() }),
      subscribe: (changed) => {
        const a = AgentObjectives.getInstance().subscribe(changed);
        const b = BriefingStore.getInstance().subscribe(changed);
        return () => { a(); b(); };
      },
    }),
    core.connect("approvals", {
      read: () => ({
        work: ApprovalGate.getInstance().pending().map((r) => {
          const conversationId = ownerForTask(r.taskId);
          return { id: r.id, kind: "approval" as const, goal: r.title, state: "needs-approval" as const, requestedByUser: true, at: r.requestedAt, ...(conversationId ? { conversationId, shownInChat: true } : {}) };
        }),
      }),
      subscribe: (changed) => {
        const a = ApprovalGate.getInstance().onDecision(changed);
        const b = AgentEventBus.getInstance().subscribe((e) => { if (e.type === "approval_requested") setTimeout(changed, 0); });
        return () => { a(); b(); };
      },
    }),
    core.connect("agents", {
      read: () => { const list = agents(); return { work: agentWork(list), whole: { agents: list } }; },
      subscribe: (changed) => AgentStore.getInstance().subscribe(changed),
    }),
    core.connect("projects", {
      read: () => ({ whole: { projects: ProjectStore.getInstance().list().map(project).filter((p): p is ProjectEvidence => p !== null) } }),
      subscribe: (changed) => ProjectStore.getInstance().subscribe(changed),
    }),
    core.connect("government", {
      read: () => ({ work: heldByTheBoard(), whole: { government: government() } }),
      subscribe: (changed) => {
        const stops = [AutonomyGate.getInstance().subscribe(changed), ImprovementQueue.getInstance().subscribe(changed), StudioApprovals.getInstance().subscribe(changed), watchHeld(changed)];
        return () => { for (const stop of stops) stop(); };
      },
    }),
    core.connect("self", {
      read: () => ({ whole: self() }),
      subscribe: (changed) => {
        const stops = [ExecutiveRuntime.getInstance().subscribe(changed), SelfChangeAwareness.getInstance().subscribe(changed)];
        return () => { for (const stop of stops) stop(); };
      },
    }),
    core.connect("questions", {
      read: () => {
        const settings = proactive.getSettings();
        const q = proactive.getActiveQuestion();
        return {
          questions: q ? [{ id: q.id, question: q.question, blocksExecution: q.blocksExecution, priority: q.priority, at: q.createdAt, ...(q.conversationId ? { conversationId: q.conversationId } : {}), ...(q.relatedProjectId ? { projectId: q.relatedProjectId } : {}) }] : [],
          settings: { enabled: settings.enabled, quiet: settings.notificationLevel === "quiet", muted: proactive.listMutes() },
        };
      },
      subscribe: (changed) => {
        const a = proactive.subscribeQuestions(changed);
        const b = proactive.subscribeQuestionChanges(changed);
        return () => { a(); b(); };
      },
    }),
  ];
  return () => { for (const stop of stops) stop(); };
}
