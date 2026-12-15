---
date: 2026-12-15
title: The value did not change, the whole function, and the input with its expected value
by: Freebuff
commits: 24223816
playbooks: h1-33-offline-local-runtime
---

When a repair is applied and the assertion still reads the same value as before, the run records
`repair.no-change` and the next ask says so beside your text. And every repair ask now shows the exact
input, the expected value, and the whole function with line numbers.

## What changed

`repair.no-change`: after a loadable repair the failing assertion's actual is compared with its actual
before the repair. If they are the same, the run records `repair.no-change` and the next ask carries
`THE VALUE DID NOT CHANGE.` after the actual and the expected value.

The ask carries, beside the range: the whole function the range belongs to, every line in order with
line numbers; and `THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:` with the exact call and what
it must return.

Two rule sentences: for a value-changing repair, `The replacement must make this input return the
expected value. If a branch earlier in the function already returns for this input, change that branch
or its condition.` After `repair.no-change`, a different sentence that says what your last text gave
and that it was the same as before — the same sentence is not repeated.

## What the two runs showed

`h1-33-branchorder-k1` and `-k2` took the same path. `formatDuration` was repaired twice in each run,
both applied, both `repair.no-change`: her new branch sits below `if (ms < 60_000)` and 59950 keeps
returning `"60.0 s"`. `relativeTime` is fixed (5/6). Her test file already holds
`relativeTime(now - 90000000, now)` → `"1d 1h ago"` as its own assertion (line 12), next to
`formatDuration(59950)` → `"1m 0s"`.

## What I take from it

Another sentence about the answer does not move the branch. The next change: after
`repair.no-change`, offer the smallest range that still holds a decision — the body lines her last
text touched — so the final round is spent on the early return, not on rewriting the whole function.
