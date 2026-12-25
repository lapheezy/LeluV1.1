/**
 * LÉLU — the workspace bar.
 *
 * Every open window, one row. On a phone it IS the sheet's title bar (one
 * window is the screen, the others are tabs a tap away); on a desktop it is
 * a floating pill under the work area with the layout modes and the
 * steward's last decision — what it did, why, and that it cost no model call.
 * Motion animates the active tab and the layout switch.
 */

import { useState, useSyncExternalStore, useEffect, useRef } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useGenesisActions, useGenesisState } from "../GenesisCore";
import WorkspaceStewardStore from "../../../../core/interface/WorkspaceStewardStore";
import type { StewardLayout, StewardMode } from "../../../../core/interface/WorkspaceSteward";
import { arrangeWorkspace, type StewardHost } from "./stewardActions";
import { setPhoneRatio } from "../../../../core/interface/WorkspaceSteward";
import { setUniverseOpen } from "../chat/universe/universeOpen";
import "./workspaceBar.css";
import RadialMenu, { type RadialItem } from "../../../ui/radial/RadialMenu";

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
}: {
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
  const [menu, setMenu] = useState(false);
  const log = useSyncExternalStore(WorkspaceStewardStore.subscribe, () => WorkspaceStewardStore.get().log, () => WorkspaceStewardStore.get().log);
  const minimized = Object.entries(state.modules).filter(([, m]) => m.presentation === "minimized").map(([id]) => id);
  const all = [...ids, ...minimized.filter((id) => !ids.includes(id))];
  const active = shown[0] ? [...shown].sort((a, b) => (state.modules[b]?.zIndex ?? 0) - (state.modules[a]?.zIndex ?? 0))[0] : null;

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
    setMenu(false);
    arrangeWorkspace(host, next, [], "user");
  };
  const layoutItems: RadialItem[] = MODES.map((m) => ({
    id: m.id,
    label: `${m.label} layout`,
    icon: <span aria-hidden style={{ fontSize: 18 }}>{m.glyph}</span>,
    onSelect: () => pick(m.id),
    active: mode === m.id,
  }));
  const hideAll = () => {
    for (const id of ids) actions.minimizeModule(id);
  };

  const tabs = (
    <LayoutGroup id={compact ? "ws-tabs-compact" : "ws-tabs"}>
      <div className="lws-tabs" role="tablist" aria-label="Open windows">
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
              data-lelu-tab={id}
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
    return (
      <div className="lws lws-compact" data-lelu-workspace-bar="compact">
        <PhoneDivider onRatio={() => arrangeWorkspace(host, mode === "tile" ? "tile" : "split", [], "user")} />
        <PhoneWindowGestures onExpand={(id) => arrangeWorkspace(host, mode === "stack" || mode === "tile" ? mode : "split", [id], "user")} onShowTab={go} />
        <button type="button" className="lws-icon" aria-label="Back to the Universe — windows keep running" onClick={() => { hideAll(); setUniverseOpen(true); }}>‹</button>
        {tabs}
        {/* M23: tap keeps the list; hold → slide → release picks a layout
            directly, through the shared radial menu. */}
        <RadialMenu id="workspace-layout" label="Window layout" items={layoutItems} onTap={() => setMenu((v) => !v)}>
          {(trigger) => (
            <button type="button" {...trigger} className="lws-icon" aria-label="Layout" title="Layout — hold to choose" aria-expanded={menu}>▦</button>
          )}
        </RadialMenu>
        <button type="button" className="lws-icon" aria-label="Why this layout" aria-expanded={why} onClick={() => setWhy((v) => !v)}>ⓘ</button>
        {active ? <button type="button" className="lws-icon" aria-label={`Close ${labelOf(active)}`} onClick={() => actions.closeModule(active)}>✕</button> : null}
        <AnimatePresence>
          {menu ? (
            <motion.div className="lws-menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
              {modes}
            </motion.div>
          ) : null}
        </AnimatePresence>
        {explain}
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
/*
 * Phone windows (owner, 2026-12-25): "when one is too small or needs expanding she can auto expand them as we
 * use or I click on it and it expands more or hold for expand preview of the tab".
 *   - tap a window's title bar → it becomes the big one (top, 68% of the height); tap again → back to half
 *   - start typing in a window shorter than 300px → it expands the same way (expands as you use it)
 *   - hold a title bar or a window tab ~0.45s → a near-full-screen preview while held; let go → back
 * Plain DOM listeners in the capture phase, so the title bar's drag and buttons keep working.
 */
const BIG = 0.68;
function PhoneWindowGestures(props: { onExpand: (id: string) => void; onShowTab: (id: string) => void }) {
  const cb = useRef(props);
  cb.current = props;
  useEffect(() => {
    const onExpand = (id: string) => cb.current.onExpand(id);
    const onShowTab = (id: string) => cb.current.onShowTab(id);
    let timer: number | undefined, start: { x: number; y: number; id: string; peekEl: HTMLElement | null; tab: boolean } | null = null, peeked: HTMLElement | null = null;
    const winOf = (id: string) => document.querySelector<HTMLElement>(`[data-lelu-module-window="${CSS.escape(id)}"]`);
    const expand = (id: string) => {
      const el = winOf(id);
      const isBig = el && el.getBoundingClientRect().height > window.innerHeight * 0.5;
      setPhoneRatio(isBig ? 0.5 : BIG);
      onExpand(id);
    };
    const unpeek = () => { if (peeked) { delete peeked.dataset.leluPeek; peeked = null; document.documentElement.removeAttribute("data-lelu-peeking"); } };
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      const chrome = t.closest<HTMLElement>("[data-lelu-module-chrome]");
      const tab = t.closest<HTMLElement>("[data-lelu-tab]");
      if (!chrome && !tab) return;
      if (chrome && t.closest("button")) return; // the title bar's own buttons stay buttons
      const id = chrome?.getAttribute("data-lelu-module-chrome") ?? tab!.getAttribute("data-lelu-tab")!;
      start = { x: e.clientX, y: e.clientY, id, peekEl: null, tab: !!tab };
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!start) return;
        const el = winOf(start.id);
        if (!el) { onShowTab(start.id); return; } // a tab that waits off screen: bring it in first
        el.dataset.leluPeek = "true"; peeked = el; start.peekEl = el;
        document.documentElement.setAttribute("data-lelu-peeking", "true");
        navigator.vibrate?.(10);
      }, 450);
    };
    const move = (e: PointerEvent) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) { window.clearTimeout(timer); if (!start.peekEl) start = null; } };
    const up = (e: PointerEvent) => {
      window.clearTimeout(timer);
      if (start?.peekEl) { unpeek(); e.preventDefault(); e.stopPropagation(); }
      else if (start && !start.tab) expand(start.id);
      start = null;
    };
    const cancel = () => { window.clearTimeout(timer); unpeek(); start = null; };
    // Expands as you use it: focusing a field in a short window makes that window the big one.
    const focus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (!t.matches?.("input, textarea, [contenteditable='true']")) return;
      const win = t.closest<HTMLElement>("[data-lelu-module-window]");
      const id = win?.getAttribute("data-lelu-module-window");
      if (win && id && win.getBoundingClientRect().height < 300) { setPhoneRatio(BIG); onExpand(id); }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", cancel, true);
    document.addEventListener("focusin", focus, true);
    return () => {
      window.clearTimeout(timer); unpeek();
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", cancel, true);
      document.removeEventListener("focusin", focus, true);
    };
  }, []);
  return null;
}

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
        setPhoneRatio(e.clientY / window.innerHeight);
        onRatio();
      }}
    >
      <span />
    </div>
  );
}
