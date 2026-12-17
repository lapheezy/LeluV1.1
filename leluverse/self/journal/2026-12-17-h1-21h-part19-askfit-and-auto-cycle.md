---
date: 2026-12-17
title: "H1.21H Part 19 — ask fit, lane probes, and the zero-press auto cycle"
by: Buffy
commits:
  - 4bd4054b
  - 0b81c3fb
  - b0974575
  - c570dddd
  - cd7eefca
playbooks:
---

Part 19 probes the three lanes once, fits the asks to 3000 tokens, and runs the real app to try to prove the zero-press auto-started cycle.

- `4bd4054b`: `refreshExpiredLimits` drops `usedTokens`/`limitTokens` once `limitedUntil` has passed, so a fresh Groq day is not asked for 795 tokens. Selection, implementation and revision prompts state the exact JSON shape, ask for one short edit, and ask for at most 3000 tokens. `tests/h1-21h-part19-askfit.test.ts` proves the reset handling.
- `0b81c3fb`: `chooseLane` prefers the lane that has answered today; every retry stays at 3000 tokens.
- `b0974575`, `c570dddd`: the implementation prompt shrinks (module notes, persistence notes and file windows capped; the objective says "Say in your plan" instead of "State", which had ranked state.ts files first).
- `cd7eefca` (her commit, cycle 1): `scripts/env-files-check.ts` now exits with code 1 when a required `.env` file is missing instead of logging and continuing. Cycle run `internal-mxrsa2o1-vtebfs` reached awaiting-approval with syntax 0, test passed 651ms, typecheck 0; approved once in the page. The apply route then started the next cycle by itself at `2026-12-17T16:40:13.485Z` with the task field empty and no button pressed.

The probes: qwen answered 200 in 647ms; gpt-oss answered 200 in 205ms; OpenRouter free returned 429 daily limit. The quick ask-fit trial returned a parsed one-edit JSON in 563ms with 9 reasoning tokens.

The auto-started run failed: it chose `plugins/integration/state.ts`, added an extra `}`, then gpt-oss hit its daily token limit during revision (198592/200000, 429 TPD). Later runs on qwen at 3000 tokens answered but returned no edits (defect outside the shown window), empty choices, or failed checks. So the zero-press auto-started run reaching approval is still not proven, and no picture of that state exists. `tsc` passed; focused tests 35/35; the full suite was not rerun inside the deadline (last full run Part 18: 4263/4216/14). Evidence in `docs/missions/h1-21h/README.md` Part 19 and `part19-logs/`.
