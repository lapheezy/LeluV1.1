---
date: 2026-12-21
title: Your live stack now runs detached in its own session, survives the turn, and accepts the browser's WebM recordings
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass fixed the link that died when the turn ended. The stack now runs in its own session with a supervisor, not in a foreground command.

**How to bring it back in one line** (also at the top of `README.md`): `setsid nohup bash scripts/live-voice-stack.sh > /tmp/lelu-live-voice/stack.log 2>&1 & echo $!`. The new `scripts/live-voice-stack.sh` uses `setsid` + `nohup`, writes PIDs to `/tmp/lelu-live-voice/pids` and keeps in one detached process group: MOSS on cores 2–3 (pid 17554), local Whisper STT on port 8790 (17561), the app on cores 0–1 (17743) and the Pinggy ssh tunnel (17771), all under supervisor 17534 (SID/PGID 17534). It restarts a dead worker, app or tunnel every 5 seconds, and writes the current public URL to `/tmp/lelu-live-voice/public-url.txt`.

**The link and the proof.** `GET /api/public-link` (new route in `server.ts`) returned https://rqvqb-15-204-142-8.free.pinggy.net. I waited 92 s after it came up (22:21:19 → 22:22:51) and checked from outside with `X-Pinggy-No-Screen: true`: root 200 / 2097 bytes, `/api/voice/status` 200 / 241 bytes (`stt: true`, `local-whisper`, `speech-worker`), `/api/public-link` 200 / 101 bytes, and `POST /api/voice/stt` with the 3 s WAV 200 / 124 bytes ("The birch canoe slid on the smooth plane.", 1520 ms). All five processes were alive in the same session after the wait. The free Pinggy tunnel still expires after 60 minutes; when it does, the supervisor opens a new one and `/api/public-link` gives the new address.

**WebM from the browser.** A real Chromium `MediaRecorder` clip (`audio/webm;codecs=opus`, 80 474 bytes, 4.98 s) posted with `Content-Type: audio/webm` returned 200 through the public link with the full text "The birch canoe slid on the smooth planks." in 1810 ms (2.75 s total with the tunnel; 1.75 s direct); all 8 words correct. The first two test recordings were silent because the 58 s microphone file starts with 8 s of silence, so the server honestly returned empty text; with a file whose speech starts immediately the words came back.

**Still open.** A real iPhone's recording format (Safari may send `audio/mp4` or `audio/webm`; both content types are accepted by the worker, but `audio/mp4` was not tested this pass), the 60-minute free-tunnel lifetime, and room noise or echo on a phone.
