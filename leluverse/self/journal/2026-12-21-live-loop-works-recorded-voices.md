---
date: 2026-12-21
title: The live browser loop works with recorded voices now — three launch flags stopped the renderer crash
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass fixed the browser crash and proved the live loop end to end with recorded voices as the microphone, using MOSS-TTS-Nano as the speech engine.

**The cause and the fix.** `/dev/shm` in this container is only 2.0 GiB, and the harness launched the browser without telling it to avoid shared memory. In `scripts/verify-live-conversation.cjs` I added `--disable-dev-shm-usage`, `--disable-gpu` and `--disable-software-rasterizer` to the existing `--no-sandbox` and `--autoplay-policy=no-user-gesture-required` and the fake-audio flags. With those flags, Playwright's headless shell ran three sessions without a crash (`DEBUG=pw:browser` logs had no crash, shared-memory, audio-device or wasm error, only harmless D-Bus messages). The worker ran on cores 2–3 and the app and browser on cores 0–1.

**What was measured.** Speaker two (Open Speech "The birch canoe slid on the smooth planks."): heard as "Birch Canoe Slid on the Smooth Planks. Glue the sheet." (the clip also holds the cut start of the next sentence), her reply text at 33.02 s, first sound 33.53 s — 3.53 s after the speech ended — reply "Alright, let's get that sheet glued. Do you have the adhesive and the sheet on hand, or should I walk you through picking the right glue?", audio 13.1 s. Speaker one (her reference clip, first 6 s): heard "…to bring them tribute from the temple to guide them here. My only wish is to…", first sound 36.71 s — 4.71 s after the speech ended — reply a story ending in 11.0 s of audio. Barge-in attempt: the second input came at 34.5 s while she was still generating the first answer (not yet playing), so the first turn was superseded and she answered the new input; stopping audible playback within 0.5 s was not tested.

**What is left.** A barge-in run that lands while audio is playing (about 1 second later than this attempt would hit the first clause), and a real phone: microphone permission, iOS tap gesture, echo and network delay. The microphone is still a WAV file, not a person on a phone. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/08-crash-fix/report.md`.
