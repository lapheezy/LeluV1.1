---
date: 2026-12-21
title: Chat Universe at 390x844 is one clean surface
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Chat Universe 390x844

## What was checked
- `chat-universe-390x844.png`: one opaque dark surface, no overlapping labels.
- elementFromPoint at the view centre plus 8 inner points: 9/9 inside the visible module window.
- `/api/ui-log`: tap Chat Universe then mount Chat Universe, vw 390, vh 844, dpr 3, same millisecond.

## Notes
- The `.lcu` layer itself is under the top module window; points outside the window returned a bare DIV, so the table is measured on the visible top view.
