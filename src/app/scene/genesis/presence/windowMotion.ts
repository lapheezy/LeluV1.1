/**
 * LÉLU — how a window arrives, moves over and leaves.
 *
 * The window's real geometry is applied at once and the change is drawn on top
 * with transform, clip-path and opacity, so its content is laid out once per
 * change instead of on every frame of it. Nothing waits for the motion: the
 * window takes input from its first frame.
 */

import { useLayoutEffect, useRef, type RefObject } from "react";

const EASE = "cubic-bezier(.22,1,.36,1)";
const MOVE_MS = 380;
const ENTER_MS = 340;
const LEAVE_MS = 220;

interface Rect { x: number; y: number; width: number; height: number }

function reduced(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Where the hand left a window drawn, when its new place is written. */
const departures = new WeakMap<Element, { x: number; y: number }>();
export function departFrom(el: Element, x: number, y: number): void {
  departures.set(el, { x, y });
}
/** Windows already on screen by a swipe: their arrival has been seen. */
const quiet = new WeakSet<Element>();
export function arriveQuietly(el: Element): void {
  quiet.add(el);
}

function enter(el: HTMLElement, page: boolean): Animation | null {
  if (reduced()) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
  // A page of the infinite strip is placed by the strip's own scroll.
  const frames = page
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [{ opacity: 0, transform: "translateY(22px) scale(.965)" }, { opacity: 1, transform: "none" }];
  return el.animate(frames, { duration: ENTER_MS, easing: EASE });
}

/** The glass of a window that has already gone, fading where it stood. */
function leave(el: HTMLElement, rect: { left: number; top: number; width: number; height: number }): void {
  if (reduced() || rect.width < 1) return;
  const glass = document.createElement("div");
  const style = getComputedStyle(el);
  glass.setAttribute("aria-hidden", "true");
  glass.dataset.leluWindowLeaving = "";
  Object.assign(glass.style, {
    position: "fixed", left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
    borderRadius: style.borderRadius, background: style.background, border: style.border, zIndex: style.zIndex, pointerEvents: "none",
  } as Partial<CSSStyleDeclaration>);
  document.body.appendChild(glass);
  const animation = glass.animate([{ opacity: 0.85, transform: "none" }, { opacity: 0, transform: "translateY(12px) scale(.97)" }], { duration: LEAVE_MS, easing: "ease-out" });
  animation.onfinish = animation.oncancel = () => glass.remove();
}

export function useWindowMotion(
  ref: RefObject<HTMLElement | null>,
  geometry: Rect & { visible: boolean; page: boolean; held: boolean; /** Fills the screen (a keyboard resizing it is not a move). */ sheet?: boolean; /** Not on screen because it was minimised. */ away?: boolean },
): void {
  const last = useRef<Rect | null>(null);
  const running = useRef<Animation | null>(null);
  const entering = useRef(false);
  const { x, y, width, height, visible, page, held, sheet = false, away = false } = geometry;
  const wasSheet = useRef(sheet);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== "function") return;
    const before = last.current;
    last.current = visible ? { x, y, width, height } : null;
    const stillSheet = sheet && wasSheet.current;
    wasSheet.current = sheet;
    const left = departures.get(el);
    departures.delete(el);
    // The hand owns the window: it follows the pointer and nothing eases it.
    if (held || !visible) {
      running.current?.cancel();
      running.current = null;
      if (away && before) leave(el, { left: before.x, top: before.y, width: before.width, height: before.height });
      return;
    }
    if (quiet.delete(el) || (before && stillSheet)) return;
    if (!before) {
      running.current = enter(el, page);
      entering.current = true;
      return;
    }
    if (page || reduced()) return;
    const live = running.current;
    // It is placed a moment after it mounts. Still arriving: let it arrive there.
    if (entering.current && live && live.playState !== "finished") return;
    entering.current = false;
    let from: Rect = left ? { ...before, x: before.x + left.x, y: before.y + left.y } : before;
    if (live?.playState === "running") {
      // Interrupted: continue from where it is drawn, not from where it was going.
      const shift = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      from = { ...before, x: before.x + shift.m41, y: before.y + shift.m42 };
    }
    const dx = from.x - x;
    const dy = from.y - y;
    const right = Math.max(0, width - from.width);
    const bottom = Math.max(0, height - from.height);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && right < 1 && bottom < 1) return;
    live?.cancel();
    // Growing is uncovered from the old edge; the negative inset keeps the shadow.
    running.current = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(-60px ${right || -60}px ${bottom || -60}px -60px round 14px)` },
        { transform: "none", clipPath: "inset(-60px -60px -60px -60px round 14px)" },
      ],
      { duration: MOVE_MS, easing: EASE },
    );
  }, [ref, x, y, width, height, visible, page, held, sheet, away]);

  const shown = useRef(visible);
  shown.current = visible && !page;
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (!el || !shown.current) return;
      const rect = el.getBoundingClientRect();
      // Still attached afterwards means React only re-ran the effect.
      queueMicrotask(() => { if (!el.isConnected) leave(el, rect); });
    };
  }, [ref]);
}
