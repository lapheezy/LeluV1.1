# Pass 04 — Live mic conversation at 390×844, with one spoken interruption

**Speaker:** synthetic test speaker (VoxCPM2 conditioned on the Piper "amy" sample, from `scripts/live-conversation-mic.cjs`), **not a person and not LÉLU**. Input: `conversation.wav`. **Viewport:** iPhone 13 emulation (390×844) in Chromium — **not a physical phone**. Playback is proven by the page's media/state events (Web Audio buffers scheduled and ended), not by an ear.

## How it was served and driven

- Worker: `OMP_NUM_THREADS=2 taskset -c 2-3 .venv-voxcpm/bin/python services/voxcpm/server.py --port 8788 --warmup` → READY, `/api/voice/status`: `provider: speech-worker`, `voiceId: worker:lelu-reference`, `workerRtf: 30.21`.
- App: `scripts/live-conversation-serve.sh` (allowlist `env -i`) on cores 0–1, only the Groq keys from `.env.local` (`GROQ_API_KEY` mapped from `GROQ_API_KEY_1`, plus `_2`, `_3`; all three return HTTP 200 on `api.groq.com`). Note: `/api/model/status` still shows `openrouter: true` because `server.ts` itself loads `.env.local` from disk (it holds OpenRouter and Supabase keys). Every Groq chat call succeeds; OpenRouter attempts return 404 before Groq. Voice is always `speech-worker` / `lelu-reference`; no ElevenLabs or browser voice spoke.
- Browser: Playwright's Chromium headless shell, `taskset -c 0,1`, with `LD_LIBRARY_PATH` to the unpacked `/tmp` libraries and `FONTCONFIG_FILE` to unpacked DejaVu fonts. Full Chromium (`PW_CHROMIUM`) was tried first and its renderer crashed twice (at 76 s and 340 s; memory was not exhausted) — see the diagnostic folder. The headless shell stayed stable for all 350 s.
- Headless shell detail: its Web Speech recognizer does not fail with `audio-capture` at 1 s like full Chromium, so it only switches to Whisper 6 s after the first voiced sound. The scenario starts with a 1.28 s synthetic lead-in clip (`e1`, "Talking with Lélu.") at 20 s so the fallback completes (27.4 s) before the first real question at 40 s. This is a workaround for the headless browser, not a change to the app or test.
- Harness: `taskset -c 0,1 node scripts/verify-live-conversation.cjs --mic .../conversation.wav --out .../04-live-mic --label live-mobile --mobile --duration 350`.

Scenario (`conversation.wav`, 322.32 s): `sil:20, e1, sil:18.72, a1, sil:105, a2, sil:55, c2, sil:110`

- `a1` (40.0–44.96 s): "Hi Lélu. What is the capital of France? Please answer in one short sentence."
- `a2` (149.96–152.84 s): "And what is the most famous tower there?"
- `c2` (207.84–212.32 s): "Wait, stop. What about the planet Mars instead? One sentence."

## Single tap, messages, states (seconds after the one microphone tap)

One tap at 0.09 s on `[data-lelu-voice-toggle]` — the only tap in the session.

Thread, as it appeared in the same Chat Universe conversation:

| t (s) | Role | Text |
|---|---|---|
| 46.06 | user | Hi Lélu. What is the capital of France? Please answer in one short sentence. |
| 47.81 | assistant | Paris is the capital of France. |
| 154.21 | user | And what is the most famous tower there? |
| 156.55 | assistant | The Eiffel Tower is the most famous tower in Paris. |
| 211.23 | user | Wait, stop. What about the planet Mars instead? One sentence. |
| 217.30 | assistant | Mars is the fourth planet from the Sun, known as the Red Planet. |

Her states in order: `Starting the microphone…` (0.33 s) → `Listening` (27.43 s) → `Hearing you…` (40.72 s) → `Transcribing` (45.65 s) → `Generating her voice…` (47.81 s) → `Speaking` (118.12 s) → `Listening` (120.26 s) → `Hearing you…` (151.02 s) → `Transcribing` (153.79 s) → `Generating her voice…` (156.55 s) → `Hearing you…` (209.39 s, while held) → `Transcribing` (214.10 s) → `Generating her voice…` (217.29 s) → `Speaking` (321.27 s) → `Thinking` (324.55 s, second clause still generating) → session ended by tap at 351.69 s; microphone track `ended`.

## Every voice request and its audio

All `POST /api/voice/tts` requests were answered by the VoxCPM2 worker on cores 2–3; each returned a streamed PCM response that the page closes (`ERR_ABORTED`) when it has what it needs or when cancelled (this is how the buffered stream works; the harness therefore saved no WAVs from the live run).

| # | t request | text | outcome | played |
|---|---|---|---|---|
| 1 | 47.78 s | "Paris is the capital of France." | streaming; page closes at 118.12 s after 70.3 s | Web Audio buffers scheduled at 118.11 s, sound from **118.13 s**, all 13 chunks ended by **120.20 s** (2.08 s scheduled) |
| 2 | 156.40 s | "The Eiffel Tower is the most famous tower in Paris." | **cancelled by interruption**: page aborts at 211.12 s after 54.7 s; worker logs `stream_cancelled`; turn outcome `cancelled` | **never played** |
| 3 | 217.13 s | "Mars is the fourth planet from the Sun," | streaming; page closes at 321.10 s after 104.0 s | sound from **321.11 s**, 18 chunks ended by **324.34 s** (2.88 s scheduled) |
| 4 | 237.91 s | "known as the Red Planet." | still generating when the session was ended by the tap; page aborts at 351.67 s after 113.8 s; worker `stream_cancelled` | **not heard before the session ended** |

Engine headers were not captured on the aborted stream responses (`ttsEngines` in the summary reports `failed:net::ERR_ABORTED`). The worker's own log and `/health` confirm VoxCPM2 streamed both heard sentences; no other voice was requested or played.

## Did she stop when interrupted?

**Yes — her answer in progress was stopped.** At 207.84 s the interrupting clip began. The page:
- set `held: true` and `userSpeaking: true` while `phase: speaking`, `ttsStage: requested` (state `Hearing you…`, screenshot `live-mobile-04-held-for-barge-in.jpg`) at 209.39–211.23 s;
- suspended its output audio context at 209.24 s and resumed at 211.10 s (1.86 s);
- transcribed the first segment "Wait, stop." (Whisper request 210.51 s, response 211.09 s), and **0.03 s later** (211.12 s) aborted the TTS request for the Eiffel Tower answer (`ERR_ABORTED`, 54.7 s into generation) — the worker logged `stream_cancelled` — and recorded turn 2 as `cancelled`;
- showed the interim user line at 211.23 s, transcribed the rest of the sentence (213.98–214.28 s), posted the final user message, and wrote/answered the Mars question.

**Honest limit of this run:** the interruption arrived while she was still *generating* the Eiffel Tower answer (her audio had not started; `audioPlaying: false`). No audio was playing at the instant of the interruption, so "stops mid-word during audible playback" was **not** demonstrated in this run. What is proven: the barge-in hold fired, the pending generation was cancelled at the worker, no queued Eiffel audio was played, and the interrupting question was answered in text and voice.

## CPU and memory

From the harness sampler (every 2 s, 177 samples):

| Process | CPU | RSS |
|---|---|---|
| VoxCPM2 worker (cores 2–3) | avg **147 %**, peak **201 %** of 2 cores | peak **7081 MiB** (~6.9 GiB) |
| App server (bun, cores 0–1) | ~0 % | 64 MiB |
| Chromium | not captured — the harness's sampler looks for `pw-browsers/chromium`, while this browser runs from `~/.cache/ms-playwright` | not captured |

## Reply audio saved

The live streamed bytes were not saved by the harness (see above), so after the session the same running VoxCPM2 worker synthesised her three reply sentences (+ the unheard second Mars clause) to WAV, in the same voice. These are listenable replies, **not the exact streamed bytes**:
- `audio/replies-regenerated/turn1-paris.wav` — 2.40 s, RMS 0.1354, peak 0.989, 48 kHz (42.6 s, RTF 17.75)
- `audio/replies-regenerated/turn2-eiffel-interrupted.wav` — 3.68 s, RMS 0.1430, peak 0.960 (84.3 s, RTF 22.92)
- `audio/replies-regenerated/turn3-mars-clause1.wav` — 2.72 s, RMS 0.1268, peak 0.940 (67.1 s, RTF 24.67)
- `audio/replies-regenerated/turn3-mars-clause2.wav` — 1.44 s, RMS 0.1228, peak 0.697 (45.9 s, RTF 31.88)
- `audio/replies-regenerated/replies.json` — texts, timings and the note above.

## Where the time goes (this run, 2 cores)

| Stage | Measured |
|---|---|
| Question end → transcript (Groq Whisper 195–298 ms) | **1.1–1.3 s** |
| Transcript → written reply visible (Groq chat, streamed) | **1.9–2.4 s** (6.2 s on the Mars turn, slowed by OpenRouter 404 + Groq stream) |
| Transcript → first audio | **72.2 s** (Paris), **110.0 s** (Mars, two clauses queued serially) |
| Question end → she is heard | **73.3 s** (Paris), **111.3 s** (Mars) |
| Her generation (worker's own time) | 70.3 s for 2.4 s audio (RTF ~29); 104.0 s for the Mars first clause |
| Interruption onset (~208.9 s) → first transcript "Wait, stop." | ~2.2 s (request 210.51 s, response 211.09 s, 585 ms) |
| First transcript → pending TTS aborted | **0.03 s** (211.09 → 211.12 s); worker stopped the generation at its next step (`stream_cancelled`) |
| Interruption clip end (212.32 s) → final transcript (214.28 s) | 1.96 s |

Almost all of the wait is VoxCPM2 synthesis on this CPU (RTF 18–32 uncompiled, 2 cores). Transcription and written reply together take about 3–8 s.

## Files in this folder

`conversation.wav`, `conversation.wav.json`, `scenario.wav` (earlier composed scenario unused), `live-mobile.json` (full run record), `live-mobile.summary.json` (`live-conversation-report.cjs`), `live-mobile-verbose.log`, `worker-live.log`, `app-serve.log`, `live-mobile-01-loaded.jpg` … `live-mobile-06-ended.jpg`, `audio/replies-regenerated/`, plus `diagnostic/` and `diagnostic-g1/` (earlier attempts: headless-shell Web Speech timing; full-Chromium renderer crashes).
