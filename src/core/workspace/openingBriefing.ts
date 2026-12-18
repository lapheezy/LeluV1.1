/**
 * Opening briefing — what LÉLU can truthfully say when her workspace opens.
 *
 * Read-only over the existing workspace gather (NotificationProvider,
 * MultiChatStore, ProjectStore, ImprovementQueue, TaskEngine, self journal).
 * It does not copy data into a new store. It ranks what is already gathered,
 * marks each line as confirmed or assumed, and names the integrations that
 * are missing instead of inventing calendar events, music or current news.
 */

import type { BriefItem } from "./briefing";

export type BriefingCertainty = "confirmed" | "assumed" | "unavailable";

export interface OpeningBriefingItem extends BriefItem {
  /** Where the fact came from, in words the user can check. */
  source: string;
  certainty: BriefingCertainty;
  score: number;
  urgency: "critical" | "high" | "normal" | "low";
  /** Why this item is ranked here. */
  reason: string;
}

export interface MissingIntegration {
  id: string;
  label: string;
  state: "not-implemented" | "blocked";
  reason: string;
  dependency?: string;
}

export interface OpeningBriefingSection {
  title: string;
  items: OpeningBriefingItem[];
}

export interface OpeningBriefing {
  generatedAt: number;
  greeting: string;
  items: OpeningBriefingItem[];
  sections: OpeningBriefingSection[];
  missing: MissingIntegration[];
  confirmedCount: number;
  assumedCount: number;
  summary: string;
}

export interface KnowledgeProviderState {
  configured: boolean;
}

export interface OpeningBriefingOptions {
  now?: number;
  /** Live answer from /api/knowledge/providers, when reachable. */
  knowledge?: Record<string, KnowledgeProviderState> | null;
}

const URGENT_TAG =
  /^(running|active|paused|blocked|waiting|awaiting-approval|pending|queued|in[_ -]?progress|approved|in development|testing|evaluation|ready|applying|blocked|new|planning)$/i;
const CRITICAL_TAG = /^(blocked|failed|error|awaiting-approval|paused)$/i;

function sectionLabel(section: BriefItem["section"]): string {
  switch (section) {
    case "updates":
      return "Recent updates";
    case "previous":
      return "Recent work";
    case "selfdev":
      return "Self development";
    case "future":
      return "Open tasks and future work";
    default:
      return "Workspace";
  }
}

function sourceFor(item: BriefItem): string {
  if (item.id.startsWith("n-")) return "notification history";
  if (item.id.startsWith("c-")) return "conversation store";
  if (item.id.startsWith("p-")) return "project store";
  if (item.id.startsWith("j-")) return "self journal";
  if (item.id.startsWith("i-")) return "improvement queue";
  if (item.id.startsWith("t-")) return "task engine";
  if (item.id.startsWith("assumed-")) return "derived from the latest open item; not confirmed by the user";
  return "workspace gather";
}

function urgencyOf(item: BriefItem): OpeningBriefingItem["urgency"] {
  const tag = (item.tag ?? "").trim();
  if (CRITICAL_TAG.test(tag)) return "critical";
  if (URGENT_TAG.test(tag)) return "high";
  if (item.section === "updates" || item.section === "future") return "normal";
  return "low";
}

function recencyScore(time: number | undefined, now: number): number {
  if (!time || !Number.isFinite(time)) return 0.25;
  const hours = Math.max(0, (now - time) / 3_600_000);
  // Half-life of about two days, floored so older work still appears.
  return Math.max(0.05, Math.exp(-hours / 48));
}

function relevanceOf(item: BriefItem): number {
  switch (item.section) {
    case "updates":
      return 1;
    case "future":
      return 0.95;
    case "previous":
      return 0.75;
    case "selfdev":
      return 0.65;
    default:
      return 0.5;
  }
}

/** Rank by urgency, relevance and recency. Pure and deterministic for one `now`. */
export function rankOpeningItems(items: readonly BriefItem[], now = Date.now()): OpeningBriefingItem[] {
  const seen = new Set<string>();
  const ranked: OpeningBriefingItem[] = [];
  for (const item of items) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    const urgency = urgencyOf(item);
    const urgencyWeight = urgency === "critical" ? 4 : urgency === "high" ? 3 : urgency === "normal" ? 2 : 1;
    const score = urgencyWeight * 10 + relevanceOf(item) * 6 + recencyScore(item.time, now) * 8;
    const reasonParts = [
      `${urgency} urgency`,
      `${Math.round(recencyScore(item.time, now) * 100)}% recency`,
      `${sectionLabel(item.section).toLowerCase()} relevance`,
    ];
    ranked.push({
      ...item,
      source: sourceFor(item),
      certainty: "confirmed",
      score: Math.round(score * 100) / 100,
      urgency,
      reason: reasonParts.join(", "),
    });
  }
  ranked.sort((a, b) => b.score - a.score || (b.time ?? 0) - (a.time ?? 0) || a.id.localeCompare(b.id));
  return ranked;
}

/** A single clearly-labelled assumption, not a fact. */
export function assumptionItem(ranked: readonly OpeningBriefingItem[]): OpeningBriefingItem | null {
  const first = ranked.find((item) => item.certainty === "confirmed");
  if (!first) return null;
  return {
    id: "assumed-focus",
    section: first.section,
    title: `Likely current focus: ${first.title}`,
    detail:
      "Assumption from the highest-ranked open item. This is not confirmed by you and has not been written to memory.",
    time: first.time,
    tag: "assumption",
    open: first.open,
    source: sourceFor(first),
    certainty: "assumed",
    score: Math.max(0, first.score - 2),
    urgency: "normal",
    reason: `inferred from "${first.title}"; marked assumed until confirmed`,
  };
}

/** Name the integrations that are missing instead of inventing their data. */
export function detectMissingIntegrations(
  knowledge?: Record<string, KnowledgeProviderState> | null,
): MissingIntegration[] {
  const missing: MissingIntegration[] = [
    {
      id: "calendar",
      label: "Calendar and deadlines",
      state: "not-implemented",
      reason: "No calendar store, provider or panel exists in this repository, so no calendar event is claimed.",
    },
    {
      id: "music",
      label: "Music and media selections",
      state: "not-implemented",
      reason: "No music service or account integration exists in this repository, so no listening history or selection is claimed.",
    },
  ];
  const youtube = knowledge?.youtube;
  if (youtube && !youtube.configured) {
    missing.push({
      id: "youtube-key",
      label: "YouTube keyed search",
      state: "blocked",
      reason: "YouTube search is unconfigured on the server",
      dependency: "YOUTUBE_API_KEY on the server (public channel, RSS, oEmbed and frames work without it)",
    });
  }
  const news = knowledge?.news;
  if (news && !news.configured) {
    missing.push({
      id: "news",
      label: "Current news",
      state: "blocked",
      reason: "The news knowledge provider is unconfigured",
      dependency: "NEWS_API_KEY (or another configured news provider key) on the server",
    });
  }
  return missing;
}

function sectionTitleFor(item: OpeningBriefingItem): string {
  if (item.certainty === "assumed") return "Assumptions";
  if (item.urgency === "critical" || item.urgency === "high") return "Needs attention";
  return sectionLabel(item.section);
}

export function buildOpeningBriefing(
  gathered: readonly BriefItem[],
  options: OpeningBriefingOptions = {},
): OpeningBriefing {
  const now = options.now ?? Date.now();
  const ranked = rankOpeningItems(gathered, now);
  const top = ranked.slice(0, 8);
  const assumption = assumptionItem(top);
  const items = assumption ? [...top, assumption] : top;

  // Keep one section per label; attention first, then assumptions last.
  const order = ["Needs attention", "Recent updates", "Open tasks and future work", "Recent work", "Self development", "Workspace", "Assumptions"];
  const byTitle = new Map<string, OpeningBriefingItem[]>();
  for (const item of items) {
    const title = sectionTitleFor(item);
    const list = byTitle.get(title) ?? [];
    list.push(item);
    byTitle.set(title, list);
  }
  const sections: OpeningBriefingSection[] = [...byTitle.entries()]
    .sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map(([title, list]) => ({ title, items: list }));

  const missing = detectMissingIntegrations(options.knowledge);
  const confirmedCount = items.filter((item) => item.certainty === "confirmed").length;
  const assumedCount = items.filter((item) => item.certainty === "assumed").length;
  const greeting = `LÉLU opening briefing · ${items.length} item${items.length === 1 ? "" : "s"}`;
  const summary = items.length
    ? `${confirmedCount} confirmed, ${assumedCount} assumed, ${missing.length} missing integration${missing.length === 1 ? "" : "s"}`
    : `Nothing confirmed yet; ${missing.length} missing integration${missing.length === 1 ? "" : "s"}`;

  return {
    generatedAt: now,
    greeting,
    items,
    sections,
    missing,
    confirmedCount,
    assumedCount,
    summary,
  };
}

/** Compact text form, used for evidence and for handing the briefing to cognition. */
export function formatOpeningBriefing(briefing: OpeningBriefing): string {
  const lines: string[] = [briefing.greeting, briefing.summary, ""];
  for (const section of briefing.sections) {
    lines.push(`[${section.title}]`);
    for (const item of section.items) {
      const tag = item.tag ? ` · ${item.tag}` : "";
      lines.push(
        `- (${item.certainty}) ${item.title}${tag} — ${item.source} — score ${item.score}; ${item.reason}`,
      );
    }
  }
  if (briefing.missing.length) {
    lines.push("", "[Missing integrations]");
    for (const missing of briefing.missing) {
      lines.push(
        `- (${missing.state}) ${missing.label}: ${missing.reason}${missing.dependency ? ` — needs ${missing.dependency}` : ""}`,
      );
    }
  }
  return lines.join("\n");
}
