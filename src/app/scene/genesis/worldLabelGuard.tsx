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

/**
 * World SVG labels (the VisualInterface overlay) also sit in the world layer.
 * Hide a label while it overlaps the fixed UI band, an open Eagle Eye panel,
 * or any visible button, so no world text ever sits behind a button. Icons
 * inside buttons are skipped, and style is restored as soon as it is clear.
 */
export function WorldSvgLabelShield() {
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (time: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || time - last < 120) return;
      last = time;
      /*
       * On most screens there are no world labels at all. Query them first
       * and leave: scanning every button and reading its computed style at
       * 8 Hz when nothing needs hiding was ~35 ms/s of forced layout on the
       * 4x CPU profile (2026-12-31).
       */
      const labels = document.querySelectorAll<HTMLElement>("svg text, .lelu-visual-interface div, .lelu-visual-interface span, .lelu-visual-interface p");
      if (labels.length === 0) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const buttons = Array.from(document.querySelectorAll<HTMLElement>("button")).filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 10 && r.height > 10 && getComputedStyle(b).visibility !== "hidden";
      });
      for (const el of labels) {
        const isSvgText = el instanceof SVGElement;
        if (el.closest("button") || el.closest("[data-world-label-guard]")) continue;
        if (!isSvgText && (el.children.length > 0 || (el.textContent || "").trim().length < 2)) continue;
        const r = el.getBoundingClientRect();
        let hide = false;
        if (r.width > 0 && r.height > 0) {
          if (isInFixedUiBand(r, vw, vh)) hide = true;
          else {
            for (const b of buttons) {
              const c = b.getBoundingClientRect();
              if (r.left < c.right - 1 && r.right > c.left + 1 && r.top < c.bottom - 1 && r.bottom > c.top + 1) {
                hide = true;
                break;
              }
            }
          }
        }
        const next = hide ? "hidden" : "visible";
        if (el.style.visibility !== next) el.style.visibility = next;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return null;
}
