/**
 * LÉLU — she moves the view down herself.
 *
 * New words, a new page, a picture that finished loading: the view glides down
 * to it without being asked. It stops at once, mid-glide, when the person says
 * something (personFloor.ts), and goes on from there when they are done. A hand
 * on the page always wins: scrolled up means "leave it", until they come back
 * to the end or send something new.
 */
import { useCallback, useEffect, useRef } from "react";

import { onPersonFloor, personHasFloor } from "../../../../core/voice/personFloor";

/** Close enough to the end to count as being there. */
const NEAR_PX = 48;
/** A scroll this soon after a wheel, touch or key is the person's own (a flick keeps rolling). */
const HAND_MS = 1200;
/** Time constant of the glide: most of the way in a quarter of a second, no jump. */
const GLIDE_MS = 140;

export interface SmartScroll {
  /** Something new: go to it now, even if the person had scrolled up. */
  toLatest(): void;
  following(): boolean;
  detach(): void;
}

export interface SmartScrollOptions {
  /** The element that scrolls, when it is not the one holding the ref (a stage may scroll around the thread). */
  scroller?: (el: HTMLElement) => HTMLElement;
  /** Where "the newest" is. Default: the end. */
  target?: (el: HTMLElement) => number;
  onFollowing?: (following: boolean) => void;
  /** Something arrived while the person had the view elsewhere. */
  onUnseen?: () => void;
}

/** Two chats can look alike (same class); the number tells them apart. */
let attached = 0;
const live = new Map<HTMLElement, () => { id: number; at: number; target: number; gliding: boolean; held: boolean; following: boolean }>();
if (typeof window !== "undefined") {
  // Read-only, like `__leluVoice`: what each following view is really doing.
  Object.defineProperty(window, "__leluScroll", { configurable: true, get: () => [...live].map(([el, read]) => ({ view: el.className, ...read() })) });
}

export function attachSmartScroll(el: HTMLElement, { target, onFollowing, onUnseen }: Omit<SmartScrollOptions, "scroller"> = {}): SmartScroll {
  const end = () => Math.max(0, el.scrollHeight - el.clientHeight);
  const goal = () => Math.min(end(), Math.max(0, target ? target(el) : end()));
  const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let following = true;
  let touching = false;
  let handAt = -Infinity;
  let frame = 0;
  let last = 0;
  let at = 0;

  const follow = (next: boolean) => {
    if (following === next) return;
    following = next;
    onFollowing?.(next);
  };
  const stop = () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
  const glide = (now: number) => {
    frame = 0;
    if (!following || touching || personHasFloor()) return;
    const to = goal();
    const passed = Math.min(64, Math.max(1, now - last));
    last = now;
    // Moved by layout in the meantime: go on from where the view really is.
    if (Math.abs(el.scrollTop - at) > 2) at = el.scrollTop;
    const left = to - at;
    if (Math.abs(left) <= 1) { el.scrollTop = to; return; }
    const step = left * (1 - Math.exp(-passed / GLIDE_MS));
    at += Math.abs(step) < 0.5 ? Math.sign(left) * 0.5 : step;
    el.scrollTop = at;
    frame = requestAnimationFrame(glide);
  };
  const go = () => {
    if (!el.clientHeight) return; // hidden: nothing to follow, nothing to announce
    if (!following) { if (goal() - el.scrollTop > 1) onUnseen?.(); return; }
    if (frame || touching || personHasFloor() || Math.abs(goal() - el.scrollTop) <= 1) return;
    if (still()) { el.scrollTop = goal(); return; }
    last = performance.now();
    at = el.scrollTop;
    // A whole conversation away (another chat was opened): only the last stretch is glided.
    const far = goal() - at;
    if (Math.abs(far) > el.clientHeight * 3) el.scrollTop = at = goal() - Math.sign(far) * el.clientHeight;
    frame = requestAnimationFrame(glide);
  };

  const byHand = () => { handAt = performance.now(); stop(); };
  const wheel = () => byHand();
  const touchStart = () => { touching = true; byHand(); };
  const touchEnd = () => { touching = false; byHand(); settle(); };
  const keys = (event: KeyboardEvent) => { if (/^(?:Arrow(?:Up|Down)|Page(?:Up|Down)|Home|End| )$/.test(event.key) && !(event.target as HTMLElement).closest?.("input, textarea")) byHand(); };
  // The scrollbar itself: pressed on the scroller, not on anything inside it.
  const press = (event: PointerEvent) => { if (event.pointerType === "mouse" && event.target === el) byHand(); };
  const settle = () => follow(goal() - el.scrollTop <= NEAR_PX);
  const scrolled = () => {
    if (frame) return;
    if (touching || performance.now() - handAt < HAND_MS) { handAt = performance.now(); settle(); }
  };

  const grew = new MutationObserver(go);
  grew.observe(el, { childList: true, subtree: true, characterData: true });
  const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(go);
  sized?.observe(el);
  for (const child of el.children) sized?.observe(child);
  el.addEventListener("load", go, true); // pictures inside
  el.addEventListener("wheel", wheel, { passive: true });
  el.addEventListener("touchstart", touchStart, { passive: true });
  el.addEventListener("touchend", touchEnd, { passive: true });
  el.addEventListener("touchcancel", touchEnd, { passive: true });
  el.addEventListener("keydown", keys);
  el.addEventListener("pointerdown", press);
  el.addEventListener("scroll", scrolled, { passive: true });
  const offFloor = onPersonFloor((held) => (held ? stop() : go()));
  const id = ++attached;
  live.set(el, () => ({ id, at: Math.round(el.scrollTop), target: Math.round(goal()), gliding: frame !== 0, held: personHasFloor(), following }));
  // Opened: the newest is simply there.
  el.scrollTop = goal();

  return {
    toLatest() { handAt = -Infinity; follow(true); go(); },
    following: () => following,
    detach() {
      stop();
      offFloor();
      live.delete(el);
      grew.disconnect();
      sized?.disconnect();
      el.removeEventListener("load", go, true);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchstart", touchStart);
      el.removeEventListener("touchend", touchEnd);
      el.removeEventListener("touchcancel", touchEnd);
      el.removeEventListener("keydown", keys);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("scroll", scrolled);
    },
  };
}

/** `ref` for the scrolling element; it may come and go with the stage around it. */
export function useSmartScroll(options?: SmartScrollOptions): { ref: (el: HTMLElement | null) => void; toLatest: () => void } {
  const scroll = useRef<SmartScroll | null>(null);
  const wanted = useRef(options);
  wanted.current = options;
  const ref = useCallback((el: HTMLElement | null) => {
    scroll.current?.detach();
    scroll.current = el ? attachSmartScroll(wanted.current?.scroller?.(el) ?? el, {
      ...(wanted.current?.target ? { target: (node) => wanted.current!.target!(node) } : {}),
      onFollowing: (following) => wanted.current?.onFollowing?.(following),
      onUnseen: () => wanted.current?.onUnseen?.(),
    }) : null;
  }, []);
  useEffect(() => () => { scroll.current?.detach(); scroll.current = null; }, []);
  const toLatest = useCallback(() => scroll.current?.toLatest(), []);
  return { ref, toLatest };
}
