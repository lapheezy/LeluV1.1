import { useSyncExternalStore } from "react";
import EnvironmentEngine, { type EngineView } from "../../../../core/environment/EnvironmentEngine";

/** The environment surfaces are built from right now (flips once per transition). */
export default function useEnvironment(): EngineView {
  const e = EnvironmentEngine.getInstance();
  return useSyncExternalStore(e.subscribe, e.getView, e.getView);
}
