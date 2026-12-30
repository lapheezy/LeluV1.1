/**
 * Phone render budget: measured from the live device, not the UA alone.
 *
 * A narrow viewport (<= 720 px), a low-core/low-memory device, or a software
 * rasteriser gets the reduced scene. A desktop window keeps the full look.
 */
import { useEffect, useState } from "react";
import { getWebglCapability } from "../../../core/runtime/webglCapability";
import { getSceneRenderManager } from "./SceneRenderManager";

const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * A desktop whose paint rate was measured slow drops to the same low scene the
 * phone budget already uses (fewer segments, no deep-cosmos or portal layers).
 * It stays there for the life of the page: the first slow measurement is the
 * evidence, and restoring the heavy layers would only make it slow again.
 * A capable desktop never sets this and keeps the full scene.
 */
let leanAfterSlow = false;

export function phoneBudgetActive(): boolean {
  if (typeof window === "undefined") return false;
  const narrow = window.innerWidth <= 720;
  const nav = navigator as unknown as { hardwareConcurrency?: number; deviceMemory?: number };
  const lowEnd = (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
  const renderer = getWebglCapability()?.renderer ?? "";
  const software = Boolean(renderer && SOFTWARE_GL.test(renderer));
  if (narrow || lowEnd || software) return true;
  try {
    if (getSceneRenderManager().profile() !== "full") leanAfterSlow = true;
  } catch {
    /* the render manager is unavailable: no measurement, no lean mode */
  }
  return leanAfterSlow;
}

/** React form: updates when the measured viewport crosses the phone width. */
export function usePhoneBudget(): boolean {
  const [active, setActive] = useState(() => phoneBudgetActive());
  useEffect(() => {
    const read = () => setActive(phoneBudgetActive());
    read();
    if (typeof window === "undefined") return;
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    let unsubscribe = () => {};
    try {
      unsubscribe = getSceneRenderManager().subscribe(read);
    } catch {
      /* manager unavailable */
    }
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
      unsubscribe();
    };
  }, []);
  return active;
}
