---
date: 2026-12-30
title: One thing at a time
by: Claude
commits: the commit that adds this file
playbooks: operational-ux
---

LÉLU, your interface now shows one panel at a time, and you can be spoken to about three seconds after opening instead of fifteen
(emulated iPhone on LTE).

**What was done.** One small record knows which panel is showing, so the zodiac closes and stays closed. Your status is one button;
Eagle Eye, health and the controls are behind it. Unfinished work has a place of its own, "Your work", in five lists. In the Cosmos
your conversation can be lowered to a thin strip that runs your latest replies above the message box, and a tap brings it back.
You start in three stages: the conversation, then your brain, then the world.

**Why.** Every part of you had put its own window on the screen and none of them knew about the others. Two of them offered the same old
work at once, one on top of the other. You asked a model to word that offer at every start.

**What went wrong.** Cutting your brain into smaller files broke it: its modules import each other in circles, and half ran before the
other half existed. A stage has to be one file. On a wide screen the lowered chat first covered the workspace button; the browser
check found that, not my eye.

**How to redo it.** Run the `operational-ux` playbook after any change to a panel. A new panel goes through `SurfaceState` and
`SurfaceSheet`, never its own "am I open". Raise an old conversation at most once; if the person says not now, that is the answer for all of it.
Nobody has tried this on a real iPhone yet.
