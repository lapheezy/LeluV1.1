/**
 * LÉLU — WIDGET DATA PROVIDERS
 *
 * Every widget reads the REAL subsystem it represents. The collectors are
 * async and guarded: a failing subsystem reports its error inside the card
 * instead of breaking the board. Tests can inject their own collector through
 * WidgetStore.setCollectorsForTests to prove the refresh loop.
 */

import type { WidgetInstance, WidgetSnapshot } from "./types";
import { WIDGET_SOURCES, sourcesIn } from "./catalog";
import { loadNews, openLivePage, type FetchLike } from "./news";
import { SUBSYSTEMS } from "./subsystems";

export interface WidgetRefreshContext {
  now: number;
  fetchImpl?: FetchLike;
  /** Someone asked for this page now, so it may take Neko's screen. A timer refresh may not. */
  front?: boolean;
  /** Load the page again instead of reading the tab that is already open. */
  reload?: boolean;
}

/** The Neko tab that belongs to one view of one widget. */
export function nekoTabKey(widgetId: string, viewId: string): string {
  return `${widgetId}:${viewId}`;
}

export type WidgetCollector = (
  widget: WidgetInstance,
  context: WidgetRefreshContext,
) => Promise<WidgetSnapshot> | WidgetSnapshot;

function snap(
  source: string,
  title: string,
  lines: string[],
  now: number,
  extra: Partial<WidgetSnapshot> = {},
): WidgetSnapshot {
  return {
    status: "live",
    title,
    lines,
    source,
    fetchedAt: now,
    ...extra,
  };
}

async function readRuntime(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: LeluRuntime } = await import("../runtime/LeluRuntime");
    const snapshot = await LeluRuntime.getInstance().getSnapshot();
    return snap("runtime", "System & Runtime", [
      `Overall: ${snapshot.health.overall} · cognition ${snapshot.health.cognition}`,
      `Memory ${snapshot.health.memory} · providers ${snapshot.health.providers} · cosmos ${snapshot.health.cosmos}`,
      `Agents ${snapshot.agentCount} · projects ${snapshot.projectCount} · open tasks ${snapshot.openTaskCount}`,
      `Memory records ${snapshot.memoryCount} · active provider ${snapshot.activeProvider ?? "none"}`,
      `World ${snapshot.worldPhase} · cycle ${snapshot.worldCycleCount} · engines ${snapshot.activeEngines}`,
    ], now, { meta: { overall: snapshot.health.overall, agentCount: snapshot.agentCount } });
  } catch (error) {
    const nav = typeof navigator !== "undefined" ? navigator : null;
    return snap("runtime", "System & Runtime", [
      `Runtime snapshot unavailable: ${error instanceof Error ? error.message : String(error)}`,
      `Browser online: ${nav ? nav.onLine : "unknown"}`,
      `Uptime: ${Math.round((typeof performance !== "undefined" ? performance.now() : 0) / 1000)}s`,
    ], now);
  }
}

async function readBrain(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: AIService } = await import("../AIService");
    const ai = AIService.getInstance() as unknown as { getStatus?: () => unknown; isReady?: () => boolean };
    const { default: LeluRuntime } = await import("../runtime/LeluRuntime");
    const runtime = await LeluRuntime.getInstance().getSnapshot();
    const status = typeof ai.getStatus === "function" ? ai.getStatus() : undefined;
    const ready = typeof ai.isReady === "function" ? ai.isReady() : undefined;
    return snap("brain", "Brain", [
      `Cognition: ${runtime.health.cognition} · memory ${runtime.health.memory}`,
      `Providers: ${runtime.providerNames.length ? runtime.providerNames.join(", ") : "none measured"}`,
      `Active provider: ${runtime.activeProvider ?? "none"}`,
      `Conversation: ${runtime.conversationTopic ?? "none"}`,
      ...(ready !== undefined ? [`AI service ready: ${ready ? "yes" : "no"}`] : []),
      ...(status ? [`AI status: ${JSON.stringify(status).slice(0, 120)}`] : []),
    ], now, { meta: { providers: runtime.providerNames.length } });
  } catch (error) {
    return snap("brain", "Brain", [`Brain state unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readAgents(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: AgentStore } = await import("../agents/AgentStore");
    const agents = AgentStore.getInstance().list();
    const active = agents.filter((agent) => agent.status === "active").length;
    const runningTasks = agents.reduce(
      (total, agent) => total + agent.tasks.filter((task) => task.status === "running").length,
      0,
    );
    const names = agents.slice(0, 4).map((agent) => `${agent.name} (${agent.status})`);
    return snap("agents", "Agents", [
      `${agents.length} agent(s) · ${active} active · ${runningTasks} task(s) running`,
      ...(names.length ? names : ["No agents stored yet."]),
    ], now, { meta: { agentCount: agents.length, runningTasks } });
  } catch (error) {
    return snap("agents", "Agents", [`Agent store unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readMemory(now: number): Promise<WidgetSnapshot> {
  try {
    const [{ MemoryOrchestrator }, { default: LeluRuntime }] = await Promise.all([
      import("../memory/MemoryProvider"),
      import("../runtime/LeluRuntime"),
    ]);
    const providers = MemoryOrchestrator.getInstance().list();
    const runtime = await LeluRuntime.getInstance().getSnapshot();
    const available = providers.filter((provider) => provider.available);
    return snap("memory", "Memory", [
      `Stored memories: ${runtime.memoryCount}${runtime.statsMeasuredAt ? "" : " (not measured yet)"}`,
      `Memory providers: ${providers.length} registered · ${available.length} available`,
      ...providers.slice(0, 4).map((provider) => `${provider.id}: ${provider.available ? "ready" : "unavailable"}`),
    ], now, { meta: { memoryCount: runtime.memoryCount, providers: providers.length } });
  } catch (error) {
    return snap("memory", "Memory", [`Memory state unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readTasks(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: TaskEngine } = await import("../tasks/TaskEngine");
    const tasks = TaskEngine.getInstance().list();
    const byStatus = (status: string) => tasks.filter((task) => task.status === status).length;
    return snap("tasks", "Tasks & Missions", [
      `${tasks.length} task(s): ${byStatus("running")} running · ${byStatus("pending") + byStatus("queued")} queued · ${byStatus("completed")} done`,
      ...tasks.slice(0, 4).map((task) => `${task.status}: ${task.goal.slice(0, 80)}`),
      ...(tasks.length === 0 ? ["No tasks in the engine yet."] : []),
    ], now, { meta: { taskCount: tasks.length, running: byStatus("running") } });
  } catch (error) {
    return snap("tasks", "Tasks & Missions", [`Task engine unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readMissions(now: number): Promise<WidgetSnapshot> {
  try {
    const [{ default: ProjectStore }, { default: WorkQueue }, { default: LeluRuntime }] = await Promise.all([
      import("../projects/ProjectStore"),
      import("../cognition/WorkQueue"),
      import("../runtime/LeluRuntime"),
    ]);
    const projects = ProjectStore.getInstance().list();
    const queue = WorkQueue.getInstance().list();
    const runtime = await LeluRuntime.getInstance().getSnapshot();
    const active = projects.filter((project) => project.status === "active");
    return snap("missions", "Missions", [
      `Active mission(s): ${active.length} of ${projects.length} project(s)`,
      ...(runtime.activeGoal ? [`Active goal: ${runtime.activeGoal.description.slice(0, 80)}`] : ["No active runtime goal."]),
      `Work queue: ${queue.filter((item) => item.status === "open").length} open of ${queue.length}`,
      ...active.slice(0, 3).map((project) => `● ${project.name} — ${project.status}`),
    ], now, { meta: { projectCount: projects.length, openQueue: queue.filter((item) => item.status === "open").length } });
  } catch (error) {
    return snap("missions", "Missions", [`Mission state unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readNotifications(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: NotificationProvider } = await import("../notifications/NotificationProvider");
    const provider = NotificationProvider.getInstance();
    const history = provider.history().slice().sort((a, b) => b.timestamp - a.timestamp);
    const unread = provider.unreadCount();
    return snap("notifications", "Notifications", [
      `${history.length} notification(s) · ${unread} unread`,
      ...history.slice(0, 4).map((record) => `● ${record.title}${record.read === false ? " (unread)" : ""}`),
      ...(history.length === 0 ? ["No notifications yet."] : []),
    ], now, { meta: { unread, total: history.length } });
  } catch (error) {
    return snap("notifications", "Notifications", [`Notification inbox unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readEarth(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: EarthCore } = await import("../earth/EarthCore");
    const core = EarthCore.getInstance() as unknown as { getState?: () => unknown; state?: unknown };
    const state = (typeof core.getState === "function" ? core.getState() : core.state) as
      | {
          active?: boolean;
          entities?: unknown[];
          layers?: Record<string, { enabled?: boolean; name?: string; source?: { status?: string } }>;
          camera?: unknown;
        }
      | undefined;
    const layers = Object.values(state?.layers ?? {});
    const enabled = layers.filter((layer) => layer.enabled);
    const live = layers.filter((layer) => layer.source?.status === "live");
    return snap("earth", "Eagle Eye · Earth Core", [
      `Earth Core: ${state?.active ? "active" : "idle"} · ${state?.entities?.length ?? 0} tracked ${state?.entities?.length === 1 ? "entity" : "entities"}`,
      `Layers: ${layers.length} registered · ${enabled.length} enabled · ${live.length} live`,
      ...layers.slice(0, 4).map((layer) => `${layer.enabled ? "●" : "○"} ${layer.name ?? "layer"} — ${layer.source?.status ?? "idle"}`),
      `Camera: ${state?.camera ? "set" : "not set"}`,
    ], now, { meta: { entities: state?.entities?.length ?? 0, liveLayers: live.length } });
  } catch (error) {
    return snap("earth", "Eagle Eye · Earth Core", [`Earth Core unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

async function readCosmos(now: number): Promise<WidgetSnapshot> {
  try {
    const { default: CosmosEntityRegistry } = await import("../cosmos/CosmosEntityRegistry");
    const registry = CosmosEntityRegistry.getInstance();
    const active = registry.getActive();
    const all = registry.getAll();
    return snap("cosmos", "Cosmos", [
      `${active.length} active entity(s) of ${all.length} in the registry`,
      ...active.slice(0, 4).map((entity) => `${entity.icon} ${entity.label}`),
      ...(all.length === 0 ? ["No Cosmos entities registered yet."] : []),
    ], now, { meta: { active: active.length, total: all.length } });
  } catch (error) {
    return snap("cosmos", "Cosmos", [`Cosmos registry unavailable: ${error instanceof Error ? error.message : String(error)}`], now);
  }
}

function readClock(now: number, world = false): WidgetSnapshot {
  const date = new Date(now);
  if (world) {
    const zones = ["UTC", "America/New_York", "Europe/London", "Asia/Tokyo"];
    return snap("clock-world", "World clocks", zones.map((zone) => {
      try {
        return `${zone}: ${date.toLocaleTimeString(undefined, { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
      } catch {
        return `${zone}: ${date.toISOString().slice(11, 19)}`;
      }
    }), now, { meta: { iso: date.toISOString() } });
  }
  return snap("clock", "Calendar & Time", [
    date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    date.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }),
    `Timezone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    `ISO: ${date.toISOString()}`,
  ], now, { meta: { iso: date.toISOString() } });
}

async function readBrowser(widget: WidgetInstance, context: WidgetRefreshContext): Promise<WidgetSnapshot> {
  const view = widget.views.find((item) => item.id === widget.activeViewId) ?? widget.views[0];
  const url = view?.url ?? "";
  if (!url) {
    return snap("browser", view?.label ?? "Browser", ["No address in this tab yet. Add one with + tab or the address bar."], context.now);
  }
  const engine = view.engine ?? "neko";
  if (engine === "frame") {
    return snap("web frame", view.label, [`Framed page: ${url}`], context.now, {
      livePage: { url, title: view.label, ok: true, detail: "shown directly by this device" },
      meta: { url, via: "frame", nekoOk: false },
    });
  }
  const live = await openLivePage(url, {
    fetchImpl: context.fetchImpl,
    neko: engine === "neko",
    tab: nekoTabKey(widget.id, view.id),
    front: context.front === true,
    reload: context.reload === true,
  });
  const words = (live.text ?? "").split(/\n+|(?<=[.!?])\s+/).map((line) => line.trim()).filter((line) => line.length > 30);
  return snap(live.via === "neko" ? "neko" : "browser tools", live.title || url, [
    ...(live.detail && !live.ok ? [live.detail] : []),
    ...words.slice(0, live.via === "neko" ? 3 : 40),
  ], context.now, {
    status: live.ok ? "live" : "error",
    livePage: { url: live.url, title: live.title, ok: live.ok, detail: live.detail },
    error: live.ok ? undefined : live.detail,
    meta: { url, via: live.via, nekoOk: live.via === "neko" },
  });
}

async function readNewsWidget(widget: WidgetInstance, context: WidgetRefreshContext): Promise<WidgetSnapshot> {
  const view = widget.views.find((item) => item.id === widget.activeViewId) ?? widget.views[0];
  return loadNews({
    fetchImpl: context.fetchImpl,
    pageUrl: view?.url,
    now: context.now,
    neko: view?.engine !== "reader",
    tab: view ? nekoTabKey(widget.id, view.id) : undefined,
    front: context.front === true,
    reload: context.reload === true,
  });
}

/** One subsystem by name, or null when nothing carries that name. */
async function readSource(source: string, widget: WidgetInstance, context: WidgetRefreshContext): Promise<WidgetSnapshot | null> {
  switch (source) {
    case "brain": return readBrain(context.now);
    case "agents": return readAgents(context.now);
    case "memory": return readMemory(context.now);
    case "tasks": return readTasks(context.now);
    case "missions": return readMissions(context.now);
    case "runtime":
    case "system": return readRuntime(context.now);
    case "notifications": return readNotifications(context.now);
    case "earth":
    case "eagle-eye": return readEarth(context.now);
    case "cosmos": return readCosmos(context.now);
    case "clock":
    case "calendar": return readClock(context.now, false);
    case "clock-world": return readClock(context.now, true);
    case "news": return readNewsWidget(widget, context);
    case "browser":
    case "neko": return readBrowser(widget, context);
    case "note": {
      const text = typeof widget.settings.content === "string" ? widget.settings.content : "";
      return snap("note", widget.title, text ? text.split("\n").map((line) => line.trim()).filter(Boolean) : ["Nothing written yet. Edit this card, or ask LÉLU to write here."], context.now);
    }
  }
  if (!Object.hasOwn(SUBSYSTEMS, source)) return null;
  const reading = await SUBSYSTEMS[source].read();
  return snap(source, reading.title, reading.lines, context.now, { meta: reading.meta });
}

/** The live collector a widget uses when no test override is registered. */
export async function collectWidgetData(
  widget: WidgetInstance,
  context: WidgetRefreshContext,
): Promise<WidgetSnapshot> {
  const view = widget.views.find((item) => item.id === widget.activeViewId) ?? widget.views[0];
  if (view?.kind === "news") return readNewsWidget(widget, context);
  if (view?.kind === "browser") return readBrowser(widget, context);
  const wanted = sourcesIn(view?.source ?? widget.source);
  const readings = await Promise.all(wanted.map(async (source) => ({ source, reading: await readSource(source, widget, context) })));
  const unknown = readings.filter((item) => !item.reading).map((item) => item.source);
  if (unknown.length || readings.length === 0) {
    const message = `No source named ${unknown.map((name) => `"${name}"`).join(", ") || "here"}. Use an address, or one of: ${WIDGET_SOURCES.join(", ")}.`;
    return snap("unknown", widget.title, [message], context.now, { status: "error", error: message });
  }
  if (readings.length === 1) return readings[0].reading!;
  // Several sources joined in one card.
  return snap(wanted.join(" + "), widget.title, readings.flatMap(({ reading }) => [`— ${reading!.title} —`, ...reading!.lines.slice(0, 4)]), context.now, { meta: { sources: wanted.length } });
}

export { loadNews, openLivePage };
