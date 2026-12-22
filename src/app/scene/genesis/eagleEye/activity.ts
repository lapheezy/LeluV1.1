/**
 * ==========================================================
 * EAGLE EYE — CURRENT ACTIVITY (real sources only)
 *
 * One read model over what the app already tracks:
 *   chat    MultiChatStore conversations
 *   agent   AgentStore delegations + AgentEventBus agent events
 *   job     LocalJobQueue jobs
 *   task    TaskEngine tasks, ApprovalGate pending requests and
 *           live AgentEventBus execution events
 *   error   AgentEventBus failures
 *   commit  SelfChangeAwareness (/api/self/changes, git history)
 *
 * No second pipeline: every row is read from the store that
 * already owns the fact. Bounded, coalesced and cheap to poll.
 * ==========================================================
 */

import AgentEventBus, { type AgentEvent } from "../../../../core/agent/AgentEvents";
import AgentStore from "../../../../core/agents/AgentStore";
import ApprovalGate from "../../../../core/agentic/ApprovalGate";
import SelfChangeAwareness from "../../../../core/cognition/SelfChangeAwareness";
import TaskEngine from "../../../../core/tasks/TaskEngine";
import MultiChatStore, { type ChatConversation } from "../../../../core/multichat/MultiChatStore";
import LocalJobQueue from "../../../../core/runtime/local/LocalJobQueue";

export type ActivityKind = "chat" | "agent" | "job" | "task" | "error" | "commit";
export type ActivityState = "running" | "waiting" | "done" | "failed";
export type TimeWindow = "all" | "15m" | "1h" | "24h" | "7d";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  state: ActivityState;
  label: string;
  detail?: string;
  at: number;
  source: string;
}

export interface ActivityFilter {
  kind: ActivityKind | "all";
  state: ActivityState | "all";
  time: TimeWindow;
}

export const DEFAULT_FILTER: ActivityFilter = { kind: "all", state: "all", time: "all" };

export const KIND_LABEL: Record<ActivityKind | "all", string> = {
  all: "All",
  chat: "Chat",
  agent: "Agent",
  job: "Job",
  task: "Task",
  error: "Error",
  commit: "Commit",
};

export const STATE_LABEL: Record<ActivityState | "all", string> = {
  all: "All",
  running: "Running",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
};

export const TIME_LABEL: Record<TimeWindow, string> = {
  all: "All time",
  "15m": "15 min",
  "1h": "1 hour",
  "24h": "24 hours",
  "7d": "7 days",
};

export const TIME_MS: Record<TimeWindow, number> = {
  all: Number.POSITIVE_INFINITY,
  "15m": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
};

export const KIND_COLOR: Record<ActivityKind, string> = {
  chat: "#7dd3fc",
  agent: "#c4b5fd",
  job: "#fdba74",
  task: "#5eead4",
  error: "#f87171",
  commit: "#fde68a",
};

export const KIND_GLYPH: Record<ActivityKind, string> = {
  chat: "✉",
  agent: "◈",
  job: "⚙",
  task: "▤",
  error: "✕",
  commit: "◆",
};

export const STATE_COLOR: Record<ActivityState, string> = {
  running: "#67e8f9",
  waiting: "#fbbf24",
  done: "#86efac",
  failed: "#f87171",
};

const MAX_ITEMS = 40;

function oneLine(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function taskState(status: string): ActivityState {
  switch (status) {
    case "running":
    case "started":
    case "in_progress":
      return "running";
    case "completed":
    case "complete":
    case "done":
    case "succeeded":
      return "done";
    case "failed":
    case "error":
    case "interrupted":
    case "cancelled":
      return "failed";
    default:
      // queued / pending / waiting / paused / new / planning
      return "waiting";
  }
}

function jobState(status: string): ActivityState {
  switch (status) {
    case "running":
      return "running";
    case "completed":
      return "done";
    case "failed":
    case "cancelled":
      return "failed";
    default:
      return "waiting";
  }
}

/* Event timestamps: bus events carry no time, so the read model stamps the
   first time it sees each event object. History replay is stamped now once. */
const eventAt = new WeakMap<AgentEvent, number>();

function stampEvent(event: AgentEvent, now: number): number {
  let at = eventAt.get(event);
  if (at === undefined) {
    at = now;
    eventAt.set(event, at);
  }
  return at;
}

function eventError(event: AgentEvent): string | null {
  switch (event.type) {
    case "tool_failed":
      return `${event.tool} failed${event.error ? ` — ${event.error}` : ""}`;
    case "task_failed":
      return `${event.label}${event.error ? ` — ${event.error}` : ""}`;
    case "agent_failed":
      return `${event.agent} failed${event.error ? ` — ${event.error}` : ""}`;
    case "execution_phase":
      if (event.phase === "error" || event.phase === "provider_failed") return event.label;
      return null;
    default:
      return null;
  }
}

function eventSummary(event: AgentEvent): { kind: ActivityKind; state: ActivityState; label: string } | null {
  switch (event.type) {
    case "task_started":
      return { kind: "task", state: "running", label: event.label };
    case "task_completed":
      return { kind: "task", state: "done", label: event.label };
    case "task_failed":
      return { kind: "error", state: "failed", label: event.label };
    case "agent_started":
      return { kind: "agent", state: "running", label: `${event.agent}: ${event.objective}` };
    case "agent_completed":
      return { kind: "agent", state: "done", label: `${event.agent}: ${event.objective}` };
    case "agent_failed":
      return { kind: "error", state: "failed", label: `${event.agent}: ${event.objective}` };
    case "execution_phase": {
      if (event.phase === "error" || event.phase === "provider_failed") {
        return { kind: "error", state: "failed", label: event.label };
      }
      const done = event.phase === "execution_completed" || event.phase === "validation_completed";
      return { kind: "task", state: done ? "done" : "running", label: event.label };
    }
    case "tool_started":
      return { kind: "task", state: "running", label: event.label ?? `Running ${event.tool}` };
    case "tool_failed":
      return { kind: "error", state: "failed", label: `${event.tool} failed` };
    case "tool_result":
      if (event.status === "error" || event.status === "blocked") {
        return { kind: "error", state: "failed", label: event.result ?? `${event.tool} failed` };
      }
      return null;
    case "cognition":
      if (event.stage === "approval-required" || event.stage === "question-asked") {
        return { kind: "task", state: "waiting", label: event.detail };
      }
      return null;
    default:
      return null;
  }
}

function chatItems(now: number): ActivityItem[] {
  let conversations: ChatConversation[] = [];
  try {
    conversations = MultiChatStore.getInstance().list();
  } catch {
    return [];
  }
  return conversations
    .filter((c) => c.processing || c.unread > 0 || c.messages.length > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8)
    .map((c): ActivityItem => {
      const last = c.messages[c.messages.length - 1];
      const state: ActivityState = c.processing ? "running" : c.unread > 0 ? "waiting" : "done";
      return {
        id: `chat:${c.id}`,
        kind: "chat",
        state,
        label: c.title || "Chat",
        detail: c.processing
          ? "Replying now"
          : c.unread > 0
            ? `${c.unread} unread`
            : last
              ? oneLine(last.text, 80)
              : undefined,
        at: c.updatedAt || c.createdAt || now,
        source: "MultiChatStore",
      };
    });
}

function agentItems(now: number): ActivityItem[] {
  const items: ActivityItem[] = [];
  try {
    const entries = AgentStore.getInstance().delegations().slice(0, 10);
    for (const entry of entries) {
      const task = entry.task;
      items.push({
        id: `agent:${task.id}`,
        kind: "agent",
        state: taskState(task.status),
        label: `${entry.agentName}: ${task.label}`,
        detail: task.error,
        at: task.completedAt ?? task.createdAt ?? now,
        source: "AgentStore",
      });
    }
  } catch {
    /* store unavailable: no rows */
  }
  return items;
}

function jobItems(now: number): ActivityItem[] {
  try {
    return LocalJobQueue.getInstance()
      .list()
      .slice(-12)
      .map((job): ActivityItem => ({
        id: `job:${job.id}`,
        kind: "job",
        state: jobState(job.status),
        label: job.label,
        detail: job.error ?? (job.status === "running" ? `${Math.round(job.progress * 100)}%` : job.type),
        at: job.completedAt ?? job.startedAt ?? now,
        source: "LocalJobQueue",
      }));
  } catch {
    return [];
  }
}

function taskItems(now: number): ActivityItem[] {
  const items: ActivityItem[] = [];
  try {
    for (const task of TaskEngine.getInstance().list().slice(0, 12)) {
      items.push({
        id: `task:${task.id}`,
        kind: "task",
        state: taskState(task.status),
        label: task.goal,
        detail: task.error ?? task.description,
        at: task.completedAt ?? task.updatedAt ?? task.createdAt ?? now,
        source: "TaskEngine",
      });
    }
  } catch {
    /* store unavailable */
  }
  try {
    for (const approval of ApprovalGate.getInstance().pending().slice(0, 5)) {
      items.push({
        id: `approval:${approval.id}`,
        kind: "task",
        state: "waiting",
        label: `Approval needed: ${approval.title}`,
        detail: approval.detail,
        at: approval.requestedAt ?? now,
        source: "ApprovalGate",
      });
    }
  } catch {
    /* gate unavailable */
  }
  return items;
}

function eventItems(now: number): ActivityItem[] {
  const items: ActivityItem[] = [];
  let recent: AgentEvent[] = [];
  try {
    recent = AgentEventBus.getInstance().recent(40);
  } catch {
    return [];
  }
  recent.forEach((event, index) => {
    const at = stampEvent(event, now);
    const error = eventError(event);
    if (error) {
      items.push({
        id: `event:${index}:${event.type}:${event.taskId}`,
        kind: "error",
        state: "failed",
        label: error,
        at,
        source: "AgentEventBus",
      });
      return;
    }
    const summary = eventSummary(event);
    if (!summary) return;
    items.push({
      id: `event:${index}:${event.type}:${event.taskId}`,
      kind: summary.kind,
      state: summary.state,
      label: summary.label,
      at,
      source: "AgentEventBus",
    });
  });
  return items;
}

function commitItems(now: number): ActivityItem[] {
  try {
    const data = SelfChangeAwareness.getInstance().data();
    return data.changes.slice(0, 8).map((change): ActivityItem => {
      const parsed = Date.parse(change.date);
      return {
        id: `commit:${change.hash}`,
        kind: "commit",
        state: "done",
        label: change.subject,
        detail: `${change.author} · ${change.hash.slice(0, 8)}`,
        at: Number.isFinite(parsed) ? parsed : now,
        source: "SelfChangeAwareness",
      };
    });
  } catch {
    return [];
  }
}

/** Collect every current activity item from the real stores, newest first. */
export function collectActivity(now = Date.now()): ActivityItem[] {
  const all = [
    ...chatItems(now),
    ...agentItems(now),
    ...eventItems(now),
    ...jobItems(now),
    ...taskItems(now),
    ...commitItems(now),
  ];
  // Keep one row per id (the newest), then bound.
  const byId = new Map<string, ActivityItem>();
  for (const item of all) {
    const existing = byId.get(item.id);
    if (!existing || item.at > existing.at) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => b.at - a.at).slice(0, MAX_ITEMS);
}

export function applyActivityFilter(
  items: ActivityItem[],
  filter: ActivityFilter,
  now = Date.now(),
): ActivityItem[] {
  const windowMs = TIME_MS[filter.time];
  return items.filter((item) => {
    if (filter.kind !== "all" && item.kind !== filter.kind) return false;
    if (filter.state !== "all" && item.state !== filter.state) return false;
    if (Number.isFinite(windowMs) && now - item.at > windowMs) return false;
    return true;
  });
}

/** The one line that reads out what is happening now. */
export function nowLine(items: ActivityItem[]): string {
  if (items.length === 0) return "No current activity";
  const running = items.filter((item) => item.state === "running");
  const waiting = items.filter((item) => item.state === "waiting");
  const failed = items.filter((item) => item.state === "failed");
  if (running.length > 0) {
    const first = running[0];
    return running.length > 1 ? `Running · ${first.label} (+${running.length - 1})` : `Running · ${first.label}`;
  }
  if (waiting.length > 0) return `Waiting · ${waiting[0].label}`;
  if (failed.length > 0) return `Failed · ${failed[0].label}`;
  return `Latest · ${items[0].label}`;
}

/* ------------------------------------------------------------------
 * Store: subscribes once to the real stores, coalesces rebuilds.
 * ------------------------------------------------------------------ */

let snapshot: ActivityItem[] = [];
const listeners = new Set<() => void>();
let started = false;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let lastSignature = "";

function emitIfChanged(): void {
  const next = collectActivity();
  const signature = next.map((i) => `${i.id}|${i.kind}|${i.state}|${i.at}|${i.label}`).join("\n");
  if (signature === lastSignature) return;
  lastSignature = signature;
  snapshot = next;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* a UI listener can never break the sources */
    }
  }
}

function scheduleRefresh(): void {
  if (refreshTimer !== null) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    emitIfChanged();
  }, 120);
}

function start(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  try {
    AgentEventBus.getInstance().subscribe((event) => {
      stampEvent(event, Date.now());
      scheduleRefresh();
    });
  } catch { /* bus unavailable */ }
  try {
    MultiChatStore.getInstance().subscribe(() => scheduleRefresh());
  } catch { /* store unavailable */ }
  try {
    AgentStore.getInstance().subscribe(() => scheduleRefresh());
  } catch { /* store unavailable */ }
  try {
    TaskEngine.getInstance().subscribe(() => scheduleRefresh());
  } catch { /* store unavailable */ }

  // Stores without a subscription (jobs, approvals) and git history.
  pollTimer = setInterval(() => emitIfChanged(), 1500);
  const refreshChanges = () => {
    void SelfChangeAwareness.getInstance()
      .refresh()
      .then(() => scheduleRefresh())
      .catch(() => undefined);
  };
  refreshChanges();
  setInterval(refreshChanges, 30_000);

  emitIfChanged();
  if (snapshot.length === 0) scheduleRefresh();
}

function stop(): void {
  if (!started) return;
  started = false;
  if (refreshTimer !== null) clearTimeout(refreshTimer);
  refreshTimer = null;
  if (pollTimer !== null) clearInterval(pollTimer);
  pollTimer = null;
}

export function subscribeActivity(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}

export function getActivitySnapshot(): ActivityItem[] {
  if (!started && typeof window !== "undefined") start();
  return snapshot;
}
