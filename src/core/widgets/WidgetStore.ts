/**
 * LÉLU — WIDGET STORE (the one registry + live refresh loop)
 *
 * One store owns the widget board: the registry of built-in definitions,
 * the live widget instances, persistence through the app's existing KvStore,
 * all edit operations (add/remove/move/resize/edit/reorder/transform),
 * multi-browsing views, and the scheduler that updates widgets themselves.
 *
 * The same store is written by Heru's hand (the board UI) and by LÉLU through
 * her existing agent tools (WidgetActions / InterfaceTools). A change from
 * either side is live on the next render, with no page reload.
 */

import KvStore from "../storage/KvStore";
import { BUILTIN_WIDGETS, definitionFor } from "./catalog";
import {
  WIDGET_STORAGE_KEY,
  WIDGET_STATE_VERSION,
  addView,
  addWidget,
  backView,
  bringToFront,
  editView,
  editWidget,
  layoutWidgets,
  moveWidget,
  readWidgetState,
  removeView,
  removeWidget,
  reorderWidget,
  resizeWidget,
  seedWidgets,
  setSnapshot,
  switchView,
  transformWidget,
  type AddViewInput,
  type CreateWidgetOptions,
  type WidgetEditPatch,
} from "./model";
import { collectWidgetData, type WidgetCollector, type WidgetRefreshContext } from "./providers";
import type { FetchLike } from "./news";
import type {
  WidgetBoardState,
  WidgetDefinition,
  WidgetInstance,
  WidgetKind,
  WidgetSnapshot,
  WidgetViewport,
} from "./types";

type Listener = (state: WidgetBoardState) => void;

export interface RefreshOptions {
  now?: number;
  fetchImpl?: FetchLike;
  /** Refresh even if the timer has not elapsed. */
  force?: boolean;
}

function currentViewport(): WidgetViewport {
  if (typeof window === "undefined") return { width: 1440, height: 900 };
  return {
    width: Math.max(320, Math.round(window.visualViewport?.width ?? window.innerWidth ?? 1440)),
    height: Math.max(400, Math.round(window.visualViewport?.height ?? window.innerHeight ?? 900)),
  };
}

export default class WidgetStore {
  private static instance: WidgetStore | null = null;

  private static definitions: WidgetDefinition[] = [...BUILTIN_WIDGETS];

  private state: WidgetBoardState;
  private listeners = new Set<Listener>();
  private collectors = new Map<string, WidgetCollector>();
  private fetchImpl: FetchLike | undefined;
  private timer: ReturnType<typeof setInterval> | null = null;
  private eventUnsubscribers: Array<() => void> = [];
  private inFlight = new Map<string, Promise<WidgetSnapshot>>();
  private schedulerTicks = 0;

  private constructor() {
    this.state = this.load();
    this.persist();
  }

  static getInstance(): WidgetStore {
    if (!WidgetStore.instance) WidgetStore.instance = new WidgetStore();
    return WidgetStore.instance;
  }

  /** Tests only: drop the singleton (and stop its timers) for a clean run. */
  static resetForTests(): void {
    if (WidgetStore.instance) {
      WidgetStore.instance.stopScheduler();
      WidgetStore.instance.listeners.clear();
    }
    WidgetStore.instance = null;
  }

  /* ------------------------------ registry ------------------------------ */

  /** Register a new widget definition at runtime — no code change needed. */
  static register(definition: WidgetDefinition): void {
    const index = WidgetStore.definitions.findIndex((item) => item.kind === definition.kind);
    if (index >= 0) WidgetStore.definitions[index] = definition;
    else WidgetStore.definitions.push(definition);
  }

  static definitionsList(): WidgetDefinition[] {
    return [...WidgetStore.definitions];
  }

  static definition(kind: WidgetKind): WidgetDefinition | undefined {
    return WidgetStore.definitions.find((item) => item.kind === kind) ?? definitionFor(kind);
  }

  static resetDefinitionsForTests(): void {
    WidgetStore.definitions = [...BUILTIN_WIDGETS];
  }

  /* ------------------------------ load/save ----------------------------- */

  private load(): WidgetBoardState {
    let stored: unknown = null;
    try {
      stored = KvStore.getInstance().get<WidgetBoardState>(WIDGET_STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored) {
      return { version: WIDGET_STATE_VERSION, open: false, widgets: seedWidgets(), updatedAt: Date.now() };
    }
    return readWidgetState(stored);
  }

  private persist(): void {
    try {
      KvStore.getInstance().set(WIDGET_STORAGE_KEY, this.state);
    } catch {
      // Persistence must never take the board down.
    }
  }

  getState(): WidgetBoardState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private commit(widgets: WidgetInstance[], extra: Partial<WidgetBoardState> = {}): WidgetBoardState {
    this.state = { ...this.state, ...extra, widgets, updatedAt: Date.now() };
    this.persist();
    for (const listener of this.listeners) listener(this.state);
    return this.state;
  }

  private commitState(patch: Partial<WidgetBoardState>): WidgetBoardState {
    this.state = { ...this.state, ...patch, updatedAt: Date.now() };
    this.persist();
    for (const listener of this.listeners) listener(this.state);
    return this.state;
  }

  /* ------------------------------ board open ---------------------------- */

  openBoard(): void {
    if (!this.state.open) this.commitState({ open: true });
  }

  closeBoard(): void {
    if (this.state.open) this.commitState({ open: false });
  }

  toggleBoard(): void {
    this.commitState({ open: !this.state.open });
  }

  /* --------------------------- widget operations ------------------------ */

  add(kind: WidgetKind, options: CreateWidgetOptions = {}): WidgetInstance {
    const { widgets, widget } = addWidget(this.state.widgets, kind, options);
    const viewport = currentViewport();
    // Place the new widget where it fits, unless the caller gave a position.
    const laidOut = options.x !== undefined && options.y !== undefined
      ? widgets
      : layoutWidgets(widgets, viewport);
    this.commit(laidOut);
    return laidOut.find((item) => item.id === widget.id) ?? widget;
  }

  remove(id: string): boolean {
    const next = removeWidget(this.state.widgets, id);
    if (next.length === this.state.widgets.length) return false;
    this.commit(next);
    return true;
  }

  update(id: string, patch: WidgetEditPatch, by: "heru" | "lelu" | "system" = "heru"): boolean {
    const before = this.state.widgets.find((widget) => widget.id === id);
    if (!before) return false;
    const viewport = currentViewport();
    const next = editWidget(this.state.widgets, id, patch, by, viewport);
    this.commit(next);
    return true;
  }

  move(id: string, x: number, y: number, viewport?: WidgetViewport, by: "heru" | "lelu" | "system" = "heru"): boolean {
    if (!this.find(id)) return false;
    this.commit(moveWidget(this.state.widgets, id, x, y, viewport ?? currentViewport(), by));
    return true;
  }

  resize(id: string, width: number, height: number, viewport?: WidgetViewport, by: "heru" | "lelu" | "system" = "heru"): boolean {
    if (!this.find(id)) return false;
    this.commit(resizeWidget(this.state.widgets, id, width, height, viewport ?? currentViewport(), by));
    return true;
  }

  reorder(id: string, toIndex: number, by: "heru" | "lelu" | "system" = "heru"): boolean {
    if (!this.find(id)) return false;
    this.commit(reorderWidget(this.state.widgets, id, toIndex, by));
    return true;
  }

  raise(id: string, by: "heru" | "lelu" | "system" = "heru"): boolean {
    if (!this.find(id)) return false;
    this.commit(bringToFront(this.state.widgets, id, by));
    return true;
  }

  find(ref: string): WidgetInstance | undefined {
    return this.state.widgets.find((widget) => widget.id === ref) ?? this.state.widgets.find((widget) => widget.kind === ref);
  }

  private resolveId(ref: string): string | null {
    return this.find(ref)?.id ?? null;
  }

  /* ---------------------------- multi-browsing -------------------------- */

  addView(widgetRef: string, input: AddViewInput = {}, by: "heru" | "lelu" | "system" = "heru"): string | null {
    const id = this.resolveId(widgetRef);
    if (!id) return null;
    const { widgets, view } = addView(this.state.widgets, id, input, by);
    if (!view) return null;
    this.commit(widgets);
    void this.refresh(id, { force: true });
    return view.id;
  }

  switchView(widgetRef: string, viewRef: string, by: "heru" | "lelu" | "system" = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const before = this.state.widgets.find((widget) => widget.id === id);
    const next = switchView(this.state.widgets, id, viewRef, by);
    const after = next.find((widget) => widget.id === id);
    if (!before || !after || before.activeViewId === after.activeViewId) return false;
    this.commit(next);
    void this.refresh(id, { force: true });
    return true;
  }

  backView(widgetRef: string, by: "heru" | "lelu" | "system" = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const before = this.state.widgets.find((widget) => widget.id === id);
    const next = backView(this.state.widgets, id, by);
    const after = next.find((widget) => widget.id === id);
    if (!before || !after || before.activeViewId === after.activeViewId) return false;
    this.commit(next);
    void this.refresh(id, { force: true });
    return true;
  }

  removeView(widgetRef: string, viewId: string, by: "heru" | "lelu" | "system" = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const next = removeView(this.state.widgets, id, viewId, by);
    if (next === this.state.widgets) return false;
    this.commit(next);
    return true;
  }

  editView(
    widgetRef: string,
    viewId: string,
    patch: { label?: string; url?: string; kind?: WidgetInstance["views"][number]["kind"]; source?: string; skin?: string },
    by: "heru" | "lelu" | "system" = "heru",
  ): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    this.commit(editView(this.state.widgets, id, viewId, patch, by));
    void this.refresh(id, { force: true });
    return true;
  }

  transform(widgetRef: string, skin?: string, viewId?: string, by: "heru" | "lelu" | "system" = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    this.commit(transformWidget(this.state.widgets, id, skin, viewId, by));
    return true;
  }

  /** Present several widgets at once (create missing ones, open the board, raise them). */
  present(refs: string[], by: "heru" | "lelu" | "system" = "lelu"): string[] {
    let widgets = this.state.widgets;
    const ids: string[] = [];
    for (const ref of refs) {
      const existing = widgets.find((widget) => widget.id === ref) ?? widgets.find((widget) => widget.kind === ref);
      if (existing) {
        ids.push(existing.id);
        continue;
      }
      const definition = WidgetStore.definition(ref as WidgetKind);
      if (!definition) continue;
      const created = addWidget(widgets, definition.kind, { by });
      widgets = created.widgets;
      ids.push(created.widget.id);
    }
    for (const id of ids) widgets = bringToFront(widgets, id, by);
    widgets = layoutWidgets(widgets, currentViewport());
    this.commit(widgets, { open: true });
    return ids;
  }

  /** Tile all hand-free widgets inside the safe board area for this viewport. */
  reflow(viewport: WidgetViewport = currentViewport()): void {
    this.commit(layoutWidgets(this.state.widgets, viewport));
  }

  /* ------------------------------ live data ----------------------------- */

  /** Tests / callers can plug a collector for one kind or source. */
  setCollector(kind: string, collector: WidgetCollector | null): void {
    if (collector) this.collectors.set(kind, collector);
    else this.collectors.delete(kind);
  }

  setFetchImplementation(fetchImpl: FetchLike | null): void {
    this.fetchImpl = fetchImpl ?? undefined;
  }

  async refresh(id: string, options: RefreshOptions = {}): Promise<WidgetSnapshot | null> {
    const widget = this.state.widgets.find((item) => item.id === id);
    if (!widget) return null;
    const pending = this.inFlight.get(id);
    if (pending && !options.force) return pending;
    if (pending && options.force) {
      await pending.catch(() => undefined);
      return this.refresh(id, { ...options, force: false });
    }
    const now = options.now ?? Date.now();
    const collector =
      this.collectors.get(widget.kind) ??
      this.collectors.get(widget.source) ??
      collectWidgetData;
    const context: WidgetRefreshContext = { now, fetchImpl: options.fetchImpl ?? this.fetchImpl };
    const work = (async (): Promise<WidgetSnapshot> => {
      try {
        const snapshot = await collector(widget, context);
        const next = setSnapshot(this.state.widgets, id, snapshot, now);
        this.commit(next);
        return snapshot;
      } catch (error) {
        const failed: WidgetSnapshot = {
          status: "error",
          title: widget.title,
          lines: [`Update failed: ${error instanceof Error ? error.message : String(error)}`],
          source: widget.source,
          fetchedAt: now,
          error: error instanceof Error ? error.message : String(error),
        };
        this.commit(setSnapshot(this.state.widgets, id, failed, now));
        return failed;
      } finally {
        this.inFlight.delete(id);
      }
    })();
    this.inFlight.set(id, work);
    return work;
  }

  async refreshMany(ids?: string[], options: RefreshOptions = {}): Promise<number> {
    const targets = ids?.length ? ids : this.state.widgets.map((widget) => widget.id);
    let count = 0;
    await Promise.all(
      targets.map(async (id) => {
        if (!this.state.widgets.some((widget) => widget.id === id)) return;
        await this.refresh(id, options);
        count += 1;
      }),
    );
    return count;
  }

  async refreshKinds(kinds: WidgetKind[], options: RefreshOptions = {}): Promise<number> {
    const ids = this.state.widgets
      .filter((widget) => kinds.includes(widget.kind) || kinds.includes(widget.source as WidgetKind))
      .map((widget) => widget.id);
    return this.refreshMany(ids, options);
  }

  /**
   * One scheduler beat: refresh every widget whose own timer has elapsed.
   * `now` is injectable so a test can prove a widget updates itself.
   */
  async tick(now = Date.now(), options: RefreshOptions = {}): Promise<number> {
    this.schedulerTicks += 1;
    const due = this.state.widgets.filter((widget) => {
      if (options.force) return true;
      if (widget.lastRefreshedAt === 0) return true;
      return now - widget.lastRefreshedAt >= widget.settings.refreshMs;
    });
    let count = 0;
    await Promise.all(
      due.map(async (widget) => {
        await this.refresh(widget.id, { ...options, now, force: true });
        count += 1;
      }),
    );
    return count;
  }

  schedulerTickCount(): number {
    return this.schedulerTicks;
  }

  /** Start the self-update loop: a timer plus real data-change events. */
  startScheduler(intervalMs = 1000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, Math.max(250, intervalMs));
    // Data changes in the existing subsystems update their widgets at once.
    void import("../notifications/NotificationProvider").then(({ default: NotificationProvider }) => {
      if (this.timer === null) return;
      const unsubscribe = NotificationProvider.getInstance().subscribeHistory(() => {
        void this.refreshKinds(["notifications"]);
      });
      this.eventUnsubscribers.push(unsubscribe);
    }).catch(() => undefined);
    void import("../agent/AgentEvents").then(({ default: AgentEventBus }) => {
      if (this.timer === null) return;
      const unsubscribe = AgentEventBus.getInstance().subscribe((event) => {
        if (event.type === "tool_result" || event.type === "tool_started" || event.type === "tool_progress") {
          void this.refreshKinds(["brain", "agents", "tasks", "missions", "system"]);
        }
      });
      this.eventUnsubscribers.push(unsubscribe);
    }).catch(() => undefined);
  }

  stopScheduler(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const unsubscribe of this.eventUnsubscribers.splice(0)) {
      try {
        unsubscribe();
      } catch {
        // ignore teardown errors
      }
    }
  }

  /* ------------------------------- tests -------------------------------- */

  clear(): void {
    this.commit([]);
  }
}
