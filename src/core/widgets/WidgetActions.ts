/**
 * LÉLU — WIDGET ACTIONS (her own agent actions)
 *
 * These functions are the executors behind the `widgets.*` tools registered in
 * InterfaceTools.ts, so LÉLU can create, change, remove, reorder, transform
 * and multi-browse widgets herself — through the same store Heru's hand uses.
 * Every action reports what really happened and writes it into the widget's
 * `updatedBy` so the card shows the LÉLU badge.
 */

import WidgetStore from "./WidgetStore";
import { WIDGET_SKINS } from "./catalog";
import type { WidgetInstance, WidgetKind, WidgetViewKind } from "./types";

export interface WidgetActionResult {
  ok: boolean;
  content: string;
  data?: Record<string, unknown>;
}

const list = (args: unknown): string[] => {
  if (Array.isArray(args)) return args.filter((value): value is string => typeof value === "string" && value.trim() !== "").map((value) => value.trim());
  if (typeof args === "string" && args.trim()) return args.split(",").map((value) => value.trim()).filter(Boolean);
  return [];
};

const num = (value: unknown): number | undefined => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return undefined;
};

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

function summarize(widget: WidgetInstance): string {
  const active = widget.views.find((view) => view.id === widget.activeViewId) ?? widget.views[0];
  return `${widget.id} "${widget.title}" [${widget.kind}] ${widget.width}×${widget.height} at ${widget.x},${widget.y} skin=${widget.skin} views=${widget.views.length} active="${active?.label ?? ""}"${active?.url ? ` (${active.url})` : ""}`;
}

export function listWidgetsAction(): WidgetActionResult {
  const state = WidgetStore.getInstance().getState();
  const lines = state.widgets.map((widget) => `- ${summarize(widget)}`);
  return {
    ok: true,
    content: `Board ${state.open ? "open" : "closed"}; ${state.widgets.length} widget(s).\n${lines.join("\n") || "(none)"}\nSkins: ${WIDGET_SKINS.map((skin) => skin.id).join(", ")}.`,
    data: { open: state.open, widgets: state.widgets.map((widget) => ({ id: widget.id, kind: widget.kind, title: widget.title, activeViewId: widget.activeViewId, views: widget.views.map((view) => ({ id: view.id, label: view.label, url: view.url })) })) },
  };
}

/** Present several widgets at once — opens the board and tiles them live. */
export function presentWidgetsAction(args: Record<string, unknown>): WidgetActionResult {
  const refs = list(args.widgets ?? args.kinds ?? args.ids);
  if (refs.length === 0) return { ok: false, content: "Name at least one widget kind or id to present (news, browser, memory, system, notifications, calendar, brain, agents, tasks, missions, eagle-eye, cosmos)." };
  const store = WidgetStore.getInstance();
  const ids = store.present(refs, "lelu");
  if (ids.length === 0) return { ok: false, content: `No widget matched: ${refs.join(", ")}.` };
  const widgets = store.getState().widgets.filter((widget) => ids.includes(widget.id));
  return {
    ok: true,
    content: `Presented ${widgets.length} widget(s) at once: ${widgets.map((widget) => `${widget.title} (${widget.kind})`).join(", ")}. The board is open and they refresh live.`,
    data: { ids, widgets: widgets.map(summarize) },
  };
}

export function createWidgetAction(args: Record<string, unknown>): WidgetActionResult {
  const store = WidgetStore.getInstance();
  const kind = (str(args.kind) || str(args.type) || "browser") as WidgetKind;
  if (!WidgetStore.definition(kind)) {
    return { ok: false, content: `Unknown widget kind "${kind}". Kinds: ${WidgetStore.definitionsList().map((definition) => definition.kind).join(", ")}.` };
  }
  const refreshSec = num(args.refreshSec);
  const viewsInput = Array.isArray(args.views) ? args.views : [];
  const definition = WidgetStore.definition(kind);
  const views: Array<{ label?: string; kind?: WidgetViewKind; url?: string; source?: string; skin?: string }> = viewsInput.length
    ? viewsInput
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          label: str(item.label) || undefined,
          kind: (str(item.kind) || undefined) as WidgetViewKind | undefined,
          url: str(item.url) || undefined,
          source: str(item.source) || undefined,
          skin: str(item.skin) || undefined,
        }))
    : (definition?.views ?? []).map((item) => ({ ...item }));
  const url = str(args.url);
  if (url) views.push({ url, label: str(args.label) || undefined, kind: "browser", source: "neko", skin: "browser" });
  const widget = store.add(kind, {
    title: str(args.title) || undefined,
    body: str(args.body) || undefined,
    source: str(args.source) || undefined,
    skin: str(args.skin) || undefined,
    x: num(args.x),
    y: num(args.y),
    width: num(args.width),
    height: num(args.height),
    views: views.length ? views : undefined,
    activeViewUrl: url || undefined,
    settings: {
      ...(refreshSec !== undefined ? { refreshMs: Math.max(250, Math.round(refreshSec * 1000)) } : {}),
    },
    by: "lelu",
  });
  store.openBoard();
  void store.refresh(widget.id, { force: true });
  return {
    ok: true,
    content: `Created widget ${widget.id} "${widget.title}" (${widget.kind}) and opened the board. It is alive; Heru can edit, move, resize, transform and multi-browse it, and so can you.`,
    data: { id: widget.id, widget: summarize(widget) },
  };
}

export function updateWidgetAction(args: Record<string, unknown>): WidgetActionResult {
  const store = WidgetStore.getInstance();
  const ref = str(args.id) || str(args.widget) || str(args.kind);
  const widget = ref ? store.find(ref) : undefined;
  if (!widget) return { ok: false, content: `No widget matched "${ref}". Call widgets.list to see the ids.` };
  const refreshSec = num(args.refreshSec);
  const patch = {
    title: str(args.title) || undefined,
    body: str(args.body) || undefined,
    source: str(args.source) || undefined,
    skin: str(args.skin) || undefined,
    x: num(args.x),
    y: num(args.y),
    width: num(args.width),
    height: num(args.height),
    refreshMs: refreshSec !== undefined ? Math.max(250, Math.round(refreshSec * 1000)) : num(args.refreshMs),
  };
  const changed = Object.entries(patch).filter(([, value]) => value !== undefined).map(([key]) => key);
  if (changed.length === 0) return { ok: false, content: "Give at least one field to change (title, body, source, skin, x, y, width, height, refreshSec)." };
  store.update(widget.id, patch, "lelu");
  void store.refresh(widget.id, { force: true });
  return {
    ok: true,
    content: `Updated ${widget.id} "${widget.title}": ${changed.join(", ")}. The change is on screen now without a reload.`,
    data: { id: widget.id, changed },
  };
}

export function removeWidgetAction(args: Record<string, unknown>): WidgetActionResult {
  const store = WidgetStore.getInstance();
  const ref = str(args.id) || str(args.widget) || str(args.kind);
  const widget = ref ? store.find(ref) : undefined;
  if (!widget) return { ok: false, content: `No widget matched "${ref}".` };
  if (!store.remove(widget.id)) return { ok: false, content: `Widget ${widget.id} could not be removed.` };
  return { ok: true, content: `Removed widget ${widget.id} "${widget.title}" (${widget.kind}). Add it back any time with widgets.create kind=${widget.kind}.`, data: { id: widget.id, kind: widget.kind } };
}

export function reorderWidgetAction(args: Record<string, unknown>): WidgetActionResult {
  const store = WidgetStore.getInstance();
  const ref = str(args.id) || str(args.widget) || str(args.kind);
  const widget = ref ? store.find(ref) : undefined;
  if (!widget) return { ok: false, content: `No widget matched "${ref}".` };
  const index = num(args.index);
  if (index === undefined) return { ok: false, content: "Give the order index (0 = first)." };
  store.reorder(widget.id, index, "lelu");
  return { ok: true, content: `Moved ${widget.id} "${widget.title}" to position ${Math.max(0, Math.round(index)) + 1} in the board order.`, data: { id: widget.id, index } };
}

/**
 * Multi-browsing action: every widget can open/add tabs or windows, switch
 * between them, go back in its own history, close one and transform its look.
 */
export function browseWidgetAction(args: Record<string, unknown>): WidgetActionResult {
  const store = WidgetStore.getInstance();
  const ref = str(args.id) || str(args.widget) || str(args.kind);
  const widget = ref ? store.find(ref) : undefined;
  if (!widget) return { ok: false, content: `No widget matched "${ref}".` };
  const action = (str(args.action) || "add").toLowerCase();

  if (action === "switch") {
    const targetRef = str(args.viewId) || str(args.view) || str(args.label) || str(args.url);
    if (!targetRef) return { ok: false, content: "widgets.browse switch needs viewId, label or url." };
    const target = widget.views.find((view) => view.id === targetRef)
      ?? widget.views.find((view) => view.label.toLowerCase() === targetRef.toLowerCase())
      ?? widget.views.find((view) => view.url === targetRef);
    if (!target) return { ok: false, content: `"${widget.title}" has no tab/window "${targetRef}". Its views: ${widget.views.map((view) => `${view.id} "${view.label}"`).join(", ")}.` };
    store.switchView(widget.id, target.id, "lelu");
    return { ok: true, content: `Switched ${widget.id} "${widget.title}" to view "${target.label}"${target.url ? ` (${target.url})` : ""}. Neko loads that page live and the card updates without a reload.`, data: { id: widget.id, viewId: target.id, url: target.url } };
  }
  if (action === "back") {
    const changed = store.backView(widget.id, "lelu");
    if (!changed) return { ok: false, content: `"${widget.title}" has no earlier view to go back to.` };
    const after = store.find(widget.id)!;
    const active = after.views.find((view) => view.id === after.activeViewId);
    return { ok: true, content: `Went back in ${widget.id} "${widget.title}" to view "${active?.label ?? ""}".`, data: { id: widget.id, viewId: after.activeViewId } };
  }
  if (action === "close" || action === "close-view") {
    const targetRef = str(args.viewId) || str(args.view) || str(args.label) || str(args.url);
    const target = widget.views.find((view) => view.id === targetRef) ?? widget.views.find((view) => view.label === targetRef);
    if (!target) return { ok: false, content: `No view "${targetRef}" on ${widget.id}.` };
    if (widget.views.length <= 1) return { ok: false, content: "A widget keeps at least one view." };
    store.removeView(widget.id, target.id, "lelu");
    return { ok: true, content: `Closed view "${target.label}" on ${widget.id} "${widget.title}".`, data: { id: widget.id, viewId: target.id } };
  }
  if (action === "transform") {
    const skin = str(args.skin) || undefined;
    store.transform(widget.id, skin, str(args.viewId) || undefined, "lelu");
    const after = store.find(widget.id)!;
    return { ok: true, content: `Transformed ${widget.id} "${widget.title}" to the "${after.skin}" look${skin ? "" : " (next look in the cycle)"}.`, data: { id: widget.id, skin: after.skin } };
  }
  if (action === "add" || action === "open" || action === "tab" || action === "window") {
    const url = str(args.url);
    if (!url && action !== "add") return { ok: false, content: "Give a real http(s) url to open in a new tab/window." };
    const viewId = store.addView(widget.id, {
      url,
      label: str(args.label) || undefined,
      kind: (str(args.kind) || undefined) as WidgetViewKind | undefined,
      source: str(args.source) || undefined,
      skin: str(args.skin) || undefined,
    }, "lelu");
    if (!viewId) return { ok: false, content: `Could not add a view to ${widget.id}.` };
    const after = store.find(widget.id)!;
    const view = after.views.find((item) => item.id === viewId);
    return { ok: true, content: `Opened a new ${action === "window" ? "window" : "tab"} "${view?.label}"${url ? ` → ${url}` : ""} on ${widget.id} "${widget.title}". It now has ${after.views.length} views; switch back with widgets.browse back.`, data: { id: widget.id, viewId, url } };
  }
  return { ok: false, content: `Unknown widgets.browse action "${action}". Use add, switch, back, close or transform.` };
}

export async function refreshWidgetsAction(args: Record<string, unknown>): Promise<WidgetActionResult> {
  const store = WidgetStore.getInstance();
  const ref = str(args.id) || str(args.widget) || str(args.kind);
  const ids = ref ? [store.find(ref)?.id ?? ref] : undefined;
  const count = await store.refreshMany(ids, { force: true });
  return { ok: count > 0, content: count > 0 ? `Refreshed ${count} widget(s) from their live sources.` : "No widget to refresh.", data: { count } };
}
