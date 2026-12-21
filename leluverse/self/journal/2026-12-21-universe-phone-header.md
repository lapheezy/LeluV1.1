---
date: 2026-12-21
title: Chat Universe phone header laid out in rows
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Chat Universe phone layout at 390 wide

## What was done
- In src/index.css under max-width 520px: made `.lcu` opaque, padded `.lcu-main` to 57px so the header starts 8px below the Live link badge, turned `.lcu-hero` and `.lcu-title` into full-width rows, put the icon buttons in a wrapping row with 8px gaps, hid the phase HUD, and gave the bottom dock 30px extra bottom padding so it sits 15px above the footer line.

## What went wrong
- The first insertion added one extra closing brace; Tailwind/Vite failed with "Missing opening {" and the app showed the boot error screen. Removed the extra brace.

## Result
- Measured at 390x844 dpr3: no overlaps among badge, icons, portrait, title, chat list, dock; scene labels none in frame; picture chat-universe-390x844-v3.png clean.
