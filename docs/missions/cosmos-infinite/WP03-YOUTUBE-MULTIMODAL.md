# WP03 — YouTube and multimodal intelligence

**State: PASS for the public no-key discovery/analysis workflow. BLOCKED for transcript download, private account history and embedded playback in this environment.**

## What changed
- `plugins/youtubeApi.ts`: new server-side public reader with no API key and no OAuth:
  - `GET /api/youtube/status` reports capabilities and honest limits.
  - `GET /api/youtube/channel?handle=@NASA` accepts `@handle`, bare username, channel id, or youtube.com channel URL. It reads the public channel page `ytInitialData`, the channel RSS feed and the public playlists page.
  - `GET /api/youtube/video?id=...` reads the public watch page, `ytInitialData` fallback, oEmbed fallback, caption-track metadata and five public `i.ytimg.com` frames (`hq1`, `hq2`, `hq3`, `hqdefault`, `maxresdefault`, HEAD checked for availability).
  - Rejects non-YouTube hosts and invalid ids (400). Rate-limited per address.
- Mounted in `vite.config.ts`, `server.ts` and `main.ts`.
- `src/app/scene/genesis/youtube/YouTubeAnalysisWorkspace.tsx`: multi-view analysis tab inside the existing Video panel:
  - channel header with avatar, handle, channel id, subscriber/video counts, description;
  - public videos list and public playlists;
  - embedded YouTube player with real postMessage state (`data-player-state`, `data-player-time`) and timeline markers at ~25/50/75%;
  - frame inspector with thumbnail strip and selected frame;
  - captions/transcript state panel;
  - metadata and channel context cross-reference, related channel videos and keyword overlap;
  - observations list with add/persist (localStorage) and a "Probe frames while playing" control that loads the three preview frames through real `Image` objects while reporting the observed player state and time.
- `GenesisVideoPanel.tsx` has two tabs: existing `Video projects` and the new `YouTube analysis · public`.

## Defects found and repaired during WP03
- Broken frame image for an upcoming video (no public hq1 frame) and default selection of an upcoming item: fixed by selecting a playable video with a duration when available, and rendering an explicit "No public preview frame" placeholder instead of a broken image.
- Parser bug: non-greedy `ytInitialPlayerResponse` regex failed on watch pages with `};` inside strings; replaced with string-aware brace matching.
- Parser bug: subscriber/video count regex picked a related channel or split the thousands comma; fixed to read the channel header's combined accessibility label and parse `2,088 videos` correctly.
- Watch pages that answer `LOGIN_REQUIRED` ("Sign in to confirm you're not a bot") now use a public `ytInitialData` fallback (title, views, date, owner, description) and show a visible "Limited metadata" warning instead of claiming complete metadata. The UI shows "duration not public" when duration is unavailable.
- Vite middleware prefix stripping caused `/api/youtube/status` to fall through to HTML; handler now accepts both mounted and full paths.

## Real evidence
- `evidence/wp03/channel-nasa.json` — live `GET /api/youtube/channel?handle=@NASA`: `ok:true`, NASA, `@NASA`, channel id `UCLA_DiR1FfKNvjuUpBHmylQ`, `15.2 million subscribers`, `6.2K` videos, 40 videos returned, 30 playlists returned. First video title `Moon Base Update: December 2026 (Dec. 21, 2026)`.
- `evidence/wp03/video-dQw4w9WgXcQ.json` — live `GET /api/youtube/video?id=dQw4w9WgXcQ`: title, author Rick Astley, 213 s, `1,847,870,439 views`, all five frames HTTP 200 image/jpeg, 6 caption tracks, transcript state `blocked` with exact reason (timedtext HTTP 200 empty body).
- `evidence/wp03/live-probe.json` — summary of channel, video, rejected input (HTTP 400 for `https://evil.example/@NASA`) and playback probe.
- `evidence/wp03/01-youtube-analysis-nasa.png` — before repair: upcoming video with no preview frame rendered a broken frame placeholder.
- `evidence/wp03/02-youtube-analysis-europa.png` — after selecting a video with frames: NASA channel card, public video list, embedded player and real frame loaded (14,974 bytes HTTP 200).
- `evidence/wp03/03-youtube-analysis-nasa-honest.png` — NASA analysis with public metadata fallback: "Andre Douglas Artemis III Crew Announcement Resource Reel", NASA Video, 92,815 views, Jun 10 2026, visible Limited metadata warning (`LOGIN_REQUIRED — Sign in to confirm you're not a bot`), frame inspector loaded.
- `evidence/wp03/04-youtube-analysis-observations.png` — scrolled analysis view: play/pause controls, player readout, timeline markers 0:00 / ~25% / ~50% / ~75% / 0:00, "Probe frames while playing", captions panel ("Tracks: none", transcript unavailable), metadata cross-reference, observations and playlist list.
- `evidence/wp03/05-youtube-embed-signin-wall.png` / `06-youtube-embed-bot-wall.png` — real embedded player after pressing play in the cloud browser shows YouTube's "Sign in to confirm you're not a bot / This helps protect our community / Sign in / Learn more" wall. The frame probe still loaded 3/3 preview frames while the player reported unstarted, but playback itself is blocked.

## Honest limits
- Private account history: **BLOCKED** — needs the user's OAuth authorization; no OAuth token is present.
- Keyed search: **BLOCKED** — `YOUTUBE_API_KEY` is unconfigured on this server (`/api/knowledge/providers` reports `youtube.configured:false`); the existing `YouTubeProvider` remains the keyed path.
- Captions/transcripts: **BLOCKED** — caption tracks can be listed, but YouTube `timedtext` returned HTTP 200 with an empty body from this server; reliable download needs an authorized YouTube session or transcript API key.
- Embedded playback / synchronized playback / frames-while-playing: **BLOCKED** in this environment by YouTube's sign-in/bot wall in the browser. Frame inspection and the independent frame probe work while the player is unstarted; the mission's "frames while playing" could not be verified without a user sign-in.
- No fake playback state or fake transcript was produced.

## Tests
- `tests/cosmos-infinite-youtube.test.ts`: 9 tests pass (input parsing, host rejection, channel parser, RSS, playlists, watch parser, LOGIN_REQUIRED fallback, timedtext JSON/XML, endpoint status and invalid input).
- `npm run typecheck`: exit 0.
