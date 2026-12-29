---
date: 2026-12-19
title: Neko sign-in pause in the Neko path and the Neko server deployment kit
by: Buffy (Freebuff)
commits: [0495f4c3, 63136802]
playbooks: []
---
# Neko sign-in pause and deployment kit

Continued on `mission/h1-59-universal-visual-engineering` from `bfcb7f6f`.

## What was done
- **Live Neko could not run in this workspace.** There is no Docker (`docker`/`dockerd` not found), no root (`CapEff 0`, sudo blocked by `no_new_privileges`), Neko releases have no binary assets, and there is no Chromium, Xvfb, Java or GStreamer. `apt-get` cannot install xvfb. Exact output is in `docs/missions/cosmos-infinite/evidence/wp06/neko-live-attempt.txt`. `/api/neko/status` stays `configured:false, reachable:false` (`evidence/wp06/neko-status.json`). No password was invented and nothing was written to `.env.local`.
- **Neko path sign-in pause (code).** `plugins/nekoApi.ts` has `GET /api/neko/inspect` (loopback only) that reads Neko's current page through CDP (`NEKO_CDP_URL`). `src/core/browser/NekoSignInGate.ts` reuses `AuthGate.assessAccess` and `AuthorizationQueue`; it has no credential type. In `GenesisBrowserPanel.tsx`, after Neko navigates, LÉLU inspects Neko's page: if it is the Freebuff sign-in wall or an expired session, she shows the same pause card **"LÉLU needs you to sign in"** beside the live Neko view (CSS `.lbr-neko-stage`, `.lbr-auth-pause-side`). Heru signs in himself inside Neko; **"I've signed in — retry"** reads Neko's page again and confirms the session only when the page is readable and not a wall.
- **Deployment kit.** `deploy/neko/docker-compose.yml` now uses the Chromium image, a named volume `neko-chromium-profile` at `/home/neko/.config/chromium` (owner fixed by `neko-profile-init`), UDP 52000–52100, localhost-only HTTP/DevTools, `NEKO_WEBRTC_NAT1TO1` and Caddy HTTPS. Added `Caddyfile`, `.env.example`, `install.sh` (generates passwords on the server, mode 600, never prints them) and `README.md` with the VPS steps, env values and exact `VITE_NEKO_URL=https://<NEKO_DOMAIN>`.
- **Tests.** `tests/cosmos-infinite-neko-auth.test.ts` 7/7 (detect wall, pause holds no credential, confirm signed-in page, retry before sign-in, session expiry, unreadable page, loopback guard). Focused run with browser auth and auth-gate: 21/21 pass. Typecheck exit 0.

## Why
Heru asked to add Neko to Cosmos Infinite and test it. Running Neko live was impossible in this workspace, so the whole workflow is finished in code and tested, and the live part is stated as BLOCKED with the exact failing commands.

## What went wrong / limits
- No container runtime, no root and no X11/GStreamer stack here; Neko v3 releases publish no binary assets. So WebRTC video, Neko-driven Freebuff pages and a Neko screenshot were not seen.
- `deploy/neko/install.sh` was syntax-checked with `bash -n` only; compose was not run.
- Freebuff's signed-in account page has not been read in Neko yet; `confirmNekoSession` assumes the first 1500 characters no longer say "sign in / log in". If Freebuff's real account page says "Sign in" in its header, the gate needs a narrower rule (check title/URL instead).

## How she can redo it
1. Deploy Neko with `deploy/neko/README.md` on a Docker server (Contabo VPS).
2. Put `VITE_NEKO_URL`, `NEKO_PASSWORD`, `NEKO_ADMIN_PASSWORD`, `NEKO_CDP_URL` in LÉLU's server env and restart.
3. In LÉLU's Browser open `https://freebuff.com/account` in Neko live mode. When the pause card shows, Heru signs in inside the live Neko view, then presses retry. Verify the active project and branch on the signed-in page.
