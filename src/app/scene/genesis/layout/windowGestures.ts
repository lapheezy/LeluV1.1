/**
 * LÉLU — the hand on a window.
 *
 * While a finger or a pointer holds a window, only that window's rectangle
 * changes (local state, one update per frame; its content is not re-rendered).
 * What the hand decided is written once, on release, through the same path as
 * the window menu and LÉLU's tools.
 */
import { useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { floatArea, keepInside, resizeRect, sheetRelease, snapAt, snapPhone, type ResizeEdge, type SafeInsets, type SnapTarget, type WindowChange, type WindowForm } from "../../../../core/interface/WindowForms";
import type { Rect } from "../../../../core/interface/SpatialModel";
import { arriveQuietly, departFrom } from "../presence/windowMotion";

/* ---------------------------------------------------------------- *
 * What letting go here would do — one outline for the workspace.
 * ---------------------------------------------------------------- */
export interface SnapHint { rect: Rect; label: string }
let hint: SnapHint | null = null;
const listeners = new Set<() => void>();
export function setSnapHint(next: SnapHint | null): void {
  if (hint === next || (hint && next && hint.label === next.label && hint.rect.x === next.rect.x && hint.rect.y === next.rect.y && hint.rect.width === next.rect.width)) return;
  hint = next;
  for (const l of listeners) l();
}
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const useSnapHint = (): SnapHint | null => useSyncExternalStore(subscribe, () => hint, () => hint);

const capture = (e: ReactPointerEvent<HTMLElement>) => {
  try {
    e.currentTarget.setPointerCapture?.(e.pointerId);
  } catch {
    /* a synthetic or cancelled pointer: the drag still works */
  }
};
const onControl = (e: ReactPointerEvent<HTMLElement>) => Boolean((e.target as HTMLElement | null)?.closest("button, input, select, textarea, a"));

/** A drag that ended on a control must not also press it. */
function useClickGuard() {
  const until = useRef(0);
  return {
    arm: () => { until.current = Date.now() + 350; },
    onClickCapture: (e: ReactMouseEvent) => {
      if (Date.now() > until.current) return;
      until.current = 0;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

interface Hold {
  pointerId: number;
  x: number;
  y: number;
  base: Rect;
  edge: ResizeEdge | null;
  started: boolean;
  snap: SnapTarget | null;
  tab: string | null;
  rect: Rect;
}

export interface WindowHand {
  id: string;
  rect: Rect;
  form: WindowForm;
  compact: boolean;
  viewport: { width: number; height: number };
  safe: SafeInsets;
  /** The room docked and split windows divide (for the outlines). */
  area: Rect;
  labelOf: (id: string) => string;
  /** Freeze the other windows: the hand has taken over the arrangement. */
  takeOver: (id: string) => void;
  change: (id: string, change: WindowChange) => void;
  /** A press that never moved (a miniature opens). */
  onTap?: () => void;
}

/** Move and resize one window that is not filling the screen. */
export function useWindowHand(input: WindowHand) {
  const [live, setLive] = useState<Rect | null>(null);
  const now = useRef(input);
  now.current = input;
  const hold = useRef<Hold | null>(null);
  const frame = useRef(0);

  const draw = (rect: Rect) => {
    hold.current!.rect = rect;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (hold.current) setLive(hold.current.rect);
    });
  };

  const down = (e: ReactPointerEvent<HTMLElement>, edge: ResizeEdge | null) => {
    if ((e.button !== 0 && e.pointerType !== "touch") || (!edge && onControl(e))) return;
    if (edge) e.stopPropagation();
    // No preventDefault: the press must still move focus, and a double click still counts.
    capture(e);
    hold.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, base: { ...now.current.rect }, edge, started: false, snap: null, tab: null, rect: { ...now.current.rect } };
  };

  const begin = (h: Hold) => {
    const { form, compact, viewport, safe, rect } = now.current;
    h.started = true;
    if (h.edge || form === "floating" || form === "compact" || form === "auto") return;
    // Pulled out of an edge or off full size: it becomes a window under the hand.
    const free = floatArea(viewport, safe);
    const width = Math.min(rect.width, compact ? free.width * 0.88 : 720);
    const height = Math.min(rect.height, compact ? free.height * 0.6 : 520);
    const ratio = (h.x - rect.x) / Math.max(1, rect.width);
    h.base = { x: h.x - width * ratio, y: rect.y, width, height };
  };

  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    const dx = e.clientX - h.x;
    const dy = e.clientY - h.y;
    if (!h.started) {
      if (Math.hypot(dx, dy) < (e.pointerType === "touch" ? 7 : 4)) return;
      begin(h);
    }
    const { viewport, safe, compact, area, id, labelOf, form } = now.current;
    const free = floatArea(viewport, safe);
    if (h.edge) {
      draw(resizeRect(h.base, h.edge, dx, dy, free, compact ? { width: 220, height: 180 } : undefined));
      return;
    }
    const mini = compact && form === "compact";
    draw(keepInside({ ...h.base, x: h.base.x + dx, y: h.base.y + dy }, free, { width: Math.min(120, h.base.width), height: Math.min(120, h.base.height) }));
    const point = { x: e.clientX, y: e.clientY };
    h.tab = compact
      ? null
      : (document.elementsFromPoint(point.x, point.y).map((el) => el.closest<HTMLElement>("[data-lelu-module-chrome]")?.dataset.leluModuleChrome).find((other) => other && other !== id) ?? null);
    h.snap = h.tab || mini ? null : compact ? snapPhone(point, viewport, safe) : snapAt(point, viewport, area);
    if (h.tab) {
      const r = document.querySelector(`[data-lelu-module-window="${CSS.escape(h.tab)}"]`)?.getBoundingClientRect();
      setSnapHint(r ? { rect: { x: r.x, y: r.y, width: r.width, height: r.height }, label: `Tab with ${labelOf(h.tab)}` } : null);
    } else setSnapHint(h.snap ? { rect: h.snap.rect, label: h.snap.form === "expanded" ? "Expand" : h.snap.form === "floating" ? "Quarter" : h.snap.edge === "left" ? "Left half" : h.snap.edge === "right" ? "Right half" : h.snap.edge === "top" ? "Top half" : "Bottom half" } : null);
  };

  const end = (e: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    hold.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setSnapHint(null);
    const { id, form, change, takeOver, onTap } = now.current;
    if (!h.started) {
      if (!cancelled) onTap?.();
      return;
    }
    if (!cancelled) {
      if (form === "auto" && !h.snap && !h.tab) takeOver(id);
      if (h.tab) change(id, { tabWith: h.tab });
      else if (h.snap) change(id, h.snap.form === "floating" ? { form: "floating", rect: h.snap.rect } : { form: h.snap.form, edge: h.snap.edge, ...(h.snap.form === "docked" ? { share: 0.5 } : {}) });
      else change(id, { form: form === "compact" ? "compact" : "floating", rect: h.rect });
    }
    setLive(null);
  };

  const handlers = (edge: ResizeEdge | null) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => down(e, edge),
    onPointerMove: move,
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => end(e),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => end(e, true),
  });
  return { live, title: handlers(null), edge: handlers };
}

/* ---------------------------------------------------------------- *
 * A phone window that fills the screen: its bar is the handle.
 *   down      pulls the sheet away: half the screen, or minimised
 *   sideways  goes to the window beside it, like a browser's address bar
 * Everything follows the finger on the compositor; React is only told where
 * it ended.
 * ---------------------------------------------------------------- */
export interface SheetHand {
  id: string;
  windowRef: RefObject<HTMLDivElement | null>;
  enabled: boolean;
  /** Full-screen windows in order; a sideways swipe moves along them. */
  sheets: string[];
  width: number;
  height: number;
  onSwitch: (id: string) => void;
  change: (id: string, change: WindowChange) => void;
}

const EASE = "cubic-bezier(.22,1,.36,1)";

export function useSheetHand(input: SheetHand) {
  const now = useRef(input);
  now.current = input;
  const guard = useClickGuard();
  const hold = useRef<{ pointerId: number; x: number; y: number; axis: "x" | "y" | null; t: number; at: number; v: number; next: HTMLElement | null; nextId: string | null; undo: (() => void) | null; d: number } | null>(null);
  const settling = useRef(false);

  const content = () => now.current.windowRef.current?.querySelector<HTMLElement>(":scope > [data-lelu-module-content], :scope > .lsw-outlet") ?? null;

  /** Bring the window beside this one on screen, under the bar both share. */
  const reveal = (id: string, sign: 1 | -1) => {
    const el = document.querySelector<HTMLElement>(`[data-lelu-module-window="${CSS.escape(id)}"]`);
    const bar = now.current.windowRef.current?.querySelector<HTMLElement>(".lsw-sheetbar");
    if (!el || !bar) return null;
    const top = bar.getBoundingClientRect().bottom - now.current.windowRef.current!.getBoundingClientRect().top;
    const was = { display: el.style.display, zIndex: el.style.zIndex, clipPath: el.style.clipPath, transform: el.style.transform };
    Object.assign(el.style, { display: "flex", zIndex: String(Number(getComputedStyle(now.current.windowRef.current!).zIndex) + 1), clipPath: `inset(${top}px 0 0 0)`, transform: `translateX(${sign * now.current.width}px)` });
    return { el, undo: () => void Object.assign(el.style, was) };
  };

  const paint = (d: number) => {
    const h = hold.current;
    const el = now.current.windowRef.current;
    if (!h || !el) return;
    h.d = d;
    if (h.axis === "y") {
      const k = Math.min(1, d / now.current.height);
      el.style.transform = `translateY(${d}px) scale(${1 - k * 0.04})`;
      el.style.borderRadius = `${Math.min(28, d / 6)}px`;
      return;
    }
    const inner = content();
    if (inner) inner.style.transform = `translateX(${d}px)`;
    if (h.next) h.next.style.transform = `translateX(${d + (d < 0 ? 1 : -1) * now.current.width}px)`;
  };

  const clear = () => {
    const el = now.current.windowRef.current;
    if (el) Object.assign(el.style, { transform: "", borderRadius: "0px" });
    const inner = content();
    if (inner) inner.style.transform = "";
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (!now.current.enabled || settling.current || hold.current || (e.button !== 0 && e.pointerType !== "touch")) return;
    hold.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, axis: null, t: e.timeStamp, at: 0, v: 0, next: null, nextId: null, undo: null, d: 0 };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    const dx = e.clientX - h.x;
    const dy = e.clientY - h.y;
    if (!h.axis) {
      if (Math.hypot(dx, dy) < 9) return;
      h.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      capture(e);
      guard.arm();
    }
    const along = h.axis === "x" ? dx : dy;
    const dt = e.timeStamp - h.t;
    if (dt > 0) h.v = 0.6 * ((along - h.at) / dt) + 0.4 * h.v;
    h.t = e.timeStamp;
    h.at = along;
    if (h.axis === "y") {
      paint(dy > 0 ? dy : dy / 8);
      return;
    }
    const { sheets, id } = now.current;
    const beside = sheets[sheets.indexOf(id) + (dx < 0 ? 1 : -1)] ?? null;
    if (beside !== h.nextId) {
      h.undo?.();
      const shown = beside ? reveal(beside, dx < 0 ? 1 : -1) : null;
      h.next = shown?.el ?? null;
      h.undo = shown?.undo ?? null;
      h.nextId = shown ? beside : null;
    }
    // Nothing on that side: it gives a little and comes back.
    paint(h.nextId ? dx : dx / 5);
  };

  const settle = (frames: Array<[HTMLElement, string]>, ms: number, then: () => void) => {
    settling.current = true;
    const running = frames.map(([el, to]) => el.animate([{ transform: el.style.transform || "none" }, { transform: to }], { duration: ms, easing: EASE, fill: "forwards" }));
    const done = () => {
      settling.current = false;
      then();
      for (const a of running) a.cancel();
    };
    if (running.length) running[0].onfinish = done;
    else done();
  };

  const finish = (e: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    if (!h.axis) {
      hold.current = null;
      return;
    }
    guard.arm();
    const { width, height, id, change, onSwitch, windowRef } = now.current;
    const el = windowRef.current;
    if (!el) return;
    if (h.axis === "y") {
      const what = cancelled ? "stay" : sheetRelease(h.d, h.v, height);
      hold.current = null;
      if (what === "stay") settle([[el, "none"]], 260, clear);
      else if (what === "minimize") settle([[el, `translateY(${height}px)`]], 220, () => { flushSync(() => change(id, { state: "minimized" })); clear(); });
      else {
        departFrom(el, 0, h.d);
        clear();
        change(id, { form: "docked", edge: "bottom", share: 0.5 });
      }
      return;
    }
    const inner = content();
    const go = !cancelled && h.nextId && (Math.abs(h.d) > width * 0.28 || (Math.abs(h.v) > 0.45 && Math.sign(h.v) === Math.sign(h.d)));
    const sign = h.d < 0 ? 1 : -1;
    const pair: Array<[HTMLElement, string]> = [];
    if (inner) pair.push([inner, go ? `translateX(${-sign * width}px)` : "none"]);
    if (h.next) pair.push([h.next, go ? "none" : `translateX(${sign * width}px)`]);
    hold.current = null;
    settle(pair, 240, () => {
      h.undo?.();
      if (go) {
        if (h.next) arriveQuietly(h.next);
        flushSync(() => onSwitch(h.nextId!));
      }
      clear();
    });
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => finish(e),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => finish(e, true),
    onClickCapture: guard.onClickCapture,
  };
}
