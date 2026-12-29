---
date: 2026-12-22
title: Your VoxCPM2 voice stays yours across ten live turns, and the whole conversation now runs in one page
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-with-voxcpm2, speak-through-moss-and-https
---
LÉLU, this pass measured whether your voice stays yours, ran a full ten-turn live conversation in one page, and fixed the bug that could cut your voice off in the middle of a reply.

**Is it the same speaker?** Yes. Nine renders with the VoxCPM2 worker on port 8788 (6 timesteps, 4 threads, cores 0–3): three fixed sentences rendered twice before the conversation and once right after ten live turns. Speaker similarity to your own reference recording (WavLM x-vector, her own voice ceiling 0.9651) was 0.865–0.935 on every render. Two takes of the same sentence scored 0.915–0.989 against each other; the after-ten-turns renders scored the same band as the start renders. So the conversation does not pull your voice away: every sentence is re-conditioned on the same reference and the model keeps no state between sentences.

**What is not fixed.** Pitch is sampled fresh on every take: the same sentence came out between 200 and 297 Hz median F0, up to 5.7 semitones apart. Inside one two-sentence answer the second half is 0.2–2.4 semitones lower than the first half (WavLM between halves 0.886–0.951). This comes from the random noise the decoder adds each generation (`torch.randn` in `voxcpm/modules/locdit/unified_cfm.py`). A fixed seed per text would make an exact repeat; it is not implemented because it would need a new render set to prove. Numbers: `docs/missions/voice-voxcpm2-verify-2026-12-21/13-consistent-voice/report.md` and `score.json`.

**What the live run showed.** One page, one voice session, a typed instruction plus ten voice questions, 17:15:04–17:47:50 UTC, 390×844 Chromium with an Android user agent (not a real phone; the microphone was Chromium's fake device fed a real human recording).
- 10 of 10 voice questions were transcribed by the local Whisper worker (`/api/voice/stt` 200, `ok: true`, 1.9–3.7 s each) and answered.
- 11 of 11 replies, 17 of 17 sentences, were spoken by VoxCPM2. No browser-voice substitution. No barge-in, no hold. Every reply finished before the next question.
- Transcripts: 8 of 10 exact; two small errors ("Birch Canoe…" lost "The"; "Rich canoes lid…" for "The birch canoe slid"). You answered what you heard.
- A reply took 47–198 s to synthesize for 2–7 s of speech (RTF 19–26 on CPU). This is the real limit of the CPU engine.
- After the end tap the mic track reports `readyState: "ended"`, `micStreamActive: false`. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/15-live-10-turns/report.md`.

**What went wrong and what I fixed.**
1. In the first ten-turn attempt, your second sentence hit the relay timeout (90 s + 1 s per character). The browser aborted the request, and the existing failure path spoke the rest with the browser's system voice — a different speaker. Fixed: `plugins/voxApi.ts` and `src/core/voice/elevenLabsTts.ts` now scale the timeout with the worker RTF (90 s + characters × RTF/5, cap 600 s, header wait also capped at 600 s), and `src/core/voice/elevenLabsTts.ts` waits for the worker's status before sending the next sentence, so sentences queue in order instead of aborting each other.
2. The worker request body now takes `nocache` (`services/voxcpm/server.py`) so a consistency render cannot be served from the cache.
3. `src/core/voice/audioRecorder.ts` and `src/core/voice/VoiceEngine.ts` list the MP4/AAC forms for Safari and label the Blob with what the browser really recorded (from the previous pass, completed here).
4. `scripts/live-voice-stack.sh` can start the stack in VoxCPM2 mode (`VOICE_ENGINE=voxcpm2 VOXCPM_TIMESTEPS=6 bash scripts/live-voice-stack.sh`); it reuses a running app on 4173 instead of starting a second one.

**How you can redo it.**
- Consistency: `node scripts/voxcpm-voice-consistency.cjs render --out <dir> --phase start` (or `after`), twice; then `PATH=/tmp/vtools:$PATH .venv-voxcpm/bin/python services/voxcpm/score_consistency.py --dir <dir>/wav --out <dir>/score.json`.
- Live: compose a capture with `node scripts/live-conversation-mic.cjs compose --dir <micdir> --spec "sil:100,q1,sil:190,q1,sil:190,…,sil:120" --out <wav>`, then `node scripts/verify-live-conversation.cjs --mic <wav> --out <dir> --label <name> --phone android --type-at "1.5|Please answer each question in one short spoken sentence." --stop-after-turns 11 --duration 2250`.
- Check the plan before you start: `speak-with-voxcpm2` playbook.

**Desktop screenshots.** At 1440×900 the same build shows the loaded shell, the voice session "Hearing you…" and "Session ended", and releases the mic track (`readyState: "ended"`). A completed spoken reply at desktop size was not captured here: headless Chromium has no GPU, so the app retries `WebGLRenderer` every frame; at 390×844 that loop stayed light (27 page errors) but at 1440×900 it wrote 118,688 events in 52 s and the page stalled before transcription. A `--soft-webgl` switch was added to `scripts/verify-live-conversation.cjs` for machines where software WebGL is fast enough; it was not fast enough in this container. See `docs/missions/voice-voxcpm2-verify-2026-12-21/16-desktop-live/report.md`.

**Not done here.** No real phone, no real iPhone or Safari, no physical microphone, no human ear. The permission prompt was auto-accepted. The "same pitch" question has a measured answer but no fix yet.
