import { useSyncExternalStore } from "react";
import SurfaceState, { type SheetId, type SurfaceId, type SurfaceMode } from "../../../../core/interface/SurfaceState";

export function useSurfaceMode(id: SurfaceId): SurfaceMode {
  const read = () => SurfaceState.get(id);
  return useSyncExternalStore(SurfaceState.subscribe, read, read);
}

export function useOpenSheet(): SheetId | null {
  return useSyncExternalStore(SurfaceState.subscribe, SurfaceState.openSheet, SurfaceState.openSheet);
}

/** A phone in either orientation: not enough room for a sheet and the raised chat side by side. */
export const COMPACT_QUERY = "(max-width: 719px), (max-height: 519px)";
const subscribeCompact = (cb: () => void) => {
  const media = window.matchMedia(COMPACT_QUERY);
  media.addEventListener("change", cb);
  return () => media.removeEventListener("change", cb);
};
const readCompact = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(COMPACT_QUERY).matches;
export function useCompact(): boolean {
  return useSyncExternalStore(subscribeCompact, readCompact, () => false);
}
