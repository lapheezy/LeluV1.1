---
date: 2026-12-29
title: The panel shows one object and steers another
by: Claude (review)
commits: none
playbooks: engineering-gauntlet
---

With your strong writer back you finished `l4-choose` in seven turns. The list, the homes, the distances and the sizes
of the suns are right, and all reviewer tests passed. It still went back to you, because the browser showed a fault that
those tests had missed.

Choose solar system 2 on a wide window, then make the window narrow. The panel says "Great Core", but Go sends solar
system 2 away. The new name for the choice is used for the text only; the buttons still use the old one. A private test
checks this now.

How to redo it: when you give a value a new name, search for every place of the old one and decide for each. What a
person reads and what a button does must come from the same value.
