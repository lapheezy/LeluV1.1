/**
 * LÉLU — BROWSER INSTANCES (H1.1, by Codebuff)
 *
 * A window is found by its module id, and `browser` is one id, so the Browser
 * could only ever be one session. As chats do with `chat:<id>`:
 *
 *   browser                the first window; its id and saved tabs are unchanged
 *   browser:<instanceId>   another window with its own tabs, address and history
 *
 * The panel owns its tabs and saves them under its own key. Which windows are
 * open, and where, stays with the workspace memory that restores every window.
 */

export const BROWSER_WINDOW_PREFIX = "browser:";
export const DEFAULT_BROWSER_INSTANCE = "primary";
const TABS_KEY = "lelu.browser.tabs.v1";

export function browserWindowId(instanceId: string): string {
  const id = instanceId.trim();
  return !id || id === DEFAULT_BROWSER_INSTANCE ? "browser" : `${BROWSER_WINDOW_PREFIX}${id}`;
}

/** The instance a module id names, or null when it is not a Browser. */
export function browserInstanceIdOf(moduleId: string): string | null {
  if (moduleId === "browser") return DEFAULT_BROWSER_INSTANCE;
  if (!moduleId.startsWith(BROWSER_WINDOW_PREFIX)) return null;
  return moduleId.slice(BROWSER_WINDOW_PREFIX.length).trim() || null;
}

export function browserStorageKey(instanceId: string): string {
  return instanceId === DEFAULT_BROWSER_INSTANCE ? TABS_KEY : `${TABS_KEY}.${instanceId}`;
}

/** The next free number, so a second window is "Browser 2" and not a random code. */
export function newBrowserInstance(openWindowIds: readonly string[]): string {
  let n = 2;
  while (openWindowIds.includes(browserWindowId(String(n)))) n += 1;
  return String(n);
}

/** What the person reads on an extra Browser window; undefined for any other window. */
export function browserWindowLabel(moduleId: string): string | undefined {
  return moduleId.startsWith(BROWSER_WINDOW_PREFIX) && browserInstanceIdOf(moduleId) ? `Browser ${browserInstanceIdOf(moduleId)}` : undefined;
}
