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
