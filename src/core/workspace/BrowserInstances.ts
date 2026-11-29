/**
 * ==========================================================
 * LÉLU — BROWSER INSTANCES  (H1.1 / WP-C)
 *
 * The WP21.5 audit found the limitation precisely: routing is
 * `modules[id]`, and `browser` is one id, so the Browser could
 * only ever be one instance. Two visual panes showing `browser`
 * are the SAME session — the same url, the same history, the
 * same scroll — which is not two browsers.
 *
 * The fix keeps the existing routing and extends it the way the
 * app already extends it for chats (`chat:<conversationId>`) and
 * Atelier projects (`atelier:<projectId>`):
 *
 *     browser                 the default instance (unchanged id,
 *                             so every existing caller, dock item,
 *                             palette entry and saved tab set keeps
 *                             working exactly as before)
 *     browser:<instanceId>    an additional, independent instance
 *
 * Each instance owns its own url, history, history index, title
 * and scroll offset. Nothing is shared unless a caller
 * explicitly copies one instance into another.
 * ==========================================================
 */

import { creationBasis, stableEntityId } from "./WorkspaceIdentity.ts";
import type { PersistedBrowser } from "./WorkspaceSnapshot.ts";

export const BROWSER_WINDOW_PREFIX = "browser:";
/** The legacy module id. Kept so existing routing does not move. */
export const DEFAULT_BROWSER_INSTANCE = "primary";

/** The module id for an instance. The default keeps the bare `browser`. */
export function browserWindowId(instanceId: string): string {
  const trimmed = String(instanceId ?? "").trim();
  if (!trimmed || trimmed === DEFAULT_BROWSER_INSTANCE) return "browser";
  return `${BROWSER_WINDOW_PREFIX}${trimmed}`;
}

/**
 * The instance id for a module id, or null when the module is not
 * a Browser at all. `browser` maps to the default instance, so the
 * pre-existing module id resolves to a real session.
 */
export function browserInstanceIdOf(moduleId: string): string | null {
  if (moduleId === "browser") return DEFAULT_BROWSER_INSTANCE;
  if (moduleId.startsWith(BROWSER_WINDOW_PREFIX)) {
    const id = moduleId.slice(BROWSER_WINDOW_PREFIX.length);
    return id.trim() ? id : null;
  }
  return null;
}

export function isBrowserModuleId(moduleId: string): boolean {
  return browserInstanceIdOf(moduleId) !== null;
}

/**
 * The storage key one instance's tab set uses.
 *
 * The default instance keeps the historical key so a person's
 * existing tabs are not lost when this ships; every other
 * instance gets its own key, which is what makes the sessions
 * independent across a reload.
 */
export function browserStorageKey(instanceId: string): string {
  if (instanceId === DEFAULT_BROWSER_INSTANCE) return "lelu.browser.tabs.v1";
  return `lelu.browser.tabs.v1.${instanceId}`;
}

export interface BrowserSessionState {
  instanceId: string;
  url: string;
  title: string;
  history: string[];
  historyIndex: number;
  scrollY: number;
}

function blankSession(instanceId: string): BrowserSessionState {
  return { instanceId, url: "", title: "", history: [], historyIndex: -1, scrollY: 0 };
}

function cloneSession(session: BrowserSessionState): BrowserSessionState {
  return { ...session, history: [...session.history] };
}

/**
 * The set of independent Browser sessions.
 *
 * Every mutator replaces the stored history array instead of
 * mutating it in place, so no two instances can ever end up
 * sharing one array by accident.
 */
export class BrowserInstanceRegistry {
  private static instance: BrowserInstanceRegistry | null = null;

  private readonly sessions = new Map<string, BrowserSessionState>();

  public static getInstance(): BrowserInstanceRegistry {
    if (!BrowserInstanceRegistry.instance) BrowserInstanceRegistry.instance = new BrowserInstanceRegistry();
    return BrowserInstanceRegistry.instance;
  }

  /** The default instance always exists, so `browser` is never empty. */
  constructor() {
    this.sessions.set(DEFAULT_BROWSER_INSTANCE, blankSession(DEFAULT_BROWSER_INSTANCE));
  }

  /** Create a fresh, independent instance and return its id. */
  public create(): string {
    const instanceId = stableEntityId("browser", creationBasis());
    // Identity carries the `browser:` prefix; the session key is the bare value.
    const key = instanceId.slice("browser:".length);
    this.sessions.set(key, blankSession(key));
    return key;
  }

  public ensure(instanceId: string): BrowserSessionState {
    const existing = this.sessions.get(instanceId);
    if (existing) return existing;
    const created = blankSession(instanceId);
    this.sessions.set(instanceId, created);
    return created;
  }

  public get(instanceId: string): BrowserSessionState | null {
    const session = this.sessions.get(instanceId);
    return session ? cloneSession(session) : null;
  }

  public ids(): string[] {
    return [...this.sessions.keys()];
  }

  public has(instanceId: string): boolean {
    return this.sessions.has(instanceId);
  }

  /** Remove one instance's state. Other instances are untouched. */
  public close(instanceId: string): void {
    this.sessions.delete(instanceId);
  }

  /** Navigate: pushes onto that instance's own history. */
  public navigate(instanceId: string, url: string, title = ""): BrowserSessionState {
    const session = this.ensure(instanceId);
    const trimmed = String(url ?? "").trim();
    const history = [...session.history.slice(0, session.historyIndex + 1), trimmed];
    const next: BrowserSessionState = {
      ...session,
      url: trimmed,
      title: title || session.title,
      history,
      historyIndex: history.length - 1,
      scrollY: 0,
    };
    this.sessions.set(instanceId, next);
    return cloneSession(next);
  }

  public back(instanceId: string): BrowserSessionState {
    const session = this.ensure(instanceId);
    if (session.historyIndex <= 0) return cloneSession(session);
    const historyIndex = session.historyIndex - 1;
    const next: BrowserSessionState = { ...session, historyIndex, url: session.history[historyIndex] ?? "", scrollY: 0 };
    this.sessions.set(instanceId, next);
    return cloneSession(next);
  }

  public forward(instanceId: string): BrowserSessionState {
    const session = this.ensure(instanceId);
    if (session.historyIndex >= session.history.length - 1) return cloneSession(session);
    const historyIndex = session.historyIndex + 1;
    const next: BrowserSessionState = { ...session, historyIndex, url: session.history[historyIndex] ?? "", scrollY: 0 };
    this.sessions.set(instanceId, next);
    return cloneSession(next);
  }

  public setScroll(instanceId: string, scrollY: number): void {
    const session = this.sessions.get(instanceId);
    if (!session) return;
    this.sessions.set(instanceId, { ...session, scrollY: Math.max(0, Number(scrollY) || 0) });
  }

  /** Durable projection of every session, for the workspace snapshot. */
  public toSnapshot(): PersistedBrowser[] {
    return [...this.sessions.values()].map((session) => ({
      instanceId: session.instanceId,
      url: session.url,
      title: session.title,
      history: [...session.history],
      historyIndex: session.historyIndex,
      scrollY: session.scrollY,
    }));
  }

  /** Rehydrate sessions from a validated snapshot. */
  public fromSnapshot(entries: readonly PersistedBrowser[]): void {
    for (const entry of entries) {
      this.sessions.set(entry.instanceId, {
        instanceId: entry.instanceId,
        url: entry.url,
        title: entry.title,
        history: [...entry.history],
        historyIndex: entry.historyIndex,
        scrollY: entry.scrollY,
      });
    }
  }

  /** Test seam. */
  public reset(): void {
    this.sessions.clear();
    this.sessions.set(DEFAULT_BROWSER_INSTANCE, blankSession(DEFAULT_BROWSER_INSTANCE));
  }
}
