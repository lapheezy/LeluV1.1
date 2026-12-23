/**
 * Phone render budget: measured from the live device, not the UA alone.
 *
 * A narrow viewport (<= 720 px), a low-core/low-memory device, or a software
 * rasteriser gets the reduced scene. A desktop window keeps the full look.
 */
import { useEffect, useState } from "react";
import { getWebglCapability } from "../../../core/runtime/webglCapability";

const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export function phoneBudgetActive(): boolean {
  if (typeof window === "undefined") return false;
  const narrow = window.innerWidth <= 720;
  const nav = navigator as unknown as { hardwareConcurrency?: number; deviceMemory?: number };
  const lowEnd = (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
  const renderer = getWebglCapability()?.renderer ?? "";
  const software = Boolean(renderer && SOFTWARE_GL.test(renderer));
  return narrow || lowEnd || software;
}

/** React form: updates when the measured viewport crosses the phone width. */
export function usePhoneBudget(): boolean {
  const [active, setActive] = useState(() => phoneBudgetActive());
  useEffect(() => {
    const read = () => setActive(phoneBudgetActive());
    read();
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, []);
  return active;
}
