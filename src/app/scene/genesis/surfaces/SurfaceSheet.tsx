/**
 * LÉLU — the one frame every secondary surface opens in.
 *
 * Same place, same way out: fold it with the bar, a swipe down, a tap outside or
 * Escape; close it with ×. It ends above the message box (CoreChat publishes where
 * that is), so it never covers what the person is writing.
 */

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import SurfaceState, { type SheetId } from "../../../../core/interface/SurfaceState";
import "./surfaceSheet.css";

/** Outside tap and Escape, once, for whichever sheet is open. */
let watching = 0;
const inside = (target: EventTarget | null) => target instanceof Element && target.closest("[data-surface-sheet], [data-surface-trigger], .lelu-radial-menu, [data-lelu-radial-menu], [role='dialog']") !== null;
const onPointerDown = (event: PointerEvent) => {
  const open = SurfaceState.openSheet();
  if (open && !inside(event.target)) SurfaceState.minimize(open);
};
const onKeyDown = (event: KeyboardEvent) => {
  const open = SurfaceState.openSheet();
  if (open && event.key === "Escape") { event.stopPropagation(); SurfaceState.minimize(open); }
};
function watchOutside(): () => void {
  if (watching++ === 0) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
  }
  return () => {
    if (--watching > 0) return;
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("keydown", onKeyDown, true);
  };
}

const SWIPE_PX = 48;

/** A drag of the header down past the threshold. A tap is left to the buttons. */
export function useSwipe(on: { down?: () => void; up?: () => void }) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onPointerDown: (event: ReactPointerEvent) => { from.current = { x: event.clientX, y: event.clientY }; },
    onPointerUp: (event: ReactPointerEvent) => {
      const start = from.current;
      from.current = null;
      if (!start) return;
      const dy = event.clientY - start.y;
      if (Math.abs(dy) < Math.abs(event.clientX - start.x)) return;
      if (dy > SWIPE_PX) on.down?.();
      if (dy < -SWIPE_PX) on.up?.();
    },
    onPointerCancel: () => { from.current = null; },
  };
}

export default function SurfaceSheet({ id, title, summary, actions, testId, children }: {
  id: SheetId;
  title: string;
  /** One line beside the title: what the sheet says when only its head is read. */
  summary?: ReactNode;
  actions?: ReactNode;
  testId?: string;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null);
  const swipe = useSwipe({ down: () => SurfaceState.minimize(id) });
  useEffect(() => watchOutside(), []);
  // The person asked for this: a keyboard or a screen reader starts here, and goes back where it was.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root.current?.focus({ preventScroll: true });
    return () => { if (before?.isConnected && (document.activeElement === document.body || document.activeElement === null)) before.focus({ preventScroll: true }); };
  }, []);

  return createPortal(
    <section ref={root} className="lsf" data-surface-sheet={id} data-testid={testId} role="region" aria-label={title} tabIndex={-1}>
      <header className="lsf-head" {...swipe}>
        <span className="lsf-grip" aria-hidden />
        <h2>{title}</h2>
        {summary ? <span className="lsf-summary">{summary}</span> : null}
        {actions}
        <button type="button" className="lsf-btn" aria-label={`Minimize ${title}`} onClick={() => SurfaceState.minimize(id)}>–</button>
        <button type="button" className="lsf-btn" aria-label={`Close ${title}`} onClick={() => SurfaceState.close(id)}>×</button>
      </header>
      <div className="lsf-body">{children}</div>
    </section>,
    document.body,
  );
}
