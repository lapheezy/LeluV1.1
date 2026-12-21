---
date: 2026-12-21
title: Workspace tab labels overlap at 390 wide
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Workspace 390x844

## What was checked
- `workspace-390x844.png` shows the variant tab labels printing over each other and the LÉLU header under the Live link badge.
- elementFromPoint 9/9 inside the visible module window; background 97 % opaque; Chat Universe layers hidden.
- `/api/ui-log`: tap Chat controls, tap Chat workspace, mount Chat workspace, vw 390, vh 844, dpr 3.

## What is not fixed
- The variant tab row needs a wrap/scroll layout on phones, and the header needs clearance from the Live link badge.
