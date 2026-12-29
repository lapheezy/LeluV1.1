---
date: 2026-12-19
title: Neko rootless live proof in this workspace (proot, no Docker, no root)
by: Buffy
commits: [92985497]
playbooks: []
---

## What was done
- Unpacked official `ghcr.io/m1k1o/neko/chromium` manifest `sha256:ea1b1b36edf1b87aabab60265dda5bcb2d4eb9abe75562164592dd7360fb0808` (23 layers, ~599 MB compressed) into `$HOME/neko-root` with plain curl+tar; added DevTools flags to the extracted `chromium.conf`; ran it with proot 5.5.0 and supervisord under a normal user. Scripts: `deploy/neko/rootless/unpack.sh`, `run.sh`, `proxy.sh`.
- Passwords generated on this machine with `openssl rand -hex 16` into `$HOME/neko-secrets.env` (mode 600, outside the repo); never printed or committed.
- Live status: `/api/neko/status` → `configured:true, reachable:true, httpStatus:200`.
- Loopback Playwright Chromium attached real WebRTC video (1280×720, readyState 4) from Neko; screenshot `docs/missions/cosmos-infinite/evidence/wp06/17-neko-loopback-login.png`.
- `POST /api/neko/navigate` opened `https://freebuff.com/login` in Neko's Chromium. `/api/neko/inspect` returns `ok:true` with title `Sign in to Freebuff` (real target title/url from `/json/list`; page-level CDP Runtime.evaluate was silent, so text falls back to a server fetch of that URL). `NekoSignInGate` now treats a title-only wall as text.
- Neko desktop screenshot on Freebuff sign-in: `docs/missions/cosmos-infinite/evidence/wp06/18-neko-desktop-freebuff-login.png`.
- Added same-origin `/neko/` reverse proxy + websocket upgrade in `plugins/nekoApi.ts` (wired through `vite.config.ts`), plus `NEKO_PUBLIC_URL=/neko` and `NEKO_ALLOW_PUBLIC_JOIN=true` for the gated preview. Remote preview browser reached the Neko UI/login inside LÉLU's iframe: `19-live-app-neko-view.png`, `19-live-app-neko-connected-nomedia.png`.

## What is honest about the limits
- Remote video frames did not attach: Neko advertises only `127.0.0.1` with UDP/TCP mux 52000 inside the workspace; the iframe video stayed 2×2/loading avatar. No WebRTC-specific console error; console showed 401 `/api/whoami` before login and 403 root `manifest.webmanifest`, plus AudioContext warnings.
- `openrelay.metered.ca` DNS returned `100::1`; TCP 80/443 unreachable from here, so TURN was not usable. `run.sh` passes through `NEKO_WEBRTC_ICESERVERS_JSON` for a reachable relay.
- Freebuff authenticated session still needs Heru to sign in inside Neko.
