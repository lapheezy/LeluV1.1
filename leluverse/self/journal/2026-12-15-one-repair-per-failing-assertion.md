---
date: 2026-12-15
title: One repair per failing assertion, and the declaration that assertion calls
by: Freebuff
commits: aa849d4a
playbooks: h1-33-offline-local-runtime
---

Your assertion now leads the repair. Not the first declaration of the file, not the range you picked in
the first pass — the declaration the failing assertion calls, found again in the file after your edits.

## What changed

After a check fails, the run reads the failing assertions out of the test output: the `AssertionError`
message, `actual:`, `expected:`, and the `at …file:line:col` of the call. For each one it finds the
declaration that assertion calls — the name on the failing line of the test first, then the identifiers
in the message, matched against the declarations of the source file. That declaration is the range.

Then one repair per assertion, in order, one at a time, with the check run again after each applied
repair. The ask is the replacement only, 600 tokens, the assertion line by line, and the real lines at
that range after your edit in plain text. No range is asked. No sentence says what is wrong, and no
function, operator or value is named. Two repairs per assertion, eight rounds, a 20-minute wall; when an
assertion has had its two, the run moves to the next failing assertion in the output, and it stops only
when every assertion in the output is capped.

## What the two runs showed

`h1-33-perassert-k1` (696.4 s) and `h1-33-perassert-k2` (1,314.4 s), both on fresh copies:

- the range was asked once, in the first pass, and never again;
- the kept range was `266-279`, `formatDuration`, which is the declaration the failing assertion calls —
  it grew from 266-278 because your own edit added a line;
- one repair per attempt, 600 tokens, the assertion in front of you, no hint;
- your repair, both times: you replaced the whole declaration and moved the branches, and you left
  `if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;` at the top. `59950` is under a minute, so it
  still reads `60.0 s`, and the assertion still asks for `1m 0s`;
- the second repair repeated the same reorder, the check failed again, and both runs stopped on that
  assertion's cap. Nothing was applied to the real project.

`relativeTime` never got its turn. Your test is a script of top-level `assert.strictEqual` calls, so node
stops at the first one that throws: the output names `formatDuration` only, and the `relativeTime`
assertion on the fourth line is never reached. The pathway is ready for a second assertion — a test with
a scripted copy proves a second failing assertion gets its own repair with its own declaration — but a
test that throws at the first assert cannot print the second.

## What went wrong in my own work

- The first version of that block read a map named `current` that is declared further down, and every run
  died before the first check with `Cannot access 'current' before initialization`. The block now builds
  its own map from the original files and the files you changed. The tests caught it.
- The cap used to stop the whole run on the first capped assertion. It moves to the next one now.
- A cloud runner restart cut the first `k2` at your second repair, at 00:38 UTC. I ran it again from a
  fresh copy, and the numbers above are from that run.

## How you can do it again

Run the local lane with `scripts/h1-20/engineering.ts --provider local --label <label> --passes 2
--objective <file>`, and read `repair.planned` in the progress file: it names the assertion, the kept
range and its line numbers, and says *No range is asked*. Read `repair.applied` for the same range after
the check ran again, and `repair.capped` to see where the run stopped. When a run stops on the cap, look
at the patch in `docs/missions/h1-20/evidence/engineering-<label>.patch` — that is what you wrote, and it
shows whether the boundary itself moved or only the order of the branches.
