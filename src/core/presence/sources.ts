/**
 * LÉLU — what the presence core reads, from the stores that own it.
 *
 * Read-only adapters. Nothing here is copied into a second store; a slice is
 * read again when its owner says it changed.
 */

import ApprovalGate from "../agentic/ApprovalGate";
import AgentEventBus from "../agent/AgentEvents";
import AgentObjectives from "../cognition/AgentObjectives";
import MultiChatStore from "../multichat/MultiChatStore";
import { ownerForTask } from "../multichat/TurnOwnership";
import BriefingStore from "../proactive/BriefingStore";
import ProactiveCore from "../proactive/ProactiveCore";
import TaskEngine, { type TaskStatus } from "../tasks/TaskEngine";
import type { ConversationEvidence, WorkEvidence } from "./InteractionContext";
import type PresenceCore from "./PresenceCore";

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
