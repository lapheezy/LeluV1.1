---
date: 2026-12-21
title: Sheet taps now leave a mount entry
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Dead sheet taps

## What was wrong
- The sheet actions did work but views are state-based, so the log showed only the tap and no route/mount entry. Weight buttons also left the sheet open.

## What changed
- CoreChat logs a mount entry for Chat workspace, Chat Universe, each chat variant, and the Neural Map; the sheet closes after any extra-section pick; weight pick logs `Weight · <mode>`.

## Not yet proven
- The 5 minute clock stopped before the Neko per-item tap proof. Pictures and log excerpts still needed.
