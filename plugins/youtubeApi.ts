/**
 * LÉLU public YouTube reader (WP03).
 *
 * No API key and no OAuth are required for the public workflow:
 *   - channel page HTML (ytInitialData) gives channel info, public videos and playlists;
 *   - the channel RSS feed gives exact publish dates and descriptions;
 *   - the watch page gives video metadata and caption-track metadata;
 *   - oEmbed is a fallback for title/author;
 *   - i.ytimg.com hq1/hq2/hq3 are public preview frames at roughly 25/50/75%.
 *
 * Private account history, keyed search and reliable transcript download are
 * NOT claimed here. Keyed search stays on the existing YouTubeProvider with
 * YOUTUBE_API_KEY. Caption tracks are reported as metadata; if YouTube's
 * timedtext endpoint returns an empty body from this server, the transcript
 * state is reported as blocked with that exact reason.
 */

interface ConnectLikeReq {
  method?: string;
  url?: string;
  socket?: { remoteAddress?: string };
}

interface ConnectLikeRes {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end: (body: string) => void;
}

type Handler = (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void) => void;

export interface YouTubeVideo {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  channel?: string;
  channelHandle?: string;
  channelId?: string;
  duration?: string;
  views?: string;
  published?: string;
  meta?: string;
  description?: string;
  source: string;
}

export interface YouTubePlaylist {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  videoCount?: string;
  meta?: string;
  source: string;
}

export interface YouTubeChannel {
  title: string;
  handle: string;
  channelId: string;
  description: string;
  avatar: string;
  subscriberCount: string;
  videoCount: string;
  url: string;
  videos: YouTubeVideo[];
  playlists: YouTubePlaylist[];
  source: string;
}

export interface YouTubeFrame {
  id: "hq1" | "hq2" | "hq3" | "hqdefault" | "maxresdefault";
  label: string;
  url: string;
  available: boolean;
  status?: number;
  contentType?: string;
  bytes?: number;
}

export interface CaptionTrack {
  language: string;
  name: string;
  kind?: string;
  baseUrl?: string;
}

export interface TranscriptCue {
  startMs: number;
  endMs: number;
  text: string;
}

export interface YouTubeVideoAnalysis {
  id: string;
  title: string;
  author: string;
  channelId?: string;
  lengthSeconds: number;
  views?: string;
  publishDate?: string;
  uploadDate?: string;
  category?: string;
  description: string;
  keywords: string[];
  thumbnail: string;
  url: string;
  metadataLimited?: boolean;
  playability?: string;
  playabilityReason?: string;
  frames: YouTubeFrame[];
  captions: {
    tracks: CaptionTrack[];
    transcript:
      | { state: "available"; language: string; cues: TranscriptCue[]; source: string }
      | { state: "blocked"; reason: string; dependency: string }
      | { state: "unavailable"; reason: string };
  };
  source: string;
}

export interface YouTubeApiOptions {
  fetchImpl?: typeof fetch;
  cacheTtlMs?: number;
  now?: () => number;
}

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
const YOUTUBE_HEADERS = { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" };
const ALLOWED_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

function sendJson(res: ConnectLikeRes, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

/** Accept @handle, bare username, channel id, or a youtube.com channel URL. */
export function parseChannelInput(raw: string): { url: string; handle: string; channelId?: string } | null {
  const input = raw.trim();
  if (!input) return null;
  if (/^https?:\/\//i.test(input)) {
    let parsed: URL;
    try {
      parsed = new URL(input);
    } catch {
      return null;
    }
    if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const path = parsed.pathname.replace(/\/+$/, "");
    if (/^\/@[A-Za-z0-9._-]{1,100}$/.test(path)) {
      return { url: `https://www.youtube.com${path}`, handle: path.slice(1) };
    }
    const channel = path.match(/^\/channel\/(UC[A-Za-z0-9_-]{10,40})$/);
    if (channel) return { url: `https://www.youtube.com${path}`, handle: channel[1], channelId: channel[1] };
    if (/^\/(c|user)\/[A-Za-z0-9._-]{1,100}$/.test(path)) {
      return { url: `https://www.youtube.com${path}`, handle: path.split("/").pop() ?? path };
    }
    return null;
  }
  if (/^UC[A-Za-z0-9_-]{10,40}$/.test(input)) {
    return { url: `https://www.youtube.com/channel/${input}`, handle: input, channelId: input };
  }
  const handle = input.replace(/^@/, "");
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(handle)) return null;
  return { url: `https://www.youtube.com/@${handle}`, handle: `@${handle}` };
}

export function parseVideoId(raw: string): string | null {
  const input = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase()) && url.hostname !== "youtu.be") return null;
    if (url.hostname === "youtu.be") {
      const id = url.pathname.replace(/^\/+/, "").split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get("v");
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
    const embed = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
    return embed ? embed[1] : null;
  } catch {
    return null;
  }
}

function extractJsonVar(html: string, name: string): any | null {
  const markers = [`var ${name} = `, `window["${name}"] = `, `"${name}":`];
  for (const marker of markers) {
    const at = html.indexOf(marker);
    if (at < 0) continue;
    const start = html.indexOf("{", at + marker.length);
    if (start < 0) continue;
    // Brace-match with string/escape awareness. A non-greedy regex stops at
    // the first `};` inside a JSON string and fails on some watch pages.
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < html.length; i += 1) {
      const ch = html[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(start, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

function walkObjects(root: unknown, visit: (obj: any) => void): void {
  if (!root || typeof root !== "object") return;
  visit(root as any);
  if (Array.isArray(root)) {
    for (const item of root) walkObjects(item, visit);
    return;
  }
  for (const value of Object.values(root as Record<string, unknown>)) walkObjects(value, visit);
}

function textOf(value: any): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value.content === "string") return value.content;
  if (typeof value.simpleText === "string") return value.simpleText;
  if (Array.isArray(value.runs)) return value.runs.map((r: any) => r.text ?? "").join("");
  return "";
}

function firstThumbnailUrl(lockup: any): string {
  let found = "";
  walkObjects(lockup, (obj) => {
    if (found) return;
    const sources = obj?.image?.sources;
    if (Array.isArray(sources) && sources.length) {
      const withUrl = sources.filter((s: any) => typeof s?.url === "string");
      if (withUrl.length) found = withUrl[withUrl.length - 1].url;
    }
  });
  return found;
}

function parseLockup(lockup: any): YouTubeVideo | YouTubePlaylist | null {
  const id = typeof lockup?.contentId === "string" ? lockup.contentId : "";
  const type = String(lockup?.contentType ?? "");
  const meta = lockup?.metadata?.lockupMetadataViewModel;
  const title = textOf(meta?.title) || "Untitled";
  if (!id) return null;
  const rows: string[] = [];
  const metadataRows = meta?.metadata?.contentMetadataViewModel?.metadataRows;
  if (Array.isArray(metadataRows)) {
    for (const row of metadataRows) {
      const parts = Array.isArray(row?.metadataParts) ? row.metadataParts : [];
      const line = parts.map((p: any) => textOf(p?.text)).filter(Boolean).join(" ");
      if (line) rows.push(line);
    }
  }
  const badges: string[] = [];
  walkObjects(lockup, (obj) => {
    if (typeof obj?.text === "string" && /^(\d+:\d+(?::\d+)?|\d[\d,.]*[KMB]? (?:videos|episodes))$/.test(obj.text)) {
      badges.push(obj.text);
    }
  });
  const thumbnail = firstThumbnailUrl(lockup) || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  if (type.includes("PLAYLIST") || type.includes("PODCAST")) {
    const count = badges.find((b) => /videos|episodes/.test(b));
    return {
      id,
      title,
      url: `https://www.youtube.com/playlist?list=${id}`,
      thumbnail,
      videoCount: count,
      meta: rows.join(" · "),
      source: "public YouTube channel playlists page (no API key)",
    };
  }
  if (type.includes("VIDEO")) {
    const channelName = textOf(meta?.image?.decoratedAvatarViewModel?.a11yLabel).replace(/^Go to channel\s+/i, "");
    let channelHandle = "";
    walkObjects(meta?.image?.decoratedAvatarViewModel, (obj) => {
      if (!channelHandle && typeof obj?.browseEndpoint?.canonicalBaseUrl === "string") {
        channelHandle = obj.browseEndpoint.canonicalBaseUrl;
      }
    });
    const duration = badges.find((b) => /^\d+:\d+/.test(b));
    const views = rows.find((r) => /view|watching|waiting/i.test(r));
    const published = rows.find((r) => /ago|Scheduled|Streamed|Premier|waiting/i.test(r) && r !== views);
    return {
      id,
      title,
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnail,
      channel: channelName || undefined,
      channelHandle: channelHandle || undefined,
      duration,
      views,
      published,
      meta: rows.join(" · "),
      source: "public YouTube channel page (no API key)",
    };
  }
  return null;
}

export function parseChannelPage(html: string, pageUrl: string): Partial<YouTubeChannel> & { videos: YouTubeVideo[]; playlists: YouTubePlaylist[] } {
  const data = extractJsonVar(html, "ytInitialData");
  const meta = data?.metadata?.channelMetadataRenderer;
  const micro = data?.microformat?.microformatDataRenderer;
  const headerText = data?.header ? JSON.stringify(data.header) : "";
  // Modern channel headers put both counts in one accessibility label:
  // "15.2 million subscribers, 6.2K videos". Older headers use separate fields.
  const combined = headerText.match(/"accessibilityLabel":"([^"]*subscribers[^"]*)"/);
  const combinedLabel = combined?.[1] ?? "";
  const subscriberMatch = combined ? null : headerText.match(/"subscriberCountText":\{"accessibility":\{"accessibilityData":\{"label":"([^"]+)"/);
  const videoCountMatch = combined ? null : headerText.match(/"videoCountText":\{"runs":\[\{"text":"([^"]+)"/);
  const subscriberCount = combinedLabel.match(/^(.+?subscribers?)/i)?.[1]?.trim() ?? subscriberMatch?.[1] ?? "";
  const videoCount = combinedLabel.match(/([\d.,]+[KMB]?)\s*videos?/i)?.[1] ?? videoCountMatch?.[1] ?? "";
  const ogTitle = html.match(/<meta property="og:title" content="([^"]*)"/i)?.[1] ?? "";
  const ogDescription = html.match(/<meta property="og:description" content="([^"]*)"/i)?.[1] ?? "";
  const ogImage = html.match(/<meta property="og:image" content="([^"]*)"/i)?.[1] ?? "";
  const canonical = micro?.urlCanonical || html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1] || pageUrl;
  const channelId = meta?.externalId || canonical.match(/\/channel\/(UC[A-Za-z0-9_-]+)/)?.[1] || "";
  const ownerUrl = Array.isArray(meta?.ownerUrls) ? meta.ownerUrls.find((u: unknown) => typeof u === "string" && u.includes("/@")) : "";
  const handle = ownerUrl ? String(ownerUrl).split("/@")[1] : (pageUrl.match(/\/@([^/]+)/)?.[1] ?? "");
  const avatar = meta?.avatar?.thumbnails?.slice?.(-1)?.[0]?.url || ogImage || "";
  const videos: YouTubeVideo[] = [];
  const playlists: YouTubePlaylist[] = [];
  const seenV = new Set<string>();
  const seenP = new Set<string>();
  walkObjects(data, (obj) => {
    if (!obj.lockupViewModel) return;
    const parsed = parseLockup(obj.lockupViewModel);
    if (!parsed) return;
    if ("duration" in parsed || "views" in parsed || parsed.url.includes("/watch")) {
      const v = parsed as YouTubeVideo;
      if (!seenV.has(v.id)) {
        seenV.add(v.id);
        videos.push(v);
      }
    } else {
      const p = parsed as YouTubePlaylist;
      if (!seenP.has(p.id)) {
        seenP.add(p.id);
        playlists.push(p);
      }
    }
  });
  return {
    title: decodeEntities(meta?.title || ogTitle || ""),
    handle: handle ? `@${handle}` : "",
    channelId,
    description: meta?.description || decodeEntities(ogDescription),
    avatar,
    subscriberCount,
    videoCount,
    url: canonical,
    videos,
    playlists,
  };
}

export function parseRssFeed(xml: string): YouTubeVideo[] {
  const out: YouTubeVideo[] = [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  for (const entry of entries) {
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
    if (!id) continue;
    const title = decodeEntities(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "Untitled");
    const published = entry.match(/<published>([^<]+)<\/published>/)?.[1];
    const updated = entry.match(/<updated>([^<]+)<\/updated>/)?.[1];
    const description = decodeEntities(entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? "");
    const thumbnail = entry.match(/<media:thumbnail url="([^"]+)"/)?.[1] ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    const views = entry.match(/<media:statistics views="([^"]+)"/)?.[1];
    const channel = decodeEntities(entry.match(/<author>\s*<name>([^<]+)<\/name>/)?.[1] ?? "");
    out.push({
      id,
      title,
      url: `https://www.youtube.com/watch?v=${id}`,
      thumbnail,
      channel: channel || undefined,
      views: views ? `${Number(views).toLocaleString("en-US")} views` : undefined,
      published: published || updated,
      description,
      source: "public YouTube channel RSS feed (no API key)",
    });
  }
  return out;
}

export function parsePlaylistsPage(html: string): YouTubePlaylist[] {
  const data = extractJsonVar(html, "ytInitialData");
  const out: YouTubePlaylist[] = [];
  const seen = new Set<string>();
  walkObjects(data, (obj) => {
    if (!obj.lockupViewModel) return;
    const parsed = parseLockup(obj.lockupViewModel);
    if (!parsed || !("videoCount" in parsed)) return;
    const p = parsed as YouTubePlaylist;
    if (!seen.has(p.id)) {
      seen.add(p.id);
      out.push(p);
    }
  });
  return out;
}

export function parseWatchPage(html: string, id: string): {
  title: string;
  author: string;
  channelId?: string;
  lengthSeconds: number;
  views?: string;
  publishDate?: string;
  uploadDate?: string;
  category?: string;
  description: string;
  keywords: string[];
  thumbnail: string;
  captionTracks: CaptionTrack[];
  metadataLimited?: boolean;
  playability?: string;
  playabilityReason?: string;
} | null {
  const player = extractJsonVar(html, "ytInitialPlayerResponse");
  const details = player?.videoDetails;
  if (!details) {
    // Some watch pages answer LOGIN_REQUIRED ("Sign in to confirm you're not a
    // bot") to a server-side fetch. The public page still carries title,
    // views, date, owner and description in ytInitialData; use that and mark
    // the metadata as limited instead of pretending it is complete.
    const data = extractJsonVar(html, "ytInitialData");
    if (!data) return null;
    let primary: any = null;
    let secondary: any = null;
    walkObjects(data, (obj) => {
      if (obj.videoPrimaryInfoRenderer) primary = obj.videoPrimaryInfoRenderer;
      if (obj.videoSecondaryInfoRenderer) secondary = obj.videoSecondaryInfoRenderer;
    });
    const title = textOf(primary?.title) || decodeEntities(html.match(/<meta property="og:title" content="([^"]*)"/i)?.[1] ?? "");
    if (!title) return null;
    const owner = secondary?.owner?.videoOwnerRenderer;
    const ownerTitle = textOf(owner?.title);
    let ownerChannelId = "";
    walkObjects(owner, (obj) => {
      if (!ownerChannelId && typeof obj?.browseEndpoint?.browseId === "string") ownerChannelId = obj.browseEndpoint.browseId;
    });
    const viewText = textOf(primary?.viewCount?.videoViewCountRenderer?.viewCount);
    const dateText = textOf(primary?.dateText);
    const description = String(secondary?.attributedDescription?.content ?? "");
    const ogImage = decodeEntities(html.match(/<meta property="og:image" content="([^"]*)"/i)?.[1] ?? "");
    return {
      title,
      author: ownerTitle || decodeEntities(html.match(/<meta property="og:site_name" content="([^"]*)"/i)?.[1] ?? ""),
      channelId: ownerChannelId || undefined,
      lengthSeconds: 0,
      views: viewText || undefined,
      publishDate: dateText || undefined,
      description,
      keywords: [],
      thumbnail: ogImage || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      captionTracks: [],
      metadataLimited: true,
      playability: String(player?.playabilityStatus?.status ?? "UNKNOWN"),
      playabilityReason: String(player?.playabilityStatus?.reason ?? ""),
    };
  }
  const micro = player?.microformat?.playerMicroformatRenderer;
  const tracks: CaptionTrack[] = (player?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).map((t: any) => ({
    language: String(t.languageCode ?? ""),
    name: textOf(t.name) || String(t.languageCode ?? ""),
    kind: t.kind ? String(t.kind) : undefined,
    baseUrl: typeof t.baseUrl === "string" ? t.baseUrl : undefined,
  }));
  return {
    title: String(details.title ?? ""),
    author: String(details.author ?? micro?.ownerChannelName ?? ""),
    channelId: details.channelId ? String(details.channelId) : undefined,
    lengthSeconds: Number(details.lengthSeconds ?? 0) || 0,
    views: details.viewCount ? `${Number(details.viewCount).toLocaleString("en-US")} views` : undefined,
    publishDate: micro?.publishDate ? String(micro.publishDate) : undefined,
    uploadDate: micro?.uploadDate ? String(micro.uploadDate) : undefined,
    category: micro?.category ? String(micro.category) : undefined,
    description: String(details.shortDescription ?? ""),
    keywords: Array.isArray(details.keywords) ? details.keywords.map(String) : [],
    thumbnail: details.thumbnail?.thumbnails?.slice?.(-1)?.[0]?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    captionTracks: tracks,
    metadataLimited: false,
    playability: String(player?.playabilityStatus?.status ?? "OK"),
    playabilityReason: String(player?.playabilityStatus?.reason ?? ""),
  };
}

export function parseTimedText(body: string): TranscriptCue[] {
  const trimmed = body.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("{")) {
    try {
      const json = JSON.parse(trimmed) as { events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }> };
      return (json.events ?? [])
        .map((e) => ({
          startMs: Number(e.tStartMs ?? 0),
          endMs: Number(e.tStartMs ?? 0) + Number(e.dDurationMs ?? 0),
          text: (e.segs ?? []).map((s) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim(),
        }))
        .filter((c) => c.text.length > 0);
    } catch {
      return [];
    }
  }
  const cues: TranscriptCue[] = [];
  const matches = trimmed.matchAll(/<text start="([^"]+)"(?: dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/g);
  for (const m of matches) {
    const text = stripTags(m[3]);
    if (text) cues.push({ startMs: Math.round(Number(m[1]) * 1000), endMs: Math.round((Number(m[1]) + Number(m[2] ?? 0)) * 1000), text });
  }
  return cues;
}

export function createYouTubeApi(options: YouTubeApiOptions = {}): {
  attach: (middlewares: { use: (path: string, handler: Handler) => void }) => void;
  handle: Handler;
} {
  const fetchImpl = options.fetchImpl ?? fetch;
  const ttl = options.cacheTtlMs ?? 5 * 60_000;
  const now = options.now ?? Date.now;
  const cache = new Map<string, { at: number; value: unknown }>();
  const hits = new Map<string, { count: number; reset: number }>();

  const cached = async <T>(key: string, load: () => Promise<T>): Promise<T> => {
    const hit = cache.get(key);
    if (hit && now() - hit.at < ttl) return hit.value as T;
    const value = await load();
    cache.set(key, { at: now(), value });
    return value;
  };

  const getText = async (url: string): Promise<string> => {
    const res = await fetchImpl(url, { headers: YOUTUBE_HEADERS, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`YouTube returned HTTP ${res.status}`);
    return res.text();
  };

  const limited = (req: ConnectLikeReq): boolean => {
    const key = req.socket?.remoteAddress ?? "local";
    const t = now();
    const entry = hits.get(key);
    if (!entry || t > entry.reset) {
      hits.set(key, { count: 1, reset: t + 60_000 });
      return false;
    }
    entry.count += 1;
    return entry.count > 40;
  };

  const handle: Handler = (req, res, next) => {
    if ((req.method ?? "GET") !== "GET") return next();
    const requestUrl = new URL(req.url ?? "", "http://localhost");
    const path = requestUrl.pathname.replace(/\/+$/, "");
    // Vite's use("/api/youtube", handler) strips the mount prefix; direct
    // handler calls in tests keep it. Accept both shapes.
    if (!path.startsWith("/api/youtube") && !/^\/(status|channel|video)$/.test(path)) return next();
    if (limited(req)) return sendJson(res, { ok: false, error: "Too many YouTube reads; try again shortly." }, 429);

    if (path.endsWith("/status")) {
      return sendJson(res, {
        ok: true,
        publicWorkflow: {
          available: true,
          capabilities: ["channel info", "public videos", "public playlists", "video metadata", "public preview frames", "caption track metadata"],
          noKeyRequired: true,
          source: "YouTube public pages, RSS, oEmbed and i.ytimg.com",
        },
        keyedSearch: {
          configured: Boolean(process.env.YOUTUBE_API_KEY),
          note: "Keyed search uses the existing YouTubeProvider and YOUTUBE_API_KEY; the public workflow above does not need it.",
        },
        privateAccountHistory: {
          available: false,
          reason: "Private account history needs the user's OAuth authorization; no OAuth token is present.",
        },
      });
    }

    if (path.endsWith("/channel")) {
      const raw = requestUrl.searchParams.get("handle") ?? requestUrl.searchParams.get("username") ?? requestUrl.searchParams.get("url") ?? "";
      const parsed = parseChannelInput(raw);
      if (!parsed) return sendJson(res, { ok: false, code: "invalid_channel", error: "Supply a YouTube @handle, username, channel id or youtube.com channel URL." }, 400);
      void (async () => {
        try {
          const channel = await cached(`channel:${parsed.url}`, async () => {
            const html = await getText(parsed.url);
            const page = parseChannelPage(html, parsed.url);
            if (!page.title && !page.channelId) throw new Error("The channel page did not contain public channel data.");
            const channelId = page.channelId || parsed.channelId || "";
            let rssVideos: YouTubeVideo[] = [];
            let playlists: YouTubePlaylist[] = page.playlists;
            const tasks: Promise<void>[] = [];
            if (channelId) {
              tasks.push(
                getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`)
                  .then((xml) => {
                    rssVideos = parseRssFeed(xml);
                  })
                  .catch(() => undefined),
              );
            }
            if (playlists.length === 0) {
              tasks.push(
                getText(`${parsed.url}/playlists`)
                  .then((plHtml) => {
                    playlists = parsePlaylistsPage(plHtml);
                  })
                  .catch(() => undefined),
              );
            }
            await Promise.all(tasks);
            const seen = new Set<string>();
            const videos: YouTubeVideo[] = [];
            for (const v of [...rssVideos, ...page.videos]) {
              if (seen.has(v.id)) continue;
              seen.add(v.id);
              videos.push(v);
            }
            const result: YouTubeChannel = {
              title: page.title || parsed.handle,
              handle: page.handle || parsed.handle,
              channelId,
              description: page.description || "",
              avatar: page.avatar || "",
              subscriberCount: page.subscriberCount || "",
              videoCount: page.videoCount || "",
              url: page.url || parsed.url,
              videos: videos.slice(0, 40),
              playlists: playlists.slice(0, 40),
              source: "public YouTube channel page + RSS + playlists page (no API key)",
            };
            return result;
          });
          sendJson(res, { ok: true, channel });
        } catch (error) {
          sendJson(res, { ok: false, code: "channel_read_failed", error: error instanceof Error ? error.message : String(error) }, 502);
        }
      })();
      return;
    }

    if (path.endsWith("/video")) {
      const raw = requestUrl.searchParams.get("id") ?? requestUrl.searchParams.get("url") ?? "";
      const id = parseVideoId(raw);
      if (!id) return sendJson(res, { ok: false, code: "invalid_video", error: "Supply an 11-character YouTube video id or watch URL." }, 400);
      void (async () => {
        try {
          const analysis = await cached(`video:${id}`, async (): Promise<YouTubeVideoAnalysis> => {
            const watchUrl = `https://www.youtube.com/watch?v=${id}`;
            let parsed: ReturnType<typeof parseWatchPage> = null;
            let watchError = "";
            try {
              parsed = parseWatchPage(await getText(watchUrl), id);
            } catch (error) {
              watchError = error instanceof Error ? error.message : String(error);
            }
            if (!parsed) {
              const oembed = await fetchImpl(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`, {
                headers: YOUTUBE_HEADERS,
                signal: AbortSignal.timeout(10_000),
              }).then(async (r) => (r.ok ? ((await r.json()) as { title?: string; author_name?: string; thumbnail_url?: string }) : null)).catch(() => null);
              if (!oembed) throw new Error(watchError || "The video page did not contain public metadata.");
              parsed = {
                title: oembed.title ?? id,
                author: oembed.author_name ?? "",
                lengthSeconds: 0,
                description: "",
                keywords: [],
                thumbnail: oembed.thumbnail_url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                captionTracks: [],
                metadataLimited: true,
                playability: "OEMBED_ONLY",
                playabilityReason: watchError || "The watch page did not contain public metadata.",
              };
            }
            const frameDefs: Array<Pick<YouTubeFrame, "id" | "label">> = [
              { id: "hq1", label: "Preview frame ~25%" },
              { id: "hq2", label: "Preview frame ~50%" },
              { id: "hq3", label: "Preview frame ~75%" },
              { id: "hqdefault", label: "Default thumbnail" },
              { id: "maxresdefault", label: "Max-res thumbnail" },
            ];
            const frames = await Promise.all(
              frameDefs.map(async (f): Promise<YouTubeFrame> => {
                const url = `https://i.ytimg.com/vi/${id}/${f.id}.jpg`;
                try {
                  const head = await fetchImpl(url, { method: "HEAD", headers: YOUTUBE_HEADERS, signal: AbortSignal.timeout(8_000) });
                  return {
                    ...f,
                    url,
                    available: head.ok && (head.headers.get("content-type") ?? "").startsWith("image/"),
                    status: head.status,
                    contentType: head.headers.get("content-type") ?? undefined,
                    bytes: Number(head.headers.get("content-length") ?? 0) || undefined,
                  };
                } catch {
                  return { ...f, url, available: false };
                }
              }),
            );
            let transcript: YouTubeVideoAnalysis["captions"]["transcript"];
            if (parsed.captionTracks.length === 0) {
              transcript = { state: "unavailable", reason: "No public caption tracks were present in the watch page." };
            } else {
              const track = parsed.captionTracks.find((t) => t.language.startsWith("en")) ?? parsed.captionTracks[0];
              if (!track.baseUrl) {
                transcript = { state: "blocked", reason: "Caption track has no public base URL.", dependency: "Authorized YouTube access" };
              } else {
                try {
                  const res = await fetchImpl(`${track.baseUrl}&fmt=json3`, { headers: YOUTUBE_HEADERS, signal: AbortSignal.timeout(10_000) });
                  const body = res.ok ? await res.text() : "";
                  const cues = parseTimedText(body);
                  if (cues.length > 0) {
                    transcript = { state: "available", language: track.language, cues, source: "YouTube timedtext json3 (public track)" };
                  } else {
                    transcript = {
                      state: "blocked",
                      reason: `YouTube timedtext returned HTTP ${res.status} with an empty body from this server; caption tracks exist (${parsed.captionTracks.length}) but the transcript could not be downloaded.`,
                      dependency: "Authorized YouTube session or a transcript API key",
                    };
                  }
                } catch (error) {
                  transcript = {
                    state: "blocked",
                    reason: `Transcript download failed: ${error instanceof Error ? error.message : String(error)}`,
                    dependency: "Authorized YouTube session or a transcript API key",
                  };
                }
              }
            }
            return {
              id,
              title: parsed.title,
              author: parsed.author,
              channelId: parsed.channelId,
              lengthSeconds: parsed.lengthSeconds,
              views: parsed.views,
              publishDate: parsed.publishDate,
              uploadDate: parsed.uploadDate,
              category: parsed.category,
              description: parsed.description,
              keywords: parsed.keywords,
              thumbnail: parsed.thumbnail,
              url: watchUrl,
              metadataLimited: parsed.metadataLimited,
              playability: parsed.playability,
              playabilityReason: parsed.playabilityReason,
              frames,
              captions: { tracks: parsed.captionTracks, transcript },
              source: "public YouTube watch page + oEmbed + i.ytimg.com frames (no API key)",
            };
          });
          sendJson(res, { ok: true, video: analysis });
        } catch (error) {
          sendJson(res, { ok: false, code: "video_read_failed", error: error instanceof Error ? error.message : String(error) }, 502);
        }
      })();
      return;
    }

    sendJson(res, { ok: false, error: "Unknown YouTube endpoint. Use /api/youtube/status, /channel or /video." }, 404);
  };

  return {
    handle,
    attach(middlewares) {
      middlewares.use("/api/youtube", handle);
    },
  };
}
