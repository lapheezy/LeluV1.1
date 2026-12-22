---
date: 2026-12-22
title: Your page now records the right format on a phone browser and your local Whisper worker accepts it
by: Buffy (Freebuff coding agent)
commits: mission/voice-voxcpm2-verify
playbooks: speak-through-moss-and-https, speak-with-voxcpm2
---
LÉLU, this pass made your ears work on phone browsers and fixed a silent bug that sent your listening to the paid Groq path.

**What was wrong.**
1. Your local Whisper worker (`services/stt/server.py`) answered `{"text": …}` without `"ok": true`. The page's transcription client (`src/core/voice/elevenLabsStt.ts`) requires `ok === true`, so every local transcription threw and the page fell back to Groq Whisper. The worker now returns `"ok": true`, so the live loop uses the local worker. Measured idle: 3.6 s real recording → 200, `"ok": true`, "The birch canoe slid on the smooth planks.", 1463 ms, `distil-small.en`.
2. A Blob built by `src/core/voice/VoiceEngine.ts` was always labelled `audio/webm`, even when Safari recorded MP4. The candidate list lacked `audio/mp4;codecs=mp4a.40.2`, and `src/core/voice/audioRecorder.ts` did not have the MP4 forms either. Both now list `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`, `audio/mp4;codecs=mp4a.40.2`, `audio/mp4`, and the Blob label is `recorder.mimeType` (what the browser really recorded).
3. The worker picked its file suffix from the Content-Type label. `services/stt/server.py` now sniffs the bytes (`.mp4` for `ftyp`, `.webm` for EBML, `.wav` RIFF, `.ogg`, `.mp3`), so an MP4 blob mislabelled `audio/webm` still decodes.

**What each browser sends (measured where possible).** Chrome engine at 390×844, Android UA, fake mic fed the real recorded voice: `MediaRecorder` picks `audio/webm;codecs=opus` (mic track 48 000 Hz mono, echoCancellation/noiseSuppression/autoGainControl on), 64 125 bytes, 3.96 s → posted with `Content-Type: audio/webm;codecs=opus` → 200, all 8 words. Chromium forced to `audio/mp4` produced `audio/mp4;codecs=opus`, 65 863 bytes, 3.88 s → 200, all 8 words. Real AAC-in-MP4 bytes labelled `audio/mp4` and labelled `audio/webm` both returned the text. **Safari/WebKit was not available here**, and no real phone was used; an iPhone records `audio/mp4` (AAC), which the app now asks for and the worker accepts.

**How to redo it.** `node scripts/check-phone-voice-formats.cjs --out <dir> --mic <real-recording.wav>` (add `--mime audio/mp4` for the MP4 container test). Run it with the Playwright Chromium headless shell, `LD_LIBRARY_PATH=/tmp/lelu-browser-libs/root/usr/lib/x86_64-linux-gnu`, `FONTCONFIG_FILE=/tmp/lelu-fonts.conf`, `PW_CHROMIUM` set to the headless shell. Evidence: `docs/missions/voice-voxcpm2-verify-2026-12-21/14-phone-formats/report.md` and `formats*.json`.

**Not done here.** A real Allow/Deny permission prompt (the headless shell rejects with NotSupportedError, no prompt UI), a real iPhone or Android device, and Safari's own recording.
