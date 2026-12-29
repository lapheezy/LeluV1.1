# Pass 14 — Phone browser microphone formats and local STT (clock start 16:44 UTC)

**Plain answer:** the page records WebM/Opus in Chromium (phone viewport 390×844, Android UA) and the local Whisper worker accepts it. Both real browser recordings were transcribed word for word. An MP4 recording and an MP4/AAC file labelled `audio/webm` were also accepted after the STT worker started naming containers by their bytes. **No Safari/WebKit engine and no real phone were available here**; the iPhone column is what iOS Safari records (from WebKit support, not measured here) plus the MP4 path tested in Chromium.

## What each browser sends (measured where possible)

| Browser | Recording format | Sample rate / channels | Status |
|---|---|---|---|
| Chrome on Android (Chromium 131 engine, Android UA, 390×844, fake mic fed the real recorded voice `mic-s2/q.wav`) | `audio/webm;codecs=opus` | mic track 48 000 Hz, 1 channel (`echoCancellation`, `noiseSuppression`, `autoGainControl` all true); 64 125 bytes, 3.96 s | **Measured**: `POST /api/voice/stt` with `Content-Type: audio/webm;codecs=opus` → HTTP 200, text "The birch canoe slid on the smooth planks." (8/8 words). |
| Chromium forced to `audio/mp4` (closest real check for iOS Safari's container) | `audio/mp4;codecs=opus` | 48 000 Hz track, 1 channel; 65 863 bytes, 3.88 s | **Measured**: `POST /api/voice/stt` with `Content-Type: audio/mp4;codecs=opus` → HTTP 200, "The Birch canoe slid on the smooth planks." (8/8 words). |
| iOS Safari 17 (not available in this container: Playwright WebKit is not installed and the VM has no audio device) | `audio/mp4` (AAC) — WebKit does not record `audio/webm` | 48 000 Hz mic track, 1 channel | **Not measured on Safari.** The app now asks for `audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`, `audio/mp4;codecs=mp4a.40.2`, `audio/mp4` and labels the Blob with `recorder.mimeType` (before: a fixed `audio/webm` label could mislabel an MP4 blob). The STT worker accepts `audio/mp4`, and now reads the container from the bytes (`.mp4` for `ftyp`, `.webm` for EBML, `.wav`, `.ogg`, `.mp3`). |

`MediaRecorder.isTypeSupported` in Chromium (same for both UA profiles; the iPhone UA profile is still Chromium, so it chose WebM):

| type | supported |
|---|---|
| `audio/webm;codecs=opus` | true |
| `audio/webm` | true |
| `audio/ogg;codecs=opus` | false |
| `audio/mp4;codecs=mp4a.40.2` | false |
| `audio/mp4` | true |

## MP4/AAC bytes mislabelled as WebM (the Safari failure case)

- `ffmpeg`-encoded AAC in MP4 from the real 3 s recording (`test-safari-like.mp4`, ISO Media MP4), posted to `/api/voice/stt` with `Content-Type: audio/webm`: HTTP 200, `"ok":true`, "The birch canoe slid on the smooth plane." — the worker sniffed `ftyp` and decoded it as `.mp4`. The same bytes labelled correctly as `audio/mp4` returned the same text.
- The same MP4 bytes posted with `Content-Type: audio/mp4` and `audio/webm` are accepted, so a Safari-style MP4 blob cannot fail on its label.

## Local STT now reports `ok: true`

Before this pass the worker answered `{"text":…,"ms":…}` without `ok`. The page's transcription client (`elevenLabsStt.ts`) requires `ok === true`; a missing field made every local transcription throw and fall back to the Groq (paid) Whisper path. The worker now returns `"ok": true`, so the page's live loop uses the local Whisper worker directly.

- Idle worker, 3.6 s real recording (`mic/q1.wav`): HTTP 200, `{"ok": true, "text": "The birch canoe slid on the smooth planks.", "language": "en", "ms": 1463, "model": "distil-small.en", "durationSeconds": 3.6}` — 8/8 words, 1.46 s.
- The slower STT times in `formats.json` (11.5–13.3 s) were measured while the VoxCPM2 worker was loading/rendering on the same 4 cores; the idle figure above is the real STT latency.

## Permission prompt, 10 s timeout, microphone release

- **Permission error (headless Chromium, `--deny-permission-prompts`):** `getUserMedia` rejected with `NotSupportedError` (the headless shell has no permission prompt UI). The page showed "Microphone error: NotSupportedError", the session stayed inactive (`active:false`), no STT request was made, no track was left live (`tracks: [{error: "NotSupportedError: Not supported"}]`). **A real Allow/Deny prompt was not tested**; it needs a real phone or a headed browser.
- **10 s no-speech timeout:** `recordUtterance` waits 10 s with no speech, then returns nothing to upload. In the live run (pass 15), silent gaps log `"spoke":false,"ms":10086` every ~10 s and send **no** `/api/voice/stt` request.
- **Microphone off at the end of the session:** the session's tracks are stopped when the toggle ends the session; checked in the live run (pass 15).

## Files

- `scripts/check-phone-voice-formats.cjs` (new): records 4 s in the app page at 390×844 and posts the blob to `/api/voice/stt`.
- `formats.json`, `formats-mp4.json`, `deny-check.json`, `*-390x844.jpg`.
- `services/stt/server.py`: `ok: true`, container sniffing, extra audio types.
- `src/core/voice/audioRecorder.ts`, `src/core/voice/VoiceEngine.ts`: MP4 candidate + `recorder.mimeType` label.
