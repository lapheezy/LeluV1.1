---
date: 2026-12-19
title: Neko phone view — TURN credential failure and low-rate frame fallback
by: Buffy
commits: [5156f986]
playbooks: []
---

## What was done and why
- Tried the current Metered relay `global.relay.metered.ca` with `openrelayproject`. DNS and TCP 80/443 are reachable, but 443 only accepts TLS (`turns:`) and Chromium returns `400 TURN allocate error`; no relay candidate and no `bytesReceived`. Public OpenRelay credentials stopped working (late 2026), so phone WebRTC video is still not available without real TURN credentials or public UDP 52000.
- Updated `deploy/neko/rootless/run.sh` to map `NEKO_WEBRTC_ICESERVERS_JSON` to Neko v3's `NEKO_WEBRTC_ICESERVERS_FRONTEND`/`_BACKEND`, drop `NEKO_WEBRTC_NAT1TO1=127.0.0.1`, and use correct TURN URLs (80 UDP/TCP, 443 UDP, `turns:` 443 TLS).
- Built the phone fallback: `frames-capture.py` (rootfs python3 + libX11 `XGetImage` on `:99.0`) writes raw BGRA; `frames-publish.mjs` encodes JPEG with sharp; `frames.sh` starts both; `/neko/frame.jpg` is served by `plugins/nekoApi.ts`; `NekoFrameView.tsx` refreshes it every 650 ms over the Neko iframe with `pointer-events:none`. Measured 1.4 fps, ~31 KB/frame.
- Remote preview proof: Browser → `https://freebuff.com/login` → **Neko live** showed the real Freebuff sign-in page from `/neko/frame.jpg` (HTTP 200 repeated) inside LÉLU. Pictures 20 (`20-neko-frame-fallback.jpg`) and 21 (`21-app-neko-frame-fallback.png`); facts in `neko-turn-proof.json` and `neko-frame-fallback.json`.

## How to redo
1. `bash deploy/neko/rootless/run.sh` (Neko with ICE config)
2. `bash deploy/neko/rootless/frames.sh` (frame capture + JPEG publisher)
3. `bash deploy/neko/rootless/proxy.sh` (LÉLU with `/neko` proxy and frame fallback)
4. Open LÉLU → Browser → `https://freebuff.com/login` → **Neko live**.

## Notes for Lélu
- This is a real live picture of Neko's desktop, just slow (~1.4 fps) and silent. Clicks still pass through to the Neko client iframe underneath.
- If real Metered TURN credentials arrive, set `NEKO_WEBRTC_ICESERVERS_JSON` in the secrets/env and set `NEKO_FRAME_FALLBACK=false` to prefer the WebRTC view.
