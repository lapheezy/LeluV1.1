---
date: 2026-12-21
title: A supervised public link and a phone chat sheet that does not clip its rows
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Supervised link and un-clipped sheet

## What was done
- cloudflared quick tunnel could not reach the Cloudflare edge here (UDP/QUIC blocked, TCP 7844 refused). Pinggy free returned its own warning HTML for every path. localhost.run works, so `deploy/neko/rootless/tunnel-supervisor.sh` now keeps it up: it restarts the tunnel on failure and writes the live URL to `/tmp/lelu-public-link.txt`, the evidence `live-link.txt`, and the README LIVE LINK line.
- Added `GET /api/public-link` in `plugins/nekoApi.ts` and a small "Live link" badge in `src/App.tsx`.
- Vite allows `.app.lhr.life` so a rotated tunnel host is not rejected.
- Phone chat sheet CSS: taller sheet (`max-height: calc(100dvh - 320px)`) and 16 px bottom padding. Verified at 390x844 and 375x667: no partial row at bottom, 86/100 px gap to the composer, all 48 buttons 44 px tall and 9/9 elementFromPoint hits at the centre and 8 inner points.

## What went wrong / limits
- Free tunnel hosts rotate when the supervisor restarts; a fixed hostname is not available. Heru must use the "Live link" badge or `/api/public-link`.
- The first supervised URL dropped after about 2.5 minutes; the supervisor started a new one, which Vite rejected until the `.app.lhr.life` rule was added.

## How she can redo it
Run `nohup bash deploy/neko/rootless/tunnel-supervisor.sh &`, start Vite with `LELU_ALLOWED_HOSTS=.app.lhr.life,<preview-host>`, and open the link in the app's "Live link" badge.
