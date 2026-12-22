/**
 * ==========================================================
 * WORLD LABEL GUARD — keep 3D world labels out of the fixed UI
 *
 * Big labels attached to world objects (spatial portals, rooms,
 * galaxies) live in the DOM through drei's <Html>. They move with
 * the camera, so they can drift behind the header, the composer
 * strip or an open Eagle Eye panel. This wrapper hides its label
 * while its rectangle overlaps any of those fixed bands, and shows
 * it again as soon as it leaves them.
 *
 * Read-only: it measures the live DOM rectangles, changes nothing
 * in the scene, camera or label content.
 * ==========================================================
 */

import { useEffect, useRef, type ReactNode } from "react";

/** Header strip, composer strip and open Eagle Eye panel rectangles. */
export function isInFixedUiBand(rect: DOMRect, vw: number, vh: number): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  // Header strip: the top row, the Eagle Eye readout/filter row, and any
  // growth of the readout when its "now" line wraps to more lines.
  let topBand = 122;
  for (const el of document.querySelectorAll<HTMLElement>('[data-testid="eagle-eye-readout"], [data-testid="eagle-eye-filter"]')) {
    const b = el.getBoundingClientRect();
    if (b.height > 0) topBand = Math.max(topBand, b.bottom + 8);
  }
  if (rect.top < topBand) return true;
  // Composer strip: composer, mic bar, workspace pill and the bottom area.
  const bottomLimit = vw <= 720 ? vh - 195 : vh - 285;
  if (rect.bottom > bottomLimit) return true;
  // Open Eagle Eye panels: never let a world label cover the panel.
  const panels = document.querySelectorAll<HTMLElement>(
    '[data-testid="eagle-eye-core-panel"], [data-testid="eagle-eye-panel"]',
  );
  for (const panel of panels) {
    const b = panel.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) continue;
    if (rect.left < b.right + 8 && rect.right > b.left - 8 && rect.top < b.bottom + 8 && rect.bottom > b.top - 8) {
      return true;
    }
  }
  return false;
}

export default function WorldLabelGuard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const check = (time: number) => {
      raf = requestAnimationFrame(check);
      if (time - last < 60) return;
      last = time;
      const el = ref.current;
      if (!el) return;
      const hidden = isInFixedUiBand(el.getBoundingClientRect(), window.innerWidth, window.innerHeight);
      const nextVisibility = hidden ? "hidden" : "visible";
      if (el.style.visibility !== nextVisibility) el.style.visibility = nextVisibility;
      const nextPointer = hidden ? "none" : "";
      if (el.style.pointerEvents !== nextPointer) el.style.pointerEvents = nextPointer;
    };
    raf = requestAnimationFrame(check);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={ref} data-world-label-guard style={{ display: "inline-block" }}>
      {children}
    </div>
  );
}
