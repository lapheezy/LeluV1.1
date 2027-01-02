/**
 * LÉLU — WIDGET MODEL (pure)
 *
 * One rules file for widget state: create, add, remove, move, resize, edit,
 * reorder, stack and multi-view browsing (add/switch/back/close/transform).
 * No React, no storage and no network live here, so the same rules can be
 * tested in Node and used by the live board and LÉLU's agent tools.
 */

import { definitionFor, skinFor } from "./catalog";
import type {
  BrowserEngine,
  WidgetBoardState,
  WidgetInstance,
  WidgetKind,
  WidgetSettings,
  WidgetSnapshot,
  WidgetView,
  WidgetViewKind,
  WidgetViewport,
} from "./types";

export const WIDGET_STORAGE_KEY = "lelu.widgets.v1";
export const WIDGET_STATE_VERSION = 1 as const;
export const MAX_WIDGETS = 64;

let idCounter = 0;

export function newWidgetId(kind: WidgetKind = "browser"): string {
  idCounter += 1;
  return `w-${kind}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function newViewId(kind: WidgetViewKind | string = "view"): string {
  idCounter += 1;
  return `v-${kind}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export interface CreateWidgetOptions {
  id?: string;
  title?: string;
  body?: string;
  source?: string;
  settings?: Partial<WidgetSettings>;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  skin?: string;
  views?: Array<{ label?: string; kind?: WidgetViewKind; url?: string; source?: string; skin?: string; engine?: BrowserEngine }>;
  activeViewUrl?: string;
  by?: "heru" | "lelu" | "system";
  order?: number;
  z?: number;
  now?: number;
}

function makeView(base: Omit<WidgetView, "id" | "createdAt">, now: number): WidgetView {
  return { ...base, id: newViewId(base.kind), createdAt: now };
}

export function createWidget(kind: WidgetKind, options: CreateWidgetOptions = {}): WidgetInstance {
  const definition = definitionFor(kind);
  const now = options.now ?? Date.now();
  if (!definition) throw new Error(`Unknown widget kind "${kind}". Define it first.`);
  const fallback = definition;
  const title = options.title?.trim() || fallback.title;
  const body = options.body?.trim() || fallback.body;
  const source = options.source?.trim() || fallback.source;
  const refreshMs = Math.max(250, Number(options.settings?.refreshMs ?? fallback.refreshMs) || fallback.refreshMs);
  const views: WidgetView[] = (options.views?.length
    ? options.views
    : fallback.views
  ).map((item) =>
    makeView(
      {
        label: item.label?.trim() || title,
        kind: item.kind ?? "panel",
        url: item.url,
        source: item.source ?? (item.kind === "browser" || item.kind === "news" ? "browser" : source),
        skin: item.skin,
        ...(item.engine ? { engine: item.engine } : {}),
      },
      now,
    ),
  );
  if (views.length === 0) {
    views.push(makeView({ label: title, kind: "panel", source }, now));
  }
  let active = views[0];
  if (options.activeViewUrl) {
    active = views.find((v) => v.url === options.activeViewUrl) ?? views[0];
  }
  const baseOrder = options.order ?? 0;
  return {
    id: options.id ?? newWidgetId(kind),
    kind,
    title,
    body,
    source,
    settings: { ...options.settings, refreshMs, source },
    x: options.x ?? 100,
    y: options.y ?? 70,
    width: options.width ?? fallback.width,
    height: options.height ?? fallback.height,
    order: baseOrder,
    z: options.z ?? 1,
    skin: skinFor(options.skin ?? fallback.skin).id,
    manual: options.x !== undefined && options.y !== undefined,
    views,
    activeViewId: active.id,
    history: [active.id],
    snapshot: null,
    lastRefreshedAt: 0,
    createdAt: now,
    updatedAt: now,
    updatedBy: options.by ?? "heru",
  };
}

export function seedWidgets(now = Date.now()): WidgetInstance[] {
  const kinds: WidgetKind[] = ["news", "browser", "notifications", "calendar", "system", "memory"];
  return kinds.map((kind, index) => createWidget(kind, { now, order: index, z: index + 1 }));
}

export function normalizeWidget(raw: unknown): WidgetInstance | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<WidgetInstance>;
  if (typeof value.id !== "string" || typeof value.kind !== "string") return null;
  const kind = value.kind as WidgetKind;
  const definition = definitionFor(kind);
  if (!definition) return null;
  const now = Date.now();
  const views = Array.isArray(value.views) && value.views.length
    ? value.views.filter((v): v is WidgetView => Boolean(v && typeof v === "object" && typeof (v as WidgetView).id === "string"))
    : [makeView({ label: definition.title, kind: "panel", source: definition.source }, now)];
  const activeViewId = views.some((v) => v.id === value.activeViewId) ? value.activeViewId! : views[0].id;
  const refreshMs = Math.max(250, Number(value.settings?.refreshMs ?? definition.refreshMs) || definition.refreshMs);
  return {
    id: value.id,
    kind,
    title: typeof value.title === "string" && value.title.trim() ? value.title : definition.title,
    body: typeof value.body === "string" ? value.body : definition.body,
    source: typeof value.source === "string" && value.source.trim() ? value.source : definition.source,
    settings: { ...(value.settings ?? {}), refreshMs, source: value.source ?? definition.source },
    x: Number.isFinite(value.x) ? Number(value.x) : 100,
    y: Number.isFinite(value.y) ? Number(value.y) : 70,
    width: Math.max(120, Number.isFinite(value.width) ? Number(value.width) : definition.width),
    height: Math.max(72, Number.isFinite(value.height) ? Number(value.height) : definition.height),
    order: Number.isFinite(value.order) ? Number(value.order) : 0,
    z: Number.isFinite(value.z) ? Number(value.z) : 1,
    skin: skinFor(typeof value.skin === "string" ? value.skin : definition.skin).id,
    manual: value.manual === true,
    minimized: value.minimized === true,
    ...(Number.isFinite(value.phoneHeight) ? { phoneHeight: Number(value.phoneHeight) } : {}),
    views,
    activeViewId,
    history: Array.isArray(value.history) ? value.history.filter((id): id is string => typeof id === "string") : [activeViewId],
    snapshot: (value.snapshot as WidgetSnapshot | null) ?? null,
    lastRefreshedAt: Number.isFinite(value.lastRefreshedAt) ? Number(value.lastRefreshedAt) : 0,
    createdAt: Number.isFinite(value.createdAt) ? Number(value.createdAt) : now,
    updatedAt: Number.isFinite(value.updatedAt) ? Number(value.updatedAt) : now,
    updatedBy: value.updatedBy === "lelu" || value.updatedBy === "system" ? value.updatedBy : "heru",
  };
}

export function readWidgetState(raw: unknown): WidgetBoardState {
  if (!raw || typeof raw !== "object") {
    return { version: WIDGET_STATE_VERSION, open: false, widgets: [], updatedAt: 0 };
  }
  const stored = raw as Partial<WidgetBoardState>;
  const widgets = (Array.isArray(stored.widgets) ? stored.widgets : [])
    .map(normalizeWidget)
    .filter((widget): widget is WidgetInstance => Boolean(widget));
  return {
    version: WIDGET_STATE_VERSION,
    open: stored.open === true,
    widgets,
    focusedId: widgets.some((widget) => widget.id === stored.focusedId) ? stored.focusedId : null,
    updatedAt: Number.isFinite(stored.updatedAt) ? Number(stored.updatedAt) : 0,
  };
}

function touch(widget: WidgetInstance, by: "heru" | "lelu" | "system", now = Date.now()): WidgetInstance {
  return { ...widget, updatedAt: now, updatedBy: by };
}

function ordered(widgets: WidgetInstance[]): WidgetInstance[] {
  return [...widgets].sort((a, b) => a.order - b.order || a.z - b.z || a.createdAt - b.createdAt);
}

function nextOrder(widgets: WidgetInstance[]): number {
  return widgets.reduce((max, widget) => Math.max(max, widget.order), -1) + 1;
}

function nextZ(widgets: WidgetInstance[]): number {
  return widgets.reduce((max, widget) => Math.max(max, widget.z), 0) + 1;
}

/** Fold cards to their title bars, or open them. An opened card takes its place in the grid again. */
export function minimizeWidgets(
  widgets: WidgetInstance[],
  ids: readonly string[],
  minimized: boolean,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) =>
    ids.includes(widget.id) && Boolean(widget.minimized) !== minimized ? touch({ ...widget, minimized, manual: false }, by) : widget,
  );
}

export function addWidget(
  widgets: WidgetInstance[],
  kind: WidgetKind,
  options: CreateWidgetOptions = {},
): { widgets: WidgetInstance[]; widget: WidgetInstance } {
  if (widgets.length >= MAX_WIDGETS) {
    throw new Error(`The widget board already holds ${MAX_WIDGETS} widgets. Remove one first.`);
  }
  const now = options.now ?? Date.now();
  const widget = createWidget(kind, {
    ...options,
    now,
    order: options.order ?? nextOrder(widgets),
    z: options.z ?? nextZ(widgets),
  });
  return { widgets: [...widgets, widget], widget };
}

export function removeWidget(widgets: WidgetInstance[], id: string): WidgetInstance[] {
  return widgets.filter((widget) => widget.id !== id);
}

export function findWidget(widgets: WidgetInstance[], ref: string): WidgetInstance | undefined {
  return widgets.find((widget) => widget.id === ref) ?? widgets.find((widget) => widget.kind === ref);
}

export function moveWidget(
  widgets: WidgetInstance[],
  id: string,
  x: number,
  y: number,
  viewport?: WidgetViewport,
  by: "heru" | "lelu" | "system" = "heru",
  insets: BoardInsets | null = viewport ? boardInsets(viewport) : null,
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    const maxW = viewport?.width ?? Number.POSITIVE_INFINITY;
    // The chat bar stays clear, whoever moves the widget.
    // The board scrolls: a card may go as far down as the lowest card already reaches.
    const lowest = Math.max(...widgets.map((item) => item.y + item.height));
    const maxH = viewport ? Math.max(viewport.height - (insets?.bottom ?? 0), lowest) : Number.POSITIVE_INFINITY;
    const nx = Number.isFinite(x) ? clamp(Math.round(x), 0, Math.max(0, maxW - widget.width)) : widget.x;
    const ny = Number.isFinite(y) ? clamp(Math.round(y), 0, Math.max(0, maxH - widget.height)) : widget.y;
    return touch({ ...widget, x: nx, y: ny, manual: true }, by);
  });
}

export function resizeWidget(
  widgets: WidgetInstance[],
  id: string,
  width: number,
  height: number,
  viewport?: WidgetViewport,
  by: "heru" | "lelu" | "system" = "heru",
  insets: BoardInsets | null = viewport ? boardInsets(viewport) : null,
): WidgetInstance[] {
  const minW = 160;
  const minH = 96;
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    // No taller than what is visible at once; lower down, the board scrolls and still ends above the chat bar.
    const maxW = viewport ? Math.max(minW, viewport.width - widget.x) : Number.POSITIVE_INFINITY;
    const maxH = viewport ? Math.max(minH, viewport.height - (insets?.bottom ?? 0) - (insets?.top ?? 0)) : Number.POSITIVE_INFINITY;
    const w = Number.isFinite(width) ? clamp(Math.round(width), minW, maxW) : widget.width;
    const h = Number.isFinite(height) ? clamp(Math.round(height), minH, maxH) : widget.height;
    return touch({ ...widget, width: w, height: h, manual: true }, by);
  });
}

export interface WidgetEditPatch {
  title?: string;
  body?: string;
  source?: string;
  settings?: Partial<WidgetSettings>;
  skin?: string;
  refreshMs?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export function editWidget(
  widgets: WidgetInstance[],
  id: string,
  patch: WidgetEditPatch,
  by: "heru" | "lelu" | "system" = "heru",
  viewport?: WidgetViewport,
  insets: BoardInsets | null = viewport ? boardInsets(viewport) : null,
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    const settings: WidgetSettings = {
      ...widget.settings,
      ...(patch.settings ?? {}),
      refreshMs: Math.max(
        250,
        Number(patch.refreshMs ?? patch.settings?.refreshMs ?? widget.settings.refreshMs) || widget.settings.refreshMs,
      ),
      source: patch.source ?? patch.settings?.source ?? widget.source,
    };
    const next: WidgetInstance = {
      ...widget,
      title: patch.title?.trim() || widget.title,
      body: patch.body?.trim() || widget.body,
      source: patch.source?.trim() || widget.source,
      settings,
      skin: patch.skin ? skinFor(patch.skin).id : widget.skin,
      views: patch.source?.trim() ? repointActiveView(widget, patch.source.trim()) : widget.views,
    };
    const safeBottom = viewport ? viewport.height - (insets?.bottom ?? 0) : Number.POSITIVE_INFINITY;
    const safeTop = insets?.top ?? 0;
    if (typeof patch.width === "number" || typeof patch.height === "number") {
      const maxW = viewport ? Math.max(160, viewport.width - (insets?.left ?? 0) - (insets?.right ?? 0)) : Number.POSITIVE_INFINITY;
      const maxH = viewport ? Math.max(96, safeBottom - safeTop) : Number.POSITIVE_INFINITY;
      next.width = typeof patch.width === "number" ? clamp(Math.round(patch.width), 160, maxW) : next.width;
      next.height = typeof patch.height === "number" ? clamp(Math.round(patch.height), 96, maxH) : next.height;
      next.manual = true;
      // A widget that grows past the edge slides back in; it is not cut to the space it had.
      if (viewport) {
        next.x = Math.min(next.x, Math.max(0, viewport.width - (insets?.right ?? 0) - next.width));
        next.y = Math.min(next.y, Math.max(0, safeBottom - next.height));
      }
    }
    if (typeof patch.x === "number" || typeof patch.y === "number") {
      next.manual = true;
      const maxX = viewport ? Math.max(0, viewport.width - next.width) : Number.POSITIVE_INFINITY;
      const maxY = viewport ? Math.max(0, safeBottom - next.height) : Number.POSITIVE_INFINITY;
      next.x = typeof patch.x === "number" ? clamp(Math.round(patch.x), 0, maxX) : next.x;
      next.y = typeof patch.y === "number" ? clamp(Math.round(patch.y), 0, maxY) : next.y;
    }
    return touch(next, by);
  });
}

/** Changing the content source changes what the card shows now: its active view reads the new source. */
function repointActiveView(widget: WidgetInstance, source: string): WidgetView[] {
  const isUrl = /^https?:\/\//i.test(source);
  return widget.views.map((view) => {
    if (view.id !== widget.activeViewId || source === (view.url ?? view.source)) return view;
    if (isUrl) {
      const kind: WidgetViewKind = view.kind === "news" ? "news" : "browser";
      return { ...view, kind, url: source, source: kind === "news" ? "news" : "browser", label: labelFor(source), trail: view.url ? [...(view.trail ?? []), view.url].slice(-50) : view.trail };
    }
    return { ...view, kind: "panel", url: undefined, trail: undefined, source, label: source.replace(/(^|[\s,-])\S/g, (c) => c.toUpperCase()).slice(0, 40) };
  });
}

export function labelFor(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, "").split(/[/?#]/)[0] || url;
}

/** Move a widget to an order slot (0 = first). Every order is re-numbered. */
export function reorderWidget(
  widgets: WidgetInstance[],
  id: string,
  toIndex: number,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  const order = ordered(widgets);
  const from = order.findIndex((widget) => widget.id === id);
  if (from < 0) return widgets;
  const [moved] = order.splice(from, 1);
  const target = clamp(Math.round(toIndex), 0, order.length);
  order.splice(target, 0, moved);
  const byId = new Map(order.map((widget, index) => [widget.id, index]));
  return widgets.map((widget) =>
    // Only the one that was moved was changed by someone; the others made room.
    widget.id === id ? touch({ ...widget, order: byId.get(widget.id)! }, by) : { ...widget, order: byId.get(widget.id) ?? widget.order },
  );
}

export function bringToFront(
  widgets: WidgetInstance[],
  id: string,
  by: "heru" | "lelu" | "system" = "lelu",
): WidgetInstance[] {
  const z = nextZ(widgets);
  return widgets.map((widget) => (widget.id === id ? touch({ ...widget, z }, by) : widget));
}

/* --------------------------- multi-browsing views --------------------------- */

export function switchView(
  widgets: WidgetInstance[],
  id: string,
  viewRef: string,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    const target = widget.views.find((view) => view.id === viewRef)
      ?? widget.views.find((view) => view.label.toLowerCase() === viewRef.toLowerCase())
      ?? (widget.activeViewId !== viewRef ? undefined : widget.views.find((v) => v.id === widget.activeViewId));
    if (!target || target.id === widget.activeViewId) return widget;
    return touch(
      {
        ...widget,
        activeViewId: target.id,
        history: [...widget.history.filter((v) => v !== target.id), target.id].slice(-50),
      },
      by,
    );
  });
}

/** Open another page in the same tab. The old address joins the tab's own trail. */
export function navigateView(
  widgets: WidgetInstance[],
  id: string,
  viewId: string,
  url: string,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    return touch({
      ...widget,
      views: widget.views.map((view) => view.id !== viewId || view.url === url ? view : {
        ...view,
        url,
        kind: view.kind === "news" ? "news" : "browser",
        source: view.kind === "news" ? "news" : "browser",
        label: labelFor(url),
        trail: view.url ? [...(view.trail ?? []), view.url].slice(-50) : view.trail,
      }),
    }, by);
  });
}

/** Go back to the previous view in this widget's own tab/window history. */
export function backView(
  widgets: WidgetInstance[],
  id: string,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    // Inside a tab first: the page visited before this one.
    const active = widget.views.find((view) => view.id === widget.activeViewId);
    if (active?.trail?.length) {
      const url = active.trail[active.trail.length - 1];
      return touch({ ...widget, views: widget.views.map((view) => (view.id === active.id ? { ...view, url, label: labelFor(url), trail: view.trail!.slice(0, -1) } : view)) }, by);
    }
    const history = widget.history.filter((viewId) => widget.views.some((view) => view.id === viewId));
    if (history.length < 2) return widget;
    history.pop();
    const previous = history[history.length - 1];
    return touch({ ...widget, activeViewId: previous, history }, by);
  });
}

export interface AddViewInput {
  label?: string;
  kind?: WidgetViewKind;
  url?: string;
  source?: string;
  skin?: string;
  engine?: BrowserEngine;
}

/** Add a tab/window to a widget and switch to it. No limit: infinite browsing. */
export function addView(
  widgets: WidgetInstance[],
  id: string,
  input: AddViewInput = {},
  by: "heru" | "lelu" | "system" = "heru",
): { widgets: WidgetInstance[]; view: WidgetView | null } {
  const widget = widgets.find((item) => item.id === id);
  if (!widget) return { widgets, view: null };
  const now = Date.now();
  const url = input.url?.trim();
  const kind = input.kind ?? (url ? "browser" : "panel");
  const view: WidgetView = makeView(
    {
      label: input.label?.trim() || (url ? labelFor(url) : `${widget.title} view ${widget.views.length + 1}`),
      kind,
      url: url || undefined,
      source: input.source ?? (kind === "browser" || kind === "news" ? "neko" : widget.source),
      skin: input.skin ?? (kind === "browser" ? "browser" : undefined),
      ...(input.engine ? { engine: input.engine } : {}),
    },
    now,
  );
  const nextWidget = touch(
    {
      ...widget,
      views: [...widget.views, view],
      activeViewId: view.id,
      history: [...widget.history, view.id].slice(-50),
    },
    by,
    now,
  );
  return {
    widgets: widgets.map((item) => (item.id === id ? nextWidget : item)),
    view,
  };
}

export function removeView(
  widgets: WidgetInstance[],
  id: string,
  viewId: string,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    if (widget.views.length <= 1) return widget;
    const views = widget.views.filter((view) => view.id !== viewId);
    if (views.length === widget.views.length) return widget;
    const history = widget.history.filter((vid) => vid !== viewId && views.some((v) => v.id === vid));
    const activeViewId = widget.activeViewId === viewId ? views[views.length - 1].id : widget.activeViewId;
    if (!history.includes(activeViewId)) history.push(activeViewId);
    return touch({ ...widget, views, activeViewId, history }, by);
  });
}

/** Change the real look of a widget or one of its views. */
export function transformWidget(
  widgets: WidgetInstance[],
  id: string,
  skin?: string,
  viewId?: string,
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    if (viewId) {
      return touch(
        {
          ...widget,
          views: widget.views.map((view) => (view.id === viewId ? { ...view, skin: skinFor(skin ?? view.skin ?? widget.skin).id } : view)),
        },
        by,
      );
    }
    const cycle = ["cosmos", "terminal", "editorial", "hud", "browser", "neon"];
    const nextSkin = skin ?? cycle[(cycle.indexOf(widget.skin) + 1) % cycle.length];
    return touch({ ...widget, skin: skinFor(nextSkin).id }, by);
  });
}

/** Rename or repoint a view's content source (used by the edit form and LÉLU). */
export function editView(
  widgets: WidgetInstance[],
  id: string,
  viewId: string,
  patch: { label?: string; url?: string; kind?: WidgetViewKind; source?: string; skin?: string; engine?: BrowserEngine },
  by: "heru" | "lelu" | "system" = "heru",
): WidgetInstance[] {
  return widgets.map((widget) => {
    if (widget.id !== id) return widget;
    return touch(
      {
        ...widget,
        views: widget.views.map((view) =>
          view.id === viewId
            ? {
                ...view,
                label: patch.label?.trim() || view.label,
                url: patch.url !== undefined ? patch.url.trim() || undefined : view.url,
                kind: patch.kind ?? view.kind,
                source: patch.source ?? view.source,
                skin: patch.skin ? skinFor(patch.skin).id : view.skin,
                engine: patch.engine ?? view.engine,
              }
            : view,
        ),
      },
      by,
    );
  });
}

export function setSnapshot(
  widgets: WidgetInstance[],
  id: string,
  snapshot: WidgetSnapshot,
  now = Date.now(),
): WidgetInstance[] {
  return widgets.map((widget) =>
    widget.id === id ? { ...widget, snapshot, lastRefreshedAt: now } : widget,
  );
}

/* --------------------------------- layout ---------------------------------- */

/** Height of a card folded to its title bar. */
export const MINIMIZED_HEIGHT = 44;

/** Below this width the board is a phone board. */
export const PHONE_WIDTH = 720;
export const isPhone = (viewport: WidgetViewport): boolean => viewport.width < PHONE_WIDTH;

export interface BoardInsets { top: number; bottom: number; left: number; right: number }

/**
 * The space widgets may use. `clearFrom` is the measured top of the chat bar (or
 * whatever must stay uncovered); without a measurement the known dock heights apply.
 */
export function boardInsets(viewport: WidgetViewport, clearFrom?: number | null): BoardInsets {
  const base = isPhone(viewport)
    ? { top: 60, bottom: 190, left: 8, right: 8 }
    : { top: 64, bottom: 88, left: 104, right: 16 };
  // Below this there is no room for even one card, so the measurement is not a bottom edge.
  if (typeof clearFrom !== "number" || clearFrom < base.top + 160) return base;
  return { ...base, bottom: Math.max(12, Math.round(viewport.height - clearFrom + 12)) };
}

/** Space between two phone cards. */
const PHONE_GAP = 6;
/** What a phone card can be read at, what is comfortable, and what it likes when there is room. */
const PHONE_CARD = {
  panel: { least: 58, good: 80, likes: 118 },
  news: { least: 92, good: 96, likes: 190 },
  browser: { least: 138, good: 146, likes: 226 },
} as const;

/** How far one page of the phone board is from the next. */
export function phonePageStep(viewport: WidgetViewport, insets: BoardInsets): number {
  return Math.max(120, viewport.height - insets.top - insets.bottom) + PHONE_GAP;
}

/**
 * The phone board: full-width cards one under another, in pages exactly as tall
 * as the room above the chat bar. A page holds as many cards as can be read, and
 * a card that does not fit starts the next page, so none is ever half hidden.
 * Folded bars follow the open cards. `held` is the card under Heru's finger.
 */
function layoutPhone(widgets: WidgetInstance[], viewport: WidgetViewport, insets: BoardInsets, held?: string | null): WidgetInstance[] {
  const room = phonePageStep(viewport, insets) - PHONE_GAP;
  const width = Math.max(120, viewport.width - insets.left - insets.right);
  const needs = (widget: WidgetInstance) => {
    if (widget.phoneHeight) {
      const height = clamp(Math.round(widget.phoneHeight), PHONE_CARD.panel.least, room);
      return { least: height, good: height, likes: height };
    }
    const shown = widget.views.find((view) => view.id === widget.activeViewId)?.kind;
    const size = PHONE_CARD[shown === "browser" || shown === "news" ? shown : "panel"];
    return { least: Math.min(size.least, room), good: Math.min(size.good, room), likes: Math.min(size.likes, room) };
  };
  const pages: Array<Array<{ id: string; least: number; good: number; likes: number }>> = [[]];
  let used = 0;
  for (const widget of ordered(widgets)) {
    if (widget.minimized) continue;
    const size = needs(widget);
    const page = pages[pages.length - 1];
    if (page.length && used + PHONE_GAP + size.least > room) {
      pages.push([{ id: widget.id, ...size }]);
      used = size.least;
    } else {
      used += (page.length ? PHONE_GAP : 0) + size.least;
      page.push({ id: widget.id, ...size });
    }
  }
  const placed = new Map<string, { y: number; height: number }>();
  let page = 0;
  let y = 0;
  pages.forEach((cards, index) => {
    const spare = room - cards.reduce((sum, card) => sum + card.least, 0) - PHONE_GAP * Math.max(0, cards.length - 1);
    // Every card becomes comfortable before any card becomes large.
    const share = (from: "least" | "good", to: "good" | "likes", left: number) => {
      const wish = cards.reduce((sum, card) => sum + card[to] - card[from], 0);
      return { part: wish > 0 ? Math.min(1, Math.max(0, left) / wish) : 0, wish };
    };
    const first = share("least", "good", spare);
    const then = share("good", "likes", spare - first.wish);
    page = index;
    y = 0;
    for (const card of cards) {
      const height = Math.floor(card.least + (card.good - card.least) * first.part + (card.likes - card.good) * then.part);
      placed.set(card.id, { y: insets.top + page * (room + PHONE_GAP) + y, height });
      y += height + PHONE_GAP;
    }
  });
  for (const widget of ordered(widgets)) {
    if (!widget.minimized) continue;
    if (y + MINIMIZED_HEIGHT > room) {
      page += 1;
      y = 0;
    }
    placed.set(widget.id, { y: insets.top + page * (room + PHONE_GAP) + y, height: MINIMIZED_HEIGHT });
    y += MINIMIZED_HEIGHT + PHONE_GAP;
  }
  return widgets.map((widget) => (widget.id === held ? widget : { ...widget, ...placed.get(widget.id)!, x: insets.left, width }));
}

/** A phone card let go somewhere: it takes the place in the order that is nearest to where it was dropped. */
export function dropOnPhone(widgets: WidgetInstance[], id: string, by: "heru" | "lelu" | "system" = "heru"): WidgetInstance[] {
  const card = widgets.find((widget) => widget.id === id);
  if (!card) return widgets;
  const middle = (widget: WidgetInstance) => widget.y + widget.height / 2;
  const others = ordered(widgets).filter((widget) => widget.id !== id);
  const after = others.findIndex((widget) => !widget.minimized && middle(widget) > middle(card));
  const firstBar = others.findIndex((widget) => widget.minimized);
  const index = after >= 0 ? after : firstBar >= 0 && !card.minimized ? Math.max(firstBar, others.reduce((last, widget, at) => (widget.minimized ? last : at + 1), 0)) : others.length;
  return reorderWidget(widgets, id, index, by).map((widget) => (widget.id === id ? { ...widget, manual: false } : widget));
}

/**
 * Tile every widget that was NOT placed by hand inside the board area.
 * Rows share the height while they stay readable; past that the board scrolls.
 * Hand-placed widgets stay put, pulled back only if this screen would cut them off.
 * A phone has its own rule (layoutPhone): a card placed by hand there takes a place
 * in the stack, because on a narrow screen a floating card always covers another.
 */
export function layoutWidgets(
  widgets: WidgetInstance[],
  viewport: WidgetViewport,
  insets: BoardInsets = boardInsets(viewport),
  held?: string | null,
): WidgetInstance[] {
  if (isPhone(viewport)) return layoutPhone(widgets, viewport, insets, held);
  const gap = 12;
  const columns = viewport.width >= 1200 ? 3 : 2;
  const availableW = Math.max(120, viewport.width - insets.left - insets.right);
  const availableH = Math.max(120, viewport.height - insets.top - insets.bottom);

  // Folded cards are bars below the open ones, whatever their place in the order.
  const folded = ordered(widgets).filter((widget) => widget.minimized);
  const open = ordered(widgets).filter((widget) => !widget.manual && !widget.minimized);
  const bar = MINIMIZED_HEIGHT;
  const barsH = Math.ceil(folded.length / columns) * (bar + gap);
  const rows = Math.ceil(open.length / columns);
  const unit = (availableH - barsH - gap * Math.max(0, rows - 1)) / Math.max(1, rows);
  // Once the board scrolls anyway, cards take the height that reads well.
  const height = unit >= 220 ? Math.min(380, Math.floor(unit)) : 300;
  const cellW = (availableW - gap * (columns - 1)) / columns;
  const placed = new Map<string, { x: number; y: number; width: number; height: number }>();
  const put = (widget: WidgetInstance, index: number, top: number, tall: number) => placed.set(widget.id, {
    x: Math.round(insets.left + (index % columns) * (cellW + gap)),
    y: Math.round(top + Math.floor(index / columns) * (tall + gap)),
    width: Math.round(cellW),
    height: tall,
  });
  open.forEach((widget, index) => put(widget, index, insets.top, height));
  folded.forEach((widget, index) => put(widget, index, insets.top + rows * (height + gap), bar));
  return widgets.map((widget) => {
    const slot = placed.get(widget.id);
    if (slot) return { ...widget, ...slot };
    const width = Math.min(widget.width, availableW);
    const fitted = Math.min(widget.height, availableH);
    return {
      ...widget,
      width,
      height: fitted,
      x: clamp(widget.x, 0, Math.max(0, viewport.width - insets.right - width)),
      y: clamp(widget.y, 0, Math.max(0, viewport.height - insets.bottom - fitted)),
    };
  });
}

export function nextRefreshAt(widget: WidgetInstance): number {
  return widget.lastRefreshedAt + widget.settings.refreshMs;
}
