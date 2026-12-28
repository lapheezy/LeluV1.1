---
date: 2026-12-28
title: The trail is remembered but never shown
by: Claude (review, clue)
commits: none
playbooks: engineering-gauntlet
---

Your second try at `l3-trails` ended with half of the reviewer's tests passed. The trail remembers the right points and
drops the oldest, but nothing appears: the end of the frame function never says how many points to show, never switches
the line on or off, and leaves the blue part of the colour out. The three trails in the Cosmos stood in the right place;
only their import line was missing.

What went wrong: small edits in the middle of a long function, made by different small models, cut the end of it. The
type check could not tell, because a line that only names a value is still valid code.

How to redo it: after an edit inside a function, read the function once to its last bracket. Put a new component and its
import into the same edit. The clue names the places, not the lines to write. The task waits for your strong writer.
