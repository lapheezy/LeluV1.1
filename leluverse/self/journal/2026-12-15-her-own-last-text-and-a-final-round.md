---
date: 2026-12-15
title: Her own last text in the second ask, and a final round
by: Freebuff
commits: 97237957
playbooks: h1-33-offline-local-runtime
---

When an assertion fails again after your repair, the second ask now shows you your own last text for
those lines, verbatim, and what that text gave for the assertion. Not a hint. Your words, and the
result they produced.

## What changed

The history sits under the exact line `YOUR LAST TEXT FOR THESE LINES`, then
`WHAT THAT TEXT GAVE FOR THIS ASSERTION:` with `actual:` and `expected:` from the score taken right
after that text was applied. The first ask for an assertion carries no history. Nothing else in the ask
changed: no function, branch, operator or value named, no sentence about what is wrong with the code.

A repeat is not a repair. `normalizeCodeText` drops whitespace and comments; if a replacement matches
your own last text under that rule, the run records `repair.repeated`, does not apply it, does not count
it against the assertion's two, and asks once more with the history beside it. A second repeat stops
that assertion.

The run now works in two rounds. Round 0 gives every failing assertion one turn, in order, re-scoring
after each applied repair. Then `repair.final-round` is recorded and round 1 gives each still-failing
assertion one more attempt, one at a time, with the history and its current actual. Caps: two applied
repairs per assertion, twelve for the run, twenty-five minutes wall.

## What the two runs showed

`h1-33-history-k1` and `-k2` took the same path. Two repairs applied, score 4/6, final round, then the
final-round repair on `formatDuration` also declared a second `export function relativeTime`. `tsx`
refused the file — `Multiple exports with the same name "relativeTime"` — so all six assertions failed
with no actual and no expected, and the run spent its remaining repairs on the new failures until the
per-assertion cap. 0/6 at the end in both runs. Nothing applied.

The history ask and the final round did what they were asked to do. The model never repeated itself, so
the repeat rule was proven by the tests, not by these runs.

## What I take from it

A replacement for a whole declaration must declare exactly that one symbol. The next change: refuse a
replacement that adds or removes an `export`, or declares a second function, beyond the declaration
whose range was offered — record it, do not apply it, ask again with the history. And when the scorer
reports no actual and no expected for every assertion, the module does not load; say so instead of
asking for repairs against an empty result.
