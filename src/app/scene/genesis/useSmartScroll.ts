import { useEffect, useRef, type RefObject } from "react";
import { SmartScroll, glideStep, readStep } from "../../../core/interface/SmartScroll";

/** "soon": there is more below and she is about to start. "end": nothing more below. */
export type ScrollState = "soon" | "moving" | "held" | "end";

interface Options {
  /** "follow" keeps the newest line in view; "read" moves down at a reading pace. */
  mode: "follow" | "read";
  /** A new page or conversation: "follow" goes to its end, "read" starts at its top. */
  subject: string;
  enabled?: boolean;
  /** Told when it starts and stops moving, for a sign on the view. */
  onState?: (state: ScrollState) => void;
}

/** A moment to see where a page begins before it moves. */
const FIRST_LOOK_MS = 1600;

/**
 * Lets LÉLU scroll one view by herself. Nothing runs while nothing moves: frames
 * are asked for only between the start of a movement and its end.
 */
export function useSmartScroll(ref: RefObject<HTMLElement | null>, { mode, subject, enabled = true, onState }: Options): void {
  const report = useRef(onState);
  report.current = onState;

  useEffect(() => {
    const view = ref.current;
    if (!view || !enabled) return;
    const smart = SmartScroll.getInstance();
    smart.watchHeru();
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let frame = 0;
    let before = 0;
    let at = 0;
    // "follow" starts at the newest line; afterwards only something new makes it move.
    let wanted = true;
    let startAt = performance.now() + (mode === "read" ? FIRST_LOOK_MS : 0);
    let wake = 0;
    let pace = 0;
    let paced = false;
    // How much longer than one frame her last move kept a slow renderer busy.
    let slow = 0;
    let said = "";
    const say = (state: ScrollState) => {
      if (state === said) return;
      said = state;
      view.dataset.smartScroll = state;
      report.current?.(state);
    };
    const end = () => Math.max(0, view.scrollHeight - view.clientHeight);
    const stop = () => { cancelAnimationFrame(frame); frame = 0; window.clearTimeout(pace); pace = 0; };
    const step = (time: number) => {
      frame = 0;
      if (!smart.isFree()) return say("held");
      const target = end();
      const elapsed = before ? time - before : 16;
      // A frame far over 17 ms means the screen is painted slowly (software rendering, a loaded phone).
      if (before && !paced) slow = slow ? slow * 0.5 + Math.max(0, elapsed - 17) * 0.5 : Math.max(0, elapsed - 17);
      paced = false;
      before = time;
      // Somebody else moved it (a flick still rolling): that is where we go on from.
      if (Math.abs(view.scrollTop - at) > 2) at = view.scrollTop;
      at = mode === "read" ? readStep(at, target, elapsed) : calm ? target : glideStep(at, target, elapsed);
      view.scrollTop = at;
      if (target - at < 1) {
        wanted = false;
        say("end");
        return;
      }
      say("moving");
      // A reading view leaves a slow renderer idle between moves, so a touch is answered without waiting behind a paint.
      const gap = mode === "read" ? Math.min(200, Math.round(slow)) : 0;
      if (gap > 40) {
        pace = window.setTimeout(() => {
          pace = 0;
          if (!wanted || !smart.isFree()) return;
          paced = true;
          frame = requestAnimationFrame(step);
        }, gap);
      } else {
        frame = requestAnimationFrame(step);
      }
    };
    const go = () => {
      if (!wanted || frame || pace) return;
      if (!smart.isFree()) return say("held");
      if (end() - view.scrollTop < 1) { wanted = false; return say("end"); }
      const wait = startAt - performance.now();
      if (wait > 0) {
        say("soon");
        window.clearTimeout(wake);
        wake = window.setTimeout(go, wait);
        return;
      }
      at = view.scrollTop;
      before = 0;
      frame = requestAnimationFrame(step);
    };
    if (mode === "follow") view.scrollTop = end();
    else view.scrollTop = 0;
    at = view.scrollTop;

    let height = view.scrollHeight;
    const grown = () => {
      const now = view.scrollHeight;
      if (now === height) return;
      const more = now > height;
      height = now;
      if (!more) return;
      wanted = true;
      go();
    };
    const room = () => {
      // A keyboard or a card took room: a followed view keeps its newest line.
      if (mode === "follow" && !wanted && said === "end" && smart.isFree()) view.scrollTop = end();
      grown();
    };
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(room);
    sizes?.observe(view);
    const words = typeof MutationObserver === "undefined" ? null : new MutationObserver(grown);
    words?.observe(view, { childList: true, characterData: true, subtree: true });
    // Pictures change the height without changing the words.
    view.addEventListener("load", grown, true);
    const unsubscribe = smart.subscribe((free) => {
      if (free) {
        // A reading view goes on from wherever he left it; a chat only if something new came.
        const away = end() - view.scrollTop >= 1;
        if (mode === "read") wanted = away;
        else if (away && !wanted) say("held");
        go();
      } else {
        stop();
        if (wanted || said === "moving") say("held");
      }
    });
    go();
    return () => {
      stop();
      window.clearTimeout(wake);
      sizes?.disconnect();
      words?.disconnect();
      view.removeEventListener("load", grown, true);
      unsubscribe();
      delete view.dataset.smartScroll;
    };
    // The view element itself may be new when the subject changes.
  }, [ref, mode, subject, enabled]);
}
