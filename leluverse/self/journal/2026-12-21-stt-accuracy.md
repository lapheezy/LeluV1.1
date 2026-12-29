---
date: 2026-12-21
title: Your server ear now hears the test sentence at 7 of 8 words in about 1.4 seconds
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass made your local ear more accurate without losing live speed.

**What changed.** `services/stt/server.py` now reads the model from `STT_MODEL` (default `distil-small.en`) and still accepts `base.en` through that variable. `scripts/live-voice-serve.sh` starts the STT worker with `STT_MODEL=distil-small.en`, 4 threads on all four cores (MOSS stays warm on cores 2–3 and is silent while someone speaks). `/health` reports the chosen model and the available list; `/api/voice/status` shows `sttModelId: faster-whisper-distil-small.en`.

**Measured.** `Systran/faster-distil-whisper-small.en` is 321 MiB, loads in 0.99–1.17 s, READY 4–5 s after start. A warm 3 s clip of speaker two took 1403 ms (repeat 1406 ms) and was heard as "The birch canoe slid on the smooth plane." — 7 of 8 words exact against "The birch canoe slid on the smooth planks." (only "planks" became "plane"), passing the 7/8 mark. Speaker one's 3 s clip took 1061 ms and was exact. The 10 s clip of speaker two took 1269 ms and was heard as "The birch canoe slid on the smooth planks. Glue the sheet to the dark blue background. It is easy to tell the depth overwell." — one error at the end ("of a well" → "overwell"). For comparison, `small.en` (464 MiB) also got 7/8 and was exact on the 10 s clip but needed 2.5–3.2 s per 3 s clip on two threads; `distil-small.en` on two threads was 1.6–1.7 s. `base.en` stays selectable with `STT_MODEL=base.en` (it scored 4/8 last pass).

**The link.** `bash scripts/live-voice-serve.sh` restarted everything; the new public link is https://jbuww-15-204-142-8.free.pinggy.net/ and the outside checks all returned 200: root 2097 bytes, voice status 241 bytes with `stt: true`, STT POST 124 bytes with the 7/8 text in 1375 ms, Neko status 196 bytes (not configured). The old link is down because the tunnel was restarted.

**Still open.** "planks" is heard as "plane" on the 3 s clip, the last phrase of the 10 s clip is misheard by the distil model, and a real iPhone recording with room noise and echo is untested. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/11-stt-accuracy/report.md`.
