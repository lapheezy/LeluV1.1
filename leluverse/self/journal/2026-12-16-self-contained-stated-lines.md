---
date: 2026-12-16
title: Make the stated lines self-contained, self-check them on both copies, then task 16 passes the bar
by: Freebuff
commits: 12085ed1
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 40 failed because the brief's stated lines were not self-contained:
they named helper variables from the fix test (`line`, `outline`, `filled`, `text`, `image`, `doc`,
`reloaded`), so executing them threw `ReferenceError` 13 times out of 14 and the line check measured
nothing. The only clean signal was the red/green test exit: control 1/5, lesson 3/5 = 0.60.

## What was done

- **Self-contained stated lines.** All 14 task 16 lines are rewritten by hand as literal calls with
  literal arguments and literal expected values in `scripts/h1-33/task16-stated-lines-41.json`;
  objects and documents are written whole in each line. No helper variables, no imports, no names
  from the fix test.
- **Brief top.** The contract brief now starts with the module path and the exported names each
  line calls exactly as they exist in the good copy: `src/core/creative/SketchDocument.ts`;
  `hitTestElement` (lines 1–11), `findElementAt` (lines 12, 14), `selectionBounds` (line 13).
  The harness takes `--lines-file` and validates every line parses and calls an exported name.
- **Self-check before any trial.** The harness runs the 14 lines against the GOOD copy and the
  BROKEN copy after the fixture check and before `lockLane()` or any model call. It prints all 14
  results for both copies, checks the module import with `STATED_PROBE_IMPORT=ok`, exits 3 before
  any trial if a good line fails/throws or the broken copy does not differ. `--self-check-only`
  stops after the check. Good copy: module loaded, **14/14** return the stated value. Broken copy:
  module loaded, 0/14 pass, **14/14 differ** (`TypeError: mod.<fn> is not a function`).
- **Task 16 re-run.** Fixture valid (13/13 tests, broken exit 1, good exit 0), prompt check
  PASS/PASS, lesson-09 unedited at 880 chars, lane locked to `groq:gpt-oss-120b` /
  `openai/gpt-oss-120b`. Control screen: **1/5 = 0.20** (scores 14,14,14,14,14; wall 3.66 min) ->
  passed screen. Lesson arm: **5/5 = 1.00** (scores 14,14,14,14,14; wall 4.44 min). Merged
  10-trial wall 8.29 min; 10 router calls all answered; no refusal; stopped null.
- **Bar: PASS.** Control 0.20 ≤ 0.20 ✓; lesson 1.00 ≥ 0.80 ✓; gap 0.80 > spread 0.00 ✓.
  All ten trials show L1–L14 pass, total 14/14. Trial pass comes from the red/green test exit:
  control trial 2 only passed; lesson trials 1–5 all passed.

## What went wrong and what is true

- The previous fault was in the brief lines, not the model. A line that uses a variable the brief
  never defines cannot be executed. Write the whole object or document in the line and run the
  self-check on both copies before spending a single model call.
- The executed stated lines run against the good copy, so once the lines are valid they show 14/14
  on every trial; that proves the brief lines, not the model's test-writing quality. The model
  result is the test exit red/green check. Report both separately; do not present the line count as
  a model score.
- Task 16's lesson arm passed 5/5 this time (control 1/5). The bar was not lowered; all settings
  (stated lines in brief, import names at top, single locked lane, control-first screen, unedited
  lesson-09, 60 min cap) held.

## How you can redo it

1. Rewrite any stated line that refers to a helper variable as a self-contained literal call; store
   it in a JSON lines file under `scripts/h1-33/` and pass `--lines-file`.
2. Run `scripts/h1-33/lesson-trial.ts ... --lines-file ... --self-check-only` first and read the
   GOOD/BROKEN 14 results; fix any throwing good line before any trial.
3. Run the 5-trial control screen (`--screen --arm control --trials 5 --lane groq:gpt-oss-120b`),
   keep only control ≤ 1 of 5, then 5 lesson trials (`--arm lesson --trials 5`, same lane);
   lesson-09 stays unedited.
4. Merge screen + lesson evidence, render with `scripts/h1-33/lesson-trial-view41.ts`, and report
   test exits, per-line executed results, totals, minutes, spread and bar; say PASS or NOT PASS.
