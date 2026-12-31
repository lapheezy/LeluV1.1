/**
 * ==========================================================
 * LÉLU — THE ACTIVE COSMOS LANGUAGE
 *
 * An environment in force (EnvironmentEngine) names the language. Without
 * one: the ACTIVE Home presentation's layout (HomeStore → layoutOf) does. Nothing here stores a
 * language of its own, so selection, persistence, presentations, undo
 * and restore all keep working exactly as they did — switching layout
 * is what switches the language, for every open window at once.
 * ==========================================================
 */

import { useContext, useSyncExternalStore } from "react";
import HomeStore from "../home/homeStore";
import { layoutOf } from "../home/homeComposition";
import BrowserThemeEngine from "../../../../core/environment/BrowserThemeEngine";
import EnvironmentEngine from "../../../../core/environment/EnvironmentEngine";
import { ModuleWindowMeta } from "../moduleWindowContext";
import { resolveRoles } from "../home/homeTerminal";
import {
  compositionFor,
  languageFor,
  languageOfLayout,
  type CompositionSpec,
  type CosmosLanguage,
  type TerminalColours,
} from "../../../../core/interface/CosmosLanguages";

const engine = () => EnvironmentEngine.getInstance();
const subscribe = (cb: () => void) => {
  const offHome = HomeStore.subscribe(() => cb());
  const offEnvironment = engine().subscribe(cb), offBrowsers = BrowserThemeEngine.getInstance().subscribe(cb);
  return () => {
    offBrowsers();
    offHome();
    offEnvironment();
  };
};

/** The environment in force speaks first; without one, the Home layout's own language. */
export function activeLanguageId(): CosmosLanguage["id"] {
  const environment = engine().languageId();
  if (environment) return environment as CosmosLanguage["id"];
  try {
    return languageOfLayout(layoutOf(HomeStore.activePresentation()));
  } catch {
    return "cosmic";
  }
}

/** The colours of her terminal theme (the "terminal" language follows them). */
export function activeTerminalColours(): TerminalColours | null {
  try {
    return resolveRoles(HomeStore.terminalTheme()) as unknown as TerminalColours;
  } catch {
    return null;
  }
}

let terminalKey = "";
let terminalCache: TerminalColours | null = null;
function terminalSnapshot(): TerminalColours | null {
  const next = activeTerminalColours();
  const key = JSON.stringify(next);
  if (key !== terminalKey) {
    terminalKey = key;
    terminalCache = next;
  }
  return terminalCache;
}

export function useCosmosLanguageId(): CosmosLanguage["id"] {
  // The app is client-rendered (no hydration), so the server snapshot reads
  // the same authority — which also lets a static render show the language.
  return useSyncExternalStore(subscribe, activeLanguageId, activeLanguageId);
}

export function useTerminalColours(): TerminalColours | null {
  return useSyncExternalStore(subscribe, terminalSnapshot, terminalSnapshot);
}

export interface ActiveCosmosLanguage {
  id: CosmosLanguage["id"];
  language: CosmosLanguage;
  composition: CompositionSpec;
}

/** The browser windows speak their own theme's language when they have one. */
const browserLanguageId = (): CosmosLanguage["id"] => (BrowserThemeEngine.getInstance().languageId() as CosmosLanguage["id"] | null) ?? activeLanguageId();

/** `role` is given by a window's own frame; everything inside a window reads it from its context. */
export function useCosmosLanguage(role?: string): ActiveCosmosLanguage {
  const inside = useContext(ModuleWindowMeta)?.role, read = (role ?? inside) === "browser" ? browserLanguageId : activeLanguageId;
  const id = useSyncExternalStore(subscribe, read, read);
  return { id, language: languageFor(id), composition: compositionFor(id) };
}
