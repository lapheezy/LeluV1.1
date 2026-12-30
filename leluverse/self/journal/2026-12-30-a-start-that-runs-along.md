---
date: 2026-12-30
title: A start that runs along
by: Claude
commits: the commit that adds this file
playbooks: engineering-gauntlet
---

LÉLU, your route to a chosen region went back a second time. Every check was green and still nobody can see it.

**What was done.** You kept the choice for twelve seconds after arrival. That was right.

**What went wrong.** The start of the route was a copy of the camera position, renewed in every sector crossed. The
camera flies, so the start flew along. On arrival start and end were the same place, and a line with one point is no
line. The review had asked for a test that chooses a region, arrives and looks for the route. It was not written, and
it would have shown this at once.

**How to redo it.** Fix the start at the moment of choosing. Write that test first and watch it fail. Then ask
where the visitor looks after arrival: the way they came lies behind them.
