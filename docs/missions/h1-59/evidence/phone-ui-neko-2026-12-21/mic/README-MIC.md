# Phone browser microphone + responsive check (2026-12-21, incomplete)

End line: does the mic hear a recorded voice in the phone browser: NOT PROVEN this pass.

## Origin tested
- https://pv-da78e39ad7f1-agent37-a59285ba-3186-4631-8940-dfa889987e37.freebuff.site (https, isSecureContext true).

## Code written (typecheck exit 0, 0 errors)
- `VoiceEngine.getMicStream()` exposes the live mic stream.
- `VoiceToggle.tsx`: visible input level meter (`[data-lelu-mic-level]`, 0–100) fed by `createLevelMeter` RMS while voice is active; "Try again" button in the error box next to Dismiss; mic button still asks permission via `getUserMedia` on press and shows status.
- `src/index.css`: `.lcu-mic-level` bar and `.lcu-voice-retry` styles.

## Responsive numbers (cloud preview browser, CDP emulation dpr 3)
- 390x844 home: document.scrollWidth = 390, frame = 390. Equal: pass.
- 360x780 home: document.scrollWidth = 360, frame = 360. Equal: pass.
- Elements past frame at 390: dev build stamp `[-2,829,386,13]` (2 px past left; fixed debug line), two off-screen decorative background divs (not visible). No visible content cut.
- Elements past frame at 360: dev build stamp `[-2,765,356,13]`; decorative divs; and a visible BUTTON at `[-7,364,375,94]` (9 px past left and 8 px past right). FAIL "no element past the frame" at 360x780.

## Mic pictures
- `mic-prompt-390x844.png`, `mic-denied-390x844.png`, `mic-listening-390x844.png`: INVALID — the script did not open the Chat Universe before clicking the mic, so all three show Home.
- `home-360x780.png`: valid Home capture at 360x780.
- `mic-checks.json`: raw measurements (state fields empty because mic button was not present).

## Sound capture with fake microphone
- Could not run in this pass. The Playwright Chromium bundle fails to start here (missing libglib-2.0.so.0), the system Chromium exists only in Neko's namespace, and the cloud preview browser cannot be relaunched with `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture`.
- A synthetic voiced WAV was made at /tmp/fake-mic.wav (3.2 s, 8 syllables, 48 kHz 16-bit) but was not fed to any browser. No RMS/peak numbers measured. Silent-capture fail rule not reached.

## Engines
- Tested: Chromium desktop engine (cloud preview browser) at 390x844 and 360x780 dpr 3 for layout only.
- Not tested: fake-mic audio capture, iPhone Safari emulation, real iOS Safari, real Android Chrome.

## What is left
1. Re-run the mic screenshots with the Universe open (`+` then `Chat Universe`, wait `.lcu`, then click `[data-lelu-voice-toggle]`) for prompt, listening (level moving) and denied (message + Try again).
2. Fix the 360x780 button that extends past the frame (box `[-7,364,375,94]`).
3. Run the fake-mic WAV test in a Chromium launched with fake media flags and print captured RMS/peak and the app's `[data-lelu-mic-level]` values.
4. Check WebKit/iPhone Safari emulation if a WebKit browser is available.

---

# Pass 2 — voice stubs on preview host, 390x844 dpr3 (2026-12-21, partial)

End line: mic asks, listens with moving level, plain denial: NO (denial works; listening not proven; prompt state not reached).

## What changed
- The real Universe mic is `src/core/voice/VoiceMicButton.tsx` (not `VoiceToggle.tsx`). Added there: wrapper attribute `[data-lelu-voice-toggle]`, moving `[data-lelu-mic-level]` bar, and `[data-lelu-voice-retry]` "Try again" button in the error status. Styles in `src/core/voice/voiceMic.css`.

## 1. DENIED CASE — PASS
- clearPermissions + CDP microphone denied, pressed the Chat Universe mic.
- App showed: "Microphone permission denied." with a "Try again" button (`retry:true`, `tone:error`).
- Picture `mic-denied-390x844.png` taken from that state.

## 2. AUDIO CASE WITH SYNTHETIC STREAM — FAIL
- Permission granted; replaced `navigator.mediaDevices.getUserMedia` with a function returning a MediaStream from OscillatorNode -> Gain (LFO 2.2 Hz) -> MediaStreamAudioDestinationNode. Source is synthetic; the app's own meter is what would be measured.
- Pressing the mic produced the error "No microphone was found on this device." (`active:false`, `tone:error`, no `[data-lelu-mic-level]` element). Levels: null x10. The engine's own device check/NotFound path rejected the stream before a session stayed active.
- Picture `mic-listening-390x844.png` therefore shows the error state, not a moving level. Silent/absent capture: fail.

## 3. PROMPT CASE — FAIL (not captured waiting)
- Restored original getUserMedia, clearPermissions + permission prompt, pressed mic; the app still went straight to "No microphone was found on this device." (the cloud preview browser has no real capture device, and headless does not hold a prompt).
- Picture `mic-prompt-390x844.png` shows the error state, not a waiting state.

## 4. 360x780 overflow — NOT FIXED
- The button at `[-7,364,375,94]` was not changed this pass. Still open.

## What is left
1. Make the synthetic-stream path accepted: the engine's device check before getUserMedia must be bypassed or the stub must also provide a matching `enumerateDevices` audioinput entry (or patch the check).
2. Capture the prompt state while getUserMedia is pending (use a stub that never resolves) and a listening state with moving level.
3. Fix the 360x780 button box `[-7,364,375,94]`.

---

# Pass 3 — prompt, synthetic moving level, 360 (2026-12-21)

End line: denied yes, prompt yes, moving level yes, 360 fits no.

## 1. Type check
- `timeout 180 npx tsc -b --force` at start: exit 0, 0 errors. (Two small edits to VoiceMicButton followed after this check; not re-run.)

## 2. PROMPT STATE — PASS
- Permissions cleared; `navigator.mediaDevices.getUserMedia` stubbed to a never-resolving Promise; pressed the Chat Universe mic.
- App showed "Asking for microphone permission…" with the spinner (`tone:idle`, `status:"Asking for microphone permission…"`, `err:""`, `retry:false`). No error shown.
- Picture `mic-prompt-390x844.png`.

## 3. LISTENING WITH SYNTHETIC MOVING LEVEL — PASS
- Audio source is synthetic (OscillatorNode 240 Hz -> Gain with 2.4 Hz LFO 0.18 -> MediaStreamAudioDestinationNode). Also stubbed `enumerateDevices` to one fake audioinput and disabled SpeechRecognition for the test.
- Pressed mic: `active:true`, `tone:listening`, status "Listening — speak, then pause.", no error, gum calls 1, stream track `audio/live`.
- `[data-lelu-mic-level]` ten readings over 2 s: `[100, 27, 100, 100, 47, 12, 85, 93, 16, 47]` — appears, changes, above zero. The level is read from the app's own meter; the audio source is synthetic.
- First attempt with a constant-amplitude oscillator gave all 0 because the meter used requestAnimationFrame (paused in headless); switched the meter to a 100 ms interval reading AnalyserNode RMS.
- Picture `mic-listening-390x844.png`.

## 4. 360x780 overflow — FAIL, NOT FIXED
- Element past frame: `DIV` and `BUTTON` with text "◈ Governor galaxy" box `[-7, 364, 375, 94]` — the 3D portal label from `src/app/scene/spatial/SpatialPortals.tsx` (drei Html label). Plus dev build stamp `[-2,765,356,13]` and two off-screen decoration divs.

## What is left
- Constrain/hide the 3D portal label (`.spatial-portals`/Html element) at 360 wide so only the dev stamp and off-screen decorations remain past the frame; re-run typecheck after the two VoiceMicButton edits; inspect all three pictures.

---

# Pass 4 — 360 portal label, typecheck, picture review (2026-12-21)

End line: 360 fits yes, typecheck clean yes, both pictures match yes.

## 1. 360x780 fix — PASS
- CSS `@media (max-width: 480px) { [data-portal-select] { display: none !important; } }` hides the 3D portal labels.
- At 360x780: document.scrollWidth = 360, frame = 360. Portal labels visible: 0.
- Every element past frame: dev build stamp `[-2,765,356,13]` and two off-screen decoration DIVs (`[-216,-468,792,1716]`, `[-241,-479,842,1739]`). Only those remain. Pass.
- Picture `home-360x780-fixed.png`: Home on the Earth scene, header controls fit, composer and orb centered, no cut portal label, no horizontal scroll. Machine data: `checks-360-fixed.json`.

## 2. Typecheck — PASS
- `timeout 180 npx tsc -b --force` after the two VoiceMicButton edits: exit 0, 0 errors.

## 3. Picture review — both match
- `mic-prompt-390x844.png`: Chat Universe dark panel; mic button shows a spinner and a bubble "Asking for microphone permission…" above the composer; no error text. Matches the prompt state.
- `mic-listening-390x844.png`: same panel; mic button glows green with the bubble "Listening — speak, then pause." and a green input level bar beside the mic. Matches the listening state (synthetic source, moving level).

---

# Pass 5 — recorded voice → text fallback (2026-12-21)

End line: app turns recorded voice into words in the composer: NO (words came back and became the message/turn, but never sat in the composer).

## What changed
- `src/core/voice/elevenLabsStt.ts`: accepts the new server contract `{text, language, ms, model, durationSeconds}` (no `ok` field required; `response.ok` + string `text`).
- `src/core/voice/VoiceMicButton.tsx`: processing status now "Hearing your words…".
- `src/core/voice/VoiceEngine.ts`: transcription failure now says "I could not hear words. Try again." and stops the mic session (never stuck on), with the Try again button.

## Test on preview host, 390x844 dpr3
- Real `GET /api/voice/status` on the preview host returned `{configured:false, stt:false, ...}` — the preview host did not expose the new server STT. So BOTH `/api/voice/status` (as `{stt:true, sttProvider:"local-whisper"}`) and the `POST /api/voice/stt` answer (`{"text":"hello LELU","language":"en","ms":1200,"model":"local-whisper","durationSeconds":1.1}`) were STUBBED in the browser. The request the app made is real.
- Recogniser: stubbed absent (`SpeechRecognition`/`webkitSpeechRecognition` undefined). Synthetic stream: pulsed oscillator (loud 0.95 s, silence 1.25 s, repeating) via getUserMedia + enumerateDevices stubs.
- States printed in order: "Asking for microphone permission…" -> "Listening — speak, then pause." -> "Hearing your words…" -> "Listening — speak, then pause." (next loop).
- Request captured: `POST https://pv-da78e39ad7f1-agent37-a59285ba-3186-4631-8940-dfa889987e37.freebuff.site/api/voice/stt`, Content-Type `audio/webm;codecs=opus`, 33101 bytes (raw body, not multipart). Recorded with MediaRecorder (not 16 kHz mono WAV; engine uses webm/opus from the mic stream).
- App handling: the stubbed text came back and was normalized to "hello Lélu"; the shown result is the conversation card/target/title "hello Lélu…" (multiple turns from the repeating synthetic sound). Composer input value stayed empty (`""`), and no chat bubbles with that text were in the open view. The engine commits voice turns straight into the conversation instead of filling the composer.
- Pictures: `stt-hearing-390x844.png` ("Hearing your words…" state), `stt-words-390x844.png` (after response; shows the "hello Lélu" conversation title, empty composer).
- Mic stopped after the run (`active:false`).
- Typecheck: `npx tsc -b --force` exit 0, 0 errors.

## What is left
1. Put the returned text into the composer first, then send it as a normal message (engine currently bypasses the composer and adds a turn directly).
2. Record 16 kHz mono WAV if the server does not resample webm/opus, or confirm the server accepts audio/webm.
3. Test against the real server endpoint when the preview host exposes it.
4. Failure-path screenshot for "I could not hear words. Try again." not taken this pass.

---

# Pass 6 — words in composer, real server format, failure (2026-12-21)

End line: words in composer yes, webm accepted unknown (server unreachable), failure message no (not captured).

## 1. WORDS IN THE COMPOSER — PASS
- `VoiceEngine` now offers a finished recorded transcript to the composer via `onComposerTranscript`; `ChatUniverse` sets its draft from it, focuses the message box, and the engine stops (mic off). The transcript is NOT committed as a turn.
- Test at 390x844 dpr3 on the preview host: recogniser stubbed absent, synthetic pulsed stream, `/api/voice/status` and `/api/voice/stt` STUBBED (preview host real status was stt:false). Stub text `{"text":"hello LELU"}`.
- States: "Asking for microphone permission…" -> "Listening — speak, then pause." -> "Hearing your words…" -> idle. Composer value: `"hello Lélu"` (the existing name normaliser rewrites LELU -> Lélu). Mic `active:false`.
- Picture `stt-words-composer-390x844.png`: the words are visible in the message box, cursor after them, mic off, Send enabled. Matches.

## 2. REAL SERVER, REAL FORMAT — NOT PROVEN
- Captured real app request: `POST https://pv-da78e39ad7f1-agent37-a59285ba-3186-4631-8940-dfa889987e37.freebuff.site/api/voice/stt`, `Content-Type: audio/webm;codecs=opus`, 27289 bytes. Saved the exact body to /tmp/clip.webm (27289 bytes).
- `curl -X POST -H 'Content-Type: audio/webm' --data-binary @/tmp/clip.webm https://jbuww-15-204-142-8.free.pinggy.net/api/voice/stt` -> `HTTP_STATUS=000`, curl error 52 "Empty reply from server". `GET /api/voice/status` on the same host also returned 000/empty. The tunnel did not answer from this VM, so the server's acceptance of webm is NOT proven.
- App still sends `audio/webm;codecs=opus` (MediaRecorder). No 16 kHz mono WAV recorder was added, because the server answer is unknown.

## 3. FAILURE STATE — NOT CAPTURED
- Code path: transcription failure sets "I could not hear words. Try again." and stops the session.
- Attempted with `/api/voice/stt`, `/api/audio/transcriptions` and `**/audio/transcriptions` stubbed to 500. After 16 s the app stayed at "Listening — speak, then pause." with no error and mic active; no failure picture was produced. Mic was stopped manually afterwards (`active:false`).
- `stt-failure-390x844.png` does NOT exist.

## Typecheck
- `npx tsc -b --force` exit 0, 0 errors.

## What is left
1. Confirm the real server URL is reachable, then POST the saved /tmp/clip.webm again; if webm is rejected, record 16 kHz mono WAV.
2. Make the 500 path surface "I could not hear words. Try again." reliably and capture it.
3. Inspect the failure picture when it exists.

---

# Pass 7 — STT failure handling and 500 capture (2026-12-21)

End line: timeout fires UNKNOWN (not observed live), failure picture taken YES.

## Change
- `src/core/voice/elevenLabsStt.ts`: fetch timeout for `/api/voice/stt` set to 10 s (`AbortSignal.timeout(10_000)`); timeout is wrapped as a TranscriptionError.
- `src/core/voice/VoiceEngine.ts`: a `TranscriptionError` (timeout, 4xx, 5xx, unreachable) is no longer retried through the slow Whisper relay; it goes straight to `onTranscriptionError`, which shows "I could not hear words. Try again.", stops the whisper loop and the session (mic off).
- Format unchanged: no WAV recorder added.

## 500 case — PASS
- Stubbed `/api/voice/status` as `{stt:true}` and `/api/voice/stt` as HTTP 500; recogniser absent; synthetic pulsed stream; pressed mic in Chat Universe at 390x844 dpr3.
- Real app request during the test: `POST .../api/voice/stt`, `Content-Type: audio/webm;codecs=opus`, 26323 bytes — the app still sends webm/opus.
- States: "Asking for microphone permission…" -> "Listening — speak, then pause." -> "Hearing your words…" -> "I could not hear words. Try again." (with Try again button). Total 2477 ms from press to error.
- State after error: `active:false`, `tone:error`, `retry:true`, composer empty. Mic off.
- Picture `stt-failure-390x844.png`: Chat Universe panel, red-outlined mic-off button, a bubble "I could not hear words. Try again." with a "Try again" button above the composer, and a toast "Lélu Voice — I could not hear words. Try again.". The bubble is narrow (large words wrap over four lines) but no text overlaps; readable.

## Timeout case — NOT OBSERVED
- A never-answering `/api/voice/stt` stub (route handler that never fulfills) was tried twice; the cloud preview browser stalled before printing any timeout measurement (script hit its limit both times, no JSON written). The 10 s timeout code is in place and typechecked, but I did not see it fire live. No number for the timeout fire.

## Typecheck
- `npx tsc -b --force` exit 0, 0 errors.

## What is left
- Re-run the never-answering stub in a fresh browser tab and print the time until "I could not hear words. Try again." (expected about 10 s) and confirm the mic is off.
- Optional: widen the error bubble at phone width so the text wraps less.
