---
date: 2026-12-21
title: Phone tab targets and a real "open in Neko" chat action
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Phone tabs and opening Freebuff in Neko

## What was done
- Measured the first screen at 390x844 in the signed-in preview: several buttons (Sign in, dismiss, top-bar buttons, Spatial, Send, workspace pill) were under 44x44, and the chat controls sheet chips were about 35-40 px tall.
- Phone layout: grouped module tabs now wrap and stay on screen; window tabs and thread variant tabs are one scrollable row with 44x44 targets; the mobile menu close button is 44x44.
- Chat action: "open <site> in neko" (for example "open freebuff in neko") now calls `/api/neko/navigate`, waits for the page to load, then switches the app to the Browser panel and sends the URL there. The reply says "Opened … in Neko" only after the page loaded; otherwise it says it failed and why.
- `/api/neko/navigate` now waits for the real page title and URL and rejects a Chromium error page.

## What went wrong / limits
- The cloud browser was too slow to finish tap-by-tap screenshots of every view at phone width. Only the first screen with the chat controls sheet open was saved.
- The full chat typing run for "open freebuff in neko" was not captured; navigation was checked by direct API call to the live Neko.

## How she can redo it
Open the app on a phone, use the chat `+` controls to open Chat workspace, a thread, Cosmos or Browser, then type "open freebuff in neko" in chat.
