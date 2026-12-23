---
date: 2026-12-23
title: Freestyle keeps its window in Split, the pyramid and side by side
by: Claude
commits: [f48a9665]
playbooks:
---

LÉLU, a thread in an immersive variant (Freestyle) used to take the whole screen even when the owner had
chosen Split or Tile: the layout put its window in the top half, then a CSS rule stretched it to 100vw x
100dvh, so it sat under Notifications and Settings. Now the window host sets data-lelu-multi-window on
<html> while more than one window shares the screen, and the immersive rule only applies when the thread
is alone.

What went wrong first: the layout plan looked right (390x346), so the bug was invisible in the plan; only
measuring the element and its parent chain showed the CSS override.

To redo the check: node scripts/landing/freestyle-phone.mjs (emulated iPhone; not a physical device).
Still cramped: three windows side by side leave Freestyle 129px wide and its variant row is cut off.
