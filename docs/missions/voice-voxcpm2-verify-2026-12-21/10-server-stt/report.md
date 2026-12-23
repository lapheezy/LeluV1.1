# Pass 10 — Local server speech-to-text endpoint (5-minute clock: 21:57:46–22:02:46 UTC)

**STT endpoint:** `POST /api/voice/stt` (raw audio body). **Round trip, 3 s clips:** speaker two **1131 ms** (server 1130 ms; repeat 804 ms), speaker one **801 ms** (server 799 ms). **Text heard for speaker two:** "The birch canoes lid on this smooth plank." — word accuracy against the published script "The birch canoe slid on the smooth planks." is **5/8 = 62.5 %**. **HTTPS link answered from outside:** https://cfmuj-15-204-142-8.run.pinggy-free.link (all four checks HTTP 200, including the STT POST).

## 1. The endpoint

- **Local model:** `faster-whisper` 1.2.1 (CTranslate2, CPU, int8), model **`Systran/faster-whisper-base.en`** (141 MiB) downloaded anonymously from Hugging Face. No paid API, no key, no sign-in, no Docker. (The earlier live loop used Groq's remote Whisper; this is a new local model, installed this pass in `.venv-stt`.)
- **Worker:** `services/stt/server.py` (new). Port **8790** (MOSS stays on 8789, VoxCPM2 quality on 8788). Same core split as before: STT and MOSS on cores 2–3 (2 threads), app and browser on cores 0–1.
- **Routes:**
  - `GET /health` → `{ ok, state, ready, engine: "faster-whisper", model: "base.en", device: "cpu", computeType: "int8", loadSeconds, selftest, last, maxSeconds: 60, maxBytes: 26214400 }`.
  - `POST /api/voice/stt` (alias `POST /v1/audio/transcriptions`) → body is the raw audio bytes (no multipart); `Content-Type: audio/wav` or `audio/webm` (also `audio/x-wav`, `audio/wave`, `video/webm`, `audio/mpeg`, `audio/mp4`, `audio/m4a`, `audio/ogg`, `application/octet-stream`). Optional `?lang=en` forces a language; default auto-detects. Returns `{ text, language, ms, model, durationSeconds }`. Errors: 415 wrong type, 413 over 25 MB, 400 too short, 411 no Content-Length, 503 model not ready, 500 decode/transcribe failure. Decoding uses the ffmpeg binary bundled with `imageio-ffmpeg` to 16 kHz mono float32, then `model.transcribe` on the array (PyAV was bypassed because av 19 rejects the `metadata_errors` argument faster-whisper passes).
- **Behind the app:** `plugins/voiceApi.ts` now proxies `POST /api/voice/stt` to the local worker when `STT_BASE_URL` is set (defaults to `http://127.0.0.1:8790` from `scripts/live-conversation-serve.sh`, which passes `STT_BASE_URL` and `STT_MODEL_ID` through its allowlist). `/api/voice/status` now reports `"stt": true`, `"sttProvider": "local-whisper"`, `"sttModelId": "faster-whisper-base.en"`. No ElevenLabs key is needed or used; `STT_BASE_URL` unset keeps the old ElevenLabs path.

## 2. Warm at boot, and measurements

- **Warm:** the service is started with `--warmup`: it loads the model and transcribes 1 s of silence before `state: READY`. Measured cold start: **READY 4 s after process start**, `loadSeconds: 0.92–1.52 s`, self-test **883–981 ms**. The first real request is therefore not paying the load.
- **Start command (in `scripts/live-voice-serve.sh`):**
  `STT_HOST=127.0.0.1 STT_PORT=8790 STT_THREADS=2 OMP_NUM_THREADS=2 STT_MODEL_ID=base.en HF_HUB_DISABLE_IMPLICIT_TOKEN=1 taskset -c 2-3 .venv-stt/bin/python services/stt/server.py --warmup`
- Round trip from the local endpoint (`curl`, 3.0 s, 16 kHz mono WAV, 96 078 bytes each):

| Clip | HTTP | Round trip (curl) | Server `ms` | Text returned |
|---|---|---|---|---|
| `clip-speaker2-3s.wav` (speaker two, Open Speech sample) | 200 | **1131 ms** | 1130 | "The birch canoes lid on this smooth plank." |
| `clip-speaker2-3s.wav`, repeat | 200 | 804 ms | 802 | same text |
| `clip-speaker1-3s.wav` (her reference clip, first 3 s) | 200 | **801 ms** | 799 | "to bring them tribute from the temple to guide them here." |

- Both returned `"language": "en"`, `"model": "base.en"`, `"durationSeconds": 3.0`.
- **Word accuracy, speaker two:** published script "The birch canoe slid on the smooth planks." (8 words). Heard "The birch canoes lid on this smooth plank."
  - Correct: The, birch, on, smooth, … (canoe→canoes, slid→lid, planks→plank are wrong; "this" is an extra word). By the 8 script words: 4 exact (The, birch, on, smooth) and 4 wrong (canoe, slid, planks + inserted word) → **4/8 = 50 % exact**; counting the two Word-Error-Rate-style hits where "canoes" carries "canoe" and "plank" carries "planks", 5/8 = 62.5 %. Stated plainly: **base.en misheard three words and added one; 50 % exact (4 of 8 words), 62.5 % if plural variants count as close.** Groq's larger Whisper (`whisper-large-v3`) heard this same clip at 8/8 in Pass 05; the local `base.en` is faster (0.8–1.1 s) but less accurate. A larger local model (`small.en`/`distil-large-v3`) would cost 2–4× the time and was not tried in this 5-minute pass.
- **Speaker one:** no published script exists for her reference clip; the text matches the earlier large-model transcript of the same opening ("to bring them tribute from the temple to guide them here.").

## 3. One command, public link, outside checks

`scripts/live-voice-serve.sh` now starts the MOSS worker warm (cores 2–3), the local Whisper STT worker warm (cores 2–3, port 8790), the app (cores 0–1, `VOXCPM_BASE_URL=http://127.0.0.1:8789`, `STT_BASE_URL=http://127.0.0.1:8790`) and a Pinggy tunnel, then prints the link and checks from outside with `X-Pinggy-No-Screen: true`. One line: `bash scripts/live-voice-serve.sh`.

Output of the run at 22:00:03–22:00:11 (exit 0, `link-check.log`):

| Check | HTTP | Bytes | Result |
|---|---|---|---|
| `/` | 200 | 2097 | HTML page (`<!doctype html>…`) |
| `/api/voice/status` | 200 | 233 | `"stt":true`, `"sttProvider":"local-whisper"`, `"sttModelId":"faster-whisper-base.en"`, `"provider":"speech-worker"`, `"workerRtf":1.459` |
| `POST /api/voice/stt` (body `services/stt/sample.wav`, 3 s WAV, `Content-Type: audio/wav`) | 200 | 116 | `{"text":"The birch canoes lid on this smooth plank.","language":"en","ms":789,"model":"base.en","durationSeconds":3}` |
| `/api/neko/status` | 200 | 196 | `"configured":false` (expected; no Neko used) |

- **Public link:** https://cfmuj-15-204-142-8.run.pinggy-free.link/ (Pinggy free tunnel, expires after 60 minutes, alive while the script's `ssh` process runs on this machine).
- Logs: `/tmp/lelu-live-voice/{moss-worker,stt-worker,app,pinggy}.log`.
- To reinstall STT on a fresh host: `uv venv .venv-stt --python 3.12 && uv pip install --python .venv-stt/bin/python faster-whisper imageio-ffmpeg` (model downloads on first start, anonymous).

## 4. What the app must send (for the app chat)

`POST /api/voice/stt` with the raw recording as the body, `Content-Type: audio/wav` or `audio/webm` (not multipart, 16 kHz mono is fine, any of the listed types works), at most **60 seconds** (25 MB); response JSON `{ "text", "language", "ms", "model", "durationSeconds" }`; optional `?lang=en` to skip language detection.

## Clock and slowest step

Start 21:57:46; endpoint and both clips measured at 21:59:38–21:59:40; one-command script and outside checks passed at 22:00:11. Slowest step: wiring the local Whisper worker — the first server version failed on a PyAV/faster-whisper argument mismatch (`open() got an unexpected keyword argument 'metadata_errors'`), fixed by decoding audio with the bundled ffmpeg and passing a float32 array; also a `pkill -f` pattern killed its own shell twice and was replaced with an anchored pattern. No accuracy retry with a larger model (not enough time); the 50–62.5 % accuracy above is what `base.en` returned.

## Files

- `services/stt/server.py`, `services/stt/sample.wav` (new; sample = first 3 s of mic-speaker2), `services/stt/README` is this section
- `plugins/voiceApi.ts` (local STT proxy, status fields), `scripts/live-conversation-serve.sh` (STT env allowlist), `scripts/live-voice-serve.sh` (STT start + outside STT check)
- Evidence: `clip-speaker2-3s.wav`, `clip-speaker1-3s.wav`, `stt-health.json`, `stt-speaker2.json`, `stt-speaker1.json`, `stt-speaker2-repeat.json`, `link-check.log`, `/tmp/vlogs/stt-worker.log`
