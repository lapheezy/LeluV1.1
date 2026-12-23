---
date: 2026-12-21
title: One opaque surface at a time
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Overlapping see-through panels

## What was wrong
- Module windows used the see-through glass panel and the Chat Universe stayed visible and tappable underneath, so Earth, header and chat rows read through NEW CHAT.

## What changed
- `src/index.css`: module windows are opaque (rgba 11,5,29,0.97), inner frames transparent, and the Chat Universe layers behind an open module window are hidden and set to pointer-events none.

## Limits
- No elementFromPoint, opacity sampling, or before/after pictures were taken yet; the 5 minute clock stopped the checks.
