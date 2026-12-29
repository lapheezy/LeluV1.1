---
date: 2026-12-21
title: Speech-to-text fallback accepts local-whisper contract; words bypass composer
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Voice to words fallback

## What was done
- `elevenLabsStt.ts` accepts `{text, language, ms, model, durationSeconds}` from `/api/voice/stt`.
- Mic shows "Hearing your words…" while transcribing; failure says "I could not hear words. Try again." and stops the mic.
- With recogniser stubbed absent and synthetic pulsed audio, the app posted raw `audio/webm;codecs=opus` (33101 bytes) to `/api/voice/stt`; stubbed response `{"text":"hello LELU"}` came back and became "hello Lélu" in the conversation. Status and STT response were stubbed because the preview host's real `/api/voice/status` returned stt:false.
- The composer stayed empty: voice turns are committed directly to the conversation, not placed in the composer. That part of the request is not met yet.
- Typecheck exit 0, 0 errors.
