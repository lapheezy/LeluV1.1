# Pass 16 — Desktop-size screenshots (1440×900)

Date: 2026-12-22 18:16–18:17 UTC. Same built app, same local STT worker (8790) and VoxCPM2 worker (8788).
Command: `node scripts/verify-live-conversation.cjs --out docs/…/16-desktop-live --label desktop-live --duration 45`
(no `--mic`: Chromium's default fake device, so no recorded question; no `--phone`: default 1440×900 viewport).

## What the screenshots show

- `desktop-live-01-loaded.jpg` — the Chat Universe desktop shell with a New Chat window at 1440×900.
- `desktop-live-02-hearing.jpg` — the voice session active, state "Hearing you…" (bottom of the chat window).
- `desktop-live-05-before-end.jpg`, `desktop-live-06-ended.jpg` — after the toggle tap: "Session ended".
- `desktop-live.json` — slimmed timeline (29 events; 118,688 WebGL console/pageerror events dropped, see below).

From the JSON: mic tapped at 0.07 s → state `listening` 0.54 s → `hearing` 0.95 s → `/api/voice/stt` 200 at 21.2 s
(fake-device tone; empty transcript, so no user message) → 41.4 s second STT 200 → session ended by tap at 50.0 s →
audio track `readyState: "ended"`, `voice.phase: "idle"`, `voice.active: false`.

The "WebGL is unavailable on this device. She is not being replaced by a 2D stand-in." notice overlaps the left sidebar,
and the sign-in card sits over the chat (the harness does not sign in). Those are the 3D-body fallback and the cloud-identity
card, not voice messages.

## Not shown here: a completed spoken reply at desktop size

In this container (headless Chromium, no GPU, WebGL disabled) the app retries `WebGLRenderer` creation every frame.
At 390×844 that cost 27 page errors over 33 minutes and the ten-turn run finished (pass 15).
At 1440×900 the same loop wrote 118,688 events in 52 s and a live turn with the recorded question never got past
transcription (STT log shows no request in two attempts; the page's main thread is saturated).
A `--soft-webgl` switch was added to the harness (SwiftShader software WebGL) but at 1440×900 the page became too
slow to load and the attempt was stopped. So the desktop proof here is layout + mic session states only;
the completed conversation proof is the 390×844 run in `../15-live-10-turns/report.md`.
This is a limit of headless Chromium without a GPU, not a measured phone or desktop browser.
