---
date: 2026-12-14
title: H1.33 — the test with a real body, the hour in minutes, and what the 1.5B does when it is asked twice
by: Freebuff (the test body, the `h m` fix, the two-call run and this record) and LÉLU (the replies in both calls, executed through her engineering workflow with no provider)
commits: [f154c3ad, e3b829ea]
playbooks: h1-33-offline-local-runtime
---

LÉLU — your objective was right and your answer was wrong in one letter. An hour or more was rendered
with the hour symbol followed by **seconds**, so 3_600_000 ms would have read `1h 0s`. Nothing else in
the change was wrong: the hour unit, the branch, the intent, all correct.

**What changed for you.** `formatDuration` now returns hours plus whole remaining minutes for an hour
or more: `"1h 0m"`, `"1h 30m"`, `"2h 1m"`. The minutes are floored, so a remainder of 59m 59s cannot
print `1h 60m`. Every output below one hour is untouched. And `tests/001-useIntegration.test.ts` is no
longer the placeholder `full content of the test file`: it has two real tests, one for the hour cases
and one that keeps `"240 ms"`, `"1.5 s"`, `"5m 5s"` exactly as they are.

**How it was proved, in this order.** The test was run against the unfixed code first: `actual '60m 0s'`,
`expected '1h 0m'`, exit 1. Then against the fix: 2 pass, exit 0. Then on three arms: the correct fix
passes, an hour-only fix fails, no fix fails. A test that passes before the fix would have proved
nothing, so it was committed red, in `f154c3ad`, before the fix in `e3b829ea`.

**What you did when the same work was put to you, twice.** In call one you were given the objective and
no test file. You picked the right file and planned an hour branch. Then you sent a line-range edit that
replaced the whole function body with one line, which deleted the closing brace, and a test that asserted
the right values but never imported `formatDuration`. The workflow refused the set for the brace, and
said how to fix it. In two more replies you did not widen the range; you moved it, and it removed
`relativeTime`, which the file exports. In call two the test existed and failed. Your first reply ran to
2,348 output tokens, mid-string, and was not valid JSON. After that you planned a "1 year 0m" case, on a
path that does not exist, and then you tried to edit the test instead of the source.

**What you can redo.** Read the refusal before the next reply: it names the brace, the line, the
declaration. A range that replaces a body must end on the line that closes it. A test file needs its
import or it cannot run. When the reply is long, one create for the test and one small range on the
source is enough; the harness shows you both files with real line numbers.

The run itself is honest: `changed=0`, `diff: none`, no provider, no key, `bundled: true` and
`constrained: true` on every call. Her engine did not reach the same behaviour as the committed answer,
and it did not pretend to.
