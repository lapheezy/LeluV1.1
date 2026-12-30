/**
 * How much of the Cosmos to compose, and for whom.
 *
 * Two separate questions, kept separate:
 *
 *   compactLayout()     there is little ROOM (a phone, a narrow window).
 *                       Portals, galaxies and other secondary decor would
 *                       only crowd the picture. Says nothing about the GPU.
 *   leanGraphics()      the GPU was measured or known to be weak. Detail and
 *                       effects are reduced (see graphicsQuality.ts).
 *
 * phoneBudgetActive() is "compose the lean scene": either reason is enough to
 * leave decor out. It must not be used to lower the QUALITY of what is drawn —
 * an iPhone gets fewer things, each at full detail.
 */
import { useEffect, useState } from "react";
import { getGraphics, subscribeGraphics } from "./graphicsQuality";
import { getSceneRenderManager } from "./SceneRenderManager";

/** The width below which the interface uses its phone arrangement. */
export const COMPACT_WIDTH = 720;

/**
 * Decor removed after a slow measurement stays removed for the life of the
 * page: putting it back would only make the page slow again.
 */
let leanAfterSlow = false;

export function compactLayout(): boolean {
  return typeof window !== "undefined" && window.innerWidth <= COMPACT_WIDTH;
}

export function leanGraphics(): boolean {
  if (typeof window === "undefined") return false;
  if (getGraphics().level <= 1) leanAfterSlow = true;
  try {
    if (getSceneRenderManager().getSnapshot().reason === "measurement:slow") leanAfterSlow = true;
  } catch {
    /* the render manager is unavailable: no measurement, no lean mode */
  }
  return leanAfterSlow;
}

export function phoneBudgetActive(): boolean {
  return compactLayout() || leanGraphics();
}

/** React form: follows the viewport and the measured graphics level. */
export function usePhoneBudget(): boolean {
  const [active, setActive] = useState(() => phoneBudgetActive());
  useEffect(() => {
    const read = () => setActive(phoneBudgetActive());
    read();
    if (typeof window === "undefined") return;
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    const offGraphics = subscribeGraphics(read);
    let unsubscribe = () => {};
    try {
      unsubscribe = getSceneRenderManager().subscribe(read);
    } catch {
      /* manager unavailable */
    }
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
      offGraphics();
      unsubscribe();
    };
  }, []);
  return active;
}
