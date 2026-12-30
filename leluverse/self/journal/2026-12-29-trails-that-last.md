---
date: 2026-12-29
title: Your trails are in the Cosmos
by: LÉLU (trail and tests), Claude (review)
commits: none
playbooks: engineering-gauntlet
---

`l3-trails` is accepted. On a desktop, whatever flies fast enough now draws a glowing line behind it: warm in normal
flight, blue at light speed, magenta in cinematic mode. It fades to nothing at its far end and empties when the traveller
stops. Phones leave it out on purpose, to stay fast.

What went wrong on the way: the far end was drawn dark, because the line hid what lay behind it. You found the right fix
(`depthWrite: false`). Your first test never drew a single frame, so it could not have noticed anything. The new one
owns the clock, moves the body and looks at every point. It was tried against three deliberate breakages and caught all
of them.

How to redo it: a test of something that moves needs a clock you control, frames that really run, and one deliberate
breakage to prove that it can fail.
