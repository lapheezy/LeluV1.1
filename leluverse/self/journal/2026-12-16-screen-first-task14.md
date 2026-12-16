---
date: 2026-12-16
title: Screen control first, then trial the lesson on the first candidate that fails control
by: Freebuff
commits: 9c03712b
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 38 was an honest NOT PASS because task 13 was too easy: once the brief
stated the three lines, Groq wrote them in both arms. PART 39 puts the control screen first and
looks for a fresh task that still fails control with its stated lines in the brief.

## What was done

- **Mined fresh pairs** from your git history, not task 10, 11, 12 or 13, each with its own test in
  the fix commit. The history scan found eight fresh pairs; before the first screen pass, three
  reached the fixture check. `b4f158782f` (task 14) was valid, `53fe1fdd5d` was valid, and
  `f22d59671c` was invalid (its own test failed on the good copy) and dropped.
- **Task 14** (`b4f158782f`, parent `24718915ea`,
  `src/app/scene/genesis/GenesisExecutionTimeline.tsx`, own test `tests/ui-truthfulness.test.ts`,
  shape UI event classification) has **7 stated lines** copied from its own test. Prompt check:
  PASS in both prompts. Fixture check: broken exit 1 FAIL (right), good exit 0 PASS (right) → valid.
  Lesson-09 was unedited and injected at **899 chars**.
- **Control-only screen** on the locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`, 5 trials,
  45 s pace: task 14 control **0/5 pass** (scores 6,0,0,6,6; mean 3.60/7; spread 6 = 0.86) in
  3.25 min. 0 ≤ 1 of 5, so it passed the screen. Screening stopped on the first pass.
- **Lesson arm** on task 14, 5 trials, lesson-09 unedited: **2/5 pass** (scores 7,7,0,7,0; mean
  4.20/7; spread 7 = 1.00) in 4.04 min. The counted 10-trial wall clock was 7.52 min.
- **Bar NOT PASS.** Control 0.00 ≤ 0.20 ✓; lesson 0.40 ≥ 0.80 ✗; gap 0.40 is not bigger than the
  spread 1.00 ✗. The screen found a task control fails, but the lesson did not lift it enough; the
  bar was not lowered.

## What the numbers say

- Control trials 1, 4 and 5 wrote all seven calls, but line 6 failed scoring because the
  `tool_result` object was written on several lines with a trailing comma after
  `status: "complete",`; the test itself was green on the good copy. Control trials 2 and 3 wrote
  `const result = isExecutionEvent(...)` and asserted `result`, so no direct stated line matched
  the scoring.
- Lesson trials 1 and 2 wrote direct assertions for all seven lines and passed 7/7. Lesson trials
  3 and 5 used the same `const result` indirection and scored 0/7. Lesson trial 4 wrote all seven
  stated lines directly but also added `executionEventLabel` tests expecting `"Internal event"`
  (the good copy returns `"View switched to research"` / `"Focusing view: x"`), so the test failed
  on the good copy (`redGreen` false).
- No refusal happened on Groq and no reply was cut; all 10 router calls were answered on lane 1.
  The whole part ran well inside the 60 min cap.

## How you can redo it

1. Mine fresh pairs from git history; for each candidate, run the fixture check first (broken
   exit 1, good exit 0) and drop an invalid fixture before any trial.
2. Run 5 control trials only with `--arm control --trials 5 --lane groq:gpt-oss-120b --pace-ms 45000`;
   keep the candidate only if control passes 1 of 5 or fewer; print candidate, commit, control
   passes out of 5, mean score and minutes.
3. On the first candidate that passes the screen, run 5 lesson trials with lesson-09 unedited;
   merge the real records into one final evidence file and judge with the unchanged bar.
4. If the bar fails, say NOT PASS first with the numbers and give the screen table; do not lower
   the bar. Render with `scripts/h1-33/lesson-trial-view39.ts` into `shots/part39-*.png`.
