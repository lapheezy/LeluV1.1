/**
 * The "+" controls as a sheet a thumb can use, on a phone (Mission 47.1, round 3). The sheet stands on the chat box and
 * ends below the Eagle Eye notice: both are measured, because the notice grows with its text and the chat box with a
 * draft. It keeps one height, so a control does not move from under the thumb when a row appears above it.
 */
import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from "react";

/** Same condition as coreChat.css: a phone held upright, or on its side. */
export const SHEET_MEDIA = "(max-width: 520px), (max-height: 520px) and (pointer: coarse)";
const GAP = 8, HEADER = 64, LEAST = 220, CLOSE_AT = 70;

/** Room between what is above and the chat box; too little of it (a phone on its side) and the notice steps aside. */
export function sheetRoom(barTop: number, noticeBottom: number): { room: number; alone: boolean } {
  const room = barTop - GAP - Math.max(HEADER, noticeBottom + GAP);
  return room >= LEAST ? { room, alone: false } : { room: Math.max(120, barTop - GAP * 2), alone: true };
}

export default function useControlsSheet(open: boolean, close: () => void): { box: RefObject<HTMLDivElement | null>; sheet: RefObject<HTMLDivElement | null>; grab: Record<string, unknown>; jump: (selector: string) => void } {
  const box = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), from = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current, root = document.documentElement;
    if (!open || !el || typeof matchMedia === "undefined") return;
    const media = matchMedia(SHEET_MEDIA), bar = el.querySelector<HTMLElement>(".ccx-bar");
    const notices = () => [...document.querySelectorAll<HTMLElement>('[data-testid="eagle-eye-readout"], [data-testid="eagle-eye-filter"]')];
    let last = 0, had = 0, shape = "";
    const measure = () => {
      if (!media.matches || !bar) { el.style.removeProperty("--sheet-room"); root.removeAttribute("data-controls-alone"); return; }
      // The notice changes its text, and with it its height, every few seconds. While the sheet is open it only gives
      // way, never takes the room back, and its content stays where it is on the glass: a tap lands on what was aimed at.
      const now = `${innerWidth}x${innerHeight}`;
      if (now !== shape) { shape = now; last = had = 0; }
      last = Math.max(last, ...notices().map((n) => n.getBoundingClientRect().bottom));
      const { room, alone } = sheetRoom(bar.getBoundingClientRect().top, last);
      el.style.setProperty("--sheet-room", `${Math.floor(room)}px`);
      if (sheet.current && had && had !== Math.floor(room)) sheet.current.scrollTop += had - Math.floor(room);
      had = Math.floor(room);
      root.toggleAttribute("data-controls-alone", alone);
    };
    measure();
    // The notice can arrive, grow or leave while the sheet is open; four small reads a second, and only then.
    const timer = window.setInterval(measure, 250);
    window.addEventListener("resize", measure);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", measure); root.removeAttribute("data-controls-alone"); };
  }, [open]);

  const move = (y: number) => { if (sheet.current) sheet.current.style.transform = y > 0 ? `translateY(${y}px)` : ""; };
  const end = (e: PointerEvent) => {
    if (from.current === null) return;
    const y = e.type === "pointercancel" ? 0 : e.clientY - from.current;
    from.current = null; move(0);
    if (y > CLOSE_AT) close();
  };
  return {
    box, sheet,
    // The head can be pulled down to put the sheet away; its close button stays a plain button.
    grab: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => { if ((e.target as Element).closest("button")) return; from.current = e.clientY; e.currentTarget.setPointerCapture?.(e.pointerId); },
      onPointerMove: (e: PointerEvent) => { if (from.current !== null) move(e.clientY - from.current); },
      onPointerUp: end, onPointerCancel: end,
    },
    // Only the sheet scrolls (scrollIntoView would also move the page behind it), and at once: a slide was cut short by a growing notice.
    jump: (selector) => {
      const s = sheet.current, to = s?.querySelector<HTMLElement>(selector);
      if (!s || !to) return;
      const head = s.querySelector<HTMLElement>(".ccx-sheet-head")?.offsetHeight ?? 0;
      s.scrollTo({ top: s.scrollTop + to.getBoundingClientRect().top - s.getBoundingClientRect().top - head - 6 });
    },
  };
}
