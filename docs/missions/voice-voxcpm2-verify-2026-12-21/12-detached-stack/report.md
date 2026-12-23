# Pass 12 — Detached stack that survives the turn (5-minute clock: 22:20:03–22:25:03 UTC)

**New link:** https://rqvqb-15-204-142-8.free.pinggy.net (read from `/api/public-link`). **Alive after 90 seconds: YES** — outside checks at 92 s after link-up: `/` 200 / 2097 bytes, `/api/voice/status` 200 / 241 bytes, `POST /api/voice/stt` 200 / 124 bytes. **Does the server take WebM: YES** — a real browser `MediaRecorder` clip (`audio/webm;codecs=opus`, 80 474 bytes, 4.98 s) POSTed through the public link with `Content-Type: audio/webm` returned 200 and `{"text":"The birch canoe slid on the smooth planks.","language":"en","ms":1810,"model":"distil-small.en","durationSeconds":4.98}`.

## 1. Detached start, exact command and PIDs

One line (also written into `README.md`):

```
setsid nohup bash scripts/live-voice-stack.sh > /tmp/lelu-live-voice/stack.log 2>&1 & echo $!
```

- New script `scripts/live-voice-stack.sh`: a supervisor started with `setsid` (own session) and `nohup`, logging to `/tmp/lelu-live-voice/stack.log`. It starts and keeps in the **same detached process group**: MOSS-TTS-Nano warm (`taskset -c 2-3`, 2 threads, port 8789), local Whisper STT (`distil-small.en`, `taskset -c 0-3`, 4 threads, port 8790), the app (`scripts/live-conversation-serve.sh`, `taskset -c 0-1 bun run server.ts`, port 4173, `VOXCPM_BASE_URL=http://127.0.0.1:8789`, `STT_BASE_URL=http://127.0.0.1:8790`) and the Pinggy tunnel (`ssh -p 443 -T … -R0:localhost:4173 a.pinggy.io`). Every 5 s it checks local `/health` and the public `/api/voice/status`; a dead worker, app or tunnel is restarted (after two failed URL checks or a dead ssh process) and the new URL is written to `/tmp/lelu-live-voice/public-url.txt`.
- **PIDs written to `/tmp/lelu-live-voice/pids`** (all with PGID 17534, SID 17534):

| Role | PID |
|---|---|
| supervisor (`bash scripts/live-voice-stack.sh`) | 17534 |
| MOSS-TTS-Nano worker | 17554 |
| local Whisper STT worker | 17561 |
| app (`bun run server.ts`) | 17743 |
| Pinggy tunnel (`ssh … a.pinggy.io`) | 17771 |

- Why the old link died: it was the tunnel started inside the previous pass's foreground command group; when that group ended, the tunnel died. Now the supervisor, workers, app and ssh share one `setsid` session and group, so they do not belong to any terminal or turn.
- **Limit that remains:** the free Pinggy tunnel itself says "Your tunnel will expire in 60 minutes". The supervisor will open a new tunnel after expiry/failure; the link changes when it does, and `/api/public-link` always returns the current one.

## 2. New public link from `/api/public-link`

Added `GET /api/public-link` to `server.ts` (reads `PUBLIC_LINK_FILE`, default `/tmp/lelu-live-voice/public-url.txt`):

```
{"ok":true,"url":"https://rqvqb-15-204-142-8.free.pinggy.net","updatedAt":"2026-12-21T22:21:18.272Z"}
```

Link came up at 22:21:19 UTC (tunnel started 22:21:18 with pid 17771).

## 3. 90-second survival check, from outside

Waited 92 s after link-up (22:21:19 → 22:22:51 UTC), then `curl` with `X-Pinggy-No-Screen: true` through the public link:

| Check | HTTP | Bytes | Body |
|---|---|---|---|
| `GET /` | 200 | 2097 | `<!doctype html> …` |
| `GET /api/voice/status` | 200 | 241 | `"stt":true`, `"sttProvider":"local-whisper"`, `"sttModelId":"faster-whisper-distil-small.en"`, `"provider":"speech-worker"`, `"workerRtf":1.358` |
| `GET /api/public-link` | 200 | 101 | the URL above |
| `POST /api/voice/stt` (3 s WAV `services/stt/sample.wav`, `Content-Type: audio/wav`) | 200 | 124 | `{"text":"The birch canoe slid on the smooth plane.","language":"en","ms":1520,"model":"distil-small.en","durationSeconds":3}` |

**The stack is still alive after the wait: yes.** `ps` at 22:22:51 shows PIDs 17534, 17554, 17561, 17743, 17771 all running with PGID/SID 17534, and `stack.log` shows no tunnel restart in that period. This check ran in a new tool call after the start command had returned, and the supervisor is in its own session.

## 4. WebM/Opus from the browser's own MediaRecorder

- Recorded with Chromium (Playwright headless shell, fake microphone) on the app page `http://127.0.0.1:4173/`: `getUserMedia({audio:true})` → `MediaRecorder` with `audio/webm;codecs=opus` → 5 s → stop → saved as `browser-recording.webm` (**80 474 bytes, 4.98 s, decoded RMS 0.165, peak 1.003**).
- Posted through the public link with `Content-Type: audio/webm` (no `?lang`, no multipart):

```
HTTP 200, 128 bytes, 2.75 s round trip (includes Pinggy hop)
{"text":"The birch canoe slid on the smooth planks.","language":"en","ms":1810,"model":"distil-small.en","durationSeconds":4.98}
```

- Same file direct to `http://127.0.0.1:4173/api/voice/stt`: HTTP 200, 1.75 s (`ms: 1750`), same text. **All 8 words correct** on this 4.98 s clip (the 3 s cut drops the final "s" and hears "plane"; the full sentence, with the trailing syllable and pause, comes back exact).
- **What the server accepts:** the raw `MediaRecorder` blob as the request body with `Content-Type: audio/webm` (or `audio/webm;codecs=opus`), and `audio/wav`; 16 kHz mono is fine for WAV, WebM/Opus at 48 kHz is decoded server-side with ffmpeg. No multipart form.
- Note from the first two WebM attempts: an 80 KB clip of the 58 s microphone file's first 5 s was silence (the speech in that file starts at 8 s), so the server correctly returned HTTP 200 with `"text":""`. It was an empty recording, not a format failure. The app must send the actual recorded blob of the user's speech (Safari on iPhone may send `audio/mp4` or `audio/webm`; both content types are accepted by the STT worker).

## 5. README

`README.md` now starts with "Live voice stack — one-line restart" and the exact `setsid nohup bash scripts/live-voice-stack.sh …` line, plus where PIDs, logs, the public link (`/api/public-link`) and health are.

## Clock and slowest step

Start 22:20:03; stack detached and link up at 22:21:19; WebM recorded and posted at 22:21:47; 90 s wait finished 22:22:51; WebM re-recorded with speech at the start of the microphone file at 22:23:15. Slowest step: the mandatory 92 s survival wait (it blocked all later checks), followed by the two failed WebM attempts caused by leading silence in the chosen fake-microphone file (not by the server). Nothing is stopped: the stack is left running under supervisor 17534.

## Files

- `scripts/live-voice-stack.sh` (new supervisor), `server.ts` (`/api/public-link`), `README.md` (one-line restart)
- `link.txt`, `start-time.txt`, `after-wait.txt`, `after-root.json`, `after-voice-status.json`, `after-public-link.json`, `after-stt.json`, `webm-record.json`, `webm-post.txt`, `browser-recording.webm`
- Live logs: `/tmp/lelu-live-voice/{stack.log,moss-worker.log,stt-worker.log,app.log,pinggy.log}`, PIDs `/tmp/lelu-live-voice/pids`, URL `/tmp/lelu-live-voice/public-url.txt`
