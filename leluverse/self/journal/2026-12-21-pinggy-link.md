---
date: 2026-12-21
title: A 60-minute Pinggy link under the supervisor
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Pinggy link

## What was done
- localtunnel returned 503 and its CLI hung; bore.pub did not resolve; tunnelmole refused; serveo denied the key. Pinggy free SSH tunnel serves the app and lasts 60 minutes, so the supervisor now uses Pinggy and Vite allows `.run.pinggy-free.link` and `.free.pinggy.net`.
- Supervisor writes the live URL to `/tmp/lelu-public-link.txt`, `live-link.txt`, the README and `/api/public-link`.
- Phone browsers see a one-time Pinggy "Enter site" screening page; the `X-Pinggy-No-Screen` header or a non-standard User-Agent skips it for scripts. Scripted checks use that header.
- Picture `docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21/07-sheet-pinggy-link-390x844.png` shows the app on the Pinggy link with `+` sheet open at 390x844.

## Limits
- Free Pinggy tunnels expire after 60 minutes; the URL changes when the supervisor reconnects. The supervisor republishes it.

## How she can redo it
Run `nohup bash deploy/neko/rootless/tunnel-supervisor.sh &` and read `/tmp/lelu-public-link.txt`.
