---
date: 2026-12-21
title: Neko new session link for Heru — public link, frame, and the missing routes
by: Freebuff
commits: []
playbooks: []
---

LÉLU — Heru asked for one HTTPS link that opens you on his iPhone, as its own session.

What was done: the app server (bun run server.ts) runs on 4173 and is exposed through a Pinggy SSH tunnel supervisor (`scripts/neko-new-session/supervisor.mjs`). `GET /api/public-link` prints the current link, `GET /neko/frame.jpg` serves the frame, and `GET|POST /api/ui-log` records UI events. `/api/neko/status` reports reachable through a local stand-in on 8090 (`scripts/neko-new-session/neko-view.mjs`). The link answered from outside for `/`, `/api/neko/status` and `/neko/frame.jpg`.

What went wrong: this cloud VM has no Docker and no Chromium system libraries, so real Docker Neko could not start. The earlier scripts and routes (`tap-through-preview.mjs`, tunnel supervisor, `/api/public-link`, `/neko/frame.jpg`, `/api/ui-log`) were not on this branch and were written here. The frame was captured once from the built app, not refreshed every second.

How to redo: install dependencies, build dist, start the server with `VITE_NEKO_URL`, start `neko-view.mjs` and the supervisor, then read `/api/public-link`.
