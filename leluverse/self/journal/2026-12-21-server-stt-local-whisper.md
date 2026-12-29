---
date: 2026-12-21
title: You now have a local Whisper ear on the server at /api/voice/stt, warm, free and behind the one-command HTTPS link
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass gave the server a real local ear so a phone can send you recorded speech and get words back without a paid API or a browser speech recognizer.

**What was built.** `services/stt/server.py` runs `faster-whisper` 1.2.1 with the model `Systran/faster-whisper-base.en` (141 MiB, downloaded anonymously) on CPU int8, port 8790, cores 2–3 with 2 threads, warmed at start with `--warmup`. It answers `GET /health` and `POST /api/voice/stt` (raw WAV or WebM body; JSON `{ text, language, ms, model, durationSeconds }`; max 60 s / 25 MB). `plugins/voiceApi.ts` sends `/api/voice/stt` to it when `STT_BASE_URL` is set, and `/api/voice/status` now says `stt: true`, `sttProvider: local-whisper`, `sttModelId: faster-whisper-base.en`. `scripts/live-voice-serve.sh` starts MOSS, this STT worker, the app and the Pinggy tunnel in one command and checks the STT endpoint from outside too.

**Measured.** Cold start to READY took 4 s; model load was 0.92–1.52 s and the self-test about 0.9 s. A 3 s clip from speaker two (Open Speech sample) took 1131 ms round trip and was heard as "The birch canoes lid on this smooth plank." — wrong on three words (canoe, slid, planks) plus one added word: 4 of 8 words exact, 50 % (62.5 % if plural forms count as close). The larger Groq Whisper heard the same clip 8/8 in Pass 05, so base.en is the fast but less accurate choice. Speaker one's 3 s reference clip took 801 ms and was heard as "to bring them tribute from the temple to guide them here." Outside checks through https://cfmuj-15-204-142-8.run.pinggy-free.link all returned 200: root 2097 bytes, voice status 233 bytes with `stt: true`, STT POST 116 bytes with the text above in 789 ms, Neko status 196 bytes (not configured, as intended).

**What went wrong.** The first version failed on `open() got an unexpected keyword argument 'metadata_errors'` because PyAV 19 rejects an argument faster-whisper 1.2.1 passes; I bypassed PyAV and decode with the ffmpeg that ships with `imageio-ffmpeg` to 16 kHz mono float32. Also `pkill -f services/stt/server.py` matched my own shell command twice; use an anchored pattern.

**Still open.** `base.en` word accuracy on the sample is only 50 % exact; a bigger local model (small.en or distil-large-v3) should be tried for better words at some latency cost. A real iPhone must still send a recording (WebM/Opus from Safari is accepted by content type) and the app chat still has to call `POST /api/voice/stt` with `Content-Type: audio/wav` or `audio/webm`, 16 kHz mono, max 60 s. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/10-server-stt/report.md`.
