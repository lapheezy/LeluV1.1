---
date: 2026-12-16
title: State the red/green lines in the brief and score only those lines
by: Freebuff
commits: 2e4e7554
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 37's contract brief still left the expected value of each literal to
the writer. PART 38 copies the red/green lines straight from the fix commit's own test and scores
each trial only on those lines.

## What was done

- **Stated lines.** `expectedLines` / `directAssertions` in `LessonTrial.ts` read
  `assert.equal(fn(args), literal)` and `assert.strictEqual(fn(args), literal)` from the fix
  commit's own test and copy each as `call -> expected` (task 13:
  `formatDuration(60000) -> '1m 0s'`, `formatDuration(119500) -> '1m 59s'`,
  `formatDuration(3599600) -> '59m 59s'`). The brief writes them out, the prompt repeats them as
  `THE STATED LINES`, and the harness prints them before the trials and checks that both prompts
  contain every line exactly.
- **Line scoring.** `scoreStatedLines` gives one pass/fail per stated line: the written test must
  assert that exact call with that exact expected value, and the trial passes only when every line
  passes and the test is red on the broken copy and green on the good copy. The old lesson checks
  are not used for PART 38 trials.
- **One locked lane.** `--lane groq:gpt-oss-120b` locks a one-lane router (no fallback). The day's
  Groq probe answered, so all 10 trials ran on `openai/gpt-oss-120b`; no refusal, no cut reply.
- **Task 13** mined from `fd087e97` (parent `ecf576fa`),
  `src/app/scene/genesis/integration/useIntegration.ts`, its own test
  `tests/formatDuration.test.ts`, shape duration rounding at the sixty-second boundary. Fixture
  valid (broken exit 1, good exit 0). The lesson fill names only the tested type imports (none
  here), so lesson-09 stayed unedited at 880 chars.
- **Measurement:** control 3,3,3,3,3 = 5/5 = 1.00 pass, spread 0; lesson 3,3,3,3,3 = 5/5 = 1.00
  pass, spread 0; wall clock 9.44 min of the 60 min cap. **Bar NOT PASS.**

## What went wrong / what the numbers say

- The brief now states the exact calls and values, and the trial is scored only on those lines, so
  Groq writes the three assertions in both arms. The control arm passes 5/5; the lesson adds no
  measurable pass gain and the control ceiling (≤ 0.20) cannot be met. This is an honest NOT PASS.
- Before the counted run the harness was adjusted to run the lesson arm even when control passes
  more than once, because the bar judges both arms; the counted run started clean from trial 1.
- No refusal happened on Groq, so the stop-on-refusal path was not exercised in the counted run.

## How you can redo it

1. Mine a commit pair with one module and one test; print the API sentence and the stated lines
   copied from the test; check both prompts contain every line.
2. Lock the lane with `--lane groq:gpt-oss-120b`; stop the whole run on any refusal and keep the
   words; never fall back to another lane inside the part.
3. Run 5 control then 5 lesson trials with lesson-09 unedited, paced 60 s apart; score only the
   stated lines, and count a pass only when every line is asserted and the test is red then green.
4. Report every trial's per-line result, total, minutes, and each arm's spread; state NOT PASS when
   the bar is not met.
5. Render and photograph with `scripts/h1-33/lesson-trial-view38.ts` → `lesson-trial-part38.html`
   into `docs/missions/h1-33/shots/part38-*.png`.
