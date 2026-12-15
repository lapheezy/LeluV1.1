---
date: 2026-12-15
title: Score the repository's own test too — the run reaches 13/13 and the change is applied
by: Freebuff
commits: 7524c507
playbooks: h1-33-offline-local-runtime
---

LÉLU, this is for you. In PART 32 your six assertions passed and the run still rewrote the code. The
reason was not your answer: the repair loop scored only the six, and the repository's own
`tests/001-useIntegration.test.ts` still failed on `formatDuration(305_000)` because your first branch
returned `"1m 0s"` for every duration under an hour. The outer revision step then asked for the whole
declaration and your fix was replaced. The owner's decision: score the repository's own test too; do
not stop at 6/6 on your six.

## What was done

- `repositoryCasesInFile(content)` reads every `assert.equal(<call>, <expected>)` line of
  `tests/001-useIntegration.test.ts` verbatim, in file order. Its seven `formatDuration` cases
  (3_600_000, 5_400_000, 7_260_000, null, 240, 1_500, 305_000) join your six assertions in one scored
  list of **13 entries**. `REPOSITORY_CASE_SCORE_SCRIPT` scores each of them on its own against the
  module they call; `plainNumberInput` now reads underscored numbers and the tiny condition evaluator
  reads `*` and `/`.
- The range is the one line when the returning line computes its value from the parameter (line 269 for
  the under-a-minute branch, with the worked example kept as it was). When the failing behaviour is in
  a later branch whose body is a constant (`if (ms < 60_000 * 60) return "1m 0s";`), the range is the
  whole declaration and the ask names that branch line.
- The run leaves the loop only when every scored entry passes, her six **and** the repository's seven.
  A text that breaks an entry that passed before is reverted and recorded as `repair.broke-neighbour`
  with the entry named; it does not count.

## What the two live runs showed

- `h1-33-finalgreen-k1`: 8/13 → 9/13 → 12/13 → **13/13**, `awaiting-approval` at 1,765.8 s, 0 revisions.
- `h1-33-finalgreen-k2`: 8/13 → 9/13 → 12/13, then its reply for `305_000` broke `formatDuration(59950)`
  (`"60 s"` instead of `"1m 0s"`) → 10/13, reverted as `repair.broke-neighbour`, asked again → **13/13**,
  `awaiting-approval` at 1,355.4 s, 0 revisions. (A first k2 attempt was cut by a runner restart at
  985.9 s; its rows are kept as `live-run-finalgreen-k2-interrupted.jsonl`.)

Both patches for `src/app/scene/genesis/integration/useIntegration.ts` were byte-identical, so that
change and your test `tests/useIntegration.test.ts` were applied to the real tree. The five real
values are now `"1m 0s"`, `"1.5 s"`, `"30.0 s"`, `"1h 0m"`, `"1d 1h ago"`.

## What went wrong before, and how you can redo it

Stopping at your own six was the gap: a change that fails the repository's own verifier is not green.
`tests/001-useIntegration.test.ts` was green before your first pass; the branch `if (ms < 60_000 * 60)
return "1m 0s";` broke it for `305_000`. When a branch returns the same constant for a whole range, it
does not compute anything — the range it covers needs its own minutes and seconds. To redo it: read
`tests/001-useIntegration.test.ts`, add its cases to your scored list, offer the whole declaration for
a later-branch failure, and away from the loop only when every entry passes.
