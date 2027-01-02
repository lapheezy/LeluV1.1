/**
 * LÉLU — WIDGET SYSTEM TYPES
 *
 * A widget is a small, self-contained live card for ONE non-UI subsystem
 * (brain, agents, memory, tasks, runtime, notifications, Eagle Eye, cosmos,
 * calendar, news, browser). Widgets live beside the existing shell — they do
 * not replace it. Every widget can be altered (add, remove, move, resize,
 * edit, reorder) and can hold several views (browser tabs/windows, live
 * panels) it can switch and go back between. LÉLU changes widgets through
 * her existing agent tools, and the same store drives the screen.
 */

export type WidgetKind =
  | "brain"
  | "agents"
  | "memory"
  | "tasks"
  | "missions"
  | "system"
  | "notifications"
  | "eagle-eye"
  | "cosmos"
  | "calendar"
  | "news"
  | "browser"
  | "executive"
  | "voice"
  | "curiosity"
  | "workflows"
  | "briefings"
  | "usage"
  | "sentinel"
  | "improvements"
  | "studio"
  | "renders"
  | "worlds"
  | "skills"
  | "learning"
  | "journal"
  | "conversations"
  | "note"
  /** A kind LÉLU or Heru defined at runtime; the registry keeps it across reloads. */
  | (string & {});

/** Who shows a browser view: Neko's live Chromium, the page reader, or the page framed directly. */
export type BrowserEngine = "neko" | "reader" | "frame";

export type WidgetViewKind = "panel" | "browser" | "news" | "earth" | "cosmos" | "calendar";

export interface WidgetView {
  id: string;
  label: string;
  kind: WidgetViewKind;
  /** URL for browser/news views; empty for local panel views. */
  url?: string;
  /** Subsystem source for panel views (brain, memory, …). */
  source?: string;
  /** Real look the view asks for (browser chrome, editorial, …). */
  skin?: string;
  /** Which of the existing browsers shows this view. */
  engine?: BrowserEngine;
  /** Addresses visited earlier in this tab, newest last. Back walks these first. */
  trail?: string[];
  createdAt: number;
}

export interface WidgetSettings {
  /** How often the live data refreshes, in milliseconds. */
  refreshMs: number;
  /** Source URL or subsystem the widget reads from. */
  source: string;
  /** Extra free-form settings a person or LÉLU edits. */
  [key: string]: string | number | boolean | undefined;
}

export interface NewsHeadline {
  id: string;
  title: string;
  source: string;
  url?: string;
  /** ISO time or raw feed timestamp. */
  publishedAt?: string;
  /** Ready-to-read time, e.g. "2m ago" or "14:05". */
  timeLabel: string;
  snippet?: string;
}

export interface WidgetSnapshot {
  status: "idle" | "loading" | "live" | "error";
  title: string;
  lines: string[];
  source: string;
  fetchedAt: number;
  error?: string;
  headlines?: NewsHeadline[];
  /** Real page read through the existing browser tools / Neko. */
  livePage?: {
    url: string;
    title: string;
    ok: boolean;
    detail?: string;
  };
  meta?: Record<string, string | number | boolean | undefined>;
}

export interface WidgetInstance {
  id: string;
  kind: WidgetKind;
  title: string;
  body: string;
  source: string;
  settings: WidgetSettings;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Reorder position (lower comes first). */
  order: number;
  /** Stacking order among open widgets. */
  z: number;
  /** Real look of the card: cosmos | terminal | editorial | hud | browser | neon. */
  skin: string;
  /** A rect a person or LÉLU placed by hand: live layout leaves it alone. */
  manual: boolean;
  /** Older information, folded to its title bar below the open cards. */
  minimized?: boolean;
  /** Height Heru gave this card on a phone; the phone grid keeps it. */
  phoneHeight?: number;
  views: WidgetView[];
  activeViewId: string;
  /** Visited view ids, newest last, so "back" always returns. */
  history: string[];
  snapshot: WidgetSnapshot | null;
  lastRefreshedAt: number;
  createdAt: number;
  updatedAt: number;
  updatedBy: "heru" | "lelu" | "system";
}

export interface WidgetDefinition {
  kind: WidgetKind;
  title: string;
  body: string;
  glyph: string;
  source: string;
  skin: string;
  width: number;
  height: number;
  refreshMs: number;
  /** Initial views/tabs the widget opens with (multi-browsing ready). */
  views: Array<Omit<WidgetView, "id" | "createdAt">>;
}

export interface WidgetSkin {
  id: string;
  name: string;
  hint: string;
  glyph: string;
}

export interface WidgetBoardState {
  version: 1;
  open: boolean;
  widgets: WidgetInstance[];
  /** The widget shown large over the others, if any. */
  focusedId?: string | null;
  updatedAt: number;
}

export interface WidgetViewport {
  width: number;
  height: number;
}
