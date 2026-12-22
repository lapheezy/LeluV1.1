# Pass 15 — One live conversation, ten voice turns, VoxCPM2 voice

Date: 2026-12-22 (run started 17:15:04 UTC, ended 17:47:50 UTC).
Engine: `VOICE_ENGINE=voxcpm2`, 6 timesteps, 4 threads, cores 0–3, port 8788.
App: `http://127.0.0.1:4173` (production build, `VoiceEngine` + local Whisper STT on 8790).
Harness: `scripts/verify-live-conversation.cjs --phone android --stop-after-turns 11`.
Raw evidence: `voxcpm-10turns.json`, `turns.json`, screenshots in this folder.

## What this run is — and what it is not

- One page, one voice session, **11 exchanges in a row without reload**:
  1 typed instruction, then **10 voice questions** (each a real recording of speaker two).
- The microphone was Chromium's fake capture device fed with `tmp/live-mic.wav`:
  a 6.2 s real human recording (`mic/q1.wav` = "The birch canoe slid on the smooth planks.") plus silence,
  looped by the capture timeline (`mic-ten-turns.spec.json`).
  So the audio path is real (browser mic capture → recorder → `/api/voice/stt` → LLM → `/api/voice/tts` → speaker),
  but **no physical microphone, no physical phone and no iPhone/WebKit were used**.
- Viewport 390×844 with an Android/iPhone user agent string in headless Chromium (Chromium engine, not WebKit).
  The small right-edge notice "WebGL is unavailable on this device…" is the 3D-body fallback of headless Chromium (no GPU); it is not a voice message.

## Result: 10 of 10 voice turns completed

| # | Question heard (STT text) | Reply (all spoken by VoxCPM2) | STT ms | Reply text s | TTS ms | First sound s | Spoken s | Back to listening s |
|---|---|---|---|---|---|---|---|---|
| typed | — | "Understood. What would you like to ask?" | — | 2.1 | 22,214 + 38,651 | 24.2 | 2.72 | 54.6 |
| 1 | The birch canoe slid on the smooth planks. | "That's the test sentence your STT pipeline has been measuring — seven of eight words at live speed." | 1,905 | 5.5 | 79,151 + 118,363 | 84.7 | 6.72 | 244.7 |
| 2 | the birch canoe slid on the smooth planks. | "Heard it again — same sentence, clean." | 3,268 | 1.8 | 25,026 + 72,239 | 27.0 | 3.04 | 387.8 |
| 3 | The birch canoe slid on the smooth planks. | "Third time — still clean." | 3,373 | 1.8 | 47,052 | 48.9 | 2.08 | 546.4 |
| 4 | Birch Canoe slid on the smooth planks. | "Fourth time — same words, capitalized differently." | 3,205 | 5.0 | 74,923 + 99,039 | 79.9 | 3.68 | 810.0 |
| 5 | The birch canoe slid on the smooth planks. | "Fifth time — still the same sentence." | 3,667 | 1.8 | 63,807 | 65.5 | 2.56 | 952.6 |
| 6 | The birch canoe slid on the smooth planks. | "Sixth time — still the same sentence." | 3,047 | 2.4 | 63,835 | 66.2 | 2.56 | 1147.3 |
| 7 | Rich canoes lid on the smooth planks. | "That one drifted — \"Rich canoes lid\" instead of \"The birch canoe slid.\"" | 2,255 | 2.7 | 49,463 + 139,107 | 52.2 | 7.20 | 1430.1 |
| 8 | The birch canoe slid on the smooth planks. | "Back to the correct sentence — seventh time." | 2,171 | 1.7 | 41,640 + 60,293 | 43.3 | 3.20 | 1540.3 |
| 9 | The birch canoe slid on the smooth planks. | "Eighth time — holding steady." | 2,766 | 3.4 | 82,348 | 85.5 | 2.40 | 1748.1 |
| 10 | The birch canoe slid on the smooth planks. | "Ninth time — still clean." | 3,583 | 2.5 | 97,342 | 99.9 | 2.40 | 1960.5 |

- **11/11 replies were spoken end to end by VoxCPM2.** No browser-voice fallback, no failed sentence,
  no "her voice failed" notice (`turnOutcomes`: 10 × `spoke`, 0 × `playback-failed`).
- **No barge-in and no hold** in the whole session (`bargeIns: 0`, `holds: 0`).
  Every question was recorded, transcribed, answered and played before the next question arrived
  (question spacing 193.6 s was longer than every turn except turn 2, which finished 50 s before the next question).
- **STT**: 10/10 requests returned HTTP 200 with `ok: true`, local Whisper `distil-small.en`, 1.9–3.7 s per 6 s clip
  (1.46 s when idle in pass 14; slower here because VoxCPM2 uses cores 0–3).
  **8/10 transcripts were exact**; 2 had small errors ("Birch Canoe…" lost "The"; "Rich canoes lid…" for "The birch canoe slid").
  LÉLU answered the wrong text in turn 7 correctly and said what she heard.
- **TTS latency**: 22–97 s per sentence; a whole reply took 47–198 s to synthesize for 2–7 s of speech (RTF ≈ 19–26 on CPU).
  This is the one real weakness: replies are slow, not broken.
- **Voice format**: the slow CPU worker returns buffered PCM (`X-Lelu-Streaming: buffered`); the browser played it through WebAudio
  (492 PCM schedule events). `/api/voice/stt` received the browser recording as `audio/webm;codecs=opus` (Chromium's pick).
- **Mic release**: after the session-ended tap, the audio track reports `readyState: "ended"`, `micStreamActive: false`,
  `voice.active: false`, `phase: "idle"`.
- **Memory**: VoxCPM2 worker peaked at 7,172 MiB RSS during the session.

## Files

- `voxcpm-10turns.json` — full timeline (requests, responses, states, PCM, voice diagnostics, tracks, resources).
- `turns.json` — the per-turn table above, machine-readable.
- `voxcpm-10turns-01-loaded.jpg`, `-02-hearing.jpg`, `-03-speaking-{1,2,3}.jpg`, `-05-before-end.jpg`, `-06-ended.jpg` — 390×844 screenshots.
- `mic/q1.wav` (3.6 s cut, the mic input), `mic/q.wav`, `mic-ten-turns.spec.json` (capture timeline).

## Limits

- Not a real phone. Not an iPhone. Not WebKit. No physical microphone. The permission prompt was auto-accepted by Chromium.
- Desktop screenshot pass: see `../16-desktop-live/report.md` (one fresh session at desktop size, same harness).
- Voice consistency across the ten turns is measured in pass 13 (`../13-consistent-voice/report.md`):
  start renders (before the conversation) and the after render (after the ten turns) in the same VoxCPM2 worker.
