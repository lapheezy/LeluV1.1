/**
 * ==========================================================
 * LÉLU
 * PROJECT STORE — the workspace / project system
 *
 * A project organizes real creative work: conversations, files,
 * images, sketches, renders, videos, agents, tasks, references,
 * notes, memories, outputs. Persistent and offline-first via the
 * shared KvStore. Project context is retrievable for cognition
 * (MemoryBridge) and injected into agent delegation.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import AgentEventBus from "../agent/AgentEvents";
import { isProjectVisible, type ProjectAccess, type ProjectScope } from "./ProjectSovereignty";
import { noteContinuityChange } from "../sync/ContinuitySignals";

export type ProjectItemKind =
  | "conversation"
  | "file"
  | "image"
  | "sketch"
  | "render"
  | "video"
  | "task"
  | "note"
  | "reference"
  | "memory"
  | "output"
  | "workflow";

export interface ProjectItem {
  id: string;
  /** The project that owns this item. Every newly added item records it explicitly. */
  projectId?: string;
  kind: ProjectItemKind;
  title: string;
  /** Optional content reference (data URL, note text, external link…). */
  ref?: string;
  /** Optional short text payload (note body, task label, memory excerpt). */
  text?: string;
  /** Optional attached asset ids (sketch/render/video ids). */
  assetIds?: string[];
  /**
   * Small scalar fields that make an item self-describing.
   *
   * H1.34 stores a drawing as an SVG in `ref`; the view, colourway, the pass
   * it belongs to and the revision it carries live here, so the gallery can
   * read them back without parsing the markup.
   */
  meta?: Record<string, string | number>;
  /** Structured payload for items that carry a full record (product workflow runs). */
  data?: unknown;
  createdAt: number;
  updatedAt: number;
}

/** Recurring schedule for autonomous project runs. */
export interface ProjectSchedule {
  frequency: "hourly" | "daily" | "weekly";
  /** Interval in ms derived from frequency. */
  intervalMs: number;
  lastRun?: number;
  nextRun?: number;
}

export interface ProjectCheckpoint {
  status: "active" | "paused" | "waiting_approval" | "waiting_user" | "blocked" | "completed" | "failed";
  summary: string;
  completed: string[];
  pending: string[];
  blockers: string[];
  nextAction: string | null;
  updatedAt: number;
}

export interface LeluProject {
  id: string;
  name: string;
  description: string;
  status: "active" | "paused" | "archived" | "completed";
  /** Who owns this project. Null = pre-sovereignty record, not claimed by anyone. */
  ownerId?: string | null;
  /** The conversation that created it, when it came from a chat. */
  originConversationId?: string | null;
  /** The runtime session that created it. */
  originSessionId?: string | null;
  originConversationTitle?: string | null;
  /** Defaults to user-persistent; see ProjectSovereignty. */
  scope?: ProjectScope;
  /** Agent ids assigned to this project. */
  agentIds: string[];
  items: ProjectItem[];
  /** Research topics this project tracks (used by ProjectRunner). */
  queries?: string[];
  /** Recurring schedule; present when the project runs autonomously. */
  schedule?: ProjectSchedule;
  /** The user's FULL instruction, verbatim — never truncated. */
  originalRequest?: string;
  /** One-line statement of what the project should achieve. */
  objective?: string;
  /** Surrounding context captured at creation (user/self state). */
  context?: string;
  /** Concrete, actionable tasks derived from the request. */
  actionableTasks?: string[];
  /** Priority (P0/P1/P2). */
  priority?: string;
  /** Subsystem this project targets (ui, avatar, memory, news, ...). */
  location?: string;
  /** Ordered execution plan steps. */
  executionPlan?: string[];
  /** Durable task checkpoint; survives reload and project pause/resume. */
  checkpoint?: ProjectCheckpoint;
  createdAt: number;
  updatedAt: number;
}

type ProjectListener = (projects: LeluProject[]) => void;

export const PROJECT_ITEM_LABELS: Record<ProjectItemKind, string> = {
  conversation: "Conversation",
  file: "File",
  image: "Image",
  sketch: "Sketch",
  render: "Render",
  video: "Video",
  task: "Task",
  note: "Note",
  reference: "Reference",
  memory: "Memory",
  output: "Output",
  workflow: "Workflow run",
};

export default class ProjectStore {
  private static instance: ProjectStore | null = null;

  private readonly kv = KvStore.getInstance();
  private readonly events = AgentEventBus.getInstance();
  private readonly listeners = new Set<ProjectListener>();
  /**
   * The project a navigation asked for.
   *
   * A workspace has one selected project; navigation (“open this project”)
   * and the panel are separate surfaces, so the request lives here rather
   * than in a prop the panel cannot receive. The panel adopts it when it
   * mounts or updates; nothing else changes selection. It is view state, not
   * project data, so it is deliberately not persisted.
   */
  private focusedId: string | null = null;
  /**
   * Strictly increasing timestamp source.
   *
   * `Date.now()` has millisecond resolution, so two projects created in
   * one tick compared equal and `list()` had no defined order between
   * them — “newest first” was a coin toss determined by V8's sort. Each
   * write now takes the later of the clock and the last stamp + 1, which
   * makes the order total and deterministic within a registry.
   */
  private lastStamp = 0;

  private stamp(): number {
    this.lastStamp = Math.max(Date.now(), this.lastStamp + 1);
    return this.lastStamp;
  }

  private constructor() {
    if (this.list().length === 0) {
      this.seedDefaults();
    }
  }

  /** Point the workspace at one project (navigation does this before opening). */
  public focus(id: string): void {
    if (!this.get(id)) return;
    this.focusedId = id;
    this.notify();
  }

  /** The project navigation asked for, if it still exists. */
  public focusedProject(): LeluProject | null {
    if (!this.focusedId) return null;
    return this.get(this.focusedId) ?? null;
  }

  public static getInstance(): ProjectStore {
    if (!ProjectStore.instance) {
      ProjectStore.instance = new ProjectStore();
    }
    return ProjectStore.instance;
  }

  private static readonly KEY = "projects.v1";

  public list(): LeluProject[] {
    const projects = this.kv.get<LeluProject[]>(ProjectStore.KEY) ?? [];
    // Newest first, with a total order: id breaks any legacy tie (records
    // written before timestamps were monotonic) so the list never reshuffles
    // between two identical reads.
    return projects.sort(
      (a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id),
    );
  }

  /** Merge remote records without discarding newer local work. */
  public mergeRemote(projects: LeluProject[]): void {
    const local = this.list();
    const byId = new Map(local.map((project) => [project.id, project]));
    const applied: LeluProject[] = [];
    for (const remote of projects) {
      const current = byId.get(remote.id);
      if (!current || remote.updatedAt > current.updatedAt) {
        byId.set(remote.id, remote);
        applied.push(remote);
      }
    }
    this.persist([...byId.values()], "remote", applied);
  }

  /**
   * Apply one reconciled record. `force` is used only after an explicit
   * conflict resolution; it still goes through this store's write path.
   */
  public applyRemote(project: LeluProject, options: { force?: boolean } = {}): void {
    const local = this.list();
    const current = local.find((item) => item.id === project.id);
    if (!current || options.force || project.updatedAt > current.updatedAt) {
      const next = current
        ? local.map((item) => item.id === project.id ? project : item)
        : [project, ...local];
      this.persist(next, "remote", [project]);
    }
  }

  public subscribe(listener: ProjectListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.list());
      } catch (error) {
        console.error("[Lélu ProjectStore] listener threw (contained)", error);
      }
    }
  }

  private persist(
    projects: LeluProject[],
    origin: "local" | "remote" = "local",
    applied: LeluProject[] = projects,
  ): void {
    this.kv.set(ProjectStore.KEY, projects);
    this.notify();
    noteContinuityChange(
      "projects",
      origin,
      applied.map((project) => ({ id: project.id, updatedAt: project.updatedAt, data: project })),
    );
  }

  private mutate(mutator: (projects: LeluProject[]) => LeluProject[]): void {
    this.persist(mutator(this.list()));
  }

  /**
   * Seed the two creative workspaces the product has always shipped.
   *
   * They are ordinary projects: same store, same type, same lifecycle as
   * anything created later, and nothing selects them. Their objective is
   * their real starting direction (a modular-clothing system; copper
   * wirework) rather than a placeholder, because an empty project is what
   * cognition ends up asking "what should I prioritize there?" about.
   * Seeds run only when the registry is empty, so no existing project is
   * ever replaced, renamed or duplicated by this.
   */
  private seedDefaults(): void {
    const now = this.stamp();
    const starters: LeluProject[] = [
      {
        id: crypto.randomUUID(),
        name: "Jewelry",
        description: "Copper wirework — wrapped settings, woven bands and hammered forms in one gauge family.",
        objective:
          "Copper-woven and copper-wrapped pieces: forms built by hand from wire, where the wrap is the structure and the finish is part of the design.",
        status: "active",
        agentIds: [],
        items: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: crypto.randomUUID(),
        name: "Fashion",
        description: "Modular garment system — shells, liners and zip-off parts on a shared attachment standard.",
        objective:
          "Functional, modular clothing: garments built from parts that detach, swap and layer, with one interface standard across the system.",
        status: "active",
        agentIds: [],
        items: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
    this.kv.set(ProjectStore.KEY, starters);
  }

  /* --------------------------------- CRUD --------------------------------- */

  public get(id: string): LeluProject | undefined {
    return this.list().find((project) => project.id === id);
  }

  public create(
    input: { name: string; description?: string },
    /** Where it came from. Omitted by system seeds; recorded by every chat path. */
    origin: {
      ownerId?: string | null;
      conversationId?: string | null;
      sessionId?: string | null;
      conversationTitle?: string | null;
      scope?: ProjectScope;
    } = {},
  ): LeluProject {
    const now = this.stamp();
    const project: LeluProject = {
      id: crypto.randomUUID(),
      name: input.name,
      description: input.description ?? "",
      status: "active",
      agentIds: [],
      items: [],
      ownerId: origin.ownerId ?? null,
      originConversationId: origin.conversationId ?? null,
      originSessionId: origin.sessionId ?? null,
      originConversationTitle: origin.conversationTitle ?? null,
      scope: origin.scope ?? "user-persistent",
      createdAt: now,
      updatedAt: now,
    };
    this.mutate((projects) => [...projects, project]);
    this.events.emit({
      type: "tool_result",
      taskId: String(now),
      tool: "projects",
      result: `Project "${project.name}" created`,
    });
    return project;
  }

  /**
   * Adopt a browser-owned project id into this runtime store.
   *
   * The browser owns its project list in localStorage; server-side product
   * tools still validate that a project exists before writing objects or run
   * items. Calling this with an existing id returns the stored project intact.
   */
  public ensure(id: string, input: { name?: string; description?: string } = {}): LeluProject {
    const trimmed = id.trim();
    const existing = trimmed ? this.get(trimmed) : undefined;
    if (existing) return existing;
    const now = this.stamp();
    const project: LeluProject = {
      id: trimmed || crypto.randomUUID(),
      name: input.name?.trim() || "Adopted browser project",
      description: input.description ?? "",
      status: "active",
      agentIds: [],
      items: [],
      ownerId: null,
      originConversationId: null,
      originSessionId: null,
      originConversationTitle: null,
      scope: "user-persistent",
      createdAt: now,
      updatedAt: now,
    };
    this.mutate((projects) => [...projects, project]);
    this.events.emit({
      type: "tool_result",
      taskId: String(now),
      tool: "projects",
      result: `Project "${project.name}" adopted`,
    });
    return project;
  }

  public update(id: string, patch: Partial<LeluProject>): LeluProject | undefined {
    let updated: LeluProject | undefined;
    this.mutate((projects) =>
      projects.map((project) => {
        if (project.id !== id) {
          return project;
        }
        updated = { ...project, ...patch, id: project.id, createdAt: project.createdAt, updatedAt: this.stamp() };
        return updated;
      }),
    );
    return updated;
  }

  public archive(id: string): void {
    this.update(id, { status: "archived" });
  }

  public pause(id: string): void {
    this.update(id, { status: "paused" });
  }

  public resume(id: string): void {
    this.update(id, { status: "active" });
  }

  /** Persist the current cognitive/task position without duplicating chat history. */
  public checkpoint(id: string, checkpoint: Omit<ProjectCheckpoint, "updatedAt">): LeluProject | undefined {
    return this.update(id, { checkpoint: { ...checkpoint, updatedAt: this.stamp() } });
  }

  /**
   * Remove one forgotten statement from durable project checkpoints.
   *
   * A checkpoint's summary is the turn's own request (Orchestrator), and the
   * whole checkpoint is re-injected into later prompts by CognitiveContext.
   * So a statement the user deleted from memory was still reaching the model
   * from here. This removes exactly the fields that quote the forgotten text
   * and drops a checkpoint left with nothing in it; no other project state,
   * checkpoint or memory is touched. Returns how many checkpoints changed.
   */
  public forgetText(text: string): number {
    const needle = text.replace(/\s+/g, " ").trim().toLowerCase();
    if (!needle) return 0;
    const quotes = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase().includes(needle);
    let changed = 0;
    for (const project of this.list()) {
      const checkpoint = project.checkpoint;
      if (!checkpoint) continue;
      const next: ProjectCheckpoint = {
        ...checkpoint,
        summary: quotes(checkpoint.summary) ? "" : checkpoint.summary,
        completed: checkpoint.completed.filter((entry) => !quotes(entry)),
        pending: checkpoint.pending.filter((entry) => !quotes(entry)),
        blockers: checkpoint.blockers.filter((entry) => !quotes(entry)),
        nextAction: checkpoint.nextAction && quotes(checkpoint.nextAction) ? null : checkpoint.nextAction,
      };
      const emptied =
        !next.summary.trim() &&
        next.completed.length === 0 &&
        next.pending.length === 0 &&
        next.blockers.length === 0 &&
        !next.nextAction;
      if (
        emptied === false &&
        next.summary === checkpoint.summary &&
        next.completed.length === checkpoint.completed.length &&
        next.pending.length === checkpoint.pending.length &&
        next.blockers.length === checkpoint.blockers.length &&
        next.nextAction === checkpoint.nextAction
      ) {
        continue;
      }
      this.update(project.id, { checkpoint: emptied ? undefined : next });
      changed += 1;
    }
    return changed;
  }

  /**
   * Forget one project's checkpoint — explicit review only (M22.5).
   * The project, its items and every other field stay exactly as they are:
   * a checkpoint written for a single answered turn is not project state.
   */
  public clearCheckpoint(id: string): void {
    if (!this.get(id)?.checkpoint) return;
    this.update(id, { checkpoint: undefined });
  }

  /** Case-insensitive lookup by (partial) name — "tampa news" → project. */
  public findByName(name: string): LeluProject | undefined {
    const needle = name.trim().toLowerCase();
    if (!needle) {
      return undefined;
    }
    return (
      this.list().find((project) => project.name.toLowerCase() === needle) ??
      this.list().find(
        (project) =>
          project.name.toLowerCase().includes(needle) ||
          needle.includes(project.name.toLowerCase()),
      )
    );
  }

  /** Attach or replace a recurring schedule. Next run = now + interval. */
  public setSchedule(id: string, frequency: ProjectSchedule["frequency"]): ProjectSchedule | undefined {
    const intervals: Record<ProjectSchedule["frequency"], number> = {
      hourly: 60 * 60 * 1000,
      daily: 24 * 60 * 60 * 1000,
      weekly: 7 * 24 * 60 * 60 * 1000,
    };
    const schedule: ProjectSchedule = {
      frequency,
      intervalMs: intervals[frequency],
      nextRun: Date.now() + intervals[frequency],
    };
    this.update(id, { schedule });
    return schedule;
  }

  /** Persist a completed run: output item + schedule bookkeeping. */
  public recordRun(id: string, summary: string, resultCount: number): ProjectItem | undefined {
    const project = this.get(id);
    if (!project) {
      return undefined;
    }
    const item = this.addItem(id, {
      kind: "output",
      title: `Run — ${new Date().toLocaleString()}`,
      text: summary.slice(0, 2000),
      ref: resultCount > 0 ? `${resultCount} result(s)` : undefined,
    });
    if (project.schedule) {
      this.update(id, {
        schedule: {
          ...project.schedule,
          lastRun: Date.now(),
          nextRun: Date.now() + project.schedule.intervalMs,
        },
      });
    }
    return item;
  }

  /** Projects whose schedule is due (active + nextRun <= now). */
  public dueProjects(now = Date.now()): LeluProject[] {
    return this.list().filter(
      (project) =>
        project.status === "active" &&
        project.schedule !== undefined &&
        (project.schedule.nextRun ?? 0) <= now,
    );
  }

  /** Latest persisted run output for a project, if any. */
  public latestRun(id: string): ProjectItem | undefined {
    return this.get(id)?.items.find((item) => item.kind === "output");
  }

  /** Product workflow run records owned by this project, newest first. */
  public workflowRuns(projectId: string): ProjectItem[] {
    return (this.get(projectId)?.items ?? []).filter(
      (item) => item.kind === "workflow" && item.projectId === projectId && item.meta?.source === "product-workflow",
    );
  }

  public remove(id: string): void {
    this.mutate((projects) => projects.filter((project) => project.id !== id));
  }

  /* ------------------------------ agents ------------------------------ */

  public assignAgent(projectId: string, agentId: string): void {
    const project = this.get(projectId);
    if (!project) {
      return;
    }
    const agentIds = project.agentIds.includes(agentId)
      ? project.agentIds
      : [...project.agentIds, agentId];
    this.update(projectId, { agentIds });
  }

  public unassignAgent(projectId: string, agentId: string): void {
    const project = this.get(projectId);
    if (!project) {
      return;
    }
    this.update(projectId, { agentIds: project.agentIds.filter((id) => id !== agentId) });
  }

  /* ------------------------------- items ------------------------------- */

  public addItem(
    projectId: string,
    item: Omit<ProjectItem, "id" | "createdAt" | "updatedAt">,
  ): ProjectItem | undefined {
    const project = this.get(projectId);
    if (!project) {
      return undefined;
    }
    const now = this.stamp();
    const full: ProjectItem = { ...item, projectId, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    this.update(projectId, { items: [full, ...project.items] });
    return full;
  }

  public addNote(projectId: string, title: string, text: string): ProjectItem | undefined {
    return this.addItem(projectId, { kind: "note", title, text });
  }

  public removeItem(projectId: string, itemId: string): void {
    const project = this.get(projectId);
    if (!project) {
      return;
    }
    this.update(projectId, { items: project.items.filter((item) => item.id !== itemId) });
  }

  /* ----------------------------- cognition ----------------------------- */

  /**
   * Format a project's real content into context text for cognition /
   * agent delegation. Only returns data that actually exists.
   */
  public contextFor(projectId: string, access?: ProjectAccess): string {
    const project = this.get(projectId);
    if (!project) {
      return "";
    }
    // A project's CONTENTS are stricter than its name: another user's project,
    // or a conversation-local project outside its chat, returns nothing at all.
    if (access && !isProjectVisible(project, access)) {
      return "";
    }
    const sections: string[] = [`## Project: ${project.name}`];
    if (project.objective) {
      sections.push(`Objective: ${project.objective}`);
    }
    if (project.description) {
      sections.push(project.description);
    }
    if (project.priority) {
      sections.push(`Priority: ${project.priority}`);
    }
    if (project.location) {
      sections.push(`Targets: ${project.location}`);
    }
    if (project.actionableTasks && project.actionableTasks.length > 0) {
      sections.push(`Tasks:\n${project.actionableTasks.map((task) => `- ${task}`).join("\n")}`);
    }
    if (project.executionPlan && project.executionPlan.length > 0) {
      sections.push(`Plan:\n${project.executionPlan.map((step, index) => `${index + 1}. ${step}`).join("\n")}`);
    }
    if (project.items.length > 0) {
      const lines = project.items.slice(0, 24).map((item) => {
        const label = PROJECT_ITEM_LABELS[item.kind];
        return `- ${label}: ${item.title}${item.text ? ` — ${item.text.slice(0, 140)}` : ""}`;
      });
      sections.push(`Items:\n${lines.join("\n")}`);
    }
    if (project.agentIds.length > 0) {
      sections.push(`Assigned agents: ${project.agentIds.length}`);
    }
    return sections.join("\n");
  }
}
