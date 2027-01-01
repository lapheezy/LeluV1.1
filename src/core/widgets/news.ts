/**
 * LÉLU — NEWS WIDGET FETCH PATH
 *
 * Real, current headlines only — no mock data, no canned headlines, no paid
 * API, no Anthropic:
 *
 *   1. The existing server RSS bridge (`/api/rss/search`) reads real feeds
 *      (Google News top stories is the built-in fallback).
 *   2. The existing browser reader (`/api/browse`, the same server path
 *      BrowserTool.readPage uses) reads the real news page as a fallback.
 *   3. The existing Neko live browser (`/api/neko/navigate` + `/api/neko/inspect`)
 *      loads the real news page in Neko's Chromium and reports its live title.
 *
 * Every failure is reported honestly in the snapshot; nothing is invented.
 */

import type { NewsHeadline, WidgetSnapshot } from "./types";
import { NEWS_HOME_URL } from "./catalog";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function timeoutSignal(ms: number): AbortSignal | undefined {
  try {
    return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(ms)
      : undefined;
  } catch {
    return undefined;
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&(amp|lt|gt|quot|apos|#39);/gi, (entity) => {
      const map: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
      return map[entity.toLowerCase()] ?? entity;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function formatNewsTime(raw: string | number | undefined, now: number): string {
  if (raw === undefined || raw === null || raw === "") return "live";
  const value = typeof raw === "number" ? raw : Date.parse(raw);
  if (!Number.isFinite(value)) return "live";
  const diff = Math.max(0, now - value);
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Parse an RSS/Atom feed into real headlines with source and time. */
export function parseNewsFeed(xml: string, fallbackSource: string, now = Date.now(), limit = 12): NewsHeadline[] {
  const blocks = [...xml.matchAll(/<item[\s\S]*?<\/item>/gi), ...xml.matchAll(/<entry[\s\S]*?<\/entry>/gi)];
  const headlines: NewsHeadline[] = [];
  for (const match of blocks) {
    const item = match[0];
    const titleRaw = item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
    const title = decodeEntities(titleRaw);
    if (!title) continue;
    const link =
      item.match(/<link[^>]*href=["']([^"']+)["']/i)?.[1] ??
      decodeEntities(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "");
    const declaredSource = decodeEntities(item.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? "");
    const source = declaredSource || hostOf(link) || fallbackSource;
    const timestamp =
      item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ??
      item.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ??
      item.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ??
      "";
    const publishedAt = decodeEntities(timestamp);
    const snippet = decodeEntities(
      item.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ??
        item.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ??
        "",
    ).slice(0, 160);
    headlines.push({
      id: link || `${source}-${headlines.length}-${title.slice(0, 40)}`,
      title,
      source,
      url: link || undefined,
      publishedAt: publishedAt || undefined,
      timeLabel: formatNewsTime(publishedAt, now),
      snippet: snippet || undefined,
    });
    if (headlines.length >= limit) break;
  }
  return headlines;
}

/** Turn readable page text into headline rows (only when the feed path is empty). */
export function headlinesFromText(text: string, source: string, now: number, limit = 8): NewsHeadline[] {
  const lines = text
    .split(/\n+|[•|·]\s*/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 24 && line.length <= 180);
  return lines.slice(0, limit).map((title, index) => ({
    id: `text-${index}-${title.slice(0, 32)}`,
    title,
    source,
    timeLabel: "live",
    publishedAt: new Date(now).toISOString(),
  }));
}

export interface LivePageResult {
  url: string;
  title: string;
  ok: boolean;
  via: "neko" | "reader" | "none";
  detail?: string;
  text?: string;
  headings?: PageHeadline[];
}

/** A headline as the page printed it. */
interface PageHeadline { title: string; url?: string; time?: string }

/**
 * Load a real page in the existing Neko live browser, then fall back to the
 * existing browser reader. Returns what actually answered — never a guess.
 */
export async function openLivePage(
  url: string,
  options: { fetchImpl?: FetchLike; neko?: boolean; timeoutMs?: number; tab?: string; front?: boolean; reload?: boolean } = {},
): Promise<LivePageResult> {
  const fetchImpl = options.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));
  // Widget tabs open one after another in Neko, so the last of several waits for the others.
  const timeout = options.timeoutMs ?? (options.tab ? 45000 : 12000);
  let nekoDetail = "";

  if (options.neko !== false) {
    try {
      const nav = await fetchImpl("/api/neko/navigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.tab ? { url, tab: options.tab, front: options.front === true, reload: options.reload === true } : { url }),
        signal: timeoutSignal(timeout),
      });
      const navJson = (await nav.json().catch(() => ({}))) as { ok?: boolean; detail?: string; url?: string };
      if (nav.ok && navJson.ok !== false) {
        const inspect = await fetchImpl("/api/neko/inspect", {
          ...(options.tab ? { headers: { "X-Neko-Tab": options.tab } } : {}),
          signal: timeoutSignal(Math.min(timeout, 7000)),
        });
        const page = (await inspect.json().catch(() => ({}))) as {
          ok?: boolean;
          url?: string;
          title?: string;
          text?: string;
          headings?: PageHeadline[];
          error?: string;
        };
        if (inspect.ok && page.ok) {
          return {
            url: page.url || navJson.url || url,
            title: page.title || url,
            ok: true,
            via: "neko",
            detail: navJson.detail ?? "loaded in Neko",
            text: page.text,
            headings: page.headings,
          };
        }
        nekoDetail = page.error ? `Neko: ${page.error}` : "Neko did not answer with the page";
      } else {
        nekoDetail = navJson.detail ? `Neko: ${navJson.detail}` : "Neko navigation failed";
      }
    } catch (error) {
      nekoDetail = `Neko: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  try {
    const response = await fetchImpl(`/api/browse?url=${encodeURIComponent(url)}`, {
      signal: timeoutSignal(timeout),
    });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      url?: string;
      title?: string;
      text?: string;
      error?: string;
    };
    if (response.ok && payload.ok !== false) {
      return {
        url: payload.url || url,
        title: payload.title || url,
        ok: true,
        via: "reader",
        detail: nekoDetail || "read by the existing browser reader",
        text: payload.text,
      };
    }
    return {
      url,
      title: url,
      ok: false,
      via: "none",
      detail: nekoDetail || payload.error || "the page could not be loaded",
    };
  } catch (error) {
    return {
      url,
      title: url,
      ok: false,
      via: "none",
      detail: nekoDetail || (error instanceof Error ? error.message : String(error)),
    };
  }
}

export interface LoadNewsOptions {
  fetchImpl?: FetchLike;
  pageUrl?: string;
  now?: number;
  neko?: boolean;
  limit?: number;
  timeoutMs?: number;
  tab?: string;
  front?: boolean;
  reload?: boolean;
}

/**
 * Load current news. Always returns a WidgetSnapshot; `headlines` is empty
 * only when every real source failed, with the reason in `error`.
 */
export async function loadNews(options: LoadNewsOptions = {}): Promise<WidgetSnapshot> {
  const fetchImpl = options.fetchImpl ?? ((input: string, init?: RequestInit) => fetch(input, init));
  const now = options.now ?? Date.now();
  const limit = options.limit ?? 10;
  const pageUrl = options.pageUrl ?? NEWS_HOME_URL;
  const signals: string[] = [];

  let headlines: NewsHeadline[] = [];
  let via = "";

  // A named news page is read from that page; the feed is for the top-stories tab.
  const ownPage = hostOf(pageUrl) !== hostOf(NEWS_HOME_URL);

  // 1. Existing server RSS bridge — real configured feeds + Google News fallback.
  if (!ownPage) try {
    const response = await fetchImpl("/api/rss/search?query=top%20stories", { signal: timeoutSignal(options.timeoutMs ?? 12000) });
    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      data?: Array<{ id?: string; title?: string; content?: string; url?: string; source?: string; publisher?: string; timestamp?: string }>;
      error?: string;
    };
    if (response.ok && payload.ok && Array.isArray(payload.data)) {
      headlines = payload.data
        .filter((item) => typeof item.title === "string" && item.title.trim())
        .slice(0, limit)
        .map((item, index) => ({
          id: item.id || item.url || `rss-${index}`,
          // Google News repeats the outlet after the title; it has its own line here.
          title: decodeEntities(item.title ?? "").replace(item.publisher ? ` - ${item.publisher}` : /$^/, ""),
          source: item.publisher || item.source || hostOf(item.url) || "RSS",
          url: item.url,
          publishedAt: item.timestamp,
          timeLabel: formatNewsTime(item.timestamp, now),
          snippet: item.content ? decodeEntities(item.content).slice(0, 160) : undefined,
        }));
      if (headlines.length) via = "rss";
    } else if (payload.error) {
      signals.push(`RSS: ${payload.error}`);
    }
  } catch (error) {
    signals.push(`RSS: ${error instanceof Error ? error.message : String(error)}`);
  }

  // 2. Existing browser reader on the real news page (also used for live page).
  const live = await openLivePage(pageUrl, { fetchImpl, neko: options.neko, timeoutMs: options.timeoutMs, tab: options.tab, front: options.front, reload: options.reload });

  // 3. If the feed path was empty, take real headlines from the page itself.
  if (headlines.length === 0 && live.headings?.length) {
    headlines = live.headings.slice(0, limit).map((heading, index) => ({
      id: heading.url ?? `page-${index}`,
      title: heading.title,
      source: hostOf(live.url) || "live page",
      url: heading.url,
      // The page's own words; a headline printed without a time says when it was read instead.
      timeLabel: heading.time ?? "on the page now",
    }));
    via = "neko-page";
  }
  if (headlines.length === 0) {
    const pageText = live.text ?? "";
    if (pageText) {
      headlines = headlinesFromText(pageText, hostOf(live.url) || "live page", now, limit);
      if (headlines.length) via = live.via === "neko" ? "neko-page" : "browser-reader";
    }
    if (headlines.length === 0) {
      try {
        const response = await fetchImpl(`/api/browse?url=${encodeURIComponent(pageUrl)}`, { signal: timeoutSignal(options.timeoutMs ?? 12000) });
        const payload = (await response.json().catch(() => ({}))) as { ok?: boolean; title?: string; text?: string; url?: string; error?: string };
        if (response.ok && payload.ok !== false && payload.text) {
          headlines = headlinesFromText(payload.text, hostOf(payload.url) || hostOf(pageUrl) || "news", now, limit);
          if (headlines.length) via = "browser-reader";
        } else if (payload.error) {
          signals.push(`Reader: ${payload.error}`);
        }
      } catch (error) {
        signals.push(`Reader: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  if (live.detail) signals.push(live.detail);
  const livePage = {
    url: live.url,
    title: live.title,
    ok: live.ok,
    detail: live.via === "neko" ? `Neko live · ${live.title}` : live.ok ? `Reader · ${live.title}` : live.detail,
  };

  const ok = headlines.length > 0;
  return {
    status: ok ? "live" : "error",
    title: ok ? `News · ${headlines[0].source}` : "News",
    lines: ok
      ? headlines.map((headline) => `${headline.title} — ${headline.source} · ${headline.timeLabel}`)
      : ["No real headlines were returned. Check the network and the news sources."],
    source: via === "neko-page" ? "Neko live browser" : "browser tools + Neko",
    fetchedAt: now,
    headlines,
    livePage,
    error: ok ? undefined : signals.join(" · ") || "No real news source answered.",
    meta: {
      via: via || "none",
      nekoOk: live.via === "neko",
      liveVia: live.via,
      headlineCount: headlines.length,
    },
  };
}
