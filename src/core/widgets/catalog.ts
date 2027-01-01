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
      view("BBC headlines", "news", { url: BBC_NEWS_URL, source: "news", skin: "editorial" }),
      view("Al Jazeera headlines", "news", { url: "https://www.aljazeera.com/news/", source: "news", skin: "editorial" }),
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
      view("Neko live", "browser", { url: "https://www.npr.org/sections/news/", source: "neko", skin: "browser" }),
      view("Wikipedia", "browser", { url: "https://en.wikipedia.org/wiki/Bioluminescence", source: "neko", skin: "browser" }),
      view("BBC News", "browser", { url: BBC_NEWS_URL, source: "neko", skin: "browser" }),
    ],
  },
  ...([
    ["executive", "Executive", "What LÉLU is doing now, her goal and what waits for you", "♛", "hud", 5000, "brain", "Brain"],
    ["briefings", "Briefings", "What LÉLU prepared for you to read", "✉", "editorial", 8000, "notifications", "Inbox"],
    ["conversations", "Conversations", "Your chats with LÉLU, newest first", "❝", "cosmos", 8000, "memory", "Memory"],
    ["voice", "Voice", "Microphone, speech and the live voice pipeline", "🎙", "neon", 4000, "runtime", "Runtime"],
    ["curiosity", "Curiosity", "Questions LÉLU is following on her own", "?", "cosmos", 10000, "learning", "Learning"],
    ["learning", "Learning", "Words and beliefs LÉLU learned from you", "✎", "cosmos", 15000, "skills", "Skills"],
    ["skills", "Skills", "Skill files LÉLU can read", "✚", "terminal", 30000, "learning", "Learning"],
    ["workflows", "Workflows", "Saved multi-step workflows", "⇶", "terminal", 12000, "tasks", "Tasks"],
    ["improvements", "Self-improvement", "Changes LÉLU proposes to herself", "↻", "hud", 12000, "journal", "Journal"],
    ["journal", "Daily Journal", "LÉLU's own record of today", "☾", "editorial", 20000, "improvements", "Improvements"],
    ["sentinel", "Sentinel", "Warnings and errors the sentinel caught", "⛨", "hud", 6000, "runtime", "Runtime"],
    ["usage", "Usage", "Model and service calls made today", "∑", "terminal", 8000, "brain", "Brain"],
    ["studio", "Studio", "Designs and documents LÉLU made", "▣", "neon", 12000, "renders", "Renders"],
    ["renders", "Renders", "Rendered images, video and 3D output", "◩", "neon", 12000, "studio", "Studio"],
    ["worlds", "Worlds", "Saved worlds and the active one", "◍", "cosmos", 12000, "cosmos", "Cosmos"],
  ] as const).map(([kind, title, body, glyph, skin, refreshMs, second, secondLabel]): WidgetDefinition => ({
    kind, title, body, glyph, skin, refreshMs,
    source: kind,
    width: 380,
    height: 190,
    views: [view(title, "panel", { source: kind }), view(secondLabel, "panel", { source: second })],
  })),
  {
    kind: "note",
    title: "From LÉLU",
    body: "A card LÉLU or you write; it changes the moment it is edited",
    glyph: "✍",
    source: "note",
    skin: "neon",
    width: 380,
    height: 190,
    refreshMs: 30000,
    views: [view("Note", "panel", { source: "note" })],
  },
];

/** Every subsystem a panel view can read. Joining several with commas shows them in one card. */
export const WIDGET_SOURCES: string[] = [
  "brain", "agents", "memory", "tasks", "missions", "runtime", "notifications", "earth", "cosmos", "clock", "clock-world",
  "executive", "briefings", "conversations", "voice", "curiosity", "learning", "skills", "workflows", "improvements",
  "journal", "sentinel", "usage", "studio", "renders", "worlds", "note",
];

export function sourcesIn(source: string): string[] {
  return source.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
}

/** Real pages offered as one-tap tabs. Any other address can be typed. */
export const QUICK_PAGES: Array<{ label: string; url: string }> = [
  { label: "Google News", url: NEWS_HOME_URL },
  { label: "BBC News", url: BBC_NEWS_URL },
  { label: "NPR", url: "https://www.npr.org/sections/news/" },
  { label: "Al Jazeera", url: "https://www.aljazeera.com/news/" },
  { label: "Wikipedia", url: "https://en.wikipedia.org/wiki/Main_Page" },
  { label: "YouTube", url: "https://www.youtube.com/" },
  { label: "DuckDuckGo", url: "https://duckduckgo.com/" },
];

/** A typed address, or a search when it is plain words. Only http(s) ever opens. */
export function addressToUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:\/\//i.test(text) && !/^[^\s/]+:\d+/.test(text)) return null;
  const looksLikeHost = /^https?:\/\//i.test(text) || /^[^\s/]+\.[a-z]{2,}(?:[/:?#]\S*)?$/i.test(text) || /^localhost(?::\d+)?(?:\/\S*)?$/i.test(text);
  if (!looksLikeHost) return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).href;
  } catch {
    return null;
  }
}

/* ------------------------------ the registry ----------------------------- */

let definitions: WidgetDefinition[] = [...BUILTIN_WIDGETS];

/** Add or replace a definition while LÉLU runs. */
export function registerDefinition(definition: WidgetDefinition): void {
  definitions = definitions.some((item) => item.kind === definition.kind)
    ? definitions.map((item) => (item.kind === definition.kind ? definition : item))
    : [...definitions, definition];
}

export function registeredDefinitions(): WidgetDefinition[] {
  return [...definitions];
}

/** The kinds as one line for the tool schema, so the list a model sees is the list that exists. */
export function widgetKindsLine(): string {
  return BUILTIN_WIDGETS.map((definition) => definition.kind).join(", ");
}

export function isBuiltinKind(kind: string): boolean {
  return BUILTIN_WIDGETS.some((definition) => definition.kind === kind);
}

export function resetDefinitions(): void {
  definitions = [...BUILTIN_WIDGETS];
}

export const WIDGET_KINDS: WidgetKind[] = BUILTIN_WIDGETS.map((definition) => definition.kind);

export function definitionFor(kind: WidgetKind): WidgetDefinition | undefined {
  return definitions.find((definition) => definition.kind === kind);
}

/** Real looks, guarded so an unknown skin falls back to the default. */
export function skinFor(id: string): WidgetSkin {
  return WIDGET_SKINS.find((skin) => skin.id === id) ?? WIDGET_SKINS[0];
}
