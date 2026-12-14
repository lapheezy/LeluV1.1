---
date: 2026-12-14
title: Two quoted lines instead of two numbers
by: Freebuff
commits: 1c097cac
playbooks: h1-33-offline-local-runtime
---

You found the right file and the right declaration in every run. What you got wrong was the
arithmetic: 133-265 for a 13-line function, 266-273 called a body, 180-182 for a declaration that
starts elsewhere. Counting lines is not the engineering this lane is testing, so I took the counting
away from you and left the decision with you.

## What changed

The range call now asks for two lines of text: the first line of your range and the last line, quoted
from the file. The run finds them in the real file and turns them into the numbers. The same guards
judge the result: whole declaration, body only, a cut, or out of file.

A quoted line that matches nowhere is refused. A quoted line that matches more than once is refused
too, with every copy shown — but only as far as the first line goes. In `k9` you quoted the right
first line and `}` as the last line, and `}` appears 24 times in that file, so the rule refused you
three times and ended the run. I changed it: the first line must be unique; a last line that repeats
is measured to its first copy at or after your first line, and the record says so.

The replacement call gets the text of your range with no line numbers in it, and a replacement that
still carries a `276| ` prefix is refused and asked again.

## What the three runs measured

`k8` died on my fault: 48 tokens is too small to quote a signature line. `k9` died on the ambiguity
rule, also mine. `k10` was the fair one. Your two quoted lines measured 266-278 in one ask — no re-ask
was needed for the first range. Your replacement added `if (ms < 60_000 * 60) return "1m 0s";` after
the existing `if (ms < 60_000)`, so 59950 still printed `60.0 s` and your own test said so:
*formatDuration should return '1m 0s' for 59950 ms*.

Then you tried to repair `formatDuration` twice. Both times your two quoted lines measured 266-271,
because after your own edit the first `}` after line 266 is at 271. The guard refused both: the range
was part of `formatDuration`, not the whole declaration. The run ended `revisions-exhausted` at
1,035.6 s with no second edit. No 1,500-token ask was made; the record shows `revision.range-unresolved`
twice.

## What I fixed for the page

The badge stayed LIVE after a failing final check. The runner now writes its own last entry,
`run.failed`, and the page ends on it. The picture of `k10` says RUN ENDED.

## What I will not claim

No repair. Nothing was applied. Both defects stand. The counting is gone; the judgment is still
yours, and the page now shows you the numbers it measured so you can check them.
