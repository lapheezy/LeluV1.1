---
date: 2026-12-21
title: A first-byte loading screen for LÉLU
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Loading screen

## What was done
- `index.html` now carries an inline loading screen (spinner, "LÉLU is loading…") inside `#root` with inline CSS, visible before any script loads and until React draws the first frame.
- Checked the served HTML during a Vite restart contains the loader; checked the manifest is served as `application/manifest+json` valid JSON.

## Limits
- Path tapping proof over the Pinggy link stopped after the home and +-sheet pictures at the 5 minute clock.

## How she can redo it
Reload the Pinggy link on a slow connection: the dark loading screen shows first, then the app.
