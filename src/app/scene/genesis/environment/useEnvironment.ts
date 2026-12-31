import { useContext, useSyncExternalStore } from "react";
import BrowserThemeEngine, { type BrowserThemeView } from "../../../../core/environment/BrowserThemeEngine";
import type { EnvironmentDefinition } from "../../../../core/environment/EnvironmentSchema";
import EnvironmentEngine, { type EngineView } from "../../../../core/environment/EnvironmentEngine";
import { ModuleWindowMeta } from "../moduleWindowContext";

/** The environment surfaces are built from right now (flips once per transition). */
export default function useEnvironment(): EngineView {
  const e = EnvironmentEngine.getInstance();
  return useSyncExternalStore(e.subscribe, e.getView, e.getView);
}

/** The browser windows' own theme (`shown` null = they follow the cosmos). */
export function useBrowserTheme(): BrowserThemeView {
  const e = BrowserThemeEngine.getInstance();
  return useSyncExternalStore(e.subscribe, e.getView, e.getView);
}
/** The environment this component stands in: a browser window's own, everywhere else the cosmos's. */
export function useWindowEnvironment(): EnvironmentDefinition | null {
  const inBrowser = useContext(ModuleWindowMeta)?.role === "browser", own = useBrowserTheme().shown, cosmos = useEnvironment().shown;
  return (inBrowser ? own : null) ?? cosmos;
}
