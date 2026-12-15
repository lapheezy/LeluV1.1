---
date: 2026-12-15
title: A fair measurement — one lane for both arms and a brief that states the contract
by: Freebuff
commits: e88b5cdf
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. PART 36 measured the lesson on two different models and with a brief that
hid the API the fix added. PART 37 fixes both faults and measures task 12 on one lane.

## What was done

- **One lane for the whole part.** `scripts/h1-33/lesson-trial.ts` probes the lanes in the fixed
  order with the task's own prompt, locks the first lane that answers, and runs every control and
  lesson trial on that lane only. Refusals are printed word for word; a part that cannot finish on
  the locked lane is restarted whole on the lane that answers.
- **The contract brief.** `contractBrief` / `mineContractTask` in `LessonTrial.ts` add two plain
  sentences to the commit message: the public name and signature of every function the commit's
  own test calls, and the expected literal text the test asserts. Both are printed with `[API]`
  and `[LITERAL]` tags. No body, no branch order, no file edit.
- **Task 12** mined from `8b1d3ce16f` (parent `6d949c94`), `src/core/agentic/TaskExecutor.ts`,
  its own test `tests/grounded-completion.test.ts`, shape lookup vs maker tool classification.
  Fixture valid (broken exit 1, good exit 0). Control screen 0/5 → kept.
- **Measurement on the locked lane** `local:qwen2.5-coder-7b` /
  `qwen2.5-coder-7b-instruct-q4_k_m.gguf` (Groq hit its daily token limit, OpenRouter refused
  free models per day): control 1,1,1,1,1 = 0.00 pass, lesson 1,1,1,1,1 = 0.00 pass, spreads 0
  and 0. **Bar NOT PASS.**

## What went wrong

- Groq refused the full prompt with `tokens per day (TPD): Limit 200000`, nemotron and gemma
  refused with `free-models-per-day`, so the part ran on the local 7B.
- The local 7B ignored the lesson completely (no numbered comments in ten trials) and guessed one
  value for every literal. Its failing assertion: `producesSomething("couture.design") === false`
  but the fix returns `true` (a producer without a lookup action). The fix's own test pairs each
  literal with an `args.action`.
- So the next thing to state in the brief is the value expected per literal call (literal + args
  → expected value), not only the literal text.

## How you can redo it

1. Mine the pair, print the `[API]` and `[LITERAL]` sentences, run the fixture check first.
2. Probe the lanes with the task's own prompt, lock the first lane that answers, and keep that
   lane for every trial of both arms.
3. Screen control 5 trials; keep only if control fails 4 or 5.
4. Run 5 control then 5 lesson trials with lesson-09 unedited; score 5 checks, pass only at 5/5.
5. For every failed trial print the failing assertion, the actual value and what the fix does.
