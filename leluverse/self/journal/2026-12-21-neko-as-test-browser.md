---
date: 2026-12-21
title: Neko as the test browser
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Neko as the test browser

## What was done
- Used Neko's Chromium on the Pinggy fallback link (the preview needs Heru's session), driven with `/api/neko/input` and frames from `/neko/frame.jpg`.
- Clicked "Enter site", saw the loading screen, then home, then tapped `+` once and saw the sheet open.

## What went wrong
- Neko's page DevTools socket does not answer Runtime.evaluate or Page.captureScreenshot, so no 390x844 emulation, no elementFromPoint table, and no clean screenshots.
- The frame stream had JPEG noise on the sheet frames (03 corrupted, 04 readable).
- The 5 minute clock stopped the run at the `+` sheet.

## Frames
`docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21/neko-taps/`.
