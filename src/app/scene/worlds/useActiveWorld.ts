import { useSyncExternalStore } from "react";
import type { WorldConfig } from "../../../core/worlds/WorldSchema";
import { activeWorld, subscribeWorlds } from "../../../core/worlds/WorldStore";

export function useActiveWorld(): WorldConfig | null {
  return useSyncExternalStore(subscribeWorlds, activeWorld, activeWorld);
}
