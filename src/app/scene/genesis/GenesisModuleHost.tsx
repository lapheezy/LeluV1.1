/**
 * ==========================================================
 * LÉLU — UNIFIED MODULE HOST
 *
 * The one window manager. Every environment (a conversation, the browser,
 * memory, a document …) is ONE module instance held in
 * GenesisCore.state.modules; this host decides how it is presented.
 *
 *   which windows are open        GenesisCore.state.modules
 *   what each one is, and where   ModuleLayoutStore (form, edge, share,
 *                                 rectangle, tabs, surface, pin)
 *   how they share the screen     planSpatial → planWorkspace (pure)
 *
 * A window is drawn by ONE element for its whole life: changing its form,
 * folding it into tabs, minimising it or turning the phone moves that element
 * and never remounts what is inside, so nothing being done in it is lost.
 *
 * Hands (layout/windowGestures), the window menu (layout/WindowMenu) and
 * LÉLU's workspace tools all change a window through layout/stewardActions.
 * ==========================================================
 */

import { Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ellipsis, Maximize2, Minimize2, Minus, Pin, PinOff, X } from "lucide-react";
import WorkspaceStewardStore from "../../../core/interface/WorkspaceStewardStore";
import { isCompact, kindOf, type StewardPlacement } from "../../../core/interface/WorkspaceSteward";
import { DEFAULT_LOOK, MINI, RESIZE_EDGES, planSpatial, shareAt, dockRelease, workArea, type ResizeEdge, type SafeInsets, type SpatialDivider, type SpatialWindow, type WindowForm } from "../../../core/interface/WindowForms";
import type { Rect } from "../../../core/interface/SpatialModel";
import WorkspaceBar, { WindowOverviewLayer } from "./layout/WorkspaceBar";
import VacantHalf from "./layout/VacantHalf";
import WindowMenu, { type WindowMenuFacts } from "./layout/WindowMenu";
import { WindowMenus } from "./layout/windowMenuStore";
import { WindowIcon, WindowOpening, useWindowSignals, useWorkspaceControl, type WorkspaceControl } from "./layout/windowKit";
import { useSheetHand, useSnapHint, useWindowHand } from "./layout/windowGestures";
import { WindowOverview, overviewCards, overviewDesk, useWindowOverviewOpen, type OverviewCard } from "./layout/windowOverview";
import InfinitePager, { usePagerMode } from "./layout/InfinitePager";
import { InfinitePagerStore } from "./layout/infinitePagerStore";
import { workspaceBarVisibility } from "./layout/workspaceBarVisibility";
import { useContentOverflowWatch, useSafeInsets, useStewardViewport, useTypingWindow } from "./layout/stewardHooks";
import { chatFillsScreen } from "./chat/chatLayout";
import { InModuleWindow, ModuleWindowMeta } from "./moduleWindowContext";
import { APP_WINDOW_Z, CHAT_WINDOW_Z, chatWindowId, floatsAboveChat, useGenesisActions, useGenesisState, type ModuleState } from "./GenesisCore";
import { MODULE_CATALOG } from "./GenesisDock";
import { useUniverseOpen } from "./chat/universe/universeOpen";
import ModuleLayoutStore from "./layout/ModuleLayoutStore";
import { genesisTheme } from "./GenesisTheme";
import { useWindowMotion } from "./presence/windowMotion";
import RadialMenu, { type RadialItem } from "../../ui/radial/RadialMenu";
import BrowserThemeScope from "./environment/BrowserThemeScope";
import { useCosmosLanguage } from "./cosmosLanguage/useCosmosLanguage";
import LanguageWindowChrome from "./cosmosLanguage/LanguageWindowChrome";
import { participationFor } from "../../../core/interface/CosmosLanguages";
import "./layout/spatial.css";

/* The layout store's arrangement feeds the plan. */
const subscribeLayout = (cb: () => void) => ModuleLayoutStore.getInstance().subscribe(() => cb());
const layoutSnapshot = () => ModuleLayoutStore.getInstance().getState();

const STATUS_DOT: Record<string, string> = {
  idle: "#64748b",
  active: "#34d399",
  loading: "#fbbf24",
  complete: "#38bdf8",
  attention: "#f59e0b",
  failed: "#f87171",
};

export type ModuleRenderer = (props: { onClose: () => void }) => ReactNode;

/**
 * Every environment's renderer, plus the chat windows: a `chat:<id>` module
 * is resolved by the same host (see GenesisInterface), so the Chat Universe
 * opens real module windows instead of a window system of its own.
 */
export type ModuleRenderers = Record<string, ModuleRenderer | undefined>;

const EARTH_MODULE_ID = "earth";
const CHROME_HEIGHT = 40;
/** A phone title carries 44 px targets. */
const PHONE_CHROME_HEIGHT = 46;
const MIN_WIDTH = 280;
const MIN_HEIGHT = 200;
/** Minimised windows whose content stays alive (display: none), newest first. */
const KEEP_ALIVE = { phone: 3, desktop: 8 };
/** Desktop: the dial and the workspace bar own the bottom, the header the top. */
const DESK_INSETS = { top: 64, left: 36, right: 16, bottom: 142 };

/**
 * How much of the top of the screen the Universe's own header owns.
 *
 * `.lcu` is `inset: 0` at z-index 480 and a phone conversation window is a
 * full-viewport sheet at `CHAT_WINDOW_Z` (520), so opening a conversation from
 * the Universe painted a sheet over the ENTIRE Universe — header, cards and
 * close control all disappeared behind the window, and the app looked as if
 * pressing a chat had closed the Universe.
 *
 * The sheet now starts below that header (`.lcu-main` 10px padding + the
 * `.lcu-head` 70px minimum, rounded up, plus the device's top safe area that
 * `.lcu` pads for) instead of over it, so the Universe stays on screen, keeps
 * its controls, and the conversation still owns the rest of the screen.
 */
const UNIVERSE_COMPACT_HEAD = 88;

type WindowMeta = { id: string; index: number; role: ReturnType<typeof participationFor>["role"]; label: string };

/** What is inside a window. Re-rendered by its own stores, never by its frame moving. */
const WindowBody = memo(
  function WindowBody({ render, meta, onClose }: { id: string; render: ModuleRenderer; fixed: boolean; meta: WindowMeta; onClose: () => void }) {
    return (
      <InModuleWindow.Provider value={true}>
        <ModuleWindowMeta.Provider value={meta}>
          <Suspense fallback={<WindowOpening />}>{render({ onClose })}</Suspense>
        </ModuleWindowMeta.Provider>
      </InModuleWindow.Provider>
    );
  },
  // A window resolved per id (`chat:<id>`) gets a new function each time and means the same thing.
  (a, b) => a.id === b.id && a.meta === b.meta && (a.render === b.render || !b.fixed),
);

/**
 * In the infinite strip a window can be lifted out of its page (a card, a
 * miniature, half the screen) and put back. Its content lives in one node that
 * is carried between the two, so lifting it out does not start it again.
 */
const StripBody = memo(
  function StripBody({ render, meta, onClose, outlet }: { id: string; render: ModuleRenderer; fixed: boolean; meta: WindowMeta; onClose: () => void; outlet: HTMLElement }) {
    return createPortal(
      <InModuleWindow.Provider value={true}>
        <ModuleWindowMeta.Provider value={meta}>
          <Suspense fallback={<WindowOpening />}>{render({ onClose })}</Suspense>
        </ModuleWindowMeta.Provider>
      </InModuleWindow.Provider>,
      outlet,
    );
  },
  (a, b) => a.id === b.id && a.meta === b.meta && a.outlet === b.outlet && (a.render === b.render || !b.fixed),
);

const CONTENT_STYLE = { flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", position: "relative", containerType: "inline-size", zoom: "var(--lelu-density, 1)" } as CSSProperties;

/** Carry a window's node into the frame it is shown in, keeping what was scrolled where it was. */
function Outlet({ node }: { node: HTMLElement }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const frame = ref.current;
    if (!frame || node.parentElement === frame) return;
    const scrolled = node.isConnected ? [node, ...node.querySelectorAll<HTMLElement>("*")].filter((el) => el.scrollTop > 0).map((el) => [el, el.scrollTop] as const) : [];
    const move = (frame as HTMLElement & { moveBefore?: (n: Node, c: Node | null) => void }).moveBefore;
    try {
      // Where the browser can move a node without resetting it, a page in it does not reload.
      if (move && node.isConnected) move.call(frame, node, null);
      else frame.appendChild(node);
    } catch {
      frame.appendChild(node);
    }
    for (const [el, top] of scrolled) el.scrollTop = top;
  });
  return <div ref={ref} className="lsw-outlet" />;
}

interface FloatingWindowProps {
  id: string;
  mod: ModuleState;
  render: ModuleRenderer;
  /** The renderer is one of the static map's (it never changes). */
  fixed: boolean;
  label: string;
  cascadeIndex: number;
  viewport: { width: number; height: number; offsetTop: number };
  safe: SafeInsets;
  /** The room docked and split windows divide. */
  area: Rect;
  form: WindowForm;
  /** Where the workspace plan put this window (absent: it is not on screen). */
  placement?: StewardPlacement;
  /** Open and running, but behind a tab, minimised or folded into the bar. */
  folded?: boolean;
  /** The window in front. */
  front: boolean;
  zBase?: number;
  /** Replaces the title bar on a phone sheet: the workspace bar with every open window. */
  sheetBar?: ReactNode;
  /** Windows sharing this frame as tabs. */
  frame?: string[];
  /** Full-screen windows, in order (a phone swipes along them). */
  sheets: string[];
  /** The open-windows preview: this window drawn live as a scaled card. */
  overviewCard?: OverviewCard;
  overviewZ?: number;
  /** The infinite strip: this window fills its page (the strip's one bar is its header). */
  pager?: boolean;
  /** Its content's own node, when it can be carried between the strip and a frame. */
  outlet?: HTMLElement;
  labelOf: (id: string) => string;
  control: WorkspaceControl;
  takeOver: (id: string) => void;
  onSwitch: (id: string) => void;
}

/**
 * ONE window: its frame, its title, its controls. What is inside it is the
 * application's (WindowBody).
 */
function FloatingModuleWindow({ id, mod, render, fixed, label, cascadeIndex, viewport, safe, area, form, placement, folded = false, front, zBase, sheetBar, frame, sheets, overviewCard, overviewZ, pager = false, outlet, labelOf, control, takeOver, onSwitch }: FloatingWindowProps) {
  const { minimizeModule, closeModule, openPanel, raiseModule } = useGenesisActions();
  const { change, restore } = control;
  /* The active layout's design language: every window speaks it (WP03). */
  const participation = participationFor(id);
  const cosmos = useCosmosLanguage(participation.role);
  const layoutStore = ModuleLayoutStore.getInstance();
  const layout = useSyncExternalStore(subscribeLayout, layoutSnapshot, layoutSnapshot);
  const entry = layout.entries.find((e) => e.moduleId === id);
  const pinned = entry?.pinned ?? false;
  const look = entry?.look ?? DEFAULT_LOOK;
  useEffect(() => layoutStore.ensure(id), [layoutStore, id]);

  const viewportWidth = viewport.width;
  const viewportHeight = viewport.height;
  /** The phone rule chat and surfaces use (chat/chatLayout): narrow, or a phone on its side. */
  const compactScreen = chatFillsScreen({ width: viewportWidth, height: viewportHeight });
  const stewardSheet = Boolean(placement?.sheet);
  const chatWindow = floatsAboveChat(id);
  /*
   * Pressing a chat opens the conversation OVER the Universe, which owns the
   * screen until it is closed. Reading its open state here is what lets the
   * sheet stop painting over the Universe's own header.
   */
  const universeOpen = useUniverseOpen();
  /**
   * On a phone a conversation (and what it produced: an artifact, a design)
   * IS the screen — the full visual viewport above the keyboard, not a
   * floating card beside a second composer. Desktop keeps free windows.
   */
  const phoneSheet = placement ? stewardSheet : compactScreen && chatWindow;
  /** Zero unless the sheet would otherwise bury the open Universe. */
  const universeHeadInset = phoneSheet && universeOpen ? UNIVERSE_COMPACT_HEAD : 0;
  // A chat window never sinks below the Universe overlay, not even when an
  // older session persisted a panel-level z-index for it.
  const zIndex = placement && zBase !== undefined
    ? zBase + placement.rank
    : chatWindow
      ? Math.max(CHAT_WINDOW_Z, mod.zIndex ?? CHAT_WINDOW_Z)
      : Math.max(APP_WINDOW_Z, mod.zIndex ?? APP_WINDOW_Z + cascadeIndex);

  const lastRect = useRef<Rect>({ x: 0, y: 0, width: Math.min(620, viewportWidth), height: Math.min(480, viewportHeight) });
  if (placement) lastRect.current = placement.rect;
  /** A phone miniature is the running window at a fraction of its size. */
  const mini = compactScreen && form === "compact" && !phoneSheet;
  const hand = useWindowHand({
    id,
    rect: lastRect.current,
    form,
    compact: compactScreen,
    viewport,
    safe,
    area,
    labelOf,
    takeOver,
    change,
    onTap: mini ? () => change(id, { form: "auto" }) : undefined,
  });
  const interacting = hand.live !== null;
  const rect = hand.live ?? lastRect.current;
  const position = { x: rect.x, y: rect.y };
  const size = { width: rect.width, height: rect.height };

  const windowRef = useRef<HTMLDivElement | null>(null);
  useWindowMotion(windowRef, {
    x: phoneSheet || pager ? 0 : position.x,
    y: phoneSheet || pager ? 0 : position.y,
    width: phoneSheet ? viewportWidth : pager ? 0 : size.width,
    height: phoneSheet ? viewportHeight : pager ? 0 : size.height,
    visible: !folded,
    page: pager,
    held: interacting || Boolean(overviewCard) || mini,
    sheet: phoneSheet,
    away: mod.presentation === "minimized",
  });
  const sheetHand = useSheetHand({ id, windowRef, enabled: phoneSheet && !overviewCard && !pager, sheets, width: viewportWidth, height: viewportHeight, onSwitch, change });

  const isExpanded = !compactScreen && (form === "expanded" || form === "fullscreen");
  const toggleExpand = () => (isExpanded ? restore(id) : change(id, { form: "expanded" }));
  const close = useCallback(() => closeModule(id), [closeModule, id]);

  /** Arrow keys on the title move the window; with Shift they resize it. */
  const onTitleKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || phoneSheet) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      WindowMenus.open(id, e.currentTarget);
      return;
    }
    const step = ({ ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] } as Record<string, [number, number]>)[e.key];
    if (!step) return;
    e.preventDefault();
    if (form === "auto") takeOver(id);
    const next = e.shiftKey
      ? { ...rect, width: Math.max(MIN_WIDTH, rect.width + step[0]), height: Math.max(MIN_HEIGHT, rect.height + step[1]) }
      : { ...rect, x: rect.x + step[0], y: rect.y + step[1] };
    change(id, { form: form === "compact" ? "compact" : "floating", rect: next });
  };

  /*
   * The window's quick ring (hold its icon); a tap opens the whole menu. A
   * snap here is a placement by hand, so it is kept like one.
   */
  const snap = (side: "left" | "right") => {
    const width = Math.max(MIN_WIDTH, Math.floor(viewportWidth / 2) - 12);
    change(id, { form: "floating", rect: { x: side === "left" ? 8 : Math.max(8, viewportWidth - width - 8), y: DESK_INSETS.top, width, height: viewportHeight - DESK_INSETS.top - DESK_INSETS.bottom } });
  };
  const half = (side: "left" | "right") => <svg width={18} height={14} viewBox="0 0 18 14" aria-hidden><rect x={0.75} y={0.75} width={16.5} height={12.5} rx={2.5} fill="none" stroke="currentColor" strokeWidth={1.5} /><rect x={side === "left" ? 2.5 : 9.5} y={2.5} width={6} height={9} rx={1} fill="currentColor" /></svg>;
  const windowItems: RadialItem[] = [
    ...(compactScreen
      ? []
      : [
          { id: "snap-left", label: "Snap to the left half", icon: half("left"), onSelect: () => snap("left") },
          { id: "snap-right", label: "Snap to the right half", icon: half("right"), onSelect: () => snap("right") },
          { id: "expand", label: isExpanded ? "Restore window" : "Expand", icon: isExpanded ? <Minimize2 size={17} aria-hidden /> : <Maximize2 size={17} aria-hidden />, onSelect: toggleExpand, active: isExpanded },
        ]),
    { id: "minimize", label: "Minimize — keeps running", icon: <Minus size={17} aria-hidden />, onSelect: () => minimizeModule(id) },
    { id: "pin", label: pinned ? "Unpin" : "Keep in place", icon: pinned ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />, onSelect: () => layoutStore.pin(id, !pinned), active: pinned },
    { id: "close", label: `Close ${label}`, icon: <X size={17} aria-hidden />, onSelect: close },
  ];
  const actionsHandle = (
    <RadialMenu id={`window-${id}`} label={`${label} window actions`} items={windowItems} onTap={() => WindowMenus.toggle(id, windowRef.current?.querySelector("[data-lelu-window-actions]"))}>
      {(trigger) => (
        <button type="button" {...trigger} data-lelu-window-actions={id} className="lsw-btn lsw-handle" aria-label={`${label} window actions`} title="Window shape and actions — hold for quick actions" style={trigger.style}>
          <WindowIcon id={id} />
        </button>
      )}
    </RadialMenu>
  );

  const title = frame ? (
    <div className="lsw-frame-tabs" role="tablist" aria-label="Tabs in this window">
      {frame.map((member) => (
        <button key={member} type="button" role="tab" className="lsw-frame-tab" aria-selected={member === id} data-frame-tab={member} onClick={() => (member === id ? undefined : raiseModule(member))}>
          <WindowIcon id={member} size={14} />
          <span>{labelOf(member)}</span>
        </button>
      ))}
    </div>
  ) : (
    <strong data-lelu-text="title" className="lsw-title">{label}</strong>
  );
  const status = mod.status === "idle" ? null : <i className="lsw-status" title={`status: ${mod.status}`} style={{ background: STATUS_DOT[mod.status] ?? "#64748b" }} />;

  const glassChrome = (
    <div
      data-lelu-module-chrome={id}
      className="lsw-chrome"
      data-phone={compactScreen ? "" : undefined}
      tabIndex={0}
      role="group"
      aria-label={`${label} title bar: arrow keys move, Shift and arrow keys resize, Enter opens the window menu`}
      onKeyDown={onTitleKey}
      onDoubleClick={(e) => {
        if (!compactScreen && !(e.target as HTMLElement).closest("button")) toggleExpand();
      }}
      {...hand.title}
      style={{ height: compactScreen ? PHONE_CHROME_HEIGHT : CHROME_HEIGHT, touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}
    >
      {actionsHandle}
      {title}
      {status}
      {compactScreen ? (
        <>
          {chatWindow || size.width < 330 ? null : (
            // The chat waits underneath: one tap back to it, and this keeps running.
            <button
              type="button"
              className="lsw-btn"
              title="Back to the chat — this keeps running"
              aria-label="Back to chat"
              onClick={() => {
                minimizeModule(id);
                openPanel("chat");
              }}
            >
              <WindowIcon id="chat" size={17} />
            </button>
          )}
          <button type="button" className="lsw-btn" aria-label={`${label} window menu`} aria-haspopup="dialog" data-lelu-window-menu-open={id} onClick={(e) => WindowMenus.toggle(id, e.currentTarget)}><Ellipsis size={18} aria-hidden /></button>
        </>
      ) : (
        <>
          {pinned ? <button type="button" className="lsw-btn" title="Unpin — it may be rearranged again" aria-label={`Unpin ${label}`} aria-pressed data-lelu-module-pin={id} onClick={() => layoutStore.pin(id, false)}><Pin size={14} aria-hidden /></button> : null}
          <button type="button" className="lsw-btn" title="Window shape and actions" aria-label={`${label} window menu`} aria-haspopup="dialog" data-lelu-window-menu-open={id} onClick={(e) => WindowMenus.toggle(id, e.currentTarget)}><Ellipsis size={16} aria-hidden /></button>
          <button type="button" className="lsw-btn" title="Minimize — keeps running" aria-label={`Minimize ${label}`} onClick={() => minimizeModule(id)}><Minus size={16} aria-hidden /></button>
          <button type="button" className="lsw-btn" title={isExpanded ? "Restore window" : "Expand"} aria-label={isExpanded ? "Restore" : "Expand"} onClick={toggleExpand}>{isExpanded ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}</button>
        </>
      )}
      <button type="button" className="lsw-btn" title="Close" aria-label={`Close ${label}`} onClick={close}><X size={compactScreen ? 18 : 16} aria-hidden /></button>
    </div>
  );

  /*
   * Every composition other than the original glass draws its own bar — a
   * different arrangement, the same actions (LanguageWindowChrome). A phone's
   * half or card has room for one bar: the shared one.
   */
  const chrome =
    cosmos.composition.id === "glass" || compactScreen || frame ? (
      glassChrome
    ) : (
      <LanguageWindowChrome
        id={id}
        label={label}
        composition={cosmos.composition}
        role={participation.role}
        index={cascadeIndex + 1}
        status={mod.status}
        pinned={pinned}
        isExpanded={isExpanded}
        compactScreen={compactScreen}
        actionsHandle={actionsHandle}
        onPointerDown={hand.title.onPointerDown}
        onPointerMove={hand.title.onPointerMove}
        onPointerUp={hand.title.onPointerUp}
        onPin={() => layoutStore.pin(id, !pinned)}
        onMinimize={() => minimizeModule(id)}
        onToggleExpand={toggleExpand}
        onClose={close}
        onBackToChat={() => {
          minimizeModule(id);
          openPanel("chat");
        }}
      />
    );
  const windowMeta = useMemo(() => ({ id, index: cascadeIndex + 1, role: participation.role, label }), [id, cascadeIndex, participation.role, label]);
  /** What the language knows about this window, for its stylesheet and for tests. */
  const cosmosAttrs = {
    "data-cosmos-role": participation.role,
    "data-cosmos-impl": participation.implementation,
    "data-cosmos-index": cascadeIndex + 1,
  };
  /** The hanging-scroll composition titles a window vertically, beside its content. */
  const verticalTitle =
    cosmos.composition.chrome.title === "vertical" ? (
      <div className="cl-vertical-title" aria-hidden data-cl-vertical-title>
        <span>{label}</span>
        <i className="cl-hanko">{label.slice(0, 1)}</i>
      </div>
    ) : null;

  const header = stewardSheet && sheetBar ? sheetBar : chrome;
  const edges: ResizeEdge[] = phoneSheet || pager || overviewCard || mini || !["auto", "floating"].includes(form) ? [] : !compactScreen ? RESIZE_EDGES : form === "floating" ? ["se", "sw"] : [];
  const miniScale = MINI.width / viewportWidth;

  return (
    <div
      data-lelu-module-window={id}
      data-lelu-module-host={id}
      ref={windowRef}
      className="lsw"
      data-lelu-module-presentation={isExpanded ? "expanded" : "inline"}
      data-presentation={isExpanded ? "expanded" : "inline"}
      data-lelu-surface="window"
      data-lelu-window={id}
      data-form={form}
      data-look={look}
      data-front={front ? "" : undefined}
      /* Shares the screen: what is behind it is still in use. */
      data-lelu-partial={compactScreen && !phoneSheet && !pager ? "" : undefined}
      {...cosmosAttrs}
      data-lelu-fullscreen={phoneSheet ? "" : undefined}
      data-lelu-steward={placement ? (stewardSheet ? "sheet" : "placed") : undefined}
      data-lelu-steward-rect={placement ? `${placement.rect.x},${placement.rect.y},${placement.rect.width},${placement.rect.height}` : undefined}
      data-lelu-folded={folded ? "" : undefined}
      data-lelu-interacting={interacting ? "" : undefined}
      data-lelu-overview-card={overviewCard ? "" : undefined}
      data-lelu-pager={pager ? "" : undefined}
      aria-hidden={overviewCard ? true : folded || undefined}
      style={{
        position: "fixed",
        left: position.x,
        top: position.y + (compactScreen ? viewport.offsetTop : 0),
        width: size.width,
        height: size.height,
        ...(phoneSheet
          ? {
              left: 0,
              top: viewport.offsetTop,
              width: viewportWidth,
              height: viewportHeight,
              borderRadius: 0,
              paddingTop: "env(safe-area-inset-top, 0px)",
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
              paddingLeft: "env(safe-area-inset-left, 0px)",
              paddingRight: "env(safe-area-inset-right, 0px)",
              boxSizing: "border-box" as const,
              /*
               * Clear the Universe's header (see UNIVERSE_COMPACT_HEAD). The
               * header sits below the device's top safe area (`.lcu` pads for
               * it), so the clearance is the header plus that inset: a bare 88
               * left a notched iPhone's header partly buried. With the
               * Universe closed this is empty and the sheet keeps the whole
               * visual viewport, so a conversation opened straight from Home
               * is unchanged.
               */
              ...(universeHeadInset
                ? {
                    top: `calc(${viewport.offsetTop}px + ${universeHeadInset}px + env(safe-area-inset-top, 0px))`,
                    height: `calc(${viewportHeight}px - ${universeHeadInset}px - env(safe-area-inset-top, 0px))`,
                    // The safe area is above the sheet now, not underneath it.
                    paddingTop: 0,
                  }
                : null),
            }
          : {}),
        ...(stewardSheet
          ? {
              left: 0,
              top: viewport.offsetTop,
              width: viewportWidth,
              height: viewportHeight,
              paddingTop: "env(safe-area-inset-top, 0px)",
              border: "none",
            }
          : {}),
        zIndex: interacting ? zIndex + 1 : zIndex,
        pointerEvents: "auto",
        display: folded ? "none" : "flex",
        flexDirection: "column",
        background: `var(--lelu-surface-bg, ${genesisTheme.glass.panel})`,
        overflow: "hidden",
        // A phone's lower half reaches the bottom edge; its content does not.
        ...(compactScreen && !phoneSheet && !mini && position.y + size.height >= viewportHeight - 1 ? { paddingBottom: "env(safe-area-inset-bottom, 0px)", boxSizing: "border-box" as const } : {}),
        ...(mini && !overviewCard
          ? {
              left: 0,
              top: viewport.offsetTop,
              width: viewportWidth,
              height: Math.round(MINI.height / miniScale),
              transform: `translate(${position.x}px, ${position.y}px) scale(${miniScale})`,
              transformOrigin: "0 0",
              borderRadius: Math.round(18 / miniScale),
              transition: interacting ? "none" : "transform 280ms cubic-bezier(.22,1,.36,1)",
            }
          : {}),
        /*
         * The open-windows preview: the SAME running window, scaled into its
         * card. Nothing is re-mounted or captured, so the preview is live;
         * the card above it (WindowOverviewLayer) takes the taps.
         */
        ...(overviewCard
          ? {
              display: "flex",
              ...(compactScreen ? { width: viewportWidth, height: viewportHeight } : {}),
              transform: `translate(${overviewCard.x}px, ${overviewCard.y}px) scale(${overviewCard.scale})`,
              transformOrigin: "0 0",
              top: 0,
              left: 0,
              pointerEvents: "none" as const,
              borderRadius: Math.round(16 / overviewCard.scale),
              boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
              zIndex: overviewZ ?? zIndex,
              transition: "transform 260ms cubic-bezier(.22,1,.36,1), border-radius 260ms ease",
            }
          : {}),
        /* The infinite strip: the page is the frame; the window fills it. */
        ...(pager
          ? {
              position: "relative" as const,
              left: "auto",
              top: "auto",
              width: "100%",
              height: "100%",
              display: "flex",
              zIndex: "auto" as unknown as number,
              transform: "none",
              transition: "none",
              paddingTop: 0,
              borderRadius: 0,
            }
          : {}),
      }}
    >
      {/* In the infinite strip the strip's one bar is every page's header. */}
      {pager ? null : stewardSheet ? <div className="lsw-sheetbar" {...sheetHand}>{header}</div> : header}
      {verticalTitle}
      {/* position: relative contains panels' absolutely-positioned layers
          (e.g. the browser's overlays) inside the content area, so they can
          never paint over the title bar and steal its drag gesture. */}
      {outlet ? (
        <Outlet node={outlet} />
      ) : (
        <div data-lelu-module-content={id} data-lelu-content-kind={kindOf(id)} style={CONTENT_STYLE}>
          <WindowBody id={id} render={render} fixed={fixed} meta={windowMeta} onClose={close} />
        </div>
      )}
      {edges.map((edge) => (
        <div key={edge} className="lsw-edge" data-edge={edge} data-phone={compactScreen ? "" : undefined} aria-hidden {...hand.edge(edge)} />
      ))}
      {/* A miniature is all handle: drag it anywhere, tap it to open it. */}
      {mini && !overviewCard ? (
        <div className="lsw-mini" data-lelu-mini={id} role="button" tabIndex={0} aria-label={`Open ${label}`} {...hand.title} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") change(id, { form: "auto" }); }}>
          <button type="button" className="lsw-btn" style={{ transform: `scale(${1 / miniScale})` }} aria-label={`Close ${label}`} onClick={close}><X size={16} aria-hidden /></button>
        </div>
      ) : null}
    </div>
  );
}

/** The line between two parts of the screen: drag it, or focus it and use the arrow keys. */
function Divider({ divider, compact, offsetTop, zIndex, label, onShare, onDone }: {
  divider: SpatialDivider;
  compact: boolean;
  offsetTop: number;
  zIndex: number;
  label: string;
  onShare: (share: number) => void;
  onDone: (share: number, velocity: number) => void;
}) {
  const held = useRef<{ share: number; t: number; at: number; v: number; area: Rect } | null>(null);
  const { edge, rect, area } = divider;
  const across = edge === "left" || edge === "right";
  const reach = compact ? 14 : 4;
  const read = (e: ReactPointerEvent) => shareAt(edge, { x: e.clientX, y: e.clientY - offsetTop }, held.current?.area ?? area);
  const now = across ? (edge === "left" ? rect.x - area.x : area.x + area.width - rect.x - rect.width) / area.width : (edge === "top" ? rect.y - area.y : area.y + area.height - rect.y - rect.height) / area.height;
  const nudge = (d: number) => onDone(Math.max(0.2, Math.min(0.8, now + d)), 0);
  return (
    <div
      className="lsw-divider"
      data-across={across ? "" : undefined}
      data-lelu-divider={divider.id}
      role="separator"
      tabIndex={0}
      aria-orientation={across ? "vertical" : "horizontal"}
      aria-valuemin={20}
      aria-valuemax={80}
      aria-valuenow={Math.round(now * 100)}
      aria-label={label}
      style={{ zIndex, left: rect.x - (across ? reach : 0), top: rect.y + offsetTop - (across ? 0 : reach), width: rect.width + (across ? reach * 2 : 0), height: rect.height + (across ? 0 : reach * 2) }}
      onPointerDown={(e) => {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the drag still works */ }
        held.current = { share: now, t: e.timeStamp, at: across ? e.clientX : e.clientY, v: 0, area };
      }}
      onPointerMove={(e) => {
        const h = held.current;
        if (!h) return;
        const at = across ? e.clientX : e.clientY;
        if (e.timeStamp > h.t) h.v = 0.6 * ((at - h.at) / (e.timeStamp - h.t)) + 0.4 * h.v;
        h.t = e.timeStamp;
        h.at = at;
        h.share = read(e);
        onShare(h.share);
      }}
      onPointerUp={(e) => {
        const h = held.current;
        if (!h) return;
        // The raw position, not the clamped one: past an edge means something.
        const y = e.clientY - offsetTop;
        const raw = across ? h.share : edge === "bottom" ? (h.area.y + h.area.height - y) / h.area.height : (y - h.area.y) / h.area.height;
        held.current = null;
        onDone(raw, h.v);
      }}
      onPointerCancel={() => { const h = held.current; held.current = null; if (h) onDone(h.share, 0); }}
      onDoubleClick={() => onDone(0.5, 0)}
      onKeyDown={(e) => {
        const grow = across ? (edge === "left" ? "ArrowRight" : "ArrowLeft") : edge === "top" ? "ArrowDown" : "ArrowUp";
        const less = across ? (edge === "left" ? "ArrowLeft" : "ArrowRight") : edge === "top" ? "ArrowUp" : "ArrowDown";
        if (e.key === grow) nudge(0.04);
        else if (e.key === less) nudge(-0.04);
        else return;
        e.preventDefault();
      }}
    >
      <i aria-hidden />
    </div>
  );
}

function SnapOutline({ zIndex }: { zIndex: number }) {
  const hint = useSnapHint();
  if (!hint) return null;
  return (
    <div className="lsw-snap" data-lelu-snap-hint style={{ zIndex, left: hint.rect.x, top: hint.rect.y, width: hint.rect.width, height: hint.rect.height }} aria-hidden>
      <span>{hint.label}</span>
    </div>
  );
}

export default function GenesisModuleHost({
  renderers,
  resolve,
  labelFor,
}: {
  renderers: ModuleRenderers;
  /** Renderer for ids a static map cannot enumerate (`chat:<id>`). */
  resolve?: (id: string) => ModuleRenderer | undefined;
  /** Live label for a dynamic id (a conversation's own title). */
  labelFor?: (id: string) => string | undefined;
}) {
  const { state } = useGenesisState();
  const hostActions = useGenesisActions();
  const universeOpen = useUniverseOpen();
  const viewport = useStewardViewport();
  const safe = useSafeInsets(`${viewport.width > viewport.height}`);
  const pagerMode = usePagerMode();
  const pagerCurrent = useSyncExternalStore(InfinitePagerStore.subscribe, () => InfinitePagerStore.get().current, () => InfinitePagerStore.get().current);
  const steward = useSyncExternalStore(WorkspaceStewardStore.subscribe, WorkspaceStewardStore.get, WorkspaceStewardStore.get);
  const layout = useSyncExternalStore(subscribeLayout, layoutSnapshot, layoutSnapshot);
  const signals = useWindowSignals();
  const compact = isCompact(viewport);
  /** A divider being dragged: shown at once, written when it is let go. */
  /** "Leave empty" lasts until the screen is divided again. */
  const [leftEmpty, setLeftEmpty] = useState(false);
  const [sharing, setSharing] = useState<{ id: string; share: number } | null>(null);

  const sequence = useMemo(() => layout.entries.map((e) => e.moduleId), [layout]);
  const inOrder = (a: string, b: string) => {
    const at = (id: string) => (sequence.indexOf(id) < 0 ? sequence.length : sequence.indexOf(id));
    return at(a) - at(b);
  };
  const entries = Object.entries(state.modules) as Array<[string, ModuleState]>;
  const has = (id: string) => id !== EARTH_MODULE_ID && Boolean(renderers[id] ?? resolve?.(id));
  // Eagle Eye is NOT a window: it is the ONE 3D Earth in the planet view with a thin control strip over
  // it. A window put an opaque page between the viewer and the planet — the "separate browser".
  const earthOpen = entries.some(([id, m]) => id === EARTH_MODULE_ID && (m.presentation === "inline" || m.presentation === "expanded"));
  const floating = entries.filter(([id, m]) => (m.presentation === "inline" || m.presentation === "expanded") && has(id));
  const { closeModule: closeEarth } = hostActions;
  // Minimized modules are still-running windows; the bar holds their tabs.
  // Counting them here is the P3 fix: a sole minimized window must not hide
  // the WorkspaceBar until another window opens.
  const minimizedIds = entries.filter(([, m]) => m.presentation === "minimized").map(([id]) => id);
  const labelOf = (id: string) =>
    labelFor?.(id) ?? MODULE_CATALOG.find((m) => m.id === id)?.label ?? id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const labels = useRef(labelOf);
  labels.current = labelOf;
  const stableLabel = useCallback((id: string) => labels.current(id), []);
  const control = useWorkspaceControl(stableLabel);

  /*
   * A window minimised this session keeps its content: what was being done in
   * it is there when it comes back. After a reload it starts when it is opened.
   */
  const alive = useRef(new Set<string>());
  for (const [id] of floating) alive.current.add(id);
  const kept = entries
    .filter(([id, m]) => m.presentation === "minimized" && alive.current.has(id) && has(id))
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
    .slice(0, compact ? KEEP_ALIVE.phone : KEEP_ALIVE.desktop)
    .map(([id]) => id);
  for (const id of alive.current) if (!kept.includes(id) && !floating.some(([f]) => f === id)) alive.current.delete(id);
  const mounted = entries.filter(([id]) => kept.includes(id) || floating.some(([f]) => f === id));

  const pagerOn = pagerMode !== "off" && compact;
  const formOfEntry = (id: string) => layout.entries.find((e) => e.moduleId === id)?.form;
  /** Lifted out of the infinite strip: a card, a miniature, half the screen. */
  const lifted = (id: string) => pagerOn && ["floating", "compact", "docked", "split"].includes(formOfEntry(id) ?? "");
  const typingIn = useTypingWindow(compact, viewport.height);
  const barless = pagerOn || floating.length + minimizedIds.length === 1;

  /*
   * ONE plan for the whole workspace (WindowForms → WorkspaceSteward).
   * Recomputed on every open/close/raise, viewport change, measured overflow
   * or change of form — locally, in microseconds, with no model involved.
   */
  const floatKey = floating.map(([id, m]) => `${id}:${m.presentation}:${m.zIndex ?? 0}:${m.updatedAt}`).join("|");
  const insets = useMemo(
    () => (compact ? { top: 0 } : universeOpen ? { top: 84, left: 16, right: 16, bottom: 64 } : DESK_INSETS),
    [compact, universeOpen],
  );
  const area = useMemo(() => {
    const room = workArea(viewport, insets);
    const top = compact && !barless ? 52 + safe.top : compact ? safe.top : 0;
    return { ...room, y: room.y + top, height: room.height - top };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewport.width, viewport.height, insets, compact, barless, safe]);
  const plan = useMemo(() => {
    // Phone: the most recently opened window, if it was opened to fill the
    // screen, does — whatever arrangement the others are in. (Not while the
    // screen is divided: a press in one half must not take the other away.)
    const top = [...floating].sort((a, b) => (b[1].zIndex ?? 0) - (a[1].zIndex ?? 0) || b[1].updatedAt - a[1].updatedAt)[0];
    const divided = floating.some(([id]) => ["docked", "split"].includes(formOfEntry(id) ?? ""));
    const filling = compact && !divided && top && top[1].presentation === "expanded" && !formOfEntry(top[0]) ? top[0] : undefined;
    const windows: SpatialWindow[] = floating.map(([id, m]) => {
      const entry = layout.entries.find((e) => e.moduleId === id);
      // The keyboard is up: the window being typed into has what is left of the screen.
      const divides = entry?.form === "docked" || entry?.form === "split";
      return {
        id,
        label: labelOf(id),
        order: (m.zIndex ?? 0) * 1e13 + m.updatedAt,
        presentation: m.presentation === "expanded" ? "expanded" : "inline",
        rect: entry?.manual ? entry.rect : null,
        manual: entry?.manual ?? false,
        pinned: entry?.pinned ?? false,
        neededWidth: steward.needs[id],
        form: typingIn && divides ? undefined : entry?.form,
        edge: entry?.edge,
        share: sharing?.id === id ? sharing.share : entry?.share,
        group: entry?.group,
      };
    });
    return planSpatial({
      viewport,
      windows,
      mode: filling ? "fullscreen" : steward.mode,
      focusId: filling ?? (steward.focusId && windows.some((w) => w.id === steward.focusId) ? steward.focusId : null),
      focusIds: filling ? [filling] : steward.focusIds,
      insets,
      sequence,
      safe,
      barless,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floatKey, viewport.width, viewport.height, steward.mode, steward.focusId, steward.focusIds, steward.needs, insets, layout, sharing, typingIn, safe, barless]);

  /* Record what the steward decided and why — visible proof, zero model calls. */
  const planSignature = `${plan.layout}|${Object.keys(plan.placements).join(",")}|${plan.tabs.join(",")}`;
  useEffect(() => {
    if (!floating.length) return;
    WorkspaceStewardStore.record({ by: "auto", what: `${plan.layout} · ${Object.keys(plan.placements).length} shown${plan.tabs.length ? ` · ${plan.tabs.length} tabbed` : ""}`, reasons: plan.reasons });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planSignature]);

  /* Content wider than its window is measured, so the next plan gives it room. */
  useContentOverflowWatch(floatKey);

  /* "Filled the phone" does not mean "expanded" on a larger screen. */
  const wasCompact = useRef(compact);
  useEffect(() => {
    if (wasCompact.current && !compact) for (const [id, m] of floating) if (m.presentation === "expanded") hostActions.setModulePresentation(id, "inline");
    wasCompact.current = compact;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  /* Pressing anywhere in a window brings it to the front (a card in the strip included). */
  const modulesRef = useRef(state.modules);
  modulesRef.current = state.modules;
  useEffect(() => {
    const onPress = (e: PointerEvent) => {
      const id = (e.target as Element | null)?.closest?.<HTMLElement>("[data-lelu-module-window]")?.dataset.leluModuleWindow;
      if (!id || !modulesRef.current[id]) return;
      const top = Math.max(...Object.values(modulesRef.current).filter((m) => m.presentation === "inline" || m.presentation === "expanded").map((m) => m.zIndex ?? 0));
      if ((modulesRef.current[id].zIndex ?? 0) < top || modulesRef.current[id].zIndex === undefined) hostActions.raiseModule(id);
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, [hostActions]);

  const vacant = Boolean(plan.vacant);
  useEffect(() => {
    if (!vacant) setLeftEmpty(false);
  }, [vacant]);

  const planRef = useRef(plan);
  planRef.current = plan;
  const takeOver = useCallback((moving: string) => {
    const { placements, forms } = planRef.current;
    const others = Object.fromEntries(Object.entries(placements).filter(([id]) => id !== moving && forms[id] === "auto").map(([id, p]) => [id, p.rect]));
    ModuleLayoutStore.getInstance().hold(others);
    if (WorkspaceStewardStore.get().mode !== "auto") WorkspaceStewardStore.setMode("auto", null, []);
  }, []);
  const onSwitch = useCallback((id: string) => {
    hostActions.raiseModule(id);
    WorkspaceStewardStore.setFocus(id);
  }, [hostActions]);

  /* Every open window as a live card (an app switcher on a phone, an overview on a desktop). */
  const overviewOpen = useWindowOverviewOpen();
  /* The infinite strip (Infinite Scroll / Infinite Chat layouts, on a phone). */
  const chatPage = pagerMode === "chat" && state.activeConversationId ? chatWindowId(state.activeConversationId) : null;
  const ensuredChat = useRef<string | null>(null);
  useEffect(() => {
    // Infinite Chat: her conversation is always a page — opened once per
    // conversation, so closing it is respected until the conversation changes.
    if (!pagerOn || !chatPage || ensuredChat.current === chatPage) return;
    ensuredChat.current = chatPage;
    if (!floating.some(([id]) => id === chatPage)) {
      // Opening her conversation is the layout's doing, not a tap: when the
      // strip already has pages (a reload, a layout switch) it stays put.
      if (floating.length > 0) InfinitePagerStore.quietRaise(chatPage);
      hostActions.openModule(chatPage);
    }
  }, [pagerOn, chatPage]);
  const pages = floating.filter(([id]) => !lifted(id));
  const previewable = floating.length + minimizedIds.length > 0;
  const overviewOn = overviewOpen && previewable && !(pagerOn && pages.length > 0);
  useEffect(() => {
    if (overviewOpen && !previewable) WindowOverview.set(false);
  }, [overviewOpen, previewable]);

  /* One node per window's content while the strip is on (see StripBody). */
  const outlets = useRef(new Map<string, HTMLElement>());
  const outletOf = (id: string): HTMLElement => {
    let node = outlets.current.get(id);
    if (!node) {
      node = document.createElement("div");
      node.dataset.leluModuleContent = id;
      node.dataset.leluContentKind = kindOf(id);
      node.style.cssText = "flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;position:relative;container-type:inline-size;zoom:var(--lelu-density, 1)";
      outlets.current.set(id, node);
    }
    return node;
  };
  for (const id of outlets.current.keys()) if (!pagerOn || !mounted.some(([m]) => m === id)) outlets.current.delete(id);
  const metas = useRef(new Map<string, WindowMeta>());
  const metaOf = (id: string, index: number): WindowMeta => {
    const label = labelOf(id);
    const was = metas.current.get(id);
    if (was && was.label === label && was.index === index + 1) return was;
    const next = { id, index: index + 1, role: participationFor(id).role, label };
    metas.current.set(id, next);
    return next;
  };

  if (state.minimized) return null;

  const count = floating.length;
  const zBase = universeOpen ? CHAT_WINDOW_Z : APP_WINDOW_Z;
  /** Above every window, card and miniature of the plan (planSpatial layers them in threes). */
  const zTop = zBase + (count + minimizedIds.length) * 3 + 4;
  // Above every sheet AND her companion presence beside it (z 530), so the
  // preview is the whole screen while it is open; she stays mounted under it.
  const overviewZ = Math.max(zTop + 20, 600);
  const menuZ = Math.max(overviewZ + 10, 900);
  const byRecency = [...floating].sort((a, b) => (b[1].zIndex ?? 0) - (a[1].zIndex ?? 0) || b[1].updatedAt - a[1].updatedAt).map(([id]) => id);
  const ordered = floating.map(([id]) => id).sort(inOrder);
  const shownIds = Object.keys(plan.placements);
  const cards = !overviewOn
    ? []
    : compact
      ? overviewCards(ordered, viewport.width, viewport.height)
      : overviewDesk(ordered.map((id) => ({ id, width: plan.placements[id]?.rect.width ?? 620, height: plan.placements[id]?.rect.height ?? 480 })), viewport.width, viewport.height);
  const tabbed = new Set(plan.tabs);
  const sheetOnScreen = !compact || Object.values(plan.placements).some((p) => p.sheet);
  const barView = workspaceBarVisibility({
    compact: plan.compact,
    layout: plan.layout,
    floatingCount: count,
    minimizedCount: minimizedIds.length,
    sheetOnScreen: compact && !typingIn ? sheetOnScreen : undefined,
  });
  const bar = (
    <WorkspaceBar
      compact={plan.compact}
      ids={ordered}
      shown={shownIds}
      labelOf={labelOf}
      signalOf={signals}
      mode={steward.mode}
      layout={plan.layout}
      reasons={plan.reasons}
      activeId={pagerOn ? pagerCurrent : undefined}
    />
  );
  /** Windows that would fill the phone, in order: the ones a swipe on the bar moves along. */
  const sheets = compact ? ordered.filter((id) => !["floating", "compact", "docked", "split"].includes(plan.forms[id] ?? "auto") && !(tabbed.has(id) && Object.values(plan.frames).some((f) => f.includes(id)))) : [];
  const fullSheet = (id: string): StewardPlacement | undefined =>
    // Waiting beside the one on screen: laid out full size, so a swipe shows it at once.
    sheetOnScreen && sheets.includes(id) ? { id, rect: { x: 0, y: 0, width: viewport.width, height: viewport.height }, rank: 0, sheet: true } : undefined;

  const factsOf = (id: string): WindowMenuFacts => {
    const entry = layout.entries.find((e) => e.moduleId === id);
    return { form: entry?.form ?? (entry?.manual ? "floating" : "auto"), edge: entry?.edge, look: entry?.look, pinned: entry?.pinned ?? false, frame: Object.values(plan.frames).find((f) => f.includes(id)) ?? [] };
  };
  const menu = (
    <WindowMenu
      compact={compact}
      viewport={viewport}
      factsOf={factsOf}
      labelOf={labelOf}
      onChange={control.change}
      onOverview={() => WindowOverview.set(true)}
      zIndex={menuZ}
      openIds={ordered}
    />
  );

  const earthRender = renderers[EARTH_MODULE_ID];
  // Eagle Eye is the one 3D Earth with a thin strip over it, not a page: it is
  // drawn the same way whether the windows are sheets or the infinite strip.
  const earthHud = earthOpen && earthRender && !universeOpen ? (
    <div
      data-lelu-earth-hud
      style={{ position: "fixed", left: 0, right: 0, height: 150, top: "calc(100dvh - 350px - env(safe-area-inset-bottom, 0px))", zIndex: zBase, pointerEvents: "none" }}
    >
      <Suspense fallback={null}>{earthRender({ onClose: () => closeEarth(EARTH_MODULE_ID) })}</Suspense>
      <button
        type="button"
        aria-label="Close Eagle Eye"
        onClick={() => closeEarth(EARTH_MODULE_ID)}
        style={{ position: "absolute", right: 12, bottom: 4, zIndex: 30, pointerEvents: "auto", minHeight: 44, padding: "0 16px", borderRadius: 999, border: "1px solid rgba(103,232,249,0.5)", background: "rgba(2,8,23,0.88)", color: "#a5f3fc", font: "600 12px system-ui, sans-serif" }}
      >
        ✕ Eagle Eye
      </button>
    </div>
  ) : null;

  const renderWindow = ([id, mod]: [string, ModuleState], index: number, asPage = false) => {
    const render = renderers[id] ?? resolve?.(id);
    if (!render) return null;
    const minimized = mod.presentation === "minimized";
    const placement = plan.placements[id];
    return (
      <BrowserThemeScope key={id} windowId={id}>
      <FloatingModuleWindow
        id={id}
        mod={mod}
        render={render}
        fixed={Boolean(renderers[id])}
        label={labelOf(id)}
        cascadeIndex={index}
        viewport={viewport}
        safe={safe}
        area={area}
        form={asPage ? "auto" : plan.forms[id] ?? "auto"}
        placement={placement ?? (minimized || asPage ? undefined : fullSheet(id))}
        folded={asPage ? false : minimized || !placement}
        front={byRecency[0] === id}
        zBase={zBase}
        sheetBar={barView.sheetCarried ? bar : undefined}
        frame={plan.frames[id]}
        sheets={sheets}
        overviewCard={asPage ? undefined : cards.find((c) => c.id === id)}
        overviewZ={overviewZ}
        pager={asPage}
        outlet={pagerOn ? outletOf(id) : undefined}
        labelOf={stableLabel}
        control={control}
        takeOver={takeOver}
        onSwitch={onSwitch}
      />
      </BrowserThemeScope>
    );
  };
  const dividers = plan.dividers.map((d) => (
    <Divider
      key={d.id}
      divider={d}
      compact={compact}
      offsetTop={compact ? viewport.offsetTop : 0}
      zIndex={zBase + count}
      label={`Resize ${labelOf(d.id)}`}
      onShare={(share) => setSharing({ id: d.id, share })}
      onDone={(share, velocity) => {
        setSharing(null);
        const entry = layout.entries.find((e) => e.moduleId === d.id);
        const vertical = d.edge === "top" || d.edge === "bottom";
        const rest = compact && vertical ? dockRelease(share, velocity, d.edge as "top" | "bottom") : null;
        if (rest === "sheet") return control.change(d.id, { form: "auto" });
        if (rest === "minimize") {
          // Two halves: the line pushed past the end gives the whole screen to the other one.
          const other = Object.entries(plan.forms).find(([id, f]) => id !== d.id && (f === "docked" || f === "split") && plan.placements[id])?.[0];
          return other ? control.change(other, { form: "auto" }) : control.change(d.id, { state: "minimized" });
        }
        control.change(d.id, { form: entry?.form === "split" && !compact ? "split" : "docked", edge: d.edge, share: rest ? rest.share : share });
      }}
    />
  ));

  const beside = plan.vacant && !leftEmpty && !typingIn ? (
    <VacantHalf
      rect={plan.vacant}
      offsetTop={viewport.offsetTop}
      zIndex={zBase}
      open={floating.map(([id]) => id)}
      canOpen={(id) => Boolean(renderers[id])}
      onOpen={(id) => {
        hostActions.openModule(id);
        hostActions.setModulePresentation(id, "inline");
      }}
      onHide={() => setLeftEmpty(true)}
    />
  ) : null;

  if (pagerOn && pages.length > 0) {
    const windows: Record<string, ReactNode> = Object.fromEntries(pages.map((pair, index) => [pair[0], renderWindow(pair, index, true)]));
    // Halves of the screen held by lifted windows are the strip's no longer.
    const held = Object.values(plan.placements).filter((p) => ["docked", "split"].includes(plan.forms[p.id]));
    const above = Math.max(0, ...held.filter((p) => p.rect.y <= safe.top + 1 && p.rect.width >= viewport.width).map((p) => p.rect.y + p.rect.height));
    const below = Math.max(0, ...held.filter((p) => p.rect.y > safe.top + 1).map((p) => viewport.height - p.rect.y));
    const strip = CHAT_WINDOW_Z + 5;
    return (
      <>
        {earthHud}
        {mounted.map(([id], index) => {
          const render = renderers[id] ?? resolve?.(id);
          return render ? <StripBody key={id} id={id} render={render} fixed={Boolean(renderers[id])} meta={metaOf(id, index)} onClose={() => hostActions.closeModule(id)} outlet={outletOf(id)} /> : null;
        })}
        <InfinitePager
          windows={windows}
          open={pages.map(([id]) => id)}
          pinned={chatPage && !lifted(chatPage) ? chatPage : null}
          top={byRecency.find((id) => !lifted(id)) ?? null}
          bar={bar}
          zIndex={strip}
          room={{ top: above, bottom: below }}
          onActivate={(id) => {
            hostActions.raiseModule(id);
            WorkspaceStewardStore.setFocus(id);
          }}
          reopen={(id) => hostActions.openModule(id)}
          canOpen={(id) => Boolean(renderers[id] ?? resolve?.(id))}
          labelOf={labelOf}
        />
        <div className="lsw-lifted" style={{ zIndex: strip + 1 }}>
          {floating.filter(([id]) => lifted(id)).map((pair, index) => renderWindow(pair, index))}
          {dividers}
          <SnapOutline zIndex={zTop} />
        </div>
        {menu}
      </>
    );
  }

  return (
    <>
      {earthHud}
      {pagerOn
        ? mounted.map(([id], index) => {
            const render = renderers[id] ?? resolve?.(id);
            return render ? <StripBody key={`body-${id}`} id={id} render={render} fixed={Boolean(renderers[id])} meta={metaOf(id, index)} onClose={() => hostActions.closeModule(id)} outlet={outletOf(id)} /> : null;
          })
        : null}
      {mounted.map((pair, index) => renderWindow(pair, index))}
      {overviewOn ? null : beside}
      {plan.scrim && !overviewOn ? (
        <button type="button" className="lsw-focus-scrim" aria-label={`Leave focus on ${labelOf(plan.scrim)}`} style={{ zIndex: zBase + (plan.placements[plan.scrim]?.rank ?? 1) - 1 }} onClick={() => control.restore(plan.scrim!)} />
      ) : null}
      {overviewOn ? null : dividers}
      <SnapOutline zIndex={zTop} />

      {overviewOn ? (
        <WindowOverviewLayer
          compact={compact}
          cards={cards}
          minimized={minimizedIds}
          labelOf={labelOf}
          signalOf={signals}
          statusOf={(id) => state.modules[id]?.status ?? "idle"}
          mode={steward.mode}
          layout={plan.layout}
          reasons={plan.reasons}
          zIndex={overviewZ}
        />
      ) : null}

      {/* Desktop: the workspace bar floats under the windows' work area — and stays
          visible when only minimized tabs remain (P3 fix: sole minimized window). */}
      {barView.desktopFixed ? <div data-testid="workspace-bar-fixed" className="lsw-deskbar" style={{ zIndex: zTop }}>{bar}</div> : null}
      {/* Phone: several windows share the screen, or only minimized tabs are left (no sheet to carry the bar). */}
      {plan.compact && barView.compactFixed && !overviewOn ? (
        <div data-phone-multi-bar data-testid="workspace-bar-fixed" className="lsw-phonebar" style={{ zIndex: zTop, top: `calc(${viewport.offsetTop}px + env(safe-area-inset-top, 0px))` }}>{bar}</div>
      ) : null}
      {menu}

      {/* Minimized windows are tabs in the workspace bar (still running). */}
    </>
  );
}
