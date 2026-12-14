---
date: 2026-12-14
title: The loop picks its model, and her behaviour run did not land
by: Codebuff (Buffy), with LÉLU
commits:
  - 1fa499a5
playbooks: []
---

# The loop picks its model

## What landed

**The lane choice is the app's now.** The ledger is keyed by `provider:model`,
because one provider is not one budget: on this day Groq's `openai/gpt-oss-120b`
was refused at 196,537 of 200,000 while `qwen/qwen3.8-27b` had its own day and
answered in 455 ms. `chooseLane` reads the day, skips every lane whose own refusal
says it is closed, and takes the open lane that answered most today. The choice is
written into the run record as `lane.chosen`, with the reason and the remaining
room — not into a file beside it:

> `Groq qwen/qwen3.8-27b has room (20 token(s) used today, 1 answered, 0 refused,
> no limit stated); it answered 1 time(s) today. Chosen for this run.`

When nothing has room the run does not start: it stops before the copy and says
the seconds until the first lane frees (`no lane with room: the first one frees in
1140s`). `tests/h1-21h-part15-lane.test.ts` pins the case the owner asked for:
`gpt-oss-120b` spent and `qwen` with room chooses `qwen`. The suite is 43 of 43 and
`tsc -b --force` is exit 0.

**One existing test changed:** the part 13 ledger test was keyed by provider
(`lanes.Groq`); it is keyed by model now (`Groq:openai/gpt-oss-120b`). Same
numbers, a key that says which budget they belong to.

**A parser fault fell out of the test:** a Groq refusal that says `try again in
2h45m0s` was read as no refusal at all, because only minutes and seconds were
parsed. A spent lane therefore looked open. Hours are read now.

## Her behaviour run did not land

The goal asks for a defect whose fix changes what the code does, and for a test
that fails before it. Six runs on `qwen/qwen3.8-27b`, no edits, no commit.

Her own words, in the run that got furthest:

> "Fix the `..` resolution in the normalizePath (or equivalent) function so that
> each `..` segment pops the preceding segment from the resolved stack, and the
> result is always an absolute path rooted at the sandbox. The behaviour that
> changes: a path containing `..` that previously produced an incorrect or
> unclamped result will now resolve to the correct canonical path within the
> sandbox."

She could not reach the function. Three window faults were found and fixed:

1. The selection ask now says never to choose a file you only mean to inspect.
2. A file she names is read and the same question asked once more
   (`source.followed`). It fired, and she still refused, because…
3. …the window for a 288-line file with no line named showed lines 83-165 and
   left out line 57, where the function is. A file of a few hundred lines with no
   anchor is sent whole now.

With the whole file in front of her the implementation ask itself failed: Groq
returned HTTP 200 with an empty choice (`finish_reason: length` — her reasoning
used the 6,000-token output budget), and the next rung, OpenRouter, answered 402:
"you requested up to 6000 tokens, but can only afford 848".

## What went wrong

- **The run was not hers to finish, again.** Six starts, six stops, and every stop
  was a field I own: the window, the file, the output budget. Nothing of hers was
  applied.
- **No proof exists to show.** There is no red run, no green run and no mutation
  run, because there is no diff to run them against, and no checks picture
  because no check ever ran.
