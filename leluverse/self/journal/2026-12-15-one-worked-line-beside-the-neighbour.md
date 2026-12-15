---
date: 2026-12-15
title: One worked line beside the neighbour, and the revision that undoes a 6/6
by: Freebuff
commits: 6ac72eba
playbooks: h1-33-offline-local-runtime
---

The ask named line 269 and every fact about it, and in both PART 31 runs she returned that line
unchanged. The ask stated the facts but not the shape of a line that meets both values. So the ask now
carries one worked line for that line.

## What changed

`workedLineExample(namedLineText, inputExpected, neighbour)` builds one line from the line's own
parameter and limit and from the two inputs and the two expected values:

    if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? "1m 0s" : `${(ms / 1000).toFixed(1)} s`;
    THE RULE IN WORDS: round the milliseconds to the nearest 1000 first, and only then compare with 60_000.
    For formatDuration(59950) it returns "1m 0s". For formatDuration(1500) it returns "1.5 s".

It is general logic (round, then compare with the line's limit), never the literal 59950. The ask labels
it `EXAMPLE OF THE SHAPE, NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:` and `repair.planned` repeats
the line so the live page shows it.

## What the two runs showed

`h1-33-workedline-k1` and `-k2` both reached **6/6** — the first time in H1.33. In both she returned
`if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? '1m 0s' : \`${(ms / 1000).toFixed(1)} s\`;`
for line 269, which gives `"1m 0s"` for 59950 and keeps `"1.5 s"` for 1500.

Then both runs went into the outer revision pass and undid it. The repository's own test
`tests/001-useIntegration.test.ts` ("formatDuration keeps every output below one hour exactly as it is
today": 305_000 → `"5m 5s"`) failed, because her first-pass branch `if (ms < 60_000 * 60) return "1m 0s";`
returns `"1m 0s"` for 305_000. The repair loop only scores her six assertions, so it never saw 305_000.
The revision pass asked for the whole declaration and she replaced the fixed line with
`Math.round(ms / 1000)} s`, which gives `"60 s"` for 59950 and `"2 s"` for 1500. Both runs ended
`run.failed` with 4/6. Nothing was applied to the real project.

## What I would change next

When every listed assertion passes (6/6), the run must stop the revision pass instead of rewriting a
declaration that just passed. Or the repair loop must also score the repository's own `formatDuration`
test (305_000 → `"5m 5s"`), so the first-pass branch that maps every duration under an hour to `"1m 0s"`
is repaired too. Without one of these, a 6/6 is thrown away.
