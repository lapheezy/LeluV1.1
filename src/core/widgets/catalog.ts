/**
 * LÉLU — WIDGET CATALOG
 *
 * Every non-UI subsystem on main has a widget definition here. The catalog is
 * the registry's built-in set: a person or LÉLU can add any of these, and a
 * new definition can be registered at runtime without a code change.
 *
 * Browser and News ship with several real views (tabs) and can add endless
 * more: every widget is multi-browsing.
 */

import type { WidgetDefinition, WidgetKind, WidgetSkin } from "./types";

/** Real looks a widget can transform between. */
export const WIDGET_SKINS: WidgetSkin[] = [
  { id: "cosmos", name: "Cosmos Glass", hint: "violet glass card with glow", glyph: "✦" },
  { id: "terminal", name: "Terminal", hint: "monospace phosphor readout", glyph: "▚" },
  { id: "editorial", name: "Editorial", hint: "newsprint masthead and rules", glyph: "¶" },
  { id: "hud", name: "HUD", hint: "target-lock bracket telemetry", glyph: "⌖" },
  { id: "browser", name: "Browser Chrome", hint: "real window chrome, tabs and address bar", glyph: "◉" },
  { id: "neon", name: "Neon", hint: "high-contrast magenta/cyan card", glyph: "◆" },
];

export const DEFAULT_WIDGET_SKIN = "cosmos";

export const NEWS_HOME_URL = "https://news.google.com/";
export const NEWS_FEED_URL = "https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en";
export const BBC_NEWS_URL = "https://www.bbc.com/news";

const view = (
  label: string,
  kind: WidgetDefinition["views"][number]["kind"],
  extra: Partial<WidgetDefinition["views"][number]> = {},
): WidgetDefinition["views"][number] => ({ label, kind, ...extra });

export const BUILTIN_WIDGETS: WidgetDefinition[] = [
  {
    kind: "brain",
    title: "Brain",
    body: "LÉLU's cognition, routing and thinking state",
    glyph: "🧠",
    source: "brain",
    skin: "cosmos",
    width: 380,
    height: 190,
    refreshMs: 8000,
    views: [view("Cognition", "panel", { source: "brain" }), view("Runtime", "panel", { source: "runtime" })],
  },
  {
    kind: "agents",
    title: "Agents",
    body: "Executive agents and their live tasks",
    glyph: "🤖",
    source: "agents",
    skin: "terminal",
    width: 380,
    height: 190,
    refreshMs: 8000,
    views: [view("Executive agents", "panel", { source: "agents" }), view("Brain", "panel", { source: "brain" })],
  },
  {
    kind: "memory",
    title: "Memory",
    body: "Stored memories and the providers that hold them",
    glyph: "◈",
    source: "memory",
    skin: "cosmos",
    width: 380,
    height: 190,
    refreshMs: 15000,
    views: [view("Memory", "panel", { source: "memory" }), view("Tasks", "panel", { source: "tasks" })],
  },
  {
    kind: "tasks",
    title: "Tasks & Missions",
    body: "Persistent task engine and mission progress",
    glyph: "✓",
    source: "tasks",
    skin: "hud",
    width: 380,
    height: 190,
    refreshMs: 8000,
    views: [view("Tasks", "panel", { source: "tasks" }), view("Missions", "panel", { source: "missions" })],
  },
  {
    kind: "missions",
    title: "Missions",
    body: "Active missions, projects and goals",
    glyph: "◎",
    source: "missions",
    skin: "hud",
    width: 380,
    height: 190,
    refreshMs: 12000,
    views: [view("Missions", "panel", { source: "missions" }), view("Tasks", "panel", { source: "tasks" })],
  },
  {
    kind: "system",
    title: "System & Runtime",
    body: "Runtime health, uptime and online state",
    glyph: "⚙",
    source: "runtime",
    skin: "terminal",
    width: 380,
    height: 190,
    refreshMs: 4000,
    views: [view("Runtime", "panel", { source: "runtime" }), view("Cosmos", "panel", { source: "cosmos" })],
  },
  {
    kind: "notifications",
    title: "Notifications",
    body: "Latest notifications — one widget among many",
    glyph: "🔔",
    source: "notifications",
    skin: "neon",
    width: 380,
    height: 190,
    refreshMs: 5000,
    views: [view("Inbox", "panel", { source: "notifications" }), view("System", "panel", { source: "runtime" })],
  },
  {
    kind: "eagle-eye",
    title: "Eagle Eye",
    body: "Earth Core layers, tracked entities and data sources",
    glyph: "🛰",
    source: "earth",
    skin: "hud",
    width: 380,
    height: 190,
    refreshMs: 10000,
    views: [view("Earth Core", "earth", { source: "earth", skin: "hud" }), view("Cosmos", "cosmos", { source: "cosmos" })],
  },
  {
    kind: "cosmos",
    title: "Cosmos",
    body: "Live Cosmos entities and the active environment",
    glyph: "✦",
    source: "cosmos",
    skin: "cosmos",
    width: 380,
    height: 190,
    refreshMs: 8000,
    views: [view("Cosmos", "cosmos", { source: "cosmos" }), view("Eagle Eye", "earth", { source: "earth", skin: "hud" })],
  },
  {
    kind: "calendar",
    title: "Calendar & Time",
    body: "Live clock, date and timezone",
    glyph: "🕰",
    source: "clock",
    skin: "cosmos",
    width: 380,
    height: 170,
    refreshMs: 1000,
    views: [view("Clock", "calendar", { source: "clock" }), view("World", "calendar", { source: "clock-world" })],
  },
  {
    kind: "news",
    title: "News",
    body: "Current headlines loaded from real news pages through Neko and the browser tools",
    glyph: "📰",
    source: "news",
    skin: "editorial",
    width: 420,
    height: 230,
    refreshMs: 60000,
    views: [
      view("Top stories", "news", { url: NEWS_HOME_URL, source: "news", skin: "editorial" }),
      view("BBC News", "browser", { url: BBC_NEWS_URL, source: "browser", skin: "browser" }),
      view("News in Neko", "browser", { url: NEWS_HOME_URL, source: "browser", skin: "browser" }),
    ],
  },
  {
    kind: "browser",
    title: "Browser",
    body: "Multi-browser window: real Neko live pages, tabs and history",
    glyph: "🌐",
    source: "browser",
    skin: "browser",
    width: 440,
    height: 250,
    refreshMs: 20000,
    views: [
      view("Neko live", "browser", { url: NEWS_HOME_URL, source: "neko", skin: "browser" }),
      view("Wikipedia", "browser", { url: "https://en.wikipedia.org/wiki/Bioluminescence", source: "neko", skin: "browser" }),
      view("BBC News", "browser", { url: BBC_NEWS_URL, source: "neko", skin: "browser" }),
    ],
  },
];

export const WIDGET_KINDS: WidgetKind[] = BUILTIN_WIDGETS.map((definition) => definition.kind);

export function definitionFor(kind: WidgetKind): WidgetDefinition | undefined {
  return BUILTIN_WIDGETS.find((definition) => definition.kind === kind);
}

/** Real looks, guarded so an unknown skin falls back to the default. */
export function skinFor(id: string): WidgetSkin {
  return WIDGET_SKINS.find((skin) => skin.id === id) ?? WIDGET_SKINS[0];
}
