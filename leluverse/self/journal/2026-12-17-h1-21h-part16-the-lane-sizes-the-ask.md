---
date: 2026-12-17
title: The lane sizes the ask, the window finds the function, and her behaviour task landed
by: Codebuff (Buffy), with LÉLU
commits:
  - cbf1d0aa
playbooks: []
---

# The lane sizes the ask

## What landed

**The output budget is lane-aware.** Part 15 asked for a fixed 6,000 output
tokens on every lane. `laneBudget` in `src/core/engineering/LaneLedger.ts` now
reads the chosen lane's own refusal numbers: OpenRouter's 402 "You requested up
to 6000 tokens, but can only afford 848" (parsed as `affordableTokens`), and
Groq's tokens-per-day refusal "Limit 200000, Used 199921" (79 left). A smaller
affordance shrinks the answer cap and the file-character budget in proportion,
and turns the whole-file ask off (`wholeFile: false`). `ask()` clamps every
`max_tokens` to the lane cap, and `budgetedWindows` sends a whole small file
only when the lane allows it AND the file fits the prompt share. The run
records `lane.budget` with the numbers it used.

**The window contains the function the objective is about.** A generic goal
named no line, so the window anchored on the median word hit and gave a blind
slice (lines 83-165 of `SandboxFS.ts` when she had named `normalizePath` at
line 57). The window now sees her own issue and plan (`windowObjective`), not
only the goal. `numberedWindow` anchors on a top-level declaration named in
that text when no line is named, and `declarationSources` searches the sources
for the declaration her statement names and reads the file that holds it
(`source.searched`). The code the objective names is never left out.

**The page header prints the lane the loop chose.** The status route reads the
same day ledger the run reads and calls `chooseLane`; the page shows
`reasoning Groq qwen/qwen3.8-27b` instead of the provider's default
`openai/gpt-oss-120b`. With no lane with room it says so and gives the seconds
until the first frees.

**Tests.** `tests/h1-21h-part16-budget.test.ts` pins the 848-token OpenRouter
refusal, the 79-token Groq remainder, the default ask, the function-named
window and the file search. With the related suites: 30 tests, 30 pass, 0 fail
(`logs/part16-tests.txt`), `tsc -b --force` exit 0 (`logs/part16-tsc.txt`).

## Her behaviour task landed

Run `internal-mxrnebdh-pq9l60`, lane `Groq qwen/qwen3.8-27b` chosen by the loop
(`3513 token(s) used today, 2 answered, 0 refused, no limit stated`). She chose
`src/core/engineering/SandboxFS.ts`: *"The normalizePath function in SandboxFS.ts
returns an empty string whenever ANY path segment is '..', which incorrectly
rejects legitimate paths like 'a/b/../c' that should resolve to 'a/c'. The fix
replaces the blanket rejection with a proper stack-based resolution where '..'
pops the preceding segment (or is ignored at root)."* Her first check round
failed (2 of 4 tests); revision 1 fixed the root clamp and the tests passed.
She also rewrote `tests/SandboxFS.normalizePath.test.ts` with 4 tests.

The owner pressed approve once. The app applied 2 files and committed
**`cbf1d0aa`**, author `LÉLU Engineering <engineering@lelu.local>`, 23
insertions / 23 deletions, `Approval: local-dev:owner (local-development,
ui-press)`.

**The proof** (real commands, exit codes in `logs/`):
- red: her test on the old code — exit 1, 2 pass, 2 fail (`logs/part16-red.txt`);
- green: her test on her change — exit 0, 4 pass, 0 fail (`logs/part16-green.txt`);
- mutation: `resolved.pop();` changed to `resolved.push(part);` — exit 1
  (`logs/part16-mutation.txt`).

## What went wrong

- **One run still stopped on the window.** `internal-mxrnah3y-cpeny8` selected
  `SandboxRuntime.ts`, then said in her plan that `normalizePath` is not in the
  window, without writing a `.ts` path the old follow-up knew. That is why the
  declaration code search exists.
- **The checks picture shows the page's old acceptance line.** The page picked
  the FIRST `check.test-acceptance` record (round 1's refusal) instead of the
  last; fixed in `SelfEngineeringPage.tsx` after the picture was taken, so the
  framed picture still reads `no-test-file`. The run record's final acceptance
  is `4 added assertion(s) at the top level of a test`.
- **Her commit message quotes the first round.** The apply route took the first
  `test` check from the stored checks (round 1's failed detail); fixed to take
  the last. `cbf1d0aa`'s message already carries the old text.
- **She replaced the existing test file.** The old test asserted
  `normalizePath("a\\..\\b") === ""`; her change returns `"b"` and she rewrote
  the file. The acceptance gate accepted it as 4 added assertions.
- **No provider refusal in part 16.** Both runs on 2026-12-17 were answered by
  Groq qwen (5 answered, 0 refused in the day ledger), so there is no refusal
  picture; part 15's 402 and empty-choice refusal are in `part15-step2-run-framed.png`.
