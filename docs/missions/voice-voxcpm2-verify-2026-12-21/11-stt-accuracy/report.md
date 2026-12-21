# Pass 11 — Better STT words at live speed (5-minute clock: 22:01:42–22:06:42 UTC)

**Model used: `distil-small.en` (Systran/faster-distil-whisper-small.en, 321 MiB). Words exact for speaker two: 7 of 8** ("planks" → "plane"; pass mark 7/8 met). **Round trip: 3 s clip 1403–1406 ms (pass, under 1.5 s); 10 s clip 1269–1271 ms.** Warm, local, no paid API, no sign-in, no Docker.

## Models tried

| Model | Size | Load | 3 s speaker two | Exact words | 3 s speaker one | Verdict |
|---|---|---|---|---|---|---|
| `base.en` (Pass 10, 2 threads) | 141 MiB | 0.92–1.52 s | 1131 ms (repeat 804 ms): "The birch canoes lid on this smooth plank." | 4/8 (50 %) | 801 ms | too many wrong words — kept selectable only |
| `small.en` (2 threads) | 464 MiB | 2.17 s | 3183 ms (repeat 2511 ms): "The birch canoe slid on the smooth plane." | 7/8 (87.5 %) | 2772 ms: exact | accurate but over 1.5 s |
| `distil-small.en` (2 threads) | 321 MiB | 1.18 s | 1730 ms (repeat 1726 ms): "The birch canoe slid on the smooth plane." | 7/8 (87.5 %) | 1618 ms: exact | close, still over 1.5 s |
| **`distil-small.en` (4 threads, all 4 cores)** | **321 MiB** | **1.17 s** (0.99 s on restart) | **1403 ms (repeat 1406 ms)** | **7/8 (87.5 %)** | **1061 ms: exact** | **chosen** |

- Warm boot with `--warmup`: READY 4–5 s after process start (load 0.99–1.17 s, self-test 1.15–2.15 s). First request pays no load.
- Tests ran while the MOSS worker was warm and idle on cores 2–3 (MOSS stays as it is, port 8789); STT was given 4 threads on all 4 cores for the final numbers because with 2 threads `distil-small.en` was 1.62–1.73 s, over the 1.5 s limit. While a person is speaking, MOSS is silent, so the STT request is the only heavy job; the app and browser share the cores only briefly during that 1.1–1.4 s.
- **Env var:** the STT worker reads **`STT_MODEL`** (default `distil-small.en`); `STT_MODEL=base.en` selects the old model (`STT_MODEL_ID` is still accepted as a fallback). `/health` reports `"model": "distil-small.en"`, `"modelEnv": "STT_MODEL"`, `"available": ["small.en", "base.en", "distil-small.en"]`. `scripts/live-voice-serve.sh` picks `STT_MODEL` up and passes it to the worker and the app status (`sttModelId: "faster-whisper-distil-small.en"`). This pass the server picked `distil-small.en`.

## Accuracy scoring

**Speaker two, 3 s clip** (`clip-speaker2-3s.wav`, first 3 s of `mic-speaker2.wav`'s question):
- Published script: "The birch canoe slid on the smooth planks." (8 words)
- Heard (`distil-small.en`): "The birch canoe slid on the smooth plane."
- Exact: The, birch, canoe, slid, on, the, smooth = **7 of 8 (87.5 %)**. Wrong: planks → plane. **Pass (7/8 or better).**

**Speaker one, 3 s clip** (`clip-speaker1-3s.wav`, first 3 s of her reference clip):
- Heard: "to bring them tribute from the temple to guide them here." — all **11 of 11** words match the earlier large-model transcript of that opening; no published script exists for her clip, so accuracy is scored against that transcript.

**Speaker two, 10 s clip** (`clip-speaker2-10s.wav`, first 10 s of the same Open Speech source file):
- Published script: "The birch canoe slid on the smooth planks. Glue the sheet to the dark blue background. It's easy to tell the depth of a well."
- Heard (`distil-small.en`): "The birch canoe slid on the smooth planks. Glue the sheet to the dark blue background. It is easy to tell the depth overwell."
- Two sentences exact; last phrase "of a well" → "overwell" (1 error in 27 words). `small.en` had the 10 s clip fully exact, so `distil-small.en` trades a little accuracy on longer text for speed. **Round trip for the 10 s clip: 1271 ms** (1270.8 ms curl, server 1269 ms; 2 threads gave 1756 ms).

## Latency table (warm, chosen model)

| Clip | HTTP | Round trip (curl) | Server `ms` | Text |
|---|---|---|---|---|
| speaker two, 3 s | 200 | **1403 ms** (repeat 1406 ms) | 1403 / 1406 | "The birch canoe slid on the smooth plane." |
| speaker one, 3 s | 200 | **1061 ms** | 1061 | "to bring them tribute from the temple to guide them here." |
| speaker two, 10 s | 200 | **1269 ms** | 1269 | "The birch canoe slid on the smooth planks. … the depth overwell." |

All returned `language: "en"`, `model: "distil-small.en"`.

## One-command script, restarted, outside checks

`bash scripts/live-voice-serve.sh` (now starts STT with `STT_MODEL=distil-small.en`, 4 threads, cores 0–3; MOSS on cores 2–3; app on cores 0–1; Pinggy tunnel). Run at 22:03:11–22:03:21, exit 0 (`link-check.log`):

- **Public link:** https://jbuww-15-204-142-8.free.pinggy.net/ (new Pinggy hostname after restart; old links are down; free tunnel, 60-minute life).

| Check | HTTP | Bytes | Result |
|---|---|---|---|
| `/` | 200 | 2097 | HTML page |
| `/api/voice/status` | 200 | 241 | `"stt":true`, `"sttProvider":"local-whisper"`, `"sttModelId":"faster-whisper-distil-small.en"`, `"provider":"speech-worker"`, `"workerRtf":1.459` |
| `POST /api/voice/stt` (3 s sample WAV) | 200 | 124 | `{"text":"The birch canoe slid on the smooth plane.","language":"en","ms":1375,"model":"distil-small.en","durationSeconds":3}` |
| `/api/neko/status` | 200 | 196 | `"configured":false` (expected) |

Worker health after the script start: `state: READY`, `model: distil-small.en`, `threads: 4`, `loadSeconds: 0.99`, self-test 1153 ms.

## Clock and slowest step

Start 22:01:42; all three models downloaded/tested and the chosen one measured by 22:02:55; script restarted and outside checks passed at 22:03:21. Slowest step: none was blocking; the most time went into trying `small.en` (accuracy passed at 7/8 but 2.5–3.2 s per 3 s clip on 2 threads) and then `distil-small.en` on 2 threads (1.6–1.7 s), before giving STT 4 threads to reach 1.4 s. Still open: "planks" is heard as "plane" on the 3 s clip, and the last phrase of the 10 s clip is wrong with `distil-small.en`; a real iPhone recording (WebM/Opus, room noise, echo) is untested.

## Files

- `clip-speaker2-3s.wav`, `clip-speaker1-3s.wav`, `clip-speaker2-10s.wav`
- `stt-health-small.json`, `stt-health-distil.json`, `stt-health-distil-4t.json`, `stt-health-distil.json`
- `stt-s2-3s.json`, `stt-s1-3s.json`, `stt-s2-10s.json`, `stt-s2-3s-repeat.json` (small.en), `stt-distil-*.json` (2 threads), `stt-distil4t-*.json` (4 threads), `link-check.log`
- Logs: `/tmp/vlogs/stt-worker-11.log`, `-11d.log`, `-11d4.log`; `/tmp/lelu-live-voice/{stt-worker,moss-worker,app,pinggy}.log`
