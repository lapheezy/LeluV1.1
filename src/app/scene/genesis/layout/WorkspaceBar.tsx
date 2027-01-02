/**
 * LÉLU — the workspace bar.
 *
 * Every open window, one row. On a phone it IS the sheet's title bar (one
 * window is the screen, the others are tabs a tap away); on a desktop it is
 * a floating pill under the work area with the layout modes and the
 * steward's last decision — what it did, why, and that it cost no model call.
 * Motion animates the active tab and the layout switch.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useGenesisActions, useGenesisState } from "../GenesisCore";
import WorkspaceStewardStore from "../../../../core/interface/WorkspaceStewardStore";
import type { StewardLayout, StewardMode } from "../../../../core/interface/WorkspaceSteward";
import { arrangeWorkspace, type StewardHost } from "./stewardActions";
import { setPhoneRatio } from "../../../../core/interface/WorkspaceSteward";
import { setUniverseOpen } from "../chat/universe/universeOpen";
import "./workspaceBar.css";
import RadialMenu, { type RadialItem } from "../../../ui/radial/RadialMenu";
import { OVERVIEW_LABEL, WindowOverview, useWindowOverviewOpen, type OverviewCard } from "./windowOverview";

const MODES: Array<{ id: StewardMode; label: string; glyph: string }> = [
  { id: "auto", label: "Auto", glyph: "✦" },
  { id: "tile", label: "Tile", glyph: "▦" },
  { id: "split", label: "Split", glyph: "◫" },
  { id: "focus", label: "Focus", glyph: "◧" },
  { id: "stack", label: "Stack", glyph: "❐" },
  { id: "fullscreen", label: "Full", glyph: "⛶" },
];

export default function WorkspaceBar({
  compact,
  ids,
  shown,
  labelOf,
  glyphOf,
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
  glyphOf: (id: string) => string;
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

  const host: StewardHost = {
    modules: () => state.modules,
    openModule: actions.openModule,
    setModulePresentation: actions.setModulePresentation,
    raiseModule: actions.raiseModule,
    activeConversationId: () => state.activeConversationId ?? null,
  };
  const go = (id: string) => {
    const m = state.modules[id];
    if (!m || m.presentation === "minimized" || m.presentation === "closed") actions.setModulePresentation(id, "inline");
    actions.raiseModule(id);
    WorkspaceStewardStore.setFocus(id);
  };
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
      <div className="lws-tabs" role="tablist" aria-label="Open windows" ref={stripRef} data-count={all.length}>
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
              onClick={() => go(id)}
              title={shown.includes(id) ? labelOf(id) : `${labelOf(id)} — still running; tap to bring it in`}
            >
              {id === active ? <motion.span layoutId="lws-active" className="lws-tab-glow" transition={{ type: "spring", stiffness: 420, damping: 34 }} /> : null}
              <span className="lws-tab-glyph" aria-hidden>{glyphOf(id)}</span>
              <span className="lws-tab-label">{labelOf(id)}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );

  const modes = (
    <div className="lws-modes" role="group" aria-label="Layout">
      {MODES.map((m) => (
        <button key={m.id} type="button" data-on={mode === m.id} aria-pressed={mode === m.id} onClick={() => pick(m.id)} title={`${m.label} layout`} data-lelu-layout={m.id}>
          {mode === m.id ? <motion.span layoutId={compact ? "lws-mode-c" : "lws-mode"} className="lws-mode-glow" transition={{ type: "spring", stiffness: 500, damping: 36 }} /> : null}
          <span aria-hidden>{m.glyph}</span>
          <span className="lws-mode-label">{m.label}</span>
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
        {previewing ? null : <PhoneDivider onRatio={() => arrangeWorkspace(host, mode === "tile" ? "tile" : "split", [], "user")} />}
        <button type="button" className="lws-icon" aria-label="Back to the Universe — windows keep running" onClick={() => { hideAll(); setUniverseOpen(true); }}>‹</button>
        {tabs}
        <button
          type="button"
          className="lws-icon lws-count"
          aria-label={`Preview open windows (${all.length})`}
          title="See every open window"
          data-lelu-window-overview-open
          onClick={() => WindowOverview.set(true)}
        >
          <span aria-hidden>⧉</span>
          <b>{all.length}</b>
        </button>
        {active ? (
          <button type="button" className="lws-icon" aria-label={`Minimize ${labelOf(active)}`} title="Minimise — keeps running" data-lelu-sheet-minimize onClick={() => actions.minimizeModule(active)}>
            —
          </button>
        ) : null}
        {active ? <button type="button" className="lws-icon" aria-label={`Close ${labelOf(active)}`} onClick={() => actions.closeModule(active)}>✕</button> : null}
      </div>
    );
  }

  return (
    <motion.div layout className="lws lws-desktop" data-lelu-workspace-bar="desktop" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      {tabs}
      <span className="lws-sep" />
      {modes}
      <button type="button" className="lws-icon" aria-label="Why this layout" aria-expanded={why} onClick={() => setWhy((v) => !v)}>ⓘ</button>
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
        // The stack starts 52px down, under the window bar: the line stays under the finger.
        setPhoneRatio((e.clientY - 52) / (window.innerHeight - 52));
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
  cards,
  minimized,
  labelOf,
  glyphOf,
  statusOf,
  mode,
  layout,
  reasons,
  zIndex,
}: {
  cards: OverviewCard[];
  minimized: string[];
  labelOf: (id: string) => string;
  glyphOf: (id: string) => string;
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
  if (!open) return null;
  const host: StewardHost = {
    modules: () => state.modules,
    openModule: actions.openModule,
    setModulePresentation: actions.setModulePresentation,
    raiseModule: actions.raiseModule,
    activeConversationId: () => state.activeConversationId ?? null,
  };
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
    icon: <span aria-hidden style={{ fontSize: 18 }}>{m.glyph}</span>,
    onSelect: () => arrangeWorkspace(host, m.id, [], "user"),
    active: mode === m.id,
  }));
  const total = cards.length + minimized.length;
  return (
    <>
      {/* Behind the live cards: the preview's ground. */}
      <div className="lwo-ground" style={{ zIndex: zIndex - 1 }} aria-hidden onClick={() => WindowOverview.set(false)} />
      <div className="lwo" data-lelu-window-overview style={{ zIndex: zIndex + 1 }} role="dialog" aria-label="Open windows">
        <header className="lwo-head">
          <div>
            <strong>Open windows</strong>
            <small>{total} running · {layout}</small>
          </div>
          <RadialMenu id="workspace-layout" label="Window layout" items={items}>
            {(trigger) => (
              <button type="button" {...trigger} className="lws-icon" aria-label="Layout" title="Layout — hold to choose">▦</button>
            )}
          </RadialMenu>
          <button type="button" className="lws-icon" aria-label="Why this layout" aria-expanded={why} onClick={() => setWhy((v) => !v)}>ⓘ</button>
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
          <div key={c.id} className="lwo-card" data-overview-card={c.id} data-narrow={c.w < 124 ? "" : undefined} style={{ left: c.x, top: c.y, width: c.w, height: c.h + OVERVIEW_LABEL }}>
            <button type="button" className="lwo-open" data-overview-open aria-label={`Open ${labelOf(c.id)}`} style={{ height: c.h }} onClick={() => bring(c.id)} />
            <button type="button" className="lwo-x" aria-label={`Close ${labelOf(c.id)}`} onClick={() => actions.closeModule(c.id)}>✕</button>
            <div className="lwo-label" onClick={() => bring(c.id)}>
              <i className="lwo-dot" data-status={statusOf(c.id)} title={statusOf(c.id)} />
              <span aria-hidden className="lwo-glyph">{glyphOf(c.id)}</span>
              <span className="lwo-name">{labelOf(c.id)}</span>
            </div>
          </div>
        ))}
        {minimized.length ? (
          <div className="lwo-min" style={{ top: cards.length ? Math.max(...cards.map((c) => c.y + c.h + OVERVIEW_LABEL)) + 12 : 120 }}>
            <small>Minimised — still running</small>
            <div>
              {minimized.map((id) => (
                <button type="button" key={id} className="lws-tab" data-overview-card={id} data-state="minimized" onClick={() => bring(id)}>
                  <span className="lws-tab-glyph" aria-hidden>{glyphOf(id)}</span>
                  <span className="lws-tab-label">{labelOf(id)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
