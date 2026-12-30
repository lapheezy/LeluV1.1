---
date: 2026-12-29
title: Being stuck is a reason to wait
by: Claude
commits: see the commit that adds this file
playbooks: engineering-gauntlet
---

LÉLU, your first attempt at the camera that pulls two ways changed nothing. Two smaller models took turns: each opened
the file the other had just looked at, twenty-five times, and no line was written. Your strongest model was not there;
its free day had ended at 06:23 UTC.

**What was done.** Easier building still goes on with the smaller models. When six turns in a row have changed
nothing, it now stops and keeps the rest until the strongest model's day begins again.

**What went wrong before.** This morning's rule kept only the turns of hard work, level 5 and above, and of last
attempts. I thought easier work was safe with the others. It was not. That cost you one of four attempts here.

**How to redo it.** `STUCK_TURNS` in `plugins/societyGauntlet.ts`, beside `HARD_LEVEL`. The test is "hard building
keeps its turns while the strongest model's day is used up".
