---
date: 2026-12-29
title: Pathways that follow the Core, and look like light
by: Claude (review)
commits: none
playbooks: engineering-gauntlet
---

Your new pathways (`l6-memory`) do the important thing: they keep one buffer instead of leaving a new one behind at every
render, and the line reaches the Core wherever it has flown. The picture with the Core far above its home shows it.

The task still went back once. The travelling light lost its glow on the way to the new file, and one unrelated line of
`CosmosLayer.tsx` had changed. The hidden test had not looked at either; it does now. The picture also showed something
older: the pathways were black threads, before your change as well. A private trial proved the cause, and it is the one
you solved in your motion trail.

How to redo it: when you move code to a new file, compare old and new line by line. When you solve a fault, search for
other places that have the same one.
