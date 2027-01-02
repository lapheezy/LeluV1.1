/**
 * LÉLU — WIDGET STORE (the one registry + live refresh loop)
 *
 * One store owns the widget board: the registry of built-in definitions,
 * the live widget instances, persistence through the app's existing KvStore,
 * all edit operations (add/remove/move/resize/edit/reorder/transform),
 * multi-browsing views, and the scheduler that updates widgets themselves.
 *
 * Where a card stands (place, size, depth, folded) is kept by the one workspace
 * manager the windows use, ModuleLayoutStore, in its "widgets" workspace. This
 * store keeps what a card IS: its kind, tabs, sources, look and live data.
 *
 * The same store is written by Heru's hand (the board UI) and by LÉLU through
 * her existing agent tools (WidgetActions / InterfaceTools). A change from
 * either side is live on the next render, with no page reload.
 */

import KvStore from "../storage/KvStore";
import ModuleLayoutStore from "../../app/scene/genesis/layout/ModuleLayoutStore";
import { BOARD_WORKSPACE } from "../../app/scene/genesis/layout/moduleLayout";
import { addressToUrl, definitionFor, isBuiltinKind, registerDefinition, registeredDefinitions, resetDefinitions, sourcesIn } from "./catalog";
import {
  PHONE_WIDTH,
  WIDGET_STORAGE_KEY,
  WIDGET_STATE_VERSION,
  addView,
  addWidget,
  backView,
  boardInsets,
  bringToFront,
  dropOnPhone,
  editView,
  editWidget,
  isPhone,
  layoutWidgets,
  minimizeWidgets,
  moveWidget,
  navigateView,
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
  type BoardInsets,
  type CreateWidgetOptions,
  type WidgetEditPatch,
} from "./model";
import { collectWidgetData, nekoTabKey, type WidgetCollector, type WidgetRefreshContext } from "./providers";
import type { FetchLike } from "./news";
import { watchers } from "./subsystems";
import type {
  BrowserEngine,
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
  /** Bring a browser view's tab to Neko's screen. */
  front?: boolean;
  /** Load the page again. */
  reload?: boolean;
}

type Actor = "heru" | "lelu" | "system";

const DEFINITIONS_KEY = "widgets.definitions.v1";
/** Pages are fetched from real sites; no setting makes a card ask more often than this. */
const PAGE_REFRESH_FLOOR_MS = 15_000;

/** Everything a card reads now, so a change in any of it reaches the card. */
function sourcesOf(widget: WidgetInstance): string[] {
  const view = widget.views.find((item) => item.id === widget.activeViewId);
  return [...new Set([widget.kind, ...sourcesIn(widget.source), ...sourcesIn(view?.source ?? "")])];
}

function isPageView(widget: WidgetInstance): boolean {
  const view = widget.views.find((item) => item.id === widget.activeViewId);
  return view?.kind === "browser" || view?.kind === "news";
}

/** The name a card goes by in the workspace manager. */
const surfaceId = (widgetId: string): string => `widget:${widgetId}`;

function currentViewport(): WidgetViewport {
  if (typeof window === "undefined") return { width: 1440, height: 900 };
  // On a phone the keyboard shrinks the visual viewport; cards must not jump because Heru is typing.
  if (window.innerWidth < PHONE_WIDTH) return { width: Math.max(320, window.innerWidth), height: Math.max(400, window.innerHeight) };
  return {
    width: Math.max(320, Math.round(window.visualViewport?.width ?? window.innerWidth ?? 1440)),
    height: Math.max(400, Math.round(window.visualViewport?.height ?? window.innerHeight ?? 900)),
  };
}

export default class WidgetStore {
  private static instance: WidgetStore | null = null;

  private state: WidgetBoardState;
  private listeners = new Set<Listener>();
  private collectors = new Map<string, WidgetCollector>();
  private fetchImpl: FetchLike | undefined;
  private timer: ReturnType<typeof setInterval> | null = null;
  private eventUnsubscribers: Array<() => void> = [];
  private watched = new Set<string>();
  private changedSources = new Set<string>();
  private changeTimer: ReturnType<typeof setTimeout> | null = null;
  private clearFrom: number | null = null;
  /** The card under Heru's finger. It floats until he lets go, and nothing is saved on the way. */
  private held: string | null = null;
  /** What each view last showed, so going back to a tab shows it at once. */
  private viewSnapshots = new Map<string, WidgetSnapshot>();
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

  /** Register a new widget definition at runtime; it is kept across reloads. */
  static register(definition: WidgetDefinition): void {
    registerDefinition(definition);
    try {
      KvStore.getInstance().set(DEFINITIONS_KEY, registeredDefinitions().filter((item) => !isBuiltinKind(item.kind)));
    } catch {
      // It still works in this session.
    }
  }

  static definitionsList(): WidgetDefinition[] {
    return registeredDefinitions();
  }

  static definition(kind: WidgetKind): WidgetDefinition | undefined {
    return definitionFor(kind);
  }

  static resetDefinitionsForTests(): void {
    resetDefinitions();
  }

  /* ------------------------------ load/save ----------------------------- */

  private load(): WidgetBoardState {
    let stored: unknown = null;
    try {
      // Her own kinds first: a saved card of a kind nobody knows would be dropped.
      for (const definition of KvStore.getInstance().get<WidgetDefinition[]>(DEFINITIONS_KEY) ?? []) {
        if (typeof definition?.kind === "string" && Array.isArray(definition.views) && !isBuiltinKind(definition.kind)) registerDefinition(definition);
      }
      stored = KvStore.getInstance().get<WidgetBoardState>(WIDGET_STORAGE_KEY);
    } catch {
      stored = null;
    }
    if (!stored) {
      return { version: WIDGET_STATE_VERSION, open: false, widgets: seedWidgets(), updatedAt: Date.now() };
    }
    const state = readWidgetState(stored);
    const places = new Map(ModuleLayoutStore.getInstance().entries(BOARD_WORKSPACE).map((entry) => [entry.moduleId, entry]));
    return {
      ...state,
      widgets: state.widgets.map((widget) => {
        const place = places.get(surfaceId(widget.id));
        return place ? { ...widget, ...place.rect, z: place.zIndex, manual: place.manual, minimized: place.minimized } : widget;
      }),
    };
  }

  private persist(): void {
    if (this.held) return;
    try {
      // Live data is read again after a reload, never shown stale as if it were current.
      KvStore.getInstance().set(WIDGET_STORAGE_KEY, {
        ...this.state,
        widgets: this.state.widgets.map(({ x: _x, y: _y, width: _width, height: _height, z: _z, manual: _manual, minimized: _minimized, ...card }) => ({ ...card, snapshot: null, lastRefreshedAt: 0 })),
      });
      ModuleLayoutStore.getInstance().setBoardEntries(this.state.widgets.map((widget) => ({
        moduleId: surfaceId(widget.id),
        rect: { x: widget.x, y: widget.y, width: widget.width, height: widget.height },
        zIndex: widget.z,
        manual: widget.manual === true,
        pinned: false,
        minimized: widget.minimized === true,
        workspace: BOARD_WORKSPACE,
      })));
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

  private publish(): void {
    for (const listener of [...this.listeners]) listener(this.state);
  }

  private commit(widgets: WidgetInstance[], extra: Partial<WidgetBoardState> = {}): WidgetBoardState {
    this.state = { ...this.state, ...extra, widgets, updatedAt: Date.now() };
    this.persist();
    this.publish();
    return this.state;
  }

  private commitState(patch: Partial<WidgetBoardState>): WidgetBoardState {
    return this.commit(this.state.widgets, patch);
  }

  /** Live data arrives every second: it is shown, not saved. */
  private showSnapshot(id: string, snapshot: WidgetSnapshot, now: number): void {
    this.state = { ...this.state, widgets: setSnapshot(this.state.widgets, id, snapshot, now) };
    this.publish();
  }

  /** A card whose view changed shows what that view last had, or nothing; never the other page. */
  private withOwnSnapshot(widgets: WidgetInstance[], id: string): WidgetInstance[] {
    return widgets.map((widget) => {
      if (widget.id !== id) return widget;
      const before = this.find(id);
      const view = widget.views.find((item) => item.id === widget.activeViewId);
      const old = before?.views.find((item) => item.id === widget.activeViewId);
      const samePage = Boolean(old) && old?.url === view?.url && old?.source === view?.source && old?.engine === view?.engine;
      if (before?.activeViewId === widget.activeViewId && samePage) return widget;
      return { ...widget, snapshot: samePage ? this.viewSnapshots.get(widget.activeViewId) ?? null : null };
    });
  }

  private insets(viewport: WidgetViewport): BoardInsets {
    return boardInsets(viewport, this.clearFrom);
  }

  /** The measured top of the chat bar. Widgets end above it wherever it sits. */
  setClearFrom(top: number | null): void {
    const next = top === null ? null : Math.round(top);
    if (next === this.clearFrom) return;
    this.clearFrom = next;
    if (this.state.open) this.reflow();
  }

  boardArea(viewport: WidgetViewport = currentViewport()): BoardInsets {
    return this.insets(viewport);
  }

  /** Every card in its place on this screen. */
  private laidOut(widgets: WidgetInstance[], viewport: WidgetViewport = currentViewport()): WidgetInstance[] {
    return layoutWidgets(widgets, viewport, this.insets(viewport), this.held);
  }

  /** On a phone a card that was moved or sized takes a place in the stack, unless it is still under the finger. */
  private placed(widgets: WidgetInstance[], id: string, screen: WidgetViewport, by: Actor, change: { moved?: boolean; sized?: boolean }): WidgetInstance[] {
    if (!isPhone(screen) || this.held === id) return widgets;
    const sized = change.sized ? widgets.map((widget) => (widget.id === id ? { ...widget, phoneHeight: widget.height } : widget)) : widgets;
    const ordered = change.moved ? dropOnPhone(sized, id, by) : sized.map((widget) => (widget.id === id ? { ...widget, manual: false } : widget));
    return this.laidOut(ordered, screen);
  }

  /** A finger or the mouse has taken hold of a card. */
  hold(id: string): void {
    this.held = id;
  }

  /** It let go: the card takes its place and the board is saved. */
  letGo(change: { moved?: boolean; sized?: boolean }, by: Actor = "heru"): void {
    const id = this.held;
    this.held = null;
    if (!id || !this.find(id)) return;
    this.commit(change.moved || change.sized ? this.placed(this.state.widgets, id, currentViewport(), by, change) : this.state.widgets);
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
      : layoutWidgets(widgets, viewport, this.insets(viewport));
    this.commit(laidOut, { focusedId: null });
    return laidOut.find((item) => item.id === widget.id) ?? widget;
  }

  remove(id: string): boolean {
    const gone = this.state.widgets.find((widget) => widget.id === id);
    if (!gone) return false;
    const viewport = currentViewport();
    this.commit(layoutWidgets(removeWidget(this.state.widgets, id), viewport, this.insets(viewport)), this.state.focusedId === id ? { focusedId: null } : {});
    this.closeTabs(id, gone.views.map((view) => view.id));
    return true;
  }

  update(id: string, patch: WidgetEditPatch, by: Actor = "heru"): boolean {
    const before = this.state.widgets.find((widget) => widget.id === id);
    if (!before) return false;
    const viewport = currentViewport();
    const next = editWidget(this.state.widgets, id, patch, by, viewport, this.insets(viewport));
    const placed = this.placed(next, id, viewport, by, { moved: patch.x !== undefined || patch.y !== undefined, sized: patch.height !== undefined });
    this.commit(this.withOwnSnapshot(placed, id));
    return true;
  }

  move(id: string, x: number, y: number, viewport?: WidgetViewport, by: Actor = "heru"): boolean {
    if (!this.find(id)) return false;
    const screen = viewport ?? currentViewport();
    this.commit(this.placed(moveWidget(this.state.widgets, id, x, y, screen, by, this.insets(screen)), id, screen, by, { moved: true }));
    return true;
  }

  resize(id: string, width: number, height: number, viewport?: WidgetViewport, by: Actor = "heru"): boolean {
    if (!this.find(id)) return false;
    const screen = viewport ?? currentViewport();
    this.commit(this.placed(resizeWidget(this.state.widgets, id, width, height, screen, by, this.insets(screen)), id, screen, by, { sized: true }));
    return true;
  }

  reorder(id: string, toIndex: number, by: Actor = "heru"): boolean {
    if (!this.find(id)) return false;
    // Taking a place in the order means taking a place in the grid.
    const reordered = reorderWidget(this.state.widgets, id, toIndex, by).map((widget) => (widget.id === id ? { ...widget, manual: false } : widget));
    const viewport = currentViewport();
    this.commit(layoutWidgets(reordered, viewport, this.insets(viewport)));
    return true;
  }

  /** Bring a card above the others. Touching a card is not changing it, so who last changed it stays. */
  raise(id: string, by?: Actor): boolean {
    const widget = this.find(id);
    if (!widget) return false;
    if (this.state.widgets.every((other) => other.id === widget.id || other.z < widget.z)) return true;
    this.commit(bringToFront(this.state.widgets, widget.id, by ?? widget.updatedBy));
    return true;
  }

  /** Show one widget large, or give the board back with null. */
  focus(ref: string | null): boolean {
    const id = ref === null ? null : this.resolveId(ref);
    if (ref !== null && !id) return false;
    if (id) this.minimize(id, false);
    this.commitState({ focusedId: id, ...(id ? { open: true } : {}) });
    return true;
  }

  /** Fold a card to its title bar, or open it again. No name means every card. */
  minimize(ref: string | null, minimized: boolean, by: Actor = "heru"): string[] {
    const id = ref === null ? null : this.resolveId(ref);
    const ids = this.state.widgets
      .filter((widget) => (ref === null || widget.id === id) && Boolean(widget.minimized) !== minimized)
      .map((widget) => widget.id);
    if (ids.length === 0) return ids;
    const viewport = currentViewport();
    const next = minimizeWidgets(this.state.widgets, ids, minimized, by);
    const hidden = minimized && ids.includes(this.state.focusedId ?? "");
    this.commit(layoutWidgets(next, viewport, this.insets(viewport)), hidden ? { focusedId: null } : {});
    if (!minimized) for (const opened of ids) void this.refresh(opened, {});
    return ids;
  }

  /** Put every widget back in the grid, hand-placed ones too. */
  arrange(by: Actor = "heru"): void {
    const viewport = currentViewport();
    const free = this.state.widgets.map((widget) => (widget.manual || widget.phoneHeight ? { ...widget, manual: false, phoneHeight: undefined, updatedBy: by, updatedAt: Date.now() } : widget));
    this.commit(layoutWidgets(free, viewport, this.insets(viewport)), { focusedId: null });
  }

  find(ref: string): WidgetInstance | undefined {
    return this.state.widgets.find((widget) => widget.id === ref) ?? this.state.widgets.find((widget) => widget.kind === ref);
  }

  private resolveId(ref: string): string | null {
    return this.find(ref)?.id ?? null;
  }

  /* ---------------------------- multi-browsing -------------------------- */

  addView(widgetRef: string, input: AddViewInput = {}, by: Actor = "heru"): string | null {
    const id = this.resolveId(widgetRef);
    if (!id) return null;
    const { widgets, view } = addView(this.state.widgets, id, input, by);
    if (!view) return null;
    this.commit(this.withOwnSnapshot(widgets, id));
    void this.refresh(id, { force: true, front: true });
    return view.id;
  }

  switchView(widgetRef: string, viewRef: string, by: Actor = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const before = this.state.widgets.find((widget) => widget.id === id);
    const next = switchView(this.state.widgets, id, viewRef, by);
    const after = next.find((widget) => widget.id === id);
    if (!before || !after || before.activeViewId === after.activeViewId) return false;
    this.commit(this.withOwnSnapshot(next, id));
    void this.refresh(id, { force: true, front: true });
    return true;
  }

  backView(widgetRef: string, by: Actor = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const before = this.state.widgets.find((widget) => widget.id === id);
    const next = backView(this.state.widgets, id, by);
    const after = next.find((widget) => widget.id === id);
    if (!before || !after || before === after) return false;
    this.commit(this.withOwnSnapshot(next, id));
    void this.refresh(id, { force: true, front: true });
    return true;
  }

  /** Open an address in a tab (the active one unless named). Back returns to the page before it. */
  navigate(widgetRef: string, address: string, by: Actor = "heru", viewId?: string): string | null {
    const widget = this.find(widgetRef);
    const url = addressToUrl(address);
    if (!widget || !url) return null;
    this.commit(this.withOwnSnapshot(navigateView(this.state.widgets, widget.id, viewId ?? widget.activeViewId, url, by), widget.id));
    void this.refresh(widget.id, { force: true, front: true });
    return url;
  }

  /** Show the active page in another of the existing browsers. */
  setEngine(widgetRef: string, engine: BrowserEngine, by: Actor = "heru"): boolean {
    const widget = this.find(widgetRef);
    if (!widget || !isPageView(widget)) return false;
    return this.editView(widget.id, widget.activeViewId, { engine }, by);
  }

  /** Move one tab out into a window of its own. Returns the new widget. */
  popOut(widgetRef: string, viewRef?: string, by: Actor = "heru"): WidgetInstance | null {
    const widget = this.find(widgetRef);
    const view = widget?.views.find((item) => item.id === (viewRef ?? widget.activeViewId) || item.label === viewRef);
    if (!widget || !view) return null;
    const made = this.add(view.kind === "browser" ? "browser" : widget.kind, {
      title: view.label,
      skin: view.kind === "browser" ? "browser" : widget.skin,
      source: view.source,
      views: [{ label: view.label, kind: view.kind, url: view.url, source: view.source, skin: view.skin, engine: view.engine }],
      by,
    });
    if (widget.views.length > 1) this.removeView(widget.id, view.id, by);
    void this.refresh(made.id, { force: true, front: true });
    return this.find(made.id) ?? made;
  }

  /** Neko closes the tabs of a view that is gone. Nothing waits for it, and Neko being away is fine. */
  private closeTabs(widgetId: string, viewIds: string[]): void {
    for (const viewId of viewIds) this.viewSnapshots.delete(viewId);
    if (typeof window === "undefined") return;
    for (const viewId of viewIds) {
      void (this.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init)))("/api/neko/navigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tab: nekoTabKey(widgetId, viewId), close: true }),
      }).catch(() => undefined);
    }
  }

  removeView(widgetRef: string, viewId: string, by: Actor = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    const before = this.find(id);
    const next = removeView(this.state.widgets, id, viewId, by);
    const after = next.find((widget) => widget.id === id);
    if (!before || !after || after.views.length === before.views.length) return false;
    const switched = after.activeViewId !== before.activeViewId;
    this.commit(this.withOwnSnapshot(next, id));
    this.closeTabs(id, [viewId]);
    if (switched) void this.refresh(id, { force: true, front: true });
    return true;
  }

  editView(
    widgetRef: string,
    viewId: string,
    patch: { label?: string; url?: string; kind?: WidgetInstance["views"][number]["kind"]; source?: string; skin?: string; engine?: BrowserEngine },
    by: Actor = "heru",
  ): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    this.commit(this.withOwnSnapshot(editView(this.state.widgets, id, viewId, patch, by), id));
    void this.refresh(id, { force: true, front: true });
    return true;
  }

  transform(widgetRef: string, skin?: string, viewId?: string, by: Actor = "heru"): boolean {
    const id = this.resolveId(widgetRef);
    if (!id) return false;
    this.commit(transformWidget(this.state.widgets, id, skin, viewId, by));
    return true;
  }

  /** Present several widgets at once (create missing ones, open the board, raise them). */
  present(refs: string[], by: Actor = "lelu"): string[] {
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
    if (ids.length === 0) return ids;
    for (const id of ids) widgets = bringToFront(widgets, id, by);
    // What was asked for comes first; the rest keep their order behind it.
    for (const id of [...new Set(ids)].reverse()) widgets = reorderWidget(widgets, id, 0, by);
    // New information gets the room: what was there before folds to its title bar, one tap from open.
    const before = widgets.filter((widget) => !ids.includes(widget.id)).map((widget) => widget.id);
    // Folding is not editing: who last changed those cards stays as it was.
    const changedBy = new Map(widgets.map((widget) => [widget.id, widget.updatedBy]));
    widgets = minimizeWidgets(minimizeWidgets(widgets, ids, false, by), before, true, by)
      .map((widget) => (before.includes(widget.id) ? { ...widget, updatedBy: changedBy.get(widget.id) ?? widget.updatedBy } : widget));
    const viewport = currentViewport();
    this.commit(layoutWidgets(widgets, viewport, this.insets(viewport)), { open: true, focusedId: null });
    for (const id of ids) void this.refresh(id, {});
    return ids;
  }

  /** Tile all hand-free widgets inside the safe board area for this viewport. */
  reflow(viewport: WidgetViewport = currentViewport()): void {
    this.commit(this.laidOut(this.state.widgets, viewport));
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
    // Somebody asked to see this page now, so its card opens.
    if (options.front) this.minimize(id, false, this.find(id)?.updatedBy);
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
    const context: WidgetRefreshContext = { now, fetchImpl: options.fetchImpl ?? this.fetchImpl, front: options.front, reload: options.reload };
    this.watch(widget);
    // The card may have moved on to another tab, or be gone, while this page was loading.
    const view = widget.views.find((item) => item.id === widget.activeViewId);
    const deliver = (snapshot: WidgetSnapshot): void => {
      const current = this.find(id);
      const shown = current?.views.find((item) => item.id === current.activeViewId);
      if (!current || current.id !== id || shown?.id !== view?.id || shown?.url !== view?.url || shown?.source !== view?.source || shown?.engine !== view?.engine) return;
      this.viewSnapshots.set(widget.activeViewId, snapshot);
      this.showSnapshot(id, snapshot, now);
    };
    const work = (async (): Promise<WidgetSnapshot> => {
      try {
        const snapshot = await collector(widget, context);
        deliver(snapshot);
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
        deliver(failed);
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
      .filter((widget) => sourcesOf(widget).some((source) => kinds.includes(source)))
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
      // Still loading: asking again would only queue a second read behind the first.
      if (this.inFlight.has(widget.id)) return false;
      // A folded page is not on screen; it loads again when opened.
      if (widget.minimized && isPageView(widget)) return false;
      if (widget.lastRefreshedAt === 0) return true;
      const every = isPageView(widget) ? Math.max(PAGE_REFRESH_FLOOR_MS, widget.settings.refreshMs) : widget.settings.refreshMs;
      return now - widget.lastRefreshedAt >= every;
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

  /** Start the self-update loop: each widget's own timer, plus what its store announces. */
  startScheduler(intervalMs = 1000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      // Nobody is looking: no reads, and Neko's screen is left alone.
      if (!this.state.open || (typeof document !== "undefined" && document.hidden)) return;
      void this.tick();
    }, Math.max(250, intervalMs));
    for (const widget of this.state.widgets) this.watch(widget);
    // Her own work moves these, whichever store it lands in.
    void import("../agent/AgentEvents").then(({ default: AgentEventBus }) => {
      if (this.timer === null) return;
      this.eventUnsubscribers.push(AgentEventBus.getInstance().subscribe((event) => {
        if (event.type === "tool_result" || event.type === "tool_started") {
          for (const source of ["brain", "agents", "tasks", "missions", "memory", "runtime"]) this.sourceChanged(source);
        }
      }));
    }).catch(() => undefined);
  }

  /** Listen to the stores this card reads, once each and only while the board runs. */
  private watch(widget: WidgetInstance): void {
    if (!this.timer) return;
    const wanted = sourcesOf(widget);
    for (const [source, subscribe] of watchers()) {
      if (this.watched.has(source) || !wanted.includes(source)) continue;
      this.watched.add(source);
      void subscribe(() => this.sourceChanged(source)).then((unsubscribe) => {
        if (this.timer === null) unsubscribe();
        else this.eventUnsubscribers.push(unsubscribe);
      }).catch(() => this.watched.delete(source));
    }
  }

  /** A store announced a change. A burst of them becomes one refresh. */
  sourceChanged(source: string): void {
    this.changedSources.add(source);
    this.changeTimer ??= setTimeout(() => {
      this.changeTimer = null;
      const sources = [...this.changedSources];
      this.changedSources.clear();
      if (this.state.open) void this.refreshKinds(sources);
    }, 200);
  }

  stopScheduler(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.changeTimer) clearTimeout(this.changeTimer);
    this.changeTimer = null;
    this.watched.clear();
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
