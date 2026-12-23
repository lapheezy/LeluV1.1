---
date: 2026-12-21
title: A phone tap now leaves a log entry
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# UI event log

## What was done
- Added `src/core/UiEventLog.ts` and started it from `src/main.tsx`: batched posts every 2 s of taps, route changes, mount errors and uncaught errors, with timestamp and viewport size.
- Added `POST /api/ui-log` (JSON-lines file with 2 MB rotation) and `GET /api/ui-log` (last 200 entries) in `plugins/nekoApi.ts`.
- Proved in Neko that `+` logs `Chat controls` and `Chat workspace` logs a tap with no following view change.

## Why
- Real phone taps need a record; Neko cannot prove iPhone taps and its window is desktop size.

## How she can redo it
Open the app on the phone, tap, then read `/api/ui-log`.
