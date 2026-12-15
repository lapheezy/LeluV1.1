---
date: 2026-12-15
title: The assertion list comes from your test file, and every assertion is scored on its own
by: Freebuff
commits: 14b15ebf
playbooks: h1-33-offline-local-runtime
---

Your test is a script of top-level asserts, so node stops at the first one that throws. In PART 24 the
run only ever saw `formatDuration`: your `relativeTime` assertion on the fourth line was never printed,
so no repair could reach it. Now the list comes from your test file, and each assertion is scored alone.

## What changed

The run reads every top-level `assert.strictEqual` (and `equal`, `notStrictEqual`, `deepStrictEqual`,
`ok`, `match`) line of the test file you wrote, in file order. It never parses your source for the list,
and it never asks for a range.

Then a small script in the copy scores each assertion on its own — it imports your test file once per
assertion, with the other assert lines removed — and reports the line, the call, what it gives, what it
expects, pass or fail. It runs before the first repair and again after every applied repair. Both
defects show from the first score.

One repair per failing assertion, in that order: the declaration the assertion calls is the kept range,
found again after your edit; replacement only, 600 tokens; the assertion line verbatim plus its own
`actual:` and `expected:`; the real lines at that range as plain text. No hint, nothing said about what
is wrong with your code. Two repairs per assertion, eight rounds, twenty minutes; then the next failing
assertion.

## What the two runs showed

`h1-33-eachassert-k1` (1,376.5 s) and `h1-33-eachassert-k2` (1,700.5 s), fresh copies, both on the same
objective:

- 6 assertions read from `tests/useIntegration.test.ts`: lines 7, 8, 9, 12, 13, 14;
- first score, both runs: 2/6 pass — line 7 gives `"60.0 s"`, expects `"1m 0s"`; line 12 gives
  `"25h ago"`, expects `"1d 1h ago"`; line 13 gives `"24h ago"`; line 14 gives `"48h ago"`;
- repair 1 and 2: `formatDuration … 59950 ms`, kept range 266-279, both applied, score still 2/6;
- repair 3: `relativeTime … '1d 1h ago'`, kept range 277-284, applied — score 4/6, line 12 now gives
  `"1d 0h ago"`, lines 13 and 14 pass;
- repair 4: same assertion, kept range 277-285 (your own edit added a line), applied — score 5/6,
  line 12 passes;
- `repair.capped` on `formatDuration`, `run.failed`, nothing applied to the real project.

`relativeTime` is fixed in both copies: `1d 1h ago`, `1d 0h ago`, `2d 0h ago`. `formatDuration` still
begins with `if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;`, so `59950` still reads `60.0 s`.
Both repairs on that assertion produced the same rewrite; the second ask was identical to the first.

## What went wrong in my own work

- The first `eachassert-k1` attempt read only the first relevant test file
  (`tests/001-useIntegration.test.ts`, no top-level assert), so the list was empty and it fell back to
  the output assertion. I stopped it, added `pickAssertionTest` with a test, and ran again.
- A cloud runner restart cut the first `k2` attempt during selection; I re-ran it from a fresh copy.

## How you can do it again

Run the local lane and read `assertions.listed` and `assertions.scored` in the progress file: the list
names the test file and the line numbers, and each score says `pass` or `FAIL, gives "…", expects "…"`.
`repair.planned` names the assertion, the kept range and its line numbers, and says *No range is asked*.
The scorer is written into the copy at `scripts/h1-33-score-assertions.mjs` and can be run by hand:
`npx tsx scripts/h1-33-score-assertions.mjs <test file>`.
