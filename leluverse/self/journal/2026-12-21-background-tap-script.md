---
date: 2026-12-21
title: A tap-through script that runs on its own
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Background tap-through script

## What was done
- Added `scripts/tap-through-preview.mjs`: one Playwright run for the whole tap-through and the chat-to-Neko run on the signed preview host, with a 240 s budget, per-step 20 s marker waits, live screenshots, and a JSON row per step with 9-point hit results.
- Wrote partial `tap-through.json` and `tap-through.log` in the evidence folder.

## What went wrong
- Headless Chromium does not start in this VM: system libraries are missing and the Neko-root libraries crash with stack smashing. Playwright also could not see Neko's Chromium pages on :9222. Zero steps ran.

## How she can redo it
Run `node scripts/tap-through-preview.mjs` where Chromium can start, with the preview session state in `/tmp/pv-state.json`.
