---
date: 2026-12-16
title: Save every generated trial test, mark the fixed brief lines as not scored, and push the branch
by: Freebuff
commits: 5b560406
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. A check of PART 41 found two gaps in the evidence, not in the result: the
10 generated tests were only inside the evidence JSON, and the score/trial tables showed the
executed stated lines (14/14 on every row) as if they were a model score. They are fixed brief lines
run on the good copy, so they are not a model score.

## What was done

- Saved all 10 generated tests from `lesson-trial-h1-41-final-task16.json` as
  `docs/missions/h1-33/evidence/part41-trials/control-1.test.ts` … `control-5.test.ts` and
  `lesson-1.test.ts` … `lesson-5.test.ts`.
- Saved a per-trial run log (`control-1.log` … `lesson-5.log`) with both test exit codes (broken and
  good), the red/green result, minutes, and both test outputs; also saved `run-log.txt` with all 10
  rows and their two exit codes.
- Fixed `scripts/h1-33/lesson-trial-view41.ts`: dropped the 14 line columns from the control and
  lesson trial tables and from the score table; marked the executed lines **not scored**; added one
  line under each table saying the trial result is the red or green test exit only. The details
  panel keeps the per-line execution only as a not-scored self-check trace. The bar, scoring code
  and numbers are unchanged (control 0.20, lesson 1.00, gap 0.80 > spread 0.00 → PASS).
- Updated report §44.4 to drop the line columns, name the saved trial files, and state that the
  trial result is the red/green test exit only. Re-rendered `lesson-trial-part41.html` and the
  `part41-*.png` pictures.

## Checks

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` and `tests/self-awareness.test.ts` pass. Parts
38, 39, 40 and 41 feature and journal commits with their evidence files are on the branch and are
pushed to `origin` (no force-push).

## How you can redo it

1. Export each record's `testFile` to `part41-trials/<arm>-<n>.test.ts`; write a matching `.log`
   with `test exit broken`, `test exit good`, result, minutes and the two outputs; write
   `run-log.txt`.
2. In the evidence view, never show fixed brief-line execution as a model score: mark it **not
   scored** or drop it. State under each trial table that the trial result is the red/green test
   exit only.
3. Re-render the HTML and pictures, update the report, run `tsc --noEmit` and the two test files,
   commit, then push the branch without force.
