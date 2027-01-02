/** LÉLU — the Workspace Steward's browser-side senses: viewport and content overflow. */
import { useEffect, useState } from "react";
import WorkspaceStewardStore from "../../../../core/interface/WorkspaceStewardStore";

export function useStewardViewport(): { width: number; height: number; offsetTop: number } {
  const read = () => ({
    width: Math.round(typeof window === "undefined" ? 1440 : window.visualViewport?.width ?? window.innerWidth),
    height: Math.round(typeof window === "undefined" ? 900 : window.visualViewport?.height ?? window.innerHeight),
    // iOS scrolls the visual viewport when the keyboard opens: a window must
    // follow it or its composer slides under the keys.
    offsetTop: Math.round(typeof window === "undefined" ? 0 : window.visualViewport?.offsetTop ?? 0),
  });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    let frame = 0;
    let settle: ReturnType<typeof setTimeout> | null = null;
    const apply = () => setVp((prev) => {
      const next = read();
      return prev.width === next.width && prev.height === next.height && prev.offsetTop === next.offsetTop ? prev : next;
    });
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
      // visualViewport can report the old size for a moment after a resize or
      // rotation; read again once it has settled so the plan is never a step behind.
      if (settle) clearTimeout(settle);
      settle = setTimeout(apply, 250);
    };
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      if (settle) clearTimeout(settle);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, []);
  return vp;
}

/** The device's own insets (the notch, the home indicator), in pixels. */
export function useSafeInsets(key: string): { top: number; bottom: number } {
  const [safe, setSafe] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";
    document.body.appendChild(probe);
    const style = getComputedStyle(probe);
    const top = Math.round(parseFloat(style.paddingTop) || 0);
    const bottom = Math.round(parseFloat(style.paddingBottom) || 0);
    probe.remove();
    setSafe((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, [key]);
  return safe;
}

/** The window whose text field the on-screen keyboard is typing into, if any. */
export function useTypingWindow(compact: boolean, height: number): string | null {
  const [focused, setFocused] = useState<string | null>(null);
  useEffect(() => {
    if (!compact) return setFocused(null);
    const read = () => {
      const el = document.activeElement as HTMLElement | null;
      const typing = el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !/^(checkbox|radio|range|button|color|file)$/.test((el as HTMLInputElement).type)));
      setFocused(typing ? el!.closest<HTMLElement>("[data-lelu-module-window]")?.dataset.leluModuleWindow ?? null : null);
    };
    const later = () => window.setTimeout(read, 0);
    document.addEventListener("focusin", read);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", read);
      document.removeEventListener("focusout", later);
    };
  }, [compact]);
  // The keyboard is up when it took a real part of the screen.
  return focused && typeof window !== "undefined" && window.innerHeight - height > 120 ? focused : null;
}

/**
 * Recognise content that does not fit its window: a descendant reaching past
 * the window's right edge. Reported to the steward, which gives the window
 * room (desktop) — or, where no room exists, the panel's own container
 * queries reflow it. Debounced; reads layout only, never writes it.
 */
export function useContentOverflowWatch(key: string): void {
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scan = () => {
      for (const content of document.querySelectorAll<HTMLElement>("[data-lelu-module-content]")) {
        const id = content.getAttribute("data-lelu-module-content");
        if (!id || content.offsetParent === null) continue;
        const box = content.getBoundingClientRect();
        let right = box.right;
        const nodes = content.querySelectorAll<HTMLElement>("*");
        const limit = Math.min(nodes.length, 600);
        // Content inside a container that scrolls or clips on purpose (a tab
        // strip, a toolbar, a table wrapper) is not "content that doesn't fit".
        const deliberate = (el: Element): boolean => {
          for (let p = el.parentElement; p && p !== content; p = p.parentElement) {
            const ox = getComputedStyle(p).overflowX;
            if (ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") return true;
          }
          return false;
        };
        for (let i = 0; i < limit; i += 1) {
          const r = nodes[i].getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && r.right > right && !deliberate(nodes[i])) right = r.right;
        }
        const overflow = right - box.right;
        if (overflow > 6) WorkspaceStewardStore.reportNeed(id, box.width + overflow + 24);
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(scan, 450);
    };
    const observer = new ResizeObserver(schedule);
    for (const el of document.querySelectorAll("[data-lelu-module-content]")) observer.observe(el);
    schedule();
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [key]);
}

