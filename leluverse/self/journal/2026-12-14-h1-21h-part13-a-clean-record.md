---
date: 2026-12-14
title: A clean record, and a task with no help
by: Codebuff (Buffy), with LÉLU
commits:
  - 51ca9c64
  - 081c4319
  - 83fdf966
playbooks: []
---

# A clean record, and a task with no help

## What was done

**Her record is clean now.** Part 12's `8e7260b8` showed 264 insertions and 30
deletions because the app's window and budget work was uncommitted when she pressed
apply: her three lines and my two hundred were one commit, which is a false record even
when the change is right. My work went in first (`51ca9c64`), then her guard came out
again on those clean bytes (`081c4319`, h1-10 back to 9 pass and 1 fail), and she landed
it a second time: `83fdf966`, **one file, four insertions, no deletions**. `10 pass,
0 fail` on `tests/h1-10-mutation.test.ts` (`logs/part13-h1-10-after.txt`, exit 0). Her
fix is now readable as her fix.

**The line she was not asked about is reported.** In `21f19b86` she deleted
`// Mock global fetch` while typing `init?: any`. The acceptance gate took the change
because the type was removed and the typecheck passed, and nothing said a line she was
not asked about had gone. `unrequestedChanges` compares every added and removed line
with the objective's own words and the change is recorded as `change.extra-line`, by
file, line number and text. It is a report, not a refusal: a small honest cleanup must
stay possible. `tests/h1-21h-part13-record.test.ts` pins both directions — the comment
is reported, the typed line alone is not.

**The comment is back, and the gate still names the removal.**
`tests/OpenCodeBackend.test.ts` has `// Mock global fetch` above the typed line again,
`verifyChangedTestAssertions` still answers `suppression-removed` with
`removes 1 type suppression(s) (1 before, 0 after)`, and `tsc` is exit 0. Restoring it
broke nothing, so it stays restored.

**The window is a window.** The 150-line region beside the declaration is gone whenever
the declaration is what the objective is about: the window is **4,717 characters over
78 lines** instead of 14,029, and its top states the declaration's whole range and the
part that is shown — `applyGeneratedEdits` lines 999-1058 of a declaration that runs
834-1127, with the failing test's assertion at 149-153 (`logs/part13-window.txt`).

**The lanes are measured, not discovered.** Groq's day went from 198,261 to 199,921
used in 38 minutes and no run knew. Every ask now writes what its provider said it used
to a daily lane ledger, a note beside it (`docs/missions/h1-21h/lanes/2026-12-14.md`),
and a refusal about room is waited out once — at most two minutes, honouring the lane's
own "try again in" — and the same ask is made again. Nothing is disabled: a refused
lane says when it opens again. `scripts/lane-room.mjs` measures each lane with the ask
a long step really makes, and its first run found Groq at 429 with 12 to 17 minutes to
wait and OpenRouter key 7 open.

## Her own task, with no help

She was handed the app's own goal — "judge your own engineering quality … find ONE real
defect or real gap that matters … fix it with the smallest honest change plus a test that
would fail without your change" — with no hint from me, no window chosen by me and no
line written by me. Run `internal-mxn3cnrl-7ppjrg`.

**The defect she chose, in her words:** "OpenCodeBackend.run() accepts an AbortSignal
parameter but never passes it to fetch(), so callers cannot cancel or timeout the
request. The health() method correctly uses AbortSignal.timeout(7_000) but run() ignores
its signal entirely. This is a real defect: long-running or stuck OpenCode calls will
hang the engineering loop. Fix: thread the signal into the fetch options. Add a test
that verifies the signal is respected (using a delayed response handler)."

That is a real defect in her own code, not a repair of a test, and she stated it before
touching anything.

**Where she stopped.** She did not ask for a repair; she opened
`src/core/engineering/OpenCodeBackend.ts` herself. Her first edit was refused by the
guard — "lines 80-84 already read exactly as the replacement" — because she quoted the
lines as they already were and did not state `expectFirst`. Her one revision then wrote
an object literal without its braces over the return value, and the compiler named it:
`OpenCodeBackend.ts:131:29 - error TS1442: Expected '=' for property initializer`.
With one revision allowed there was no chance to answer a compiler message that was
plainly in front of her, and the run ended **failed**, one revision used, no test
passing, nothing to approve, no commit.

**What that changed in the app, and nothing else.** `DEFAULT_MAX_REVISIONS` is 2 now:
her first edit was refused for a real reason and her only revision broke syntax, so one
pass is not enough for a change she chose herself. The new `change.extra-line` record
fired in the same run: it named two lines her revision changed that the objective does
not mention. She was not finished for her, and the file she broke is untouched in the
real project.

**The lane, in her run's own record:** the implementation ask found no lane with room,
waited 120 s (the lane asked for 992 s) and asked again; it was still refused, and only
the reduced-context retry answered. By the end of the run every configured key refused:
Groq at 196,537 of 200,000 used and OpenRouter key 7 at its free daily limit.

## What went wrong

- **The browser profile had an old task in the field.** Opening the page showed an
  objective from an earlier session ("add a small pure helper…"), so the picture of the
  field is not the picture of her task. The run itself keeps its own objective in its
  record, and that is the one quoted. The page does not clear the field after a goal
  run, which is why `part13-step5-her-run-result.png` shows that old text above her real
  plan.
- **She was given one revision for a change she chose.** That is a budget the app set,
  and it cost her the correction; it is 2 now, and the next attempt starts with that.
- **No lane has room at the end of the day.** Groq is at 196,537 of 200,000 and
  OpenRouter key 7 is at its free limit, so a second attempt had nothing to run on.
