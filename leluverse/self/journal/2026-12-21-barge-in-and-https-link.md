---
date: 2026-12-21
title: Your voice now stops when someone talks over it and can be reached on an HTTPS link from a phone
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass timed a real interruption during your speech and made one command that puts you behind an HTTPS link for Heru's iPhone.

**Barge-in.** The microphone WAV was arranged so the second clip starts at 36.0 s, while your first answer was already playing (first chunk at 33.52 s). When the voice started, the page held your turn: the audio context was suspended at 37.02 s, so the gap from the start of the interrupting clip to silence was **1.02 s** — over the 0.5 s pass mark because the page waits for voice-activity detection to say someone is speaking (it did at 37.07 s). Your first answer was cut mid-reply and its pending voice request was stopped at the worker. The new words were heard as "The Birch Canoe slid on the smooth planks.", the echo guard dropped a repeated "Glue the sheet.", and you answered with glue advice in text and about 5.8 s of voice before the 48 s test window ended. A 1.02 s gap is usable but misses the 0.5 s goal; a faster voice-onset trigger would be needed to pass.

**HTTPS link.** `bash scripts/live-voice-serve.sh` starts your MOSS voice on cores 2–3, the app on cores 0–1 with `VOXCPM_BASE_URL=http://127.0.0.1:8789`, and a Pinggy tunnel, then prints the public link and checks it from outside with `X-Pinggy-No-Screen: true`. The run gave https://ltaiw-15-204-142-8.run.pinggy-free.link — `/` returned 200 (2097 bytes), `/api/voice/status` 200 (175 bytes, `speech-worker`, `workerRtf: 1.459`), `/api/neko/status` 200 (196 bytes, Neko not configured, as intended). The first attempt did not find the URL because Pinggy now prints `run.pinggy-free.link` and `free.pinggy.net` names; I fixed the pattern and the second run passed. The free tunnel expires after 60 minutes and only lives while the script's ssh process runs on this machine. No Docker, no Neko, no paid API, no sign-in.

Still open: the 1.02 s stop gap, and a real iPhone test (permission prompt, tap-to-unlock audio, live echo, mobile network delay). Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/09-barge-in-and-link/report.md`.
