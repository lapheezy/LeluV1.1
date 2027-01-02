/**
 * LÉLU — the workspace bar.
 *
 * Every open window, one row. On a phone it IS the sheet's title bar (one
 * window is the screen, the others are tabs a tap away); on a desktop it is
 * a floating pill under the work area with the layout modes and the
 * steward's last decision — what it did, why, and that it cost no model call.
 * Motion animates the active tab and the layout switch.
 */

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, Columns2, Focus, Fullscreen, Info, Layers, LayoutGrid, Minus, Sparkles, SquareStack, X } from "lucide-react";
import { useGenesisActions, useGenesisState } from "../GenesisCore";
import WorkspaceStewardStore from "../../../../core/interface/WorkspaceStewardStore";
import type { StewardLayout, StewardMode } from "../../../../core/interface/WorkspaceSteward";
import { arrangeWorkspace } from "./stewardActions";
import ModuleLayoutStore from "./ModuleLayoutStore";
import { SignalMark, WindowIcon, useWorkspaceControl, type WindowSignal } from "./windowKit";
import { WindowMenus } from "./windowMenuStore";
import { setPhoneRatio } from "../../../../core/interface/WorkspaceSteward";
import { setUniverseOpen } from "../chat/universe/universeOpen";
import "./workspaceBar.css";
import RadialMenu, { type RadialItem } from "../../../ui/radial/RadialMenu";
import { OVERVIEW_LABEL, WindowOverview, useWindowOverviewOpen, type OverviewCard } from "./windowOverview";

const MODES: Array<{ id: StewardMode; label: string; icon: ReactNode }> = [
  { id: "auto", label: "Auto", icon: <Sparkles size={15} aria-hidden /> },
  { id: "tile", label: "Tile", icon: <LayoutGrid size={15} aria-hidden /> },
  { id: "split", label: "Split", icon: <Columns2 size={15} aria-hidden /> },
  { id: "focus", label: "Focus", icon: <Focus size={15} aria-hidden /> },
  { id: "stack", label: "Stack", icon: <SquareStack size={15} aria-hidden /> },
  { id: "fullscreen", label: "Full", icon: <Fullscreen size={15} aria-hidden /> },
];

/** Drag one of a row of windows over another to put it there; the order is the layout store's. */
function useReorder(selector: string, idOf: (el: HTMLElement) => string | undefined, enabled: boolean) {
  const held = useRef<{ id: string; x: number; y: number; moving: boolean } | null>(null);
  const blockClick = useRef(false);
  const [moving, setMoving] = useState<string | null>(null);
  const at = (x: number, y: number) => {
    const el = document.elementsFromPoint(x, y).map((e) => e.closest<HTMLElement>(selector)).find(Boolean);
    return el ? idOf(el) : undefined;
  };
  const end = () => {
    if (held.current?.moving) {
      blockClick.current = true;
      window.setTimeout(() => (blockClick.current = false), 250);
    }
    held.current = null;
    setMoving(null);
  };
  return {
    moving,
    handlers: !enabled ? {} : {
      onPointerDown: (e: ReactPointerEvent) => {
        const id = at(e.clientX, e.clientY);
        held.current = id ? { id, x: e.clientX, y: e.clientY, moving: false } : null;
      },
      onPointerMove: (e: ReactPointerEvent) => {
        const h = held.current;
        if (!h) return;
        if (!h.moving) {
          if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < 8) return;
          h.moving = true;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          setMoving(h.id);
        }
        const over = at(e.clientX, e.clientY);
        if (over && over !== h.id) ModuleLayoutStore.getInstance().move(h.id, over);
      },
      onPointerUp: end,
      onPointerCancel: end,
      onClickCapture: (e: ReactMouseEvent) => {
        if (!blockClick.current) return;
        blockClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}

export default function WorkspaceBar({
  compact,
  ids,
  shown,
  labelOf,
  signalOf,
  mode,
  layout,
  reasons,
  activeId,
}: {
  /** The infinite strip names the window on screen itself (it owns which page is showing). */
  activeId?: string | null;
  compact: boolean;
  ids: string[];
  shown: string[];
  labelOf: (id: string) => string;
  signalOf: (id: string) => WindowSignal;
  mode: StewardMode;
  layout: StewardLayout;
  reasons: string[];
}) {
  const actions = useGenesisActions();
  const { state } = useGenesisState();
  const [why, setWhy] = useState(false);
  const previewing = useWindowOverviewOpen();
  const log = useSyncExternalStore(WorkspaceStewardStore.subscribe, () => WorkspaceStewardStore.get().log, () => WorkspaceStewardStore.get().log);
  const minimized = Object.entries(state.modules).filter(([, m]) => m.presentation === "minimized").map(([id]) => id);
  const all = [...ids, ...minimized.filter((id) => !ids.includes(id))];
  const active = activeId !== undefined && activeId !== null && all.includes(activeId)
    ? activeId
    : shown[0] ? [...shown].sort((a, b) => (state.modules[b]?.zIndex ?? 0) - (state.modules[a]?.zIndex ?? 0))[0] : null;

  const { host } = useWorkspaceControl(labelOf);
  const go = (id: string) => {
    const m = state.modules[id];
    if (!m || m.presentation === "minimized" || m.presentation === "closed") actions.setModulePresentation(id, "inline");
    actions.raiseModule(id);
    // The window a layout is built around. On a desktop a tab only brings its
    // window forward: re-centring the layout on it moved everything else.
    if (compact || !shown.includes(id)) WorkspaceStewardStore.setFocus(id);
  };
  const order = useReorder(".lws-tab", (el) => el.dataset.tabId, !compact);
  const pick = (next: StewardMode) => {
    arrangeWorkspace(host, next, [], "user");
  };
  const hideAll = () => {
    for (const id of ids) actions.minimizeModule(id);
  };

  /* On a phone the strip scrolls: the window on screen is always the tab in view. */
  const stripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!compact || !active) return;
    const tab = stripRef.current?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(active)}"]`);
    tab?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [compact, active, all.length]);

  const tabs = (
    <LayoutGroup id={compact ? "ws-tabs-compact" : "ws-tabs"}>
      <div className="lws-tabs" role="tablist" aria-label="Open windows" ref={stripRef} data-count={all.length} {...order.handlers}>
        {all.map((id) => {
          const on = id === active || (!compact && shown.includes(id));
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              data-on={on}
              data-state={shown.includes(id) ? "shown" : minimized.includes(id) ? "minimized" : "tab"}
              className="lws-tab"
              aria-label={labelOf(id)}
              data-tab-id={id}
              data-moving={order.moving === id ? "" : undefined}
              // The window on screen: its tab is its title, and opens its menu.
              onClick={(e) => (compact && id === active ? WindowMenus.toggle(id, e.currentTarget) : go(id))}
              title={compact && id === active ? `${labelOf(id)} — window menu` : shown.includes(id) ? labelOf(id) : `${labelOf(id)} — still running; brings it in`}
            >
              {id === active ? <motion.span layoutId="lws-active" className="lws-tab-glow" transition={{ type: "spring", stiffness: 420, damping: 34 }} /> : null}
              <span className="lws-tab-glyph" aria-hidden><WindowIcon id={id} size={15} /></span>
              <span className="lws-tab-label">{labelOf(id)}</span>
              <SignalMark signal={signalOf(id)} />
              {compact && id === active ? <ChevronDown className="lws-tab-more" size={14} aria-hidden /> : null}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );

  const modes = (
    <div className="lws-modes" role="group" aria-label="Layout">
      {MODES.map((m) => (
        <button key={m.id} type="button" data-on={mode === m.id} aria-pressed={mode === m.id} aria-label={`${m.label} layout`} onClick={() => pick(m.id)} title={`${m.label} layout`} data-lelu-layout={m.id}>
          {mode === m.id ? <motion.span layoutId={compact ? "lws-mode-c" : "lws-mode"} className="lws-mode-glow" transition={{ type: "spring", stiffness: 500, damping: 36 }} /> : null}
          {m.icon}
        </button>
      ))}
    </div>
  );

  const lastLelu = [...log].reverse().find((d) => d.by === "lelu");
  const explain = (
    <AnimatePresence>
      {why ? (
        <motion.div
          className="lws-why"
          data-lelu-steward-why
          initial={{ opacity: 0, y: compact ? -8 : 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: compact ? -8 : 8 }}
          transition={{ duration: 0.2 }}
        >
          <strong>LÉLU organised this: {layout}</strong>
          <ul>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          {lastLelu ? <p>Last change by LÉLU: {lastLelu.what}</p> : null}
          <p className="lws-zero">Model calls for organising: 0 · runs on this device</p>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  if (compact) {
    /*
     * A phone sheet's ONE bar, sized for a thumb: back to the Universe, the
     * open windows as tabs (they get the room), the open-windows preview,
     * minimise (keeps running) and close. Layout and "why this layout" live
     * in the preview, where the arrangement is actually visible.
     */
    return (
      <div className="lws lws-compact" data-lelu-workspace-bar="compact">
        {/* The preview's scaled cards are not stacked windows: nothing to resize there. */}
        {previewing || !["split", "tile", "stack"].includes(layout) ? null : <PhoneDivider onRatio={() => arrangeWorkspace(host, mode === "tile" ? "tile" : "split", [], "user")} />}
        <button type="button" className="lws-icon" aria-label="Back to the Universe — windows keep running" onClick={() => { hideAll(); setUniverseOpen(true); }}><ChevronLeft size={20} aria-hidden /></button>
        {tabs}
        <button
          type="button"
          className="lws-icon lws-count"
          aria-label={`Preview open windows (${all.length})`}
          title="See every open window"
          data-lelu-window-overview-open
          onClick={() => WindowOverview.set(true)}
        >
          <Layers size={16} aria-hidden />
          <b>{all.length}</b>
        </button>
        {active ? (
          <button type="button" className="lws-icon" aria-label={`Minimize ${labelOf(active)}`} title="Minimise — keeps running" data-lelu-sheet-minimize onClick={() => actions.minimizeModule(active)}>
            <Minus size={18} aria-hidden />
          </button>
        ) : null}
        {active ? <button type="button" className="lws-icon" aria-label={`Close ${labelOf(active)}`} onClick={() => actions.closeModule(active)}><X size={18} aria-hidden /></button> : null}
      </div>
    );
  }

  return (
    <motion.div layout className="lws lws-desktop" data-lelu-workspace-bar="desktop" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      {tabs}
      <span className="lws-sep" />
      <button type="button" className="lws-icon" aria-label={`All open windows (${all.length})`} title="All windows" data-lelu-window-overview-open onClick={() => WindowOverview.toggle()}><Layers size={16} aria-hidden /></button>
      {modes}
      <button type="button" className="lws-icon" aria-label="Why this layout" title="Why this layout" aria-expanded={why} onClick={() => setWhy((v) => !v)}><Info size={16} aria-hidden /></button>
      {explain}
    </motion.div>
  );
}

/**
 * Phone: drag the line between stacked windows to resize them (owner, 2026-11-28). The handle is 44px
 * tall for a finger, sits on the boundary the steward laid out, and re-arranges live as it moves.
 */
function PhoneDivider({ onRatio }: { onRatio: () => void }) {
  const [y, setY] = useState<number | null>(null);
  useEffect(() => {
    const find = () => {
      // The workspace drew its own line here (a docked half): one is enough.
      if (document.querySelector("[data-lelu-divider]")) return setY(null);
      const wins = [...document.querySelectorAll<HTMLElement>("[data-lelu-module-window]")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      const tops = wins.map((r) => r.top), bottoms = wins.map((r) => r.bottom);
      const edge = bottoms.filter((b) => tops.some((t) => Math.abs(t - b) < 24 && t > 40)).sort((a, b) => a - b)[0];
      setY(edge ?? null);
    };
    find();
    const t = window.setInterval(find, 400);
    return () => window.clearInterval(t);
  }, []);
  if (y === null) return null;
  return (
    <div
      className="lws-divider"
      data-phone-divider
      role="separator"
      aria-orientation="horizontal"
      aria-label="Drag to resize the windows"
      style={{ top: y - 20 }}
      onPointerDown={(e) => (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
        setPhoneRatio(e.clientY / window.innerHeight);
        onRatio();
      }}
    >
      <span />
    </div>
  );
}

/**
 * The phone's open-windows preview. The windows themselves are drawn by
 * GenesisModuleHost as live, scaled cards (the same running instances, not
 * pictures of them); this layer is the frame around them: a header with the
 * arrangement controls, and under each card its name, state and close.
 * Tapping a card brings that window up and leaves the preview.
 */
export function WindowOverviewLayer({
  compact,
  cards,
  minimized,
  labelOf,
  signalOf,
  statusOf,
  mode,
  layout,
  reasons,
  zIndex,
}: {
  compact: boolean;
  cards: OverviewCard[];
  minimized: string[];
  labelOf: (id: string) => string;
  signalOf: (id: string) => WindowSignal;
  statusOf: (id: string) => string;
  mode: StewardMode;
  layout: StewardLayout;
  reasons: string[];
  zIndex: number;
}) {
  const open = useWindowOverviewOpen();
  const actions = useGenesisActions();
  const { state } = useGenesisState();
  const [why, setWhy] = useState(false);
  const { host } = useWorkspaceControl(labelOf);
  const order = useReorder(".lwo-card", (el) => el.dataset.overviewCard, true);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") WindowOverview.set(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open) return null;
  const bring = (id: string) => {
    const m = state.modules[id];
    if (!m || m.presentation === "minimized" || m.presentation === "closed") actions.setModulePresentation(id, "inline");
    actions.raiseModule(id);
    WorkspaceStewardStore.setFocus(id);
    WindowOverview.set(false);
  };
  const items: RadialItem[] = MODES.map((m) => ({
    id: m.id,
    label: `${m.label} layout`,
    icon: m.icon,
    onSelect: () => arrangeWorkspace(host, m.id, [], "user"),
    active: mode === m.id,
  }));
  const total = cards.length + minimized.length;
  return (
    <>
      {/* Behind the live cards: the preview's ground. */}
      <div className="lwo-ground" style={{ zIndex: zIndex - 1 }} aria-hidden onClick={() => WindowOverview.set(false)} />
      <div className="lwo" data-lelu-window-overview data-desk={compact ? undefined : ""} style={{ zIndex: zIndex + 1 }} role="dialog" aria-label="Open windows" {...order.handlers}>
        <header className="lwo-head">
          <div>
            <strong>Open windows</strong>
            <small>{total} {total === 1 ? "window" : "windows"} running{cards.length > 1 ? " · drag to reorder" : ""}</small>
          </div>
          <RadialMenu id="workspace-layout" label="Window layout" items={items}>
            {(trigger) => (
              <button type="button" {...trigger} className="lws-icon" aria-label="Layout" title="Layout — hold to choose"><LayoutGrid size={17} aria-hidden /></button>
            )}
          </RadialMenu>
          <button type="button" className="lws-icon" aria-label="Why this layout" aria-expanded={why} onClick={() => setWhy((v) => !v)}><Info size={17} aria-hidden /></button>
          <button type="button" className="lwo-done" onClick={() => WindowOverview.set(false)}>Done</button>
        </header>
        {why ? (
          <div className="lwo-why" data-lelu-steward-why>
            <strong>LÉLU organised this: {layout}</strong>
            <ul>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="lws-zero">Model calls for organising: 0 · runs on this device</p>
          </div>
        ) : null}
        {cards.map((c) => (
          <div key={c.id} className="lwo-card" data-overview-card={c.id} data-narrow={c.w < 124 ? "" : undefined} data-moving={order.moving === c.id ? "" : undefined} style={{ left: c.x, top: c.y, width: c.w, height: c.h + OVERVIEW_LABEL }}>
            <button type="button" className="lwo-open" data-overview-open aria-label={`Open ${labelOf(c.id)}`} style={{ height: c.h }} onClick={() => bring(c.id)} />
            <button type="button" className="lwo-x" aria-label={`Close ${labelOf(c.id)}`} onClick={() => actions.closeModule(c.id)}><X size={16} aria-hidden /></button>
            <div className="lwo-label" onClick={() => bring(c.id)}>
              {statusOf(c.id) === "idle" ? null : <i className="lwo-dot" data-status={statusOf(c.id)} title={statusOf(c.id)} />}
              <span aria-hidden className="lwo-glyph"><WindowIcon id={c.id} size={15} /></span>
              <span className="lwo-name">{labelOf(c.id)}</span>
              <SignalMark signal={signalOf(c.id)} />
            </div>
          </div>
        ))}
        {minimized.length ? (
          <div className="lwo-min" style={{ top: cards.length ? Math.max(...cards.map((c) => c.y + c.h + OVERVIEW_LABEL)) + 12 : 120 }}>
            <small>Minimised — still running</small>
            <div>
              {minimized.map((id) => (
                <button type="button" key={id} className="lws-tab" data-overview-card={id} data-state="minimized" onClick={() => bring(id)}>
                  <span className="lws-tab-glyph" aria-hidden><WindowIcon id={id} size={15} /></span>
                  <span className="lws-tab-label">{labelOf(id)}</span>
                  <SignalMark signal={signalOf(id)} />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
