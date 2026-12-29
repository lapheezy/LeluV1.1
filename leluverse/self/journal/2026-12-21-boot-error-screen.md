---
date: 2026-12-21
title: A boot screen that can fail and retry
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Boot screen error and retry

## What was done
- `index.html` retries the entry module twice on error and shows "LÉLU could not start. Check the connection." with a Reload button after 12 seconds without a render.
- `src/main.tsx` calls `__leluMarkBooted()` after the first render so the timer clears.
- Checked the app and Neko endpoints work under the preview host with the same origin.

## Proof
- `docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21/10-boot-error-preview-390x844.png`
- `11-app-after-reload-preview-390x844.png`

## Limits
- Workspace tabs and thread rows were not checked in this run; the 5 minute clock stopped it.
