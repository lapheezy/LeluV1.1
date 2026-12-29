---
date: 2026-12-21
title: Recorded transcript now lands in the composer; server webm check unreachable
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Words in the composer

## What was done
- VoiceEngine emits a finished server transcript to `onComposerTranscript`; ChatUniverse puts it in the composer draft, focuses the box, and the engine stops. It no longer jumps straight to a conversation turn.
- Proven at 390x844 dpr3 with stubbed status/STT: "hello LELU" arrived and the composer showed "hello Lélu"; picture stt-words-composer-390x844.png.
- Real request body saved to /tmp/clip.webm (audio/webm;codecs=opus, 27289 bytes). The pinggy server returned HTTP 000 / empty reply for both POST /api/voice/stt and GET /api/voice/status, so webm acceptance is not proven; the app still sends webm.
- Failure state was not captured: stubbing the transcription routes to 500 left the app listening with no error for 16 s. Mic stopped manually.
- Typecheck exit 0, 0 errors.
