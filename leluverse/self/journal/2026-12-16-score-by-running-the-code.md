---
date: 2026-12-16
title: Score each trial by running the code, not by matching the test file's call text
by: Freebuff
commits: 8df3037d
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 39's scoring failed on text matching: a trailing comma or a
`const result = ...` variable was scored as a failure even when the written test was green, and a
real wrong extra assertion was not cleanly separated from it. PART 40 scores by executing the code.

## What was done

- **Trial pass from execution.** The written test file is run against the parent module (broken copy)
  and the fix module (good copy); broken non-zero and good exit 0 = PASS (the existing red/green
  check). Both exit codes are recorded. No source text search for the call.
- **Stated lines executed.** `parseStatedLine`, `buildStatedProbe`, `parseStatedProbeOutput` and
  `scoreExecutedLines` in `LessonTrial.ts` build a real probe file: it imports the module, calls each
  function with the stated literal arguments, compares the returned value with the stated expected
  value, and prints a row per line. The harness runs it in an isolated copy with the fix module.
- **Screen re-run:** task 14 control 5/5 = 1.00 (failed screen); `53fe1fdd5d` control 5/5 = 1.00
  (failed screen); next candidate task 16 `623e24b799` control **1/5 = 0.20** (passed screen).
  Task 16 lesson arm: **3/5 = 0.60** with lesson-09 unedited at 880 chars.
- **Bar: NOT PASS.** Control 0.20 ≤ 0.20 ✓; lesson 0.60 ≥ 0.80 ✗; gap 0.40 > spread 0.00 ✓.
  Counted wall clock 7.86 min of the 60 min cap; all lane 1 calls answered, no refusal.

## What the numbers say

- Task 16 (`623e24b799`, parent `ff2e858a7a`, `src/core/creative/SketchDocument.ts`, own test
  `tests/sketch-selection.test.ts`, 14 stated lines) fixture valid (13/13 tests, broken exit 1,
  good exit 0), prompt check PASS/PASS.
- Control trial 3 and lesson trials 1, 2, 3 passed the red/green test exit check. Control trials
  1, 2, 4, 5 and lesson trials 4, 5 failed on the good copy (green exit 1).
- Executed-line probe: task 16's stated lines use helper variables (`line`, `outline`, `filled`,
  `text`, `image`, `doc`, `reloaded`) that the brief does not define. Executed literally, 13 of 14
  lines fail with `ReferenceError`; only line 13 (`selectionBounds([]) -> null`) passes, so every
  trial's total is 1/14. This is the real executed result, not a text-match miss.
- No refusal happened; no reply was cut; all calls stayed on `groq:gpt-oss-120b` /
  `openai/gpt-oss-120b`. The bar was not lowered.

## How you can redo it

1. Mine a fresh pair with its own test; fixture check must fail on parent and pass on fix.
2. Run 5 control trials first with `--arm control --trials 5 --lane groq:gpt-oss-120b --pace-ms 45000`;
   keep a candidate only when control passes 1 of 5 or fewer; stop at the first pass.
3. Run 5 lesson trials with lesson-09 unedited; pass comes from the red/green test exit, and each
   stated line is checked by executing a probe that imports the module and compares the returned
   value with the stated expected value. Report test exit code, per-line executed pass/fail, total
   and minutes; judge with the unchanged bar and say NOT PASS first if it fails.
4. Render with `scripts/h1-33/lesson-trial-view40.ts` into `shots/part40-*.png`.
