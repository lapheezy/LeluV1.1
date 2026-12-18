/**
 * WP03 — public YouTube discovery and multi-view analysis workspace.
 *
 * Reads only public data through /api/youtube (channel page + RSS + playlists
 * + watch page + oEmbed + i.ytimg.com frames). No API key, no OAuth, no
 * private account history. Caption tracks are shown as metadata; transcript
 * state is shown honestly as available, blocked or unavailable.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { YouTubeChannel, YouTubeVideo, YouTubeVideoAnalysis } from "../../../../../plugins/youtubeApi";

const OBS_KEY = "lelu.youtube.observations.v1";
const field: CSSProperties = {
  boxSizing: "border-box",
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: 8,
  padding: "7px 9px",
  color: "white",
  fontSize: 12,
  outline: "none",
  fontFamily: "inherit",
};
const chip: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 8,
  background: "rgba(255,255,255,0.06)",
  color: "white",
  padding: "6px 11px",
  fontSize: 11.5,
  cursor: "pointer",
  fontFamily: "inherit",
};
const card: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 14,
  padding: 12,
  background: "rgba(255,255,255,0.03)",
};

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function loadObservations(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(OBS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveObservations(all: Record<string, string[]>): void {
  try {
    localStorage.setItem(OBS_KEY, JSON.stringify(all));
  } catch {
    /* storage full: observations stay in memory for this session */
  }
}

const PLAYER_STATES: Record<number, string> = { [-1]: "unstarted", 0: "ended", 1: "playing", 2: "paused", 3: "buffering", 5: "cued" };

export default function YouTubeAnalysisWorkspace() {
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<YouTubeChannel | null>(null);
  const [channelLoading, setChannelLoading] = useState(false);
  const [channelError, setChannelError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<YouTubeVideoAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [selectedFrame, setSelectedFrame] = useState<string>("hq1");
  const [playerState, setPlayerState] = useState("loading");
  const [playerTime, setPlayerTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(0);
  const [probeResult, setProbeResult] = useState("");
  const [observationText, setObservationText] = useState("");
  const [allObservations, setAllObservations] = useState<Record<string, string[]>>(() => loadObservations());
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const analyzeVideo = useCallback(async (id: string) => {
    setSelectedId(id);
    setAnalysisLoading(true);
    setAnalysisError("");
    setProbeResult("");
    setSelectedFrame("hq1");
    setPlayerState("loading");
    setPlayerTime(0);
    setPlayerDuration(0);
    try {
      const res = await fetch(`/api/youtube/video?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(30_000) });
      const json = (await res.json()) as { ok?: boolean; video?: YouTubeVideoAnalysis; error?: string };
      if (!res.ok || !json.ok || !json.video) throw new Error(json.error || `HTTP ${res.status}`);
      setAnalysis(json.video);
    } catch (error) {
      setAnalysis(null);
      setAnalysisError(error instanceof Error ? error.message : String(error));
    } finally {
      setAnalysisLoading(false);
    }
  }, []);

  const analyzeChannel = useCallback(
    async (raw: string) => {
      const value = raw.trim();
      if (!value) return;
      setChannelLoading(true);
      setChannelError("");
      setChannel(null);
      setAnalysis(null);
      setSelectedId(null);
      try {
        const res = await fetch(`/api/youtube/channel?handle=${encodeURIComponent(value)}`, { signal: AbortSignal.timeout(45_000) });
        const json = (await res.json()) as { ok?: boolean; channel?: YouTubeChannel; error?: string };
        if (!res.ok || !json.ok || !json.channel) throw new Error(json.error || `HTTP ${res.status}`);
        setChannel(json.channel);
        // Prefer a playable public video with a duration over an upcoming or live placeholder.
        const first =
          json.channel.videos.find((v) => v.duration && !/waiting/i.test(v.meta ?? "") && !/^live\b/i.test(v.title)) ??
          json.channel.videos.find((v) => v.duration) ??
          json.channel.videos[0];
        if (first) void analyzeVideo(first.id);
      } catch (error) {
        setChannelError(error instanceof Error ? error.message : String(error));
      } finally {
        setChannelLoading(false);
      }
    },
    [analyzeVideo],
  );

  // Player state is read from the real embedded player, never assumed.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      try {
        const host = new URL(e.origin).hostname;
        if (!/youtube(-nocookie)?\.com$/.test(host)) return;
      } catch {
        return;
      }
      if (e.source !== frameRef.current?.contentWindow) return;
      let data: { event?: string; info?: { playerState?: number; currentTime?: number; duration?: number } } | null = null;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!data) return;
      if (data.event === "onReady") setPlayerState("ready");
      const info = data.info;
      if (data.event === "infoDelivery" && info) {
        if (typeof info.playerState === "number") setPlayerState(PLAYER_STATES[info.playerState] ?? String(info.playerState));
        if (typeof info.currentTime === "number") setPlayerTime(info.currentTime);
        if (typeof info.duration === "number" && info.duration > 0) setPlayerDuration(info.duration);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const listenToPlayer = () => {
    const w = frameRef.current?.contentWindow;
    if (!w) return;
    for (const delay of [0, 400, 1200]) {
      setTimeout(() => w.postMessage(JSON.stringify({ event: "listening", id: "lelu-youtube-analysis", channel: "widget" }), "*"), delay);
    }
  };

  const commandPlayer = (func: "playVideo" | "pauseVideo") => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");
  };

  const observations = selectedId ? allObservations[selectedId] ?? [] : [];
  const addObservation = (text: string) => {
    const clean = text.trim();
    if (!clean || !selectedId) return;
    setAllObservations((prev) => {
      const next = { ...prev, [selectedId]: [...(prev[selectedId] ?? []), clean] };
      saveObservations(next);
      return next;
    });
  };

  const probeFramesWhilePlaying = async () => {
    if (!analysis) return;
    const frames = analysis.frames.filter((f) => f.id === "hq1" || f.id === "hq2" || f.id === "hq3");
    const results = await Promise.all(
      frames.map(
        (f) =>
          new Promise<boolean>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = `${f.url}?probe=${Date.now()}`;
          }),
      ),
    );
    const loaded = results.filter(Boolean).length;
    const line = `Frame probe at player ${fmtTime(playerTime)} (state: ${playerState}): ${loaded}/${frames.length} preview frames loaded.`;
    setProbeResult(line);
    addObservation(line);
  };

  const duration = analysis?.lengthSeconds || playerDuration || 0;
  const progressPct = duration > 0 ? Math.min(100, (playerTime / duration) * 100) : 0;
  const activeFrame = analysis?.frames.find((f) => f.id === selectedFrame) ?? analysis?.frames[0] ?? null;
  const previewFrames = analysis?.frames.filter((f) => f.id === "hq1" || f.id === "hq2" || f.id === "hq3") ?? [];
  const inChannel = Boolean(analysis && channel?.videos.some((v) => v.id === analysis.id));
  const related = channel?.videos.filter((v) => v.id !== analysis?.id).slice(0, 4) ?? [];
  const keywordOverlap = useMemo(() => {
    if (!analysis || !channel) return [];
    const haystack = `${channel.title} ${channel.description} ${channel.videos.map((v) => v.title).join(" ")}`.toLowerCase();
    return analysis.keywords.filter((k) => k.length > 2 && haystack.includes(k.toLowerCase())).slice(0, 6);
  }, [analysis, channel]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const embedSrc = analysis
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(analysis.id)}?enablejsapi=1&playsinline=1&rel=0&origin=${encodeURIComponent(origin)}`
    : "";

  return (
    <div data-youtube-analysis style={{ display: "flex", flexDirection: "column", gap: 10, minHeight: "min(72svh, 700px)" }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void analyzeChannel(query);
        }}
        style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}
      >
        <input
          data-youtube-query
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="YouTube username or @handle (e.g. @NASA)"
          style={{ ...field, flex: 1, minWidth: 220 }}
        />
        <button type="submit" data-youtube-analyze disabled={channelLoading} style={{ ...chip, background: "rgba(34,211,238,0.18)", borderColor: "rgba(34,211,238,0.45)" }}>
          {channelLoading ? "Reading public channel…" : "Analyze channel"}
        </button>
        <span style={{ fontSize: 10.5, opacity: 0.55 }}>Public data only · no key · no private history</span>
      </form>
      {channelError ? <div data-youtube-error style={{ color: "#fca5a5", fontSize: 12 }}>Channel read failed: {channelError}</div> : null}

      {!channel && !channelLoading ? (
        <div style={{ ...card, fontSize: 12.5, lineHeight: 1.6, opacity: 0.85 }}>
          <strong>Public YouTube analysis.</strong> Enter a public channel username or @handle. LÉLU reads the public channel page, RSS feed and playlists page, then opens a video&apos;s public metadata, preview frames and caption-track state. Private account history, keyed search and reliable transcript download are not claimed.
        </div>
      ) : null}

      {channel ? (
        <div style={{ display: "flex", gap: 12, minHeight: 0, flex: 1 }}>
          {/* left: channel + public videos + playlists */}
          <div style={{ width: 250, flexShrink: 0, display: "flex", flexDirection: "column", gap: 8, overflowY: "auto", maxHeight: "min(66svh, 640px)" }}>
            <div style={card} data-youtube-channel>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {channel.avatar ? <img src={channel.avatar} alt="" width={36} height={36} style={{ borderRadius: "50%" }} /> : null}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{channel.title}</div>
                  <div style={{ fontSize: 10.5, opacity: 0.65 }}>{channel.handle} · {channel.channelId}</div>
                </div>
              </div>
              <div style={{ fontSize: 10.5, opacity: 0.7, marginTop: 6 }}>
                {channel.subscriberCount || "subscriber count not public"} · {channel.videoCount ? `${channel.videoCount} videos` : "video count not public"}
              </div>
              <div style={{ fontSize: 10.5, opacity: 0.65, marginTop: 4, maxHeight: 44, overflow: "hidden" }}>{channel.description}</div>
              <div style={{ fontSize: 9.5, opacity: 0.5, marginTop: 5 }}>{channel.source}</div>
            </div>
            <div style={{ ...card, padding: 8 }}>
              <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Public videos · {channel.videos.length}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {channel.videos.slice(0, 14).map((v: YouTubeVideo) => (
                  <button
                    key={v.id}
                    type="button"
                    data-youtube-video={v.id}
                    onClick={() => void analyzeVideo(v.id)}
                    style={{
                      display: "flex",
                      gap: 7,
                      alignItems: "center",
                      textAlign: "left",
                      border: selectedId === v.id ? "1px solid rgba(34,211,238,0.55)" : "1px solid transparent",
                      background: selectedId === v.id ? "rgba(34,211,238,0.1)" : "transparent",
                      color: "white",
                      borderRadius: 8,
                      padding: 4,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <img src={v.thumbnail} alt="" width={58} height={33} style={{ borderRadius: 5, objectFit: "cover", flexShrink: 0 }} />
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 11, fontWeight: 600, lineHeight: 1.25, maxHeight: 28, overflow: "hidden" }}>{v.title}</span>
                      <span style={{ display: "block", fontSize: 9.5, opacity: 0.55 }}>{[v.duration, v.views, v.published].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div style={{ ...card, padding: 8 }} data-youtube-playlists>
              <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Public playlists · {channel.playlists.length}</div>
              {channel.playlists.length === 0 ? (
                <div style={{ fontSize: 10.5, opacity: 0.55 }}>No public playlists returned for this channel.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {channel.playlists.slice(0, 6).map((p) => (
                    <a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{ display: "flex", gap: 7, alignItems: "center", color: "white", textDecoration: "none", fontSize: 10.5 }}>
                      <img src={p.thumbnail} alt="" width={44} height={25} style={{ borderRadius: 4, objectFit: "cover" }} />
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</span>
                        <span style={{ opacity: 0.55 }}>{p.videoCount ?? "playlist"}</span>
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* right: multi-view analysis */}
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", maxHeight: "min(66svh, 640px)", paddingRight: 4 }}>
            {analysisLoading ? <div style={{ ...card, fontSize: 12 }}>Reading public video metadata and frames…</div> : null}
            {analysisError ? <div data-youtube-error style={{ ...card, color: "#fca5a5", fontSize: 12 }}>Video read failed: {analysisError}</div> : null}
            {analysis ? (
              <>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ flex: "1 1 320px", minWidth: 280 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3 }} data-youtube-title>{analysis.title}</div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 3 }}>
                      {analysis.author} · {analysis.lengthSeconds > 0 ? fmtTime(analysis.lengthSeconds) : "duration not public"} · {analysis.views ?? "views not public"} · {analysis.publishDate?.slice(0, 10) ?? "date not public"}
                    </div>
                    {analysis.metadataLimited ? (
                      <div data-youtube-limited style={{ fontSize: 10.5, color: "#fde68a", marginTop: 4, lineHeight: 1.4 }}>
                        Limited metadata: YouTube watch page returned {analysis.playability ?? "LOGIN_REQUIRED"}{analysis.playabilityReason ? ` (${analysis.playabilityReason})` : ""}. Title, views, date and description come from the public page; duration, keywords and captions need an authorized session.
                      </div>
                    ) : null}
                    <div style={{ position: "relative", marginTop: 8, borderRadius: 12, overflow: "hidden", background: "#000", aspectRatio: "16 / 9", maxHeight: 250 }}>
                      <iframe
                        ref={frameRef}
                        data-youtube-player
                        data-player-state={playerState}
                        data-player-time={playerTime.toFixed(1)}
                        src={embedSrc}
                        title={analysis.title}
                        onLoad={listenToPlayer}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        style={{ width: "100%", height: "100%", border: 0 }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
                      <button type="button" data-youtube-play onClick={() => commandPlayer("playVideo")} style={chip}>▶ Play</button>
                      <button type="button" data-youtube-pause onClick={() => commandPlayer("pauseVideo")} style={chip}>⏸ Pause</button>
                      <span style={{ fontSize: 10.5, opacity: 0.7 }} data-youtube-player-readout>
                        player: {playerState} · {fmtTime(playerTime)} / {fmtTime(duration)}
                      </span>
                      <button type="button" data-youtube-probe onClick={() => void probeFramesWhilePlaying()} style={{ ...chip, borderColor: "rgba(253,230,138,0.45)", color: "#fde68a" }}>
                        Probe frames while playing
                      </button>
                    </div>
                    {probeResult ? <div data-youtube-probe-result style={{ fontSize: 10.5, color: "#fde68a", marginTop: 4 }}>{probeResult}</div> : null}
                    {/* timeline */}
                    <div data-youtube-timeline style={{ marginTop: 8 }}>
                      <div style={{ position: "relative", height: 18, borderRadius: 6, background: "rgba(255,255,255,0.07)" }}>
                        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${progressPct}%`, borderRadius: 6, background: "rgba(34,211,238,0.35)" }} />
                        {[25, 50, 75].map((pct) => (
                          <span key={pct} title={`Preview frame ~${pct}%`} style={{ position: "absolute", left: `${pct}%`, top: -2, bottom: -2, width: 2, background: "rgba(253,230,138,0.8)" }} />
                        ))}
                        <span style={{ position: "absolute", left: `${progressPct}%`, top: -3, bottom: -3, width: 2, background: "#22d3ee" }} />
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, opacity: 0.55, marginTop: 2 }}>
                        <span>0:00</span><span>~25%</span><span>~50%</span><span>~75%</span><span>{fmtTime(duration)}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ flex: "1 1 250px", minWidth: 230, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={card} data-youtube-frame-inspector>
                      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Frame inspection</div>
                      {activeFrame ? (
                        <>
                          {activeFrame.available ? (
                            <img src={activeFrame.url} alt={activeFrame.label} style={{ width: "100%", borderRadius: 8, display: "block", background: "#111" }} />
                          ) : (
                            <div data-frame-unavailable style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 8, background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, opacity: 0.65, textAlign: "center", padding: 10 }}>
                              No public preview frame for this video (upcoming or unavailable).
                            </div>
                          )}
                          <div style={{ fontSize: 10.5, opacity: 0.75, marginTop: 4 }}>{activeFrame.label} · {activeFrame.available ? `${activeFrame.bytes ?? "?"} bytes · HTTP ${activeFrame.status}` : "not available"}</div>
                        </>
                      ) : null}
                      <div style={{ display: "flex", gap: 5, marginTop: 6, flexWrap: "wrap" }}>
                        {previewFrames.map((f) => (
                          <button key={f.id} type="button" data-youtube-frame={f.id} onClick={() => setSelectedFrame(f.id)} style={{ ...chip, padding: 2, borderColor: selectedFrame === f.id ? "rgba(34,211,238,0.6)" : undefined }}>
                            <img src={f.url} alt={f.label} width={58} height={33} style={{ borderRadius: 4, display: "block", objectFit: "cover" }} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div style={card} data-youtube-captions>
                      <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Captions and transcript</div>
                      <div style={{ fontSize: 10.5, opacity: 0.8 }}>Tracks: {analysis.captions.tracks.length ? analysis.captions.tracks.map((t) => `${t.name} (${t.language}${t.kind ? `, ${t.kind}` : ""})`).join(", ") : "none"}</div>
                      <div data-transcript-state={analysis.captions.transcript.state} style={{ fontSize: 10.5, marginTop: 4, color: analysis.captions.transcript.state === "available" ? "#86efac" : analysis.captions.transcript.state === "blocked" ? "#fca5a5" : "#fde68a" }}>
                        Transcript: {analysis.captions.transcript.state}
                        {analysis.captions.transcript.state === "available" ? ` · ${analysis.captions.transcript.cues.length} cues` : ""}
                        {analysis.captions.transcript.state !== "available" ? ` — ${analysis.captions.transcript.reason}` : ""}
                      </div>
                      {analysis.captions.transcript.state === "available" ? (
                        <div style={{ maxHeight: 90, overflowY: "auto", marginTop: 5, fontSize: 10, lineHeight: 1.45, opacity: 0.85 }}>
                          {analysis.captions.transcript.cues.slice(0, 12).map((cue, i) => (
                            <div key={i}><span style={{ color: "#22d3ee" }}>{fmtTime(cue.startMs / 1000)}</span> {cue.text}</div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
                  <div style={card} data-youtube-metadata>
                    <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Metadata and cross-reference</div>
                    <div style={{ fontSize: 11, lineHeight: 1.55, opacity: 0.88 }}>
                      <div>Video id: <strong>{analysis.id}</strong> · Channel id: <strong>{analysis.channelId ?? "not public"}</strong></div>
                      <div>Category: {analysis.category ?? "not public"} · Keywords: {analysis.keywords.length}</div>
                      <div>In loaded channel list: <strong>{inChannel ? "yes" : "no"}</strong> · Related channel videos: {related.length}</div>
                      <div>Keyword overlap with channel context: {keywordOverlap.length ? keywordOverlap.join(", ") : "none found"}</div>
                      <div style={{ opacity: 0.65, marginTop: 4 }}>{analysis.description.slice(0, 220)}{analysis.description.length > 220 ? "…" : ""}</div>
                    </div>
                  </div>
                  <div style={card} data-youtube-observations>
                    <div style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, marginBottom: 5 }}>Observations</div>
                    <div style={{ fontSize: 10.5, lineHeight: 1.5, opacity: 0.85 }}>
                      <div>Derived: {analysis.frames.filter((f) => f.available).length}/{analysis.frames.length} public frames reachable; {analysis.captions.tracks.length} caption track(s); transcript {analysis.captions.transcript.state}.</div>
                      {observations.map((o, i) => <div key={i} data-observation>• {o}</div>)}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addObservation(observationText);
                        setObservationText("");
                      }}
                      style={{ display: "flex", gap: 5, marginTop: 6 }}
                    >
                      <input data-observation-input value={observationText} onChange={(e) => setObservationText(e.target.value)} placeholder="Add an observation…" style={{ ...field, flex: 1, minWidth: 0, padding: "5px 7px", fontSize: 11 }} />
                      <button type="submit" style={{ ...chip, padding: "5px 8px", fontSize: 10.5 }}>Add</button>
                    </form>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
