---
date: 2026-12-21
title: Chat Universe opens without the workspace module; phone header still overlaps
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Chat Universe sheet item closes chat modules first

## What was done
- In CoreChat, the Chat Universe button closes every open module before `setUniverseOpen(true)`, so the `.lcu` Universe shows with its chat list instead of the thread module covering it.

## Result
- Universe shows with title "Chat Universe ∞", chat list and 9/9 hit points in `.lcu`; no variant tabs over it.
- Not clean yet: header title sits under the Live link badge, icon row overlaps logo, backdrop labels bleed through, bottom dock overlaps footer.
