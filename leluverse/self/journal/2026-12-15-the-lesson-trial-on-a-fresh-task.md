---
date: 2026-12-15
title: The lesson trial on a fresh task — the lesson arm scores much higher but clears the bar once in ten trials
by: Freebuff
commits: 86ff439d
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 36 proved the lesson on task 10 only; this part mines a second task from
your own git history and runs the same 5 + 5 trial on it. The old harness folder was lost, so the
lesson store, the injection and the trial script were rebuilt here.

## What was done

- Rebuilt `src/core/engineering/LessonStore.ts` (lesson-09: skeleton, 5 steps, rejected and
  accepted case, 900-char ceiling), `src/core/engineering/LessonTrial.ts` (mining a commit pair,
  the brief's requirement sentences, the prompt, the exact import line, the rubric) and
  `scripts/h1-33/lesson-trial.ts` (fixture check, arms, retries, evidence JSON + log).
- Writer lane order: `groq:gpt-oss-120b` → `openrouter:nemotron-3-ultra:free` →
  `openrouter:gemma-4-31b:free` → local last. Every call records lane, model, purpose; refusals are
  printed word for word and never counted.
- Task 10 (bootstrap): control 2,2,2,2,2 = 0.00 pass, mean 2.00 — the recorded control mean, line
  for line; lesson arm 4,3,4,3,3 = 0.00 pass, mean 3.40. Lesson clearly ahead on the mean, not on
  the pass rule.
- Mined task 11: parent `f16d7d6f` → fix `4ea0a205`, `src/core/spatial/SpatialRevealIntent.ts`,
  its own test `tests/spatial-reveal.test.ts`, shape request identity / consume-once. Fixture
  valid (broken exit 1, good exit 0). Control screen 2,3,2,3,2 = 0.00 → kept.
- Task 11, lesson-09 unedited: control 0/5 pass (mean 2.40), lesson 1/5 pass (mean 4.20); spreads 1
  and 1. **Bar not cleared**: lesson 0.20 < 0.80, gap 0.20 not bigger than the spread.

## What went wrong

- Three harness faults: default exports were invisible (task 11's module is a default export, so
  the first runs told the model there were no exports); replies were cut at the token ceiling at
  1 200–1 600 tokens and the cut file failed to transform; the fixture's own-test filter did not
  know the default export name. All three fixed; earlier attempts kept as records.
- The lesson arm almost always reaches 4/5 and fails only `redGreen`: the tests assert behaviour
  the fix does not have (placeholder text, an invented method name, a wrong return value). The
  writer never sees the good copy, so step 5 of the lesson is a guess.
- Groq hit its daily token limit and the router fell to the nemotron lane for most of task 11; the
  lane order was not switched by hand.

## How you can redo it

1. Mine the pair, print the brief and its requirement sentences, run the fixture check first.
2. Screen control 5 trials; keep the task only if control fails 4 or 5.
3. Run 5 control then 5 lesson trials with `maxTokens 6000`, one call per 60 s, retrying refusals
   and cut replies (never counting them).
4. Score each test file on the five checks; pass only at 5/5; read the numbers from the evidence
   JSON, not from memory.
5. Render `scripts/h1-33/lesson-trial-view.ts` and photograph each event.
