import test from "node:test";
import assert from "node:assert/strict";
import {
  createYouTubeApi,
  parseChannelInput,
  parseChannelPage,
  parsePlaylistsPage,
  parseRssFeed,
  parseTimedText,
  parseVideoId,
  parseWatchPage,
} from "../plugins/youtubeApi.ts";

test("channel input accepts handle, username, channel id and youtube URLs; rejects other hosts", () => {
  assert.deepEqual(parseChannelInput("@NASA"), { url: "https://www.youtube.com/@NASA", handle: "@NASA" });
  assert.deepEqual(parseChannelInput("NASA"), { url: "https://www.youtube.com/@NASA", handle: "@NASA" });
  assert.equal(parseChannelInput("https://www.youtube.com/@NASA/videos"), null);
  assert.equal(parseChannelInput("https://www.youtube.com/@NASA")?.url, "https://www.youtube.com/@NASA");
  assert.equal(parseChannelInput("https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ")?.channelId, "UCLA_DiR1FfKNvjuUpBHmylQ");
  assert.equal(parseChannelInput("https://evil.example/@NASA"), null);
  assert.equal(parseChannelInput("bad handle!"), null);
});

test("video id accepts id, watch, youtu.be and shorts; rejects other hosts", () => {
  assert.equal(parseVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1"), "dQw4w9WgXcQ");
  assert.equal(parseVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(parseVideoId("https://evil.example/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(parseVideoId("short"), null);
});

const lockup = (id: string, type: string, title: string, rows: string[][], badge?: string) => ({
  lockupViewModel: {
    contentId: id,
    contentType: type,
    contentImage: { thumbnailViewModel: { image: { sources: [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] } } },
    metadata: {
      lockupMetadataViewModel: {
        title: { content: title },
        image: { decoratedAvatarViewModel: { a11yLabel: "Go to channel NASA", rendererContext: { commandContext: { onTap: { innertubeCommand: { browseEndpoint: { canonicalBaseUrl: "/@NASA" } } } } } } },
        metadata: { contentMetadataViewModel: { metadataRows: rows.map((parts) => ({ metadataParts: parts.map((text) => ({ text: { content: text } })) })) } },
      },
    },
    ...(badge ? { contentImage: { thumbnailViewModel: { image: { sources: [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] }, overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [{ thumbnailBadgeViewModel: { text: badge } }] } }] } } } : {}),
  },
});

test("channel page parser extracts channel info, public videos and playlists", () => {
  const data = {
    metadata: { channelMetadataRenderer: { title: "NASA", description: "Space agency", externalId: "UCLA_DiR1FfKNvjuUpBHmylQ", ownerUrls: ["http://www.youtube.com/@NASA"], avatar: { thumbnails: [{ url: "https://yt3.example/avatar.jpg" }] } } },
    microformat: { microformatDataRenderer: { urlCanonical: "https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ" } },
    header: { pageHeaderViewModel: { metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: "67.3 thousand subscribers, 2,088 videos", accessibilityLabel: "67.3 thousand subscribers, 2,088 videos" } }] }] } } } },
    contents: [
      lockup("dQw4w9WgXcQ", "LOCKUP_CONTENT_TYPE_VIDEO", "Public video", [["NASA"], ["92K", "6mo ago"]], "3:33"),
      lockup("PL123", "LOCKUP_CONTENT_TYPE_PLAYLIST", "Public playlist", [["Playlist"], ["View full playlist"]], "13 videos"),
    ],
  };
  const html = `<html><head><meta property="og:title" content="NASA - YouTube"></head><body><script>var ytInitialData = ${JSON.stringify(data)};</script></body></html>`;
  const page = parseChannelPage(html, "https://www.youtube.com/@NASA");
  assert.equal(page.title, "NASA");
  assert.equal(page.handle, "@NASA");
  assert.equal(page.channelId, "UCLA_DiR1FfKNvjuUpBHmylQ");
  assert.equal(page.subscriberCount, "67.3 thousand subscribers");
  assert.equal(page.videoCount, "2,088");
  assert.equal(page.subscriberCount, "67.3 thousand subscribers");
  assert.equal(page.videos.length, 1);
  assert.equal(page.videos[0].id, "dQw4w9WgXcQ");
  assert.equal(page.videos[0].duration, "3:33");
  assert.equal(page.videos[0].channel, "NASA");
  assert.equal(page.playlists.length, 1);
  assert.equal(page.playlists[0].videoCount, "13 videos");
});

test("RSS parser extracts public videos with publish dates and views", () => {
  const xml = `<feed><entry><yt:videoId>abc12345678</yt:videoId><title>Launch &amp; Landing</title><published>2026-12-01T10:00:00+00:00</published><media:description>Full &lt;description&gt;</media:description><media:thumbnail url="https://i.ytimg.com/vi/abc12345678/hqdefault.jpg"/><media:statistics views="12345"/><author><name>NASA</name></author></entry></feed>`;
  const videos = parseRssFeed(xml);
  assert.equal(videos.length, 1);
  assert.equal(videos[0].title, "Launch & Landing");
  assert.equal(videos[0].published, "2026-12-01T10:00:00+00:00");
  assert.equal(videos[0].views, "12,345 views");
  assert.equal(videos[0].description, "Full <description>");
});

test("playlists page parser returns only playlist lockups", () => {
  const data = { contents: [lockup("PL123", "LOCKUP_CONTENT_TYPE_PLAYLIST", "Space playlist", [["Playlist"]], "13 videos"), lockup("vid12345678", "LOCKUP_CONTENT_TYPE_VIDEO", "A video", [["NASA"]], "2:00")] };
  const html = `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;
  const playlists = parsePlaylistsPage(html);
  assert.equal(playlists.length, 1);
  assert.equal(playlists[0].id, "PL123");
  assert.equal(playlists[0].videoCount, "13 videos");
});

test("watch page parser extracts metadata and caption tracks", () => {
  const player = {
    videoDetails: { videoId: "dQw4w9WgXcQ", title: "Test video", author: "Test channel", channelId: "UC123", lengthSeconds: "213", viewCount: "1000", shortDescription: "A description", keywords: ["space", "test"], thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg" }] } },
    microformat: { playerMicroformatRenderer: { publishDate: "2026-01-01", uploadDate: "2026-01-02", category: "Science & Technology", ownerChannelName: "Test channel" } },
    captions: { playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: "en", name: { simpleText: "English" }, baseUrl: "https://www.youtube.com/api/timedtext?v=dQw4w9WgXcQ" }] } },
  };
  const html = `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script>`;
  const parsed = parseWatchPage(html, "dQw4w9WgXcQ");
  assert.ok(parsed);
  assert.equal(parsed!.title, "Test video");
  assert.equal(parsed!.lengthSeconds, 213);
  assert.equal(parsed!.views, "1,000 views");
  assert.equal(parsed!.captionTracks.length, 1);
  assert.equal(parsed!.captionTracks[0].language, "en");
});

test("watch page parser falls back to public ytInitialData when player response is LOGIN_REQUIRED", () => {
  const player = { playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you're not a bot" } };
  const data = {
    contents: [
      { videoPrimaryInfoRenderer: { title: { runs: [{ text: "Fallback title" }] }, viewCount: { videoViewCountRenderer: { viewCount: { simpleText: "92,812 views" } } }, dateText: { simpleText: "Jun 10, 2026" } } },
      { videoSecondaryInfoRenderer: { owner: { videoOwnerRenderer: { title: { runs: [{ text: "NASA Video" }] }, navigationEndpoint: { browseEndpoint: { browseId: "UC_aP7p621ATY_yAa8jMqUVA" } } } }, attributedDescription: { content: "Public description" } } },
    ],
  };
  const html = `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script><script>var ytInitialData = ${JSON.stringify(data)};</script>`;
  const parsed = parseWatchPage(html, "yMoGiIeDH9s");
  assert.ok(parsed);
  assert.equal(parsed!.title, "Fallback title");
  assert.equal(parsed!.author, "NASA Video");
  assert.equal(parsed!.channelId, "UC_aP7p621ATY_yAa8jMqUVA");
  assert.equal(parsed!.views, "92,812 views");
  assert.equal(parsed!.publishDate, "Jun 10, 2026");
  assert.equal(parsed!.description, "Public description");
  assert.equal(parsed!.metadataLimited, true);
  assert.equal(parsed!.playability, "LOGIN_REQUIRED");
});

test("timedtext parser handles json3 and XML cues", () => {
  const json = JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 1500, segs: [{ utf8: "Hello " }, { utf8: "world" }] }, { tStartMs: 2000, dDurationMs: 1000, segs: [{ utf8: "\n" }] }] });
  assert.deepEqual(parseTimedText(json), [{ startMs: 0, endMs: 1500, text: "Hello world" }]);
  const xml = `<transcript><text start="1.5" dur="2">Hi &amp; bye</text></transcript>`;
  assert.deepEqual(parseTimedText(xml), [{ startMs: 1500, endMs: 3500, text: "Hi & bye" }]);
  assert.deepEqual(parseTimedText(""), []);
});

test("endpoint rejects invalid input and reports honest status", async () => {
  const api = createYouTubeApi({ fetchImpl: (async () => new Response("no", { status: 500 })) as typeof fetch });
  const call = (url: string) =>
    new Promise<{ status: number; body: any }>((resolve) => {
      const res = {
        statusCode: 200,
        setHeader() {},
        end(body: string) {
          resolve({ status: this.statusCode ?? 200, body: JSON.parse(body) });
        },
      };
      api.handle({ method: "GET", url, socket: { remoteAddress: "127.0.0.1" } }, res, () => resolve({ status: 404, body: null }));
    });
  const bad = await call("/api/youtube/channel?handle=https://evil.example/@NASA");
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, "invalid_channel");
  const badVideo = await call("/api/youtube/video?id=short");
  assert.equal(badVideo.status, 400);
  const status = await call("/api/youtube/status");
  assert.equal(status.status, 200);
  assert.equal(status.body.publicWorkflow.noKeyRequired, true);
  assert.equal(status.body.privateAccountHistory.available, false);
});
