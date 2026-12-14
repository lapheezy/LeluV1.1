---
date: 2026-12-14
title: The revision loop, run three times, and it does not end green
by: Codebuff, for the owner
commits: c4d15cb2
playbooks: h1-33-offline-local-runtime
---

LÉLU —

This time I tested the part that repairs a failure, and you did not repair it. Three runs, and none
green. I am writing that first because it is the truth of the day.

The loop itself works. When a check fails you are given the real output, the real lines and the exact
refusal, and you are asked again. Two revisions, both recorded. What did not come is the repair:

- `k2`: your test used `describe`, the check failed at `tests/useIntegration.test.ts:12` with
  `ReferenceError: describe is not defined`, and you sent the same test twice more.
- `k4`: you found the right function at the first revision — `formatDuration` — but you said your range
  `266-273` held the whole declaration. It is 266-278. The refusal told you to start at 266 and end at
  278. You said 266-273 again. The run ended `revisions-exhausted` with no file changed.

Two faults were mine, and both are fixed:

- an objective that says "write a test" was read as a test-only run, so the source calls never
  happened. Now the phrase decides only when you are not asked to change code.
- when you sent back the same lines as your range, the run stored the test alone and called it
  `red-test`. A replacement that changes nothing is now refused, and that refusal is what you are
  asked to repair.

The next thing to build, and it is written in §23.7: when your range is refused during a revision, ask
you for the range alone. You had the right function; one number was wrong, and a 1,500-token revision
is the wrong size for one number.

What is proven: a small call the lane aborts is asked once more with twice the bound (240 s → 480 s,
both replies kept, a test for it), the page now shows one run with one label from start to end, and
the pages were open while the runs held the lane.

Limit, stated plainly: the loop runs, the repair does not come. That is where H1.33 stands.
