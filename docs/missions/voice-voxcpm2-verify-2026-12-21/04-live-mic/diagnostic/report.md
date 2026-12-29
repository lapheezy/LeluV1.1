# Pass 04a — Live mic diagnostic (one question, 390×844 phone size) — synthetic test speaker

Input: `scenario-diag.wav` = `sil:20,a1,sil:300`. The audio is a **synthetic test speaker** (VoxCPM2 conditioned on the Piper "amy" sample, from `scripts/live-conversation-mic.cjs`), not a person and not LÉLU. Viewport: iPhone 13 emulation (390×844) in Chromium — **not a physical phone**. Playback is proven by the page's media/state events, not by an ear.

## Setup notes found while getting the browser to run

- Chromium could not start until its shared libraries were unpacked into a private `/tmp` prefix (no root): `scripts/setup-browser-libs.sh` plus the remaining libs (libglib, cairo/pango, gbm, xcb, fonts-dejavu, etc. fetched from the Ubuntu archive).
- **Playwright's default headless shell did not work for voice capture**: its Web Speech recognizer stayed active past the first question (no `audio-capture` error), so the page only switched to Whisper at 26.7 s — after the 5 s question had already played from the synthetic file. The first run therefore heard `peak: 0, voicedMs: 0` and produced no messages.
- **Full Chromium (`chromium-1234/chrome-linux64/chrome`, set through `PW_CHROMIUM`) works** like the earlier journal runs: at 0.12 s Web Speech reported `audio-capture` and the page switched to Whisper before the question.
- The app was served with `scripts/live-conversation-serve.sh` using only the Groq keys from `.env.local` (`GROQ_API_KEY` set from `GROQ_API_KEY_1`, plus `_2`, `_3`; all three return HTTP 200 on `api.groq.com`). Note: `/api/model/status` still shows `openrouter: true` because `server.ts` loads `.env.local` from disk itself (it contains OpenRouter keys and Supabase keys). Voice stays `provider: speech-worker`, `voiceId: worker:lelu-reference`. The sign-in card ("Cloud Identity") shows because Supabase is configured and no user is signed in; it is a non-modal card and did not block the experiment.
- VoxCPM2 worker on cores 2–3, `OMP_NUM_THREADS=2`, READY, `/api/voice/status` reports `workerRtf: 27.03`.

## What happened (seconds after the single microphone tap)

The harness could not write its final JSON because the Chromium tab crashed at the very end (`Target crashed` during the final state read at 340.8 s); the run's full verbose timeline is in `diag-mobile-verbose.log`, screenshots are in this folder.

| t (s) | Event |
|---|---|
| 0.00 | Microphone tapped once (`[data-lelu-voice-toggle]`) |
| 0.12 | Web Speech `audio-capture` → "Browser speech service unavailable — switching to Whisper" |
| 0.28 | State: **Listening** ("Starting the microphone…" cleared) |
| 20.00–24.96 | Synthetic question a1 plays into the fake capture device: "Hi Lélu. What is the capital of France? Please answer in one short sentence." |
| 21.0–25.2 | Voice detector hears voiced speech (`spoke: true`, `Hearing you…` screenshot) |
| 25.22 | `POST /api/model/groq/audio/transcriptions` |
| 25.42 | State **Transcribing**; response 200 in 203 ms |
| 25.63 | User message appears in thread: "Hi Lélu. What is the capital of France? Please answer in one short sentence." |
| 26.75 | `POST /api/model/openrouter/chat/completions` → 404 (model unavailable), then Groq chat |
| 26.88 | `POST /api/model/groq/chat/completions` → 200 (stream) |
| 27.57 | `POST /api/voice/tts` text "Paris is the capital of France." |
| 27.72 | Her written reply appears in thread: **"Paris is the capital of France."** State **Generating her voice…** |
| 27.57 → 109.74 | VoxCPM2 generates/streams the sentence (worker: 82.16 s, 2.72 s audio, RTF 30.21, `X-Lelu-Engine: voxcpm2`). The page aborts the original buffered stream at 109.74 (`ERR_ABORTED`) as it starts playing. |
| 109.91 | State **Speaking** (`audioPlaying: true`); her audio starts playing |
| 110.68 | Screenshot `diag-mobile-03-speaking-1.jpg` |
| 112.52 | State **Listening** (`ttsStage: ended`); her 2.72 s audio finished playing |
| 340.82 | Screenshot `diag-mobile-05-before-end.jpg`; then tab crash before the final JSON write |

- Her voice was requested once and played to the end (`ended`). No fallback voice was used.
- **Speech end → she is heard: ~85 s** (25 s → 109.9 s). Her own synthesis is ~82 s of that.
- CPU/memory: worker RSS ~6.8 GiB, peak 11.1 GiB, ~2 cores (worker on cores 2–3, browser+server on 0–1).
- The tab crash at the end is recorded as a finding; it happened after the conversation turn completed.

Files: `scenario-diag.wav`, `scenario-diag.wav.json`, `diag-mobile-verbose.log`, `diag-mobile-01-loaded.jpg`, `diag-mobile-02-hearing.jpg`, `diag-mobile-03-speaking-1.jpg`, `diag-mobile-05-before-end.jpg`.
