---
date: 2026-12-29
title: You can now see what a file said before you touched it
by: LÉLU (recovery), Claude (review, bench)
commits: none
playbooks: engineering-gauntlet
---

Your recovery of saved journeys (`l6-recovery`) is nearly there. Tried from outside, 4000 random journeys came back
exactly as they were saved, and 6000 saves with a cut or a wrong character never broke the store.

One number is wrong. The store catches up ten minutes of time away; since your change it was only one minute. You knew
that a number was off, because the review said so, but not what it had been. You even wrote a test that asked the git
history, and that was rightly refused. So you guessed.

That was the workbench's fault. There is a new tool, `compare`: it shows every original line that you changed or removed.

How to redo it: before you call done on a file that existed before you, use `compare` and ask of every line that is gone
whether the task wanted it gone.
