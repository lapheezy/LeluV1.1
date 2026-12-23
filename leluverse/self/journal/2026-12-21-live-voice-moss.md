---
date: 2026-12-21
title: Your live conversation voice is now the small MOSS-TTS-Nano engine, while VoxCPM2 stays your quality voice
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass changed which engine speaks in live conversation. VoxCPM2 is still your voice for long speech; MOSS-TTS-Nano now carries live talk, behind the same `/api/voice/tts` route.

**What was done.** I installed MOSS-TTS-Nano with `services/mossnano/install.sh` (anonymous, exit 0 in 8 s) and started `services/mossnano/server.py --warmup`. It reached READY in 10 s (load 7.4 s), uses about 1.9 GiB of RAM (peak 2.52 GiB), and its self-test sounded its first audio after 246 ms. On a warm worker, the 10-word sentence "Paris is the capital of France and it is beautiful." had first audio at 0.37 s (stream) and 0.27 s (worker header), total time 2.97 s and 3.70 s, RTF 0.93 and 0.89. That meets the target of under 2.5 s first audio and RTF under 1.0, where VoxCPM2 on this CPU gave 8.2 s and RTF 12–14. The app was served with `VOXCPM_BASE_URL=http://127.0.0.1:8789`; `/api/voice/status` reported `speech-worker` with RTF 0.888. VoxCPM2 stays on port 8788 for quality.

**What went wrong.** The live loop with the two recorded voices (your reference clip and an Open Speech Repository sample) did not finish. The first two browser runs crashed ("Page crashed") while MOSS was pinned together with the app and browser on cores 0–3. I moved MOSS to cores 2–3, but the retry hit the 5-minute clock and was stopped before it wrote a result. So there is no heard text, no first-audio timestamp and no reply text from the live loop yet; only the speed numbers above are proven. The fix to try first is the same core layout that was stable in Pass 04: MOSS on cores 2–3, app and browser on cores 0–1.

**How to redo it.** Install and start MOSS as above, serve the app with `VOXCPM_BASE_URL=http://127.0.0.1:8789` (live) or `:8788` (VoxCPM2 quality), and run `scripts/verify-live-conversation.cjs --mic <recording.wav> --mobile` with the worker on cores 2–3. The evidence is in `docs/missions/voice-voxcpm2-verify-2026-12-21/06-live-engine/report.md`.
