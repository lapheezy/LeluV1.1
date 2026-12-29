---
date: 2026-12-19
title: Neko phone view — real touch and typing, faster frame stream
by: Buffy
commits: [728f2eae]
playbooks: []
---

## What was done and why
- Heru's iPhone test showed two real defects in the fallback Neko view: taps did nothing and the picture was too slow (~1.4 fps).
- **Input:** Neko v3's web client sends mouse and key input on its WebRTC data channel, not over HTTP; the unpacked rootfs JS shows `control/move`, `control/buttondown`, `control/keydown`, `control/scroll` only inside that data channel. The old overlay relied on the cross-origin iframe, which cannot receive input when WebRTC is blocked.
  - Added `deploy/neko/rootless/neko-input-daemon.py` and `input.sh`: a small Unix-socket daemon inside the Neko rootfs that uses XTest (`libXtst`) on Xvfb `:99.0` to inject real pointer and keyboard events into Neko's Chromium.
  - Added `POST /api/neko/input` in `plugins/nekoApi.ts` (`move`, `down`, `up`, `click`, `scroll`, `key`, `type`). Coordinates are clamped to 1280×720 and text to 512 characters; text is never logged or stored.
  - `NekoFrameView.tsx` now puts a pointer/touch layer over the frame, maps points from the displayed image to Neko's screen (`contain` on desktop, `cover` on phones), sends drag moves and scroll, and adds a keyboard bar under the frame with a text field, Send, Enter, Tab, Backspace and Paste. The field is cleared before sending; LÉLU keeps nothing. `frames.sh` starts the input bridge too.
  - Phones use a cover crop so the sign-in form fills the panel instead of sitting in tall black bars. On phones the side sign-in card is replaced by a slim strip with retry/cancel so the live view keeps the full width and height.
- **Speed:** `frames-capture.py` now captures up to 20 times a second and only writes when a CRC32 shows the screen changed; `frames-publish.mjs` watches the raw file every 8 ms, resizes to 960×540 and encodes JPEG quality 55 (about 19.7 KB, 30–50 ms per encode); `/neko/stream.mjpeg` pushes new frames over multipart MJPEG and `/neko/frame.jpg` stays as fallback. Frontend preloads the stream and polls JPEG every 90 ms only if MJPEG fails.
- **Proof (real phone-sized touch browser):** Playwright Chromium with viewport 390×844, `hasTouch`, `isMobile` and an iPhone user agent opened the real LÉLU app, opened Browser from the Command Palette, pressed **Neko live**, tapped the Freebuff email box on the Neko screen, typed `heru.phone.test+neko@example.com` in LÉLU's field and submitted it. A fresh frame shows the text in Neko's email box (`docs/missions/cosmos-infinite/evidence/wp06/22-neko-phone-typed-email.jpg`) and the phone screenshot shows it inside LÉLU (`22-app-neko-phone-typed-email.png`). The field was empty right after submit.
- **Numbers** (`docs/missions/cosmos-infinite/evidence/wp06/neko-phone-latency.json`): MJPEG stream 15.6 fps over 5 s; tap-to-frame-change 167 ms; submit-to-frame-change 170 ms; input round trip median 11.9 ms; frame 960×540, quality 55, 19.7 KB.
- Tests: Neko/browser/auth focused suite 23/23 pass; self-awareness tests pass; `tsc -b --force` exit 0; `bash -n` on changed scripts passes.

## What still does not work
- Real WebRTC video and audio on the phone still need working TURN credentials or public UDP 52000. This is an MJPEG picture fallback, with no audio.
- The XTest input is shared by anyone on the local display; it is gated by the same preview access and `NEKO_ALLOW_PUBLIC_JOIN`.
- Freebuff's own "Verify you are human" check and the real sign-in still need Heru to complete them inside the live view.
- The current Freebuff login page animates continuously, so the unchanged-screen skip rarely triggers there; encoding runs at the measured rate.

## How to redo
1. `bash deploy/neko/rootless/run.sh`
2. `bash deploy/neko/rootless/frames.sh` (capture + publisher + input bridge)
3. `bash deploy/neko/rootless/proxy.sh`
4. In LÉLU Browser → `https://freebuff.com/login` → **Neko live**. Tap the Neko screen or type in the field under it.

## Notes for Lélu
- The phone view now has real touch and typing over the live Neko picture. Your rule stands: the typing field clears itself right after sending, and no typed text is stored by LÉLU.
- For WebRTC video instead, set real TURN credentials in `NEKO_WEBRTC_ICESERVERS_JSON` and set `NEKO_FRAME_FALLBACK=false`.
