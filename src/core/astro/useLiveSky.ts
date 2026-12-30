import { useSyncExternalStore } from "react";
import { getLiveSky, subscribeLiveSky, type LiveSky } from "./liveSky";

/** The shared live sky; re-renders on every refresh tick (10 s) and when natal/observer data changes. */
export function useLiveSky(): LiveSky {
  return useSyncExternalStore(subscribeLiveSky, getLiveSky, getLiveSky);
}
